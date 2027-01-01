import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, migrate, type Db } from '../src/server/db/db.ts';

/**
 * The D1 schema (migrations-d1/, SQLite) must hold exactly what the Postgres schema holds, so production data
 * can be copied over 1:1. This compares them table by table and column by column (Postgres in PGlite, D1's
 * SQLite dialect in node:sqlite), and checks that the rules Postgres enforced are still enforced.
 */
let pg: Db;
let lite: DatabaseSync;

const d1Sql = () =>
  readdirSync('migrations-d1')
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(`migrations-d1/${f}`, 'utf8'))
    .join('\n');

beforeAll(async () => {
  pg = await createDb('pglite:memory');
  await migrate(pg);
  lite = new DatabaseSync(':memory:');
  lite.exec('pragma foreign_keys = on');
  lite.exec(d1Sql());
});
afterAll(async () => {
  await pg.close();
  lite.close();
});

/** columns that intentionally live elsewhere on Cloudflare: the file bytes are R2 objects under the same key */
const MOVED: Record<string, string[]> = { files: ['data'] };
/**
 * Cloudflare-only additions (migrations-d1/0002_live_rooms.sql): the room summary that each room's Durable Object writes,
 * and who is online (Node keeps both in memory). Nothing from Postgres maps onto them, so a data copy ignores them.
 */
const CF_ONLY = { tables: ['presence'], columns: { rooms: ['summary'] } as Record<string, string[]>, fks: ['presence.user_id->users'] };

const pgTables = async () =>
  (await pg.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> 'schema_migrations'`)).rows
    .map((r) => r.table_name)
    .sort();
const liteTables = () =>
  (lite.prepare(`select name from sqlite_master where type = 'table' and name not like 'sqlite_%'`).all() as { name: string }[])
    .map((r) => r.name)
    .filter((n) => !CF_ONLY.tables.includes(n))
    .sort();

describe('D1 schema = Postgres schema', () => {
  it('has the same tables', async () => {
    expect(liteTables()).toEqual(await pgTables());
  });

  it('every table has the same columns, nullability and primary key', async () => {
    for (const t of await pgTables()) {
      const pc = (
        await pg.query<{ column_name: string; is_nullable: string }>(`select column_name, is_nullable from information_schema.columns where table_schema = 'public' and table_name = $1`, [t])
      ).rows;
      const lc = lite.prepare(`pragma table_info(${t})`).all() as { name: string; notnull: number; pk: number }[];
      const expected = pc.filter((c) => !MOVED[t]?.includes(c.column_name));
      expect(lc.map((c) => c.name).filter((n) => !CF_ONLY.columns[t]?.includes(n)).sort(), t).toEqual(expected.map((c) => c.column_name).sort());
      for (const c of expected) {
        const l = lc.find((x) => x.name === c.column_name)!;
        // SQLite reports primary-key columns as nullable unless declared not null; Postgres forces them not null
        expect(l.notnull === 1 || l.pk > 0, `${t}.${c.column_name} not null`).toBe(c.is_nullable === 'NO');
      }
      const ppk = (
        await pg.query<{ column_name: string }>(
          `select k.column_name from information_schema.table_constraints c join information_schema.key_column_usage k on k.constraint_name = c.constraint_name and k.table_name = c.table_name
           where c.table_schema = 'public' and c.table_name = $1 and c.constraint_type = 'PRIMARY KEY' order by k.ordinal_position`,
          [t],
        )
      ).rows.map((r) => r.column_name);
      expect(lc.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name), `${t} primary key`).toEqual(ppk);
    }
  });

  it('keeps every unique index and foreign key', async () => {
    // named unique indexes (created with CREATE UNIQUE INDEX) must exist by name; inline UNIQUE constraints are autoindexes in SQLite
    const pgUnique = (
      await pg.query<{ indexname: string }>(
        `select i.indexname from pg_indexes i where i.schemaname = 'public' and i.indexdef ilike 'create unique index%'
         and not exists (select 1 from pg_constraint c where c.conname = i.indexname)`,
      )
    ).rows.map((r) => r.indexname);
    const liteIdx = (lite.prepare(`select name, sql from sqlite_master where type = 'index' and sql is not null`).all() as { name: string; sql: string }[]).filter((i) => /create unique index/i.test(i.sql)).map((i) => i.name);
    expect(liteIdx.sort()).toEqual(pgUnique.sort());
    // and every inline unique constraint still exists as an autoindex on the same table
    const pgInline = (await pg.query<{ t: string }>(`select conrelid::regclass::text t from pg_constraint where contype = 'u' and connamespace = 'public'::regnamespace`)).rows.map((r) => r.t).sort();
    const liteAuto = (lite.prepare(`select tbl_name t from sqlite_master where type = 'index' and name like 'sqlite_autoindex_%' and sql is null`).all() as { t: string }[])
      .map((r) => r.t)
      .filter((t) => (lite.prepare(`pragma index_list(${t})`).all() as { origin: string; name: string }[]).some((i) => i.origin === 'u'));
    for (const t of pgInline) expect(liteAuto, `${t} unique constraint`).toContain(t);
    const pgFk = (
      await pg.query<{ t: string; c: string; ft: string }>(
        `select tc.table_name t, kcu.column_name c, ccu.table_name ft from information_schema.table_constraints tc
         join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name
         join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name
         where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`,
      )
    ).rows.map((r) => `${r.t}.${r.c}->${r.ft}`);
    const liteFk = liteTables().flatMap((t) => (lite.prepare(`pragma foreign_key_list(${t})`).all() as { table: string; from: string }[]).map((f) => `${t}.${f.from}->${f.table}`));
    expect([...new Set(liteFk)].filter((f) => !CF_ONLY.fks.includes(f)).sort()).toEqual([...new Set(pgFk)].sort());
  });
});

describe('D1 schema enforces the same rules', () => {
  const ins = (sql: string, ...p: (string | number | null)[]) => lite.prepare(sql).run(...p);
  it('uuid defaults look like Postgres uuids; timestamps are ISO UTC', () => {
    ins(`insert into users (username, display_name) values ('abo_sanad', 'أبو سند')`);
    const u = lite.prepare(`select id, created_at, settings, favorite_games, is_guest from users where username = 'abo_sanad'`).get() as Record<string, string | number>;
    expect(u.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(u.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect([u.settings, u.favorite_games, u.is_guest]).toEqual(['{}', '[]', 1]);
  });
  it('usernames, emails (case-insensitive), registered accounts, JSON and enums are checked', () => {
    expect(() => ins(`insert into users (username, display_name) values ('ab', 'x')`)).toThrow();
    expect(() => ins(`insert into users (username, display_name) values ('bad name!', 'x')`)).toThrow();
    expect(() => ins(`insert into users (username, display_name) values ('ABO_SANAD', 'x')`)).toThrow(/UNIQUE/);
    ins(`insert into users (username, display_name, is_guest, email, password_hash) values ('salma', 'سلمى', 0, 'Salma@Khabsa.test', 'scrypt$x')`);
    expect(() => ins(`insert into users (username, display_name, is_guest, email, password_hash) values ('salma2', 'س', 0, 'salma@khabsa.TEST', 'h')`)).toThrow(/UNIQUE/);
    expect(() => ins(`insert into users (username, display_name, is_guest) values ('noemail', 'x', 0)`)).toThrow(/CHECK/);
    expect(() => ins(`insert into users (username, display_name, settings) values ('badjson', 'x', '{oops')`)).toThrow(/CHECK/);
    expect(() => ins(`insert into users (username, display_name, role) values ('root', 'x', 'owner')`)).toThrow(/CHECK/);
  });
  it('one friendship per unordered pair; no self-friendship; foreign keys cascade', () => {
    const [a, b] = (lite.prepare(`select id from users order by username limit 2`).all() as { id: string }[]).map((r) => r.id);
    ins(`insert into friendships (requester_id, addressee_id) values (?, ?)`, a, b);
    expect(() => ins(`insert into friendships (requester_id, addressee_id) values (?, ?)`, b, a)).toThrow(/UNIQUE/);
    expect(() => ins(`insert into friendships (requester_id, addressee_id) values (?, ?)`, a, a)).toThrow(/CHECK/);
    expect(() => ins(`insert into friendships (requester_id, addressee_id) values (?, 'nobody')`, a)).toThrow(/FOREIGN KEY/);
    ins(`delete from users where id = ?`, b);
    expect(lite.prepare(`select count(*) n from friendships`).get()).toEqual({ n: 0 });
  });
  it('content dedupe ignores a missing pack the same way; one live PLUS subscription; file keys keep their format', () => {
    ins(`insert into categories (slug, name) values ('food', 'أكل')`);
    ins(`insert into content_items (kind, category, data, dedupe_key) values ('word', 'food', '{"word":"منسف"}', 'k1')`);
    expect(() => ins(`insert into content_items (kind, category, data, dedupe_key) values ('word', 'food', '{"word":"منسف"}', 'k1')`)).toThrow(/UNIQUE/);
    expect(() => ins(`insert into categories (slug, name) values ('Bad Slug', 'x')`)).toThrow(/CHECK/);
    const u = (lite.prepare(`select id from users limit 1`).get() as { id: string }).id;
    ins(`insert into plus_subscriptions (user_id, plan, status) values (?, 'weekly', 'active')`, u);
    expect(() => ins(`insert into plus_subscriptions (user_id, plan, status) values (?, 'monthly', 'active')`, u)).toThrow(/UNIQUE/);
    ins(`insert into plus_subscriptions (user_id, plan, status) values (?, 'monthly', 'canceled')`, u);
    ins(`insert into files (key, mime, bytes) values ('public/avatars/0f8fad5b-d9cb-469f-a165-70867728950e.webp', 'image/webp', 10)`);
    expect(() => ins(`insert into files (key, mime, bytes) values ('../etc/passwd', 'x', 1)`)).toThrow(/CHECK/);
    expect(() => ins(`insert into files (key, mime, bytes) values ('public/avatars/X.exe', 'x', 1)`)).toThrow(/CHECK/);
  });
});
