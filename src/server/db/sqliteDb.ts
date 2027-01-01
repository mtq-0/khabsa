import { DatabaseSync } from 'node:sqlite';
import type { Db, Queryable } from './db.ts';
import { fromSqliteRow, returnsRows, toSqliteParam, toSqliteSql } from './sqliteDialect.ts';

/**
 * SQLite through node:sqlite: the same engine and dialect as Cloudflare D1, for tests and local development.
 * `path`: 'memory' or a file path. Queries are serialised (one writer), transactions are real (BEGIN … COMMIT).
 */
export function createSqliteDb(path: string): Db {
  const db = new DatabaseSync(path === 'memory' || path === '' ? ':memory:' : path);
  db.exec('pragma foreign_keys = on');
  db.exec('pragma journal_mode = wal');
  let chain: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  };
  const run = async (sql: string, params?: unknown[]) => {
    if (!params || params.length === 0) {
      // scripts (migrations) may hold several statements
      if (!returnsRows(sql) || /;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) {
        const s = toSqliteSql(sql);
        if (returnsRows(s) && !/;\s*\S/.test(s.trim().replace(/;\s*$/, ''))) {
          const rows = db.prepare(s).all() as Record<string, unknown>[];
          return { rows: rows.map((r) => fromSqliteRow<never>(r)), rowCount: rows.length };
        }
        db.exec(s);
        return { rows: [] as never[], rowCount: 0 };
      }
    }
    const s = toSqliteSql(sql);
    const p = (params ?? []).map(toSqliteParam) as (string | number | null | Uint8Array)[];
    const st = db.prepare(s);
    if (returnsRows(s)) {
      const rows = st.all(...p) as Record<string, unknown>[];
      return { rows: rows.map((r) => fromSqliteRow<never>(r)), rowCount: rows.length };
    }
    const r = st.run(...p);
    return { rows: [] as never[], rowCount: Number(r.changes) };
  };
  const tx: Queryable = { query: (sql, params) => run(sql, params) as never };
  return {
    kind: 'sqlite',
    query: (sql, params) => exclusive(() => run(sql, params)) as never,
    transaction: (fn) =>
      exclusive(async () => {
        db.exec('begin');
        try {
          const res = await fn(tx);
          db.exec('commit');
          return res;
        } catch (e) {
          db.exec('rollback');
          throw e;
        }
      }),
    async close() {
      db.close();
    },
  };
}
