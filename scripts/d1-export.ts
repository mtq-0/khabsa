/**
 * Copy a KHABSA database into Cloudflare D1's format, keeping every id.
 *
 *   node scripts/d1-export.ts --from <db> --out <dir> [--seed]
 *
 *   --from   postgres://… (production Neon, or a restored backup), pglite:<dir>, or sqlite:<file>
 *   --seed   migrate and seed the source first (a fresh staging database: built-in content, photos, revisions)
 *   --out    writes  data.sql        one INSERT per row, tables in foreign-key order (for `wrangler d1 execute --file`)
 *                    blobs.json     file bytes for KV (`wrangler kv bulk put`), keys "blob:<files.key>", base64
 *                    blobs/         the same bytes as files (for R2: `wrangler r2 object put`)
 *                    manifest.json  row count per table and bytes per file (checked after the import: scripts/d1-verify.mjs)
 *
 * Values are converted for the D1 column they land in (the schema is read from migrations-d1/): timestamps as ISO-8601
 * UTC text, booleans 0/1, jsonb and text[] as JSON text, numerics as numbers. Tables that exist only on Cloudflare
 * (presence) and the room summary are left empty: they fill themselves. Nothing is written to the source.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDb, migrate, type Db } from '../src/server/db/db.ts';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const from = arg('from');
const out = arg('out');
if (!from || !out) {
  console.error('usage: node scripts/d1-export.ts --from <postgres://…|pglite:dir|sqlite:file> --out <dir> [--seed]');
  process.exit(2);
}

// ------------------------------------------------------------------ target schema (D1)
const d1 = new DatabaseSync(':memory:');
for (const f of readdirSync('migrations-d1').filter((x) => x.endsWith('.sql')).sort()) d1.exec(readFileSync(join('migrations-d1', f), 'utf8'));
const CF_ONLY_TABLES = new Set(['presence']);
const tables = (d1.prepare(`select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%' and name <> 'd1_migrations'`).all() as { name: string }[])
  .map((r) => r.name)
  .filter((t) => !CF_ONLY_TABLES.has(t));
const columns = new Map<string, { name: string; type: string }[]>();
/** JSON columns (jsonb / text[] in Postgres) carry a json_valid() check in the D1 schema */
const jsonCols = new Set<string>();
for (const { name, sql } of d1.prepare(`select name, sql from sqlite_master where type = 'table'`).all() as { name: string; sql: string }[])
  for (const m of sql.matchAll(/json_valid\((\w+)\)/g)) jsonCols.add(`${name}.${m[1]}`);
const deps = new Map<string, Set<string>>();
for (const t of tables) {
  columns.set(t, (d1.prepare(`pragma table_info(${t})`).all() as { name: string; type: string }[]).map((c) => ({ name: c.name, type: c.type.toLowerCase() })));
  deps.set(t, new Set((d1.prepare(`pragma foreign_key_list(${t})`).all() as { table: string }[]).map((f) => f.table).filter((x) => x !== t)));
}
// parents before children
const order: string[] = [];
const visit = (t: string, path = new Set<string>()) => {
  if (order.includes(t)) return;
  if (path.has(t)) throw new Error(`foreign key cycle at ${t}`);
  path.add(t);
  for (const d of deps.get(t) ?? []) if (tables.includes(d)) visit(d, path);
  order.push(t);
};
for (const t of [...tables].sort()) visit(t);

// ------------------------------------------------------------------ value conversion
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const iso = (d: Date) => d.toISOString();
function literal(v: unknown, type: string, table: string, col: string): string {
  if (v === null || v === undefined) return 'null';
  if (type.includes('int')) {
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'number' || typeof v === 'bigint') return String(v);
    if (typeof v === 'string' && /^-?\d+$/.test(v)) return v;
    throw new Error(`${table}.${col}: expected an integer, got ${typeof v}`);
  }
  if (type.includes('real') || type.includes('num') || type.includes('floa') || type.includes('doub')) {
    const n = typeof v === 'string' ? Number(v) : (v as number);
    if (!Number.isFinite(n)) throw new Error(`${table}.${col}: not a number`);
    return String(n);
  }
  if (type.includes('blob')) {
    if (v instanceof Uint8Array) return `X'${Buffer.from(v).toString('hex')}'`;
    throw new Error(`${table}.${col}: expected bytes`);
  }
  // JSON (jsonb, text[]): always encoded, so false, "" and "text" stay valid JSON
  if (jsonCols.has(`${table}.${col}`)) return q(JSON.stringify(v));
  // text: timestamps, uuids, plain text
  if (v instanceof Date) return q(iso(v));
  if (typeof v === 'string') return q(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number' || typeof v === 'bigint') return q(String(v));
  return q(JSON.stringify(v));
}

// ------------------------------------------------------------------ source
const src: Db = await createDb(from);
if (process.argv.includes('--seed')) {
  const { seed } = await import('../src/server/db/seed/seed.ts');
  const { Storage } = await import('../src/server/storage/storage.ts');
  await migrate(src, (m) => console.log('[migrate]', m));
  await seed(src, new Storage(src), (m) => console.log('[seed]', m));
}

mkdirSync(join(out, 'blobs'), { recursive: true });
const lines: string[] = ['-- KHABSA data for D1, generated by scripts/d1-export.ts', 'PRAGMA defer_foreign_keys = on;'];
const manifest: { source: string; at: string; tables: Record<string, number>; files: Record<string, number> } = { source: from.replace(/:\/\/[^@]*@/, '://***@'), at: new Date().toISOString(), tables: {}, files: {} };
const blobs: { key: string; value: string; base64: true }[] = [];

const sourceHas = async (t: string) => {
  try {
    await src.query(`select 1 from ${t} limit 1`, []);
    return true;
  } catch {
    return false;
  }
};

for (const t of order) {
  if (!(await sourceHas(t))) {
    console.warn(`[export] ${t}: not in the source, left empty`);
    manifest.tables[t] = 0;
    continue;
  }
  const cols = columns.get(t)!.filter((c) => !(t === 'rooms' && c.name === 'summary'));
  // open rooms are not copied: their live state was in the old server's memory; players create a new room
  const where = t === 'rooms' ? `where status = 'closed'` : t === 'room_members' ? `where room_id in (select id from rooms where status = 'closed')` : '';
  const pk = (d1.prepare(`pragma table_info(${t})`).all() as { name: string; pk: number }[]).filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  let n = 0;
  const page = 2000;
  for (let offset = 0; ; offset += page) {
    const rows = (await src.query<Record<string, unknown>>(`select * from ${t} ${where} order by ${pk.length ? pk.join(', ') : '1'} limit ${page} offset ${offset}`, [])).rows;
    for (const r of rows) {
      lines.push(`insert into ${t} (${cols.map((c) => c.name).join(', ')}) values (${cols.map((c) => literal(r[c.name], c.type, t, c.name)).join(', ')});`);
      n++;
      // the bytes of stored files (Postgres: files.data, node:sqlite: the file_data side table)
      if (t === 'files') {
        let data = r.data as Uint8Array | undefined;
        if (!data) data = (await src.query<{ data: Uint8Array }>(`select data from file_data where key = $1`, [r.key]).catch(() => ({ rows: [] as { data: Uint8Array }[] }))).rows[0]?.data;
        if (!data) throw new Error(`files: no bytes for ${String(r.key)}`);
        const buf = Buffer.from(data);
        manifest.files[String(r.key)] = buf.length;
        blobs.push({ key: `blob:${String(r.key)}`, value: buf.toString('base64'), base64: true });
        const path = join(out, 'blobs', String(r.key));
        mkdirSync(join(path, '..'), { recursive: true });
        writeFileSync(path, buf);
      }
    }
    if (rows.length < page) break;
  }
  manifest.tables[t] = n;
  console.log(`[export] ${t}: ${n}`);
}

writeFileSync(join(out, 'data.sql'), lines.join('\n') + '\n');
writeFileSync(join(out, 'blobs.json'), JSON.stringify(blobs));
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
await src.close();
console.log(`[export] done: ${Object.values(manifest.tables).reduce((a, b) => a + b, 0)} rows, ${blobs.length} files -> ${out}`);
