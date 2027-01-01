/**
 * Runs the server's Postgres-dialect SQL on SQLite (Cloudflare D1 in production, node:sqlite in tests), so the same
 * queries, routes and business logic work on both databases. Every construct the code base uses is handled here;
 * the few queries that need a different shape on SQLite branch on `db.kind === 'sqlite'` where they are written.
 *
 *   $1            -> ?1                                  (numbered parameters)
 *   now()         -> (strftime('%Y-%m-%dT%H:%M:%fZ','now')) ISO-8601 UTC with ms: sorts and compares as text
 *   now() ± interval 'N unit'  -> strftime(..., 'now', '±N unit')
 *   x = any($1)   -> x in (select value from json_each(?1)) (array parameters travel as JSON)
 *   ::int ::float -> +0 / *1.0 (numeric affinity);  ::text ::uuid ::jsonb ::boolean ::uuid[] ::text[] -> removed
 *   ilike -> like · least/greatest -> min/max · "for update" -> removed (SQLite serialises writers)
 *   data ? 'key' -> json_type(data,'$.key') is not null · update t c set -> update t as c set
 *   to_char(date_trunc('day', col), 'YYYY-MM-DD') -> substr(col, 1, 10)
 * Parameters: booleans -> 1/0, Dates -> ISO strings, arrays/objects -> JSON. Rows: ISO timestamps -> Date, known boolean
 * columns -> true/false, known JSON columns -> parsed (what node-postgres returns for timestamptz / boolean / jsonb).
 */

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
const UNITS: Record<string, string> = { second: 'seconds', seconds: 'seconds', minute: 'minutes', minutes: 'minutes', hour: 'hours', hours: 'hours', day: 'days', days: 'days', month: 'months', months: 'months', year: 'years', years: 'years' };

/** rewrite one statement (string literals are left alone) */
export function toSqliteSql(sql: string): string {
  // intervals first (their amount is a string literal)
  const withIntervals = sql
    // jsonb key exists:  data ? 'key'  ->  json_type(data, '$.key') is not null
    .replace(/(\b[a-z_][\w.]*)\s+\?\s+'([a-zA-Z_]\w*)'/g, (_m, col: string, key: string) => `json_type(${col}, '$.${key}') is not null`)
    // to_char(date_trunc('day', col), 'YYYY-MM-DD') -> substr(col, 1, 10)   (timestamps are ISO text in UTC)
    .replace(/to_char\(\s*date_trunc\(\s*'day'\s*,\s*([\w.]+)\s*\)\s*,\s*'YYYY-MM-DD'\s*\)/gi, (_m, col: string) => `substr(${col}, 1, 10)`)
    .replace(/now\(\)\s*([-+])\s*interval\s*'(\d+)\s*([a-z]+)'/gi, (_m, sign: string, n: string, unit: string) => `(strftime('%Y-%m-%dT%H:%M:%fZ','now','${sign}${n} ${UNITS[unit.toLowerCase()] ?? unit}'))`);
  // then everything else, outside string literals only
  return withIntervals
    .split(/('(?:[^']|'')*')/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\bnow\(\)/gi, NOW)
            .replace(/=\s*any\(\s*\$(\d+)(?:::[a-z]+\[\])?\s*\)/gi, (_m, n: string) => `in (select value from json_each(?${n}))`)
            .replace(/::(?:int|integer|bigint)\b/gi, '+0')
            .replace(/::(?:float|double precision|numeric)\b/gi, '*1.0')
            .replace(/::(?:text|uuid|jsonb|json|boolean|timestamptz)(?:\[\])?/gi, '')
            .replace(/\bilike\b/gi, 'like')
            // "update t c set" -> "update t as c set" (SQLite wants AS for an update alias)
            .replace(/\bupdate\s+([a-z_]\w*)\s+(?!set\b|as\b)([a-z_]\w*)\s+set\b/gi, 'update $1 as $2 set')
            .replace(/\bleast\(/gi, 'min(')
            .replace(/\bgreatest\(/gi, 'max(')
            .replace(/\s+for update\b/gi, '')
            .replace(/\btimestamptz\b/gi, 'text')
            .replace(/\$(\d+)/g, '?$1'),
    )
    .join('');
}

export function toSqliteParam(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v) || (v !== null && typeof v === 'object' && !(v instanceof Uint8Array) && !(v instanceof ArrayBuffer))) return JSON.stringify(v);
  if (typeof v === 'bigint') return Number(v);
  return v;
}

/** columns that are boolean in the Postgres schema (SQLite stores 0/1) */
const BOOL_COLS = new Set(['is_guest', 'banned', 'enabled', 'featured', 'official', 'won', 'kicked', 'auto_renew', 'member', 'full']);
/** columns that are jsonb / text[] in the Postgres schema (SQLite stores JSON text) */
const JSON_COLS = new Set(['settings', 'data', 'snapshot', 'results', 'details', 'favorite_games', 'value']);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

export function fromSqliteRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (typeof v === 'string') {
      if (ISO_RE.test(v)) {
        out[k] = new Date(v);
        continue;
      }
      // `value` (platform_settings / plus_settings) is jsonb holding any JSON value: false, "", 3, {...}
      if (JSON_COLS.has(k) && (v.startsWith('{') || v.startsWith('[') || k === 'value')) {
        try {
          out[k] = JSON.parse(v);
          continue;
        } catch {
          /* plain text that happens to start with a brace */
        }
      }
      out[k] = v;
    } else if (typeof v === 'number' && BOOL_COLS.has(k) && (v === 0 || v === 1)) out[k] = v === 1;
    else if (typeof v === 'bigint') out[k] = Number(v);
    else out[k] = v;
  }
  return out as T;
}

/** SQLite literal for inlining (D1 accepts at most 100 bound parameters per statement) */
export function sqliteLiteral(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('non-finite number parameter');
    return String(v);
  }
  if (typeof v === 'string') return `'${v.replaceAll("'", "''")}'`;
  throw new Error(`cannot inline a ${typeof v} parameter`);
}

/** replace ?N placeholders with literals (only outside string literals) */
export function inlineParams(sql: string, params: unknown[]): string {
  return sql
    .split(/('(?:[^']|'')*')/)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/\?(\d+)/g, (_m, n: string) => sqliteLiteral(params[Number(n) - 1]))))
    .join('');
}

/** is this statement expected to return rows? */
export const returnsRows = (sql: string) => /^\s*(with|select|pragma|values)\b/i.test(sql) || /\breturning\b/i.test(sql);
