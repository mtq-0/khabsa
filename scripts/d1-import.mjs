#!/usr/bin/env node
/**
 * Load an export from scripts/d1-export.ts into a D1 database and its file store, then verify it.
 *
 *   node scripts/d1-import.mjs --dir <export dir> --env staging            (remote staging)
 *   node scripts/d1-import.mjs --dir <export dir> --local                  (wrangler dev's local simulators)
 *
 * Steps: apply migrations-d1 → refuse if the database already holds accounts or content (nothing is overwritten;
 * `--wipe-staging` empties a *staging* or local database first, never production) → data.sql → file bytes
 * (R2 when the environment has a bucket bound and R2 is enabled, else KV under "blob:<key>") → row counts and file
 * bytes compared with manifest.json. Exits non-zero on any difference.
 * Needs CLOUDFLARE_API_TOKEN (and CLOUDFLARE_ACCOUNT_ID) in the environment for remote imports; prints no secrets.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const dir = opt('dir');
const local = args.includes('--local');
const env = opt('env') ?? (local ? '' : undefined);
if (!dir || env === undefined) {
  console.error('usage: node scripts/d1-import.mjs --dir <export dir> (--env staging | --local) [--wipe-staging] [--files r2|kv] [--verify-only]');
  process.exit(2);
}
if (env === '' && !local) {
  console.error('refusing: production imports are done by the cut-over runbook (docs/MIGRATION.md), not this command');
  process.exit(2);
}

const cfg = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const envCfg = env ? cfg.env[env] : cfg;
const dbName = envCfg.d1_databases[0].database_name;
const bucket = envCfg.r2_buckets?.[0]?.bucket_name;
const where = local ? ['--local'] : ['--remote'];
const envFlag = env ? ['--env', env] : [];

function wrangler(a, { json = false, input } = {}) {
  const r = spawnSync('npx', ['wrangler', ...a], { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, CI: '1' } });
  if (r.status !== 0) {
    console.error(r.stdout?.slice(-4000), r.stderr?.slice(-4000));
    throw new Error(`wrangler ${a.slice(0, 3).join(' ')} failed`);
  }
  return json ? JSON.parse(r.stdout) : r.stdout;
}
const sql = (command) => wrangler(['d1', 'execute', dbName, ...where, ...envFlag, '--json', '--command', command], { json: true })[0].results;

const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
console.log(`[import] ${dbName} (${local ? 'local' : env}) from ${manifest.source} exported ${manifest.at}`);

const verifyOnly = args.includes('--verify-only');
// 1. schema
if (!verifyOnly) wrangler(['d1', 'migrations', 'apply', dbName, ...where, ...envFlag]);

// 2. never overwrite data
const held = verifyOnly ? { users: 0, content: 0 } : sql(`select (select count(*) from users) as users, (select count(*) from content_items) as content`)[0];
if (held.users > 0 || held.content > 0) {
  if (!args.includes('--wipe-staging')) {
    console.error(`[import] ${dbName} already holds ${held.users} accounts and ${held.content} content items: nothing imported. (--wipe-staging empties a staging/local database first)`);
    process.exit(1);
  }
  if (!local && env !== 'staging') throw new Error('--wipe-staging is only for staging or local');
  const tables = Object.keys(manifest.tables).reverse();
  const wipe = ['PRAGMA defer_foreign_keys = on;', ...tables.map((t) => `delete from ${t};`), 'delete from presence;'].join('\n');
  const tmp = mkdtempSync(join(tmpdir(), 'khabsa-wipe-'));
  writeFileSync(join(tmp, 'wipe.sql'), wipe);
  wrangler(['d1', 'execute', dbName, ...where, ...envFlag, '--yes', '--file', join(tmp, 'wipe.sql')]);
  console.log(`[import] emptied ${dbName} (${tables.length} tables)`);
}

// 3. rows
if (!verifyOnly) wrangler(['d1', 'execute', dbName, ...where, ...envFlag, '--yes', '--file', join(dir, 'data.sql')]);
if (!verifyOnly) console.log('[import] rows loaded');

// 4. file bytes
const files = Object.keys(manifest.files);
const useR2 = (opt('files') ?? (bucket ? 'r2' : 'kv')) === 'r2';
if (verifyOnly) {
  /* nothing to load */
} else if (useR2) {
  for (const key of files) wrangler(['r2', 'object', 'put', `${bucket}/${key}`, '--file', join(dir, 'blobs', key), ...(local ? ['--local'] : ['--remote']), ...envFlag]);
} else {
  wrangler(['kv', 'bulk', 'put', join(dir, 'blobs.json'), '--binding', 'CACHE', ...(local ? ['--local'] : ['--remote']), ...envFlag]);
}
if (!verifyOnly) console.log(`[import] ${files.length} files -> ${useR2 ? `R2 ${bucket}` : 'KV'}`);

// 5. verify
let bad = 0;
const row = sql(`select ${Object.keys(manifest.tables).map((t) => `(select count(*) from ${t}) as "${t}"`).join(', ')}`)[0];
for (const [t, n] of Object.entries(row)) {
  const want = manifest.tables[t];
  const ok = n === want;
  if (!ok) bad++;
  console.log(`${ok ? '  ok ' : '  BAD'} ${t.padEnd(20)} ${String(n).padStart(7)} / ${want}`);
}
const meta = sql(`select key, bytes from files`);
for (const { key, bytes } of meta) if (manifest.files[key] !== bytes) (bad++, console.log(`  BAD file size ${key}`));
// spot-check stored bytes (every 25th file)
for (const key of files.filter((_, i) => i % 25 === 0)) {
  const got = useR2
    ? spawnSync('npx', ['wrangler', 'r2', 'object', 'get', `${bucket}/${key}`, '--pipe', ...(local ? ['--local'] : ['--remote']), ...envFlag], { maxBuffer: 64 * 1024 * 1024 }).stdout
    : spawnSync('npx', ['wrangler', 'kv', 'key', 'get', `blob:${key}`, '--binding', 'CACHE', ...(local ? ['--local'] : ['--remote']), ...envFlag], { maxBuffer: 64 * 1024 * 1024 }).stdout;
  if (!got || got.length !== manifest.files[key]) (bad++, console.log(`  BAD bytes ${key}: ${got?.length ?? 0} / ${manifest.files[key]}`));
}
console.log(bad ? `[import] ${bad} differences` : '[import] verified: every table count, every file size and the sampled file bytes match');
process.exit(bad ? 1 : 0);
