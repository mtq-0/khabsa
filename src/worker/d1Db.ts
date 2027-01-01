import type { Db, Queryable } from '../server/db/db.ts';
import { fromSqliteRow, inlineParams, returnsRows, toSqliteParam, toSqliteSql } from '../server/db/sqliteDialect.ts';

/** D1 accepts at most 100 bound parameters per statement; bigger statements (bulk inserts) get their values inlined as escaped literals */
const D1_MAX_PARAMS = 100;

/**
 * The server's Db interface on Cloudflare D1. Same SQL as Postgres, translated by sqliteDialect.ts (the test suite runs
 * on that translation through node:sqlite, tests/sqliteParity.test.ts).
 *
 * Transactions: D1 cannot keep a transaction open across awaits (no BEGIN from a Worker). `transaction(fn)` runs the
 * statements one after another on the same database. Every multi-statement write in the code base is written to be
 * safe that way: idempotent statements with primary-key guards (match results, xp, achievements), compare-and-set
 * updates (PLUS payments), or statements whose order does not matter (blocks).
 */
export function createD1Db(d1: D1Database): Db {
  const run = async (sql: string, params: unknown[] = []) => {
    let s = toSqliteSql(sql);
    let p = params.map(toSqliteParam);
    if (p.length > D1_MAX_PARAMS) {
      if (p.some((v) => v instanceof Uint8Array || v instanceof ArrayBuffer)) throw new Error('too many parameters for D1 in a statement with binary data');
      s = inlineParams(s, p);
      p = [];
    }
    const st = p.length ? d1.prepare(s).bind(...p) : d1.prepare(s);
    if (returnsRows(s)) {
      const r = await st.all<Record<string, unknown>>();
      const rows = (r.results ?? []).map((x) => fromSqliteRow<never>(normalizeBlobs(x)));
      // "update … returning" reports the changed rows in results
      return { rows, rowCount: rows.length };
    }
    const r = await st.run();
    return { rows: [] as never[], rowCount: r.meta?.changes ?? 0 };
  };
  const q: Queryable = { query: (sql, params) => run(sql, params) as never };
  return {
    kind: 'sqlite',
    query: q.query,
    transaction: (fn) => fn(q),
    async close() {},
  };
}

/** D1 returns BLOB columns as arrays of numbers */
function normalizeBlobs(row: Record<string, unknown>): Record<string, unknown> {
  for (const [k, v] of Object.entries(row)) if (Array.isArray(v) && (k === 'data' || k === 'bytes_data')) row[k] = new Uint8Array(v as number[]);
  return row;
}
