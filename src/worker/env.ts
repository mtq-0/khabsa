/** Bindings of the KHABSA Worker (see wrangler.jsonc). Secrets are set with `wrangler secret put`, never committed. */
export interface Env {
  /** the built client (dist/client), served by Workers Static Assets */
  ASSETS: Fetcher;
  /** D1: accounts, sessions, content, matches, PLUS... (schema: migrations-d1/) */
  DB: D1Database;
  /** R2 (optional until R2 is enabled on the account): uploaded files and game photos (the bytes of the `files` table, same keys) */
  MEDIA?: R2Bucket;
  /** KV: small cached values; also holds file bytes while R2 is not enabled */
  CACHE: KVNamespace;
  /** one Durable Object per multiplayer room (worker/roomDO.ts) */
  ROOMS: DurableObjectNamespace;
  /** one Durable Object per player: invitations, friend updates, presence (worker/userDO.ts) */
  USERS: DurableObjectNamespace;
  /** 'staging' | 'production' */
  KHABSA_ENV: string;
  /** git commit of this deploy (set by the deploy workflow) */
  KHABSA_VERSION?: string;
  /** https://… of this deployment (cookies, MyFatoorah callbacks, origin check) */
  PUBLIC_URL?: string;
  /** secrets (wrangler secret put): SESSION_SECRET, ADMIN_EMAILS, MYFATOORAH_API_KEY, TMDB_TOKEN, LIVEKIT_*, CLOUDFLARE_TURN_* ... */
  SESSION_SECRET?: string;
  [secret: string]: unknown;
}
