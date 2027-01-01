/** Bindings of the KHABSA Worker (see wrangler.jsonc). Secrets are set with `wrangler secret put`, never committed. */
export interface Env {
  /** the built client (dist/client), served by Workers Static Assets */
  ASSETS: Fetcher;
  /** D1: accounts, sessions, content, matches, PLUS... (schema: migrations-d1/) */
  DB: D1Database;
  /** R2 (optional until R2 is enabled on the account): uploaded files and game photos (the bytes of the `files` table, same keys) */
  MEDIA?: R2Bucket;
  /** KV: small cached values (platform settings, popular games) */
  CACHE: KVNamespace;
  /** one Durable Object per multiplayer room */
  ROOMS: DurableObjectNamespace;
  /** 'staging' | 'production' */
  KHABSA_ENV: string;
  /** git commit of this deploy (set by the deploy workflow) */
  KHABSA_VERSION?: string;
}
