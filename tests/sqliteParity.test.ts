import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createDb, migrate, type Db } from '../src/server/db/db.ts';
import { seed } from '../src/server/db/seed/seed.ts';
import { Storage } from '../src/server/storage/storage.ts';
import { toSqliteSql } from '../src/server/db/sqliteDialect.ts';

/**
 * The same seed (built-in content, photos, posters, content revisions) run on Postgres (PGlite) and on SQLite
 * (the D1 dialect) must produce the same database: same rows, same statuses, same data, same files.
 */
let pg: Db;
let lite: Db;
beforeAll(async () => {
  pg = await createDb('pglite:memory');
  lite = await createDb('sqlite:memory');
  for (const db of [pg, lite]) {
    await migrate(db);
    await seed(db, new Storage(db));
  }
}, 300_000);
afterAll(async () => {
  await pg?.close();
  await lite?.close();
});

const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v);
/** drawn word pictures get a random id (randomUUID) on every seed; photos get stable ids. Compare everything else. */
const UUID4 = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g;
const digest = async (db: Db, sql: string) => {
  const rows = (await db.query<Record<string, unknown>>(sql, [])).rows.map((r) => JSON.stringify(canon(r)).replace(UUID4, 'random-id'));
  rows.sort();
  return { n: rows.length, h: createHash('sha256').update(rows.join('\n')).digest('hex') };
};

describe('SQLite (D1 dialect) = Postgres after the same seed', () => {
  it.each([
    ['content items', `select kind, category, difficulty, status, dedupe_key, data from content_items`],
    ['categories', `select slug, name, emoji, sort from categories`],
    ['games', `select id, enabled, featured, sort from games`],
    ['achievements', `select id, title, xp, sort from achievements`],
    ['images', `select id, storage_key, mime, bytes from images`],
    ['files', `select key, mime, bytes from files`],
    ['platform settings', `select key, value from platform_settings`],
    ['seed state', `select key, value from seed_state`],
  ])('%s', async (_name, sql) => {
    const [a, b] = await Promise.all([digest(pg, sql), digest(lite, sql)]);
    expect(b.n).toBe(a.n);
    expect(b.h).toBe(a.h);
  });

  it('file bytes are the same (photos and drawn word pictures)', async () => {
    const liteKeys = new Set((await lite.query<{ key: string }>(`select key from files`, [])).rows.map((r) => r.key));
    const keys = (await pg.query<{ key: string }>(`select key from files order by key`, [])).rows.map((r) => r.key).filter((k) => liteKeys.has(k)).slice(0, 60);
    expect(keys.length).toBeGreaterThan(40);
    const sa = new Storage(pg);
    const sb = new Storage(lite);
    for (const k of keys) expect(createHash('sha1').update((await sb.get(k))!).digest('hex'), k).toBe(createHash('sha1').update((await sa.get(k))!).digest('hex'));
  });
});

describe('the dialect translation', () => {
  it('rewrites the Postgres constructs the code base uses and leaves string literals alone', () => {
    expect(toSqliteSql(`select count(*)::int as n from m where started_at > now() - interval '30 days' and x = any($1::uuid[])`)).toBe(
      `select count(*)+0 as n from m where started_at > (strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')) and x in (select value from json_each(?1))`,
    );
    expect(toSqliteSql(`update content_items c set status = 'a::int now()' where c.data ? 'credits' for update`)).toBe(`update content_items as c set status = 'a::int now()' where json_type(c.data, '$.credits') is not null`);
    expect(toSqliteSql(`insert into t (v) values ($1::jsonb) returning *`)).toBe(`insert into t (v) values (?1) returning *`);
    expect(toSqliteSql(`select least(a, b), greatest(a, b) from t where name ilike $2`)).toBe(`select min(a, b), max(a, b) from t where name like ?2`);
  });
});
