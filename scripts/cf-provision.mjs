#!/usr/bin/env node
/**
 * Creates the Cloudflare resources of one KHABSA environment if they are missing, and writes their ids into
 * wrangler.jsonc (only inside that environment's block). Safe to run again: existing resources are reused, never changed.
 *
 *   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-provision.mjs staging
 *
 * Only `staging` is accepted here on purpose: production resources are created in stage 12, with your approval.
 * Everything used is on the Workers Free plan's feature list (D1, R2, KV, SQLite Durable Objects); R2 and D1 bill only
 * above their free quotas. Nothing paid is switched on by this script.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const envName = process.argv[2];
if (envName !== 'staging') {
  console.error('usage: node scripts/cf-provision.mjs staging   (production is provisioned in stage 12)');
  process.exit(2);
}
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) {
  console.error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set');
  process.exit(2);
}
const NAMES = { d1: 'khabsa-staging', kv: 'khabsa-staging-cache', r2: 'khabsa-media-staging' };
const api = async (method, path, body) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(`${method} ${path}: HTTP ${r.status} ${JSON.stringify(d.errors ?? d).slice(0, 300)}`);
  return d.result;
};

const done = [];
// D1
let db = (await api('GET', `/d1/database?name=${encodeURIComponent(NAMES.d1)}`)).find((x) => x.name === NAMES.d1);
if (!db) {
  db = await api('POST', '/d1/database', { name: NAMES.d1 });
  done.push(`created D1 ${NAMES.d1}`);
} else done.push(`found D1 ${NAMES.d1}`);
// KV
const kvs = await api('GET', '/storage/kv/namespaces?per_page=100');
let kv = kvs.find((x) => x.title === NAMES.kv);
if (!kv) {
  kv = await api('POST', '/storage/kv/namespaces', { title: NAMES.kv });
  done.push(`created KV ${NAMES.kv}`);
} else done.push(`found KV ${NAMES.kv}`);
// R2 (it has to be switched on once in the Cloudflare dashboard; until then staging runs without the MEDIA binding)
let r2 = true;
try {
  const buckets = (await api('GET', `/r2/buckets?name_contains=${encodeURIComponent(NAMES.r2)}`)).buckets ?? [];
  if (!buckets.some((b) => b.name === NAMES.r2)) {
    await api('POST', '/r2/buckets', { name: NAMES.r2 });
    done.push(`created R2 ${NAMES.r2}`);
  } else done.push(`found R2 ${NAMES.r2}`);
} catch (e) {
  if (!/10042|enable R2/i.test(String(e))) throw e;
  r2 = false;
  done.push('R2 is not enabled on this account: staging is deployed WITHOUT the MEDIA binding (enable R2 in the dashboard, then run this again)');
}

// write the ids into the staging block only
const file = 'wrangler.jsonc';
const src = readFileSync(file, 'utf8');
const at = src.indexOf(`"${envName}": {`);
if (at < 0) throw new Error(`no "${envName}" block in ${file}`);
const head = src.slice(0, at);
const block = src
  .slice(at)
  .replace(/("database_name": "khabsa-staging", "database_id": ")[^"]+"/, `$1${db.uuid}"`)
  .replace(/("binding": "CACHE", "id": ")[^"]+"/, `$1${kv.id}"`)
  .replace(/\n\s*"r2_buckets": \[\{ "binding": "MEDIA", "bucket_name": "khabsa-media-staging" \}\],/, r2 ? (m) => m : '');
writeFileSync(file, head + block);
console.log(done.join('\n'));
console.log(`D1 ${db.uuid} · KV ${kv.id} · R2 ${r2 ? NAMES.r2 : 'not enabled'} written to ${file} (${envName})`);
