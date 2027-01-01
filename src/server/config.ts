import { randomBytes } from 'node:crypto';

export interface Config {
  env: 'development' | 'production' | 'test';
  port: number;
  host: string;
  publicUrl: string;
  allowedOrigins: string[];
  databaseUrl: string;
  sessionSecret: string;
  sessionDays: number;
  secureCookies: boolean;
  storageDir: string;
  clientDir: string;
  adminEmails: string[];
  livekit: { url: string; apiKey: string; apiSecret: string } | null;
  trustProxy: boolean;
  seedOnBoot: boolean;
  roomIdleMinutes: number;
  ipRateLimitScale: number;
  tmdb: { token: string | null; apiBase: string; imageBase: string };
  /** KHABSA PLUS over MyFatoorah. apiKey null: not configured (nothing can be bought). Secrets come only from the environment. */
  plus: { apiKey: string | null; apiBase: string; currency: string; paymentMethodId: number; salesEnabled: boolean; retryCount: number };
}

function list(v: string | undefined): string[] {
  return (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** `src`: the environment (Node: process.env; Cloudflare: the Worker's vars and secrets) */
export function loadConfig(overrides: Partial<Config> = {}, src: Record<string, string | undefined> = process.env): Config {
  const env = (src.NODE_ENV as Config['env']) ?? 'development';
  const port = Number(src.PORT ?? 3000);
  // Render sets RENDER_EXTERNAL_URL automatically, so PUBLIC_URL is optional there
  const publicUrl = (src.PUBLIC_URL || src.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, '');
  let sessionSecret = src.SESSION_SECRET ?? '';
  if (!sessionSecret) {
    if (env === 'production') throw new Error('SESSION_SECRET is required in production (32+ random bytes).');
    sessionSecret = randomBytes(32).toString('hex');
  }
  if (env === 'production' && sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
  const lkUrl = src.LIVEKIT_URL;
  const lkKey = src.LIVEKIT_API_KEY;
  const lkSecret = src.LIVEKIT_API_SECRET;
  const cfg: Config = {
    env,
    port,
    host: src.HOST ?? '0.0.0.0',
    publicUrl,
    allowedOrigins: [publicUrl, ...list(src.ALLOWED_ORIGINS)],
    databaseUrl: src.DATABASE_URL ?? 'pglite:./data/pglite',
    sessionSecret,
    sessionDays: Number(src.SESSION_DAYS ?? 30),
    secureCookies: publicUrl.startsWith('https://'),
    storageDir: src.STORAGE_DIR ?? './storage',
    clientDir: src.CLIENT_DIR ?? './dist/client',
    adminEmails: list(src.ADMIN_EMAILS).map((e) => e.toLowerCase()),
    livekit: lkUrl && lkKey && lkSecret ? { url: lkUrl, apiKey: lkKey, apiSecret: lkSecret } : null,
    trustProxy: src.TRUST_PROXY === 'true',
    seedOnBoot: src.SEED_ON_BOOT !== 'false',
    roomIdleMinutes: Number(src.ROOM_IDLE_MINUTES ?? 30),
    ipRateLimitScale: Math.max(1, Number(src.IP_RATE_LIMIT_SCALE ?? 1)),
    tmdb: {
      token: src.TMDB_TOKEN || src.TMDB_API_KEY || null,
      apiBase: src.TMDB_API_BASE ?? 'https://api.themoviedb.org/3',
      imageBase: src.TMDB_IMAGE_BASE ?? 'https://image.tmdb.org/t/p',
    },
    plus: {
      apiKey: src.MYFATOORAH_API_KEY || null,
      // test by default; live accounts set their country's base, e.g. https://api.myfatoorah.com for Jordan
      apiBase: src.MYFATOORAH_API_BASE ?? 'https://apitest.myfatoorah.com',
      currency: src.MYFATOORAH_CURRENCY ?? 'JOD',
      paymentMethodId: Number(src.MYFATOORAH_PAYMENT_METHOD_ID ?? 2),
      salesEnabled: src.PLUS_SALES_ENABLED === 'true',
      retryCount: Math.min(5, Math.max(0, Number(src.MYFATOORAH_RETRY_COUNT ?? 3))),
    },
    ...overrides,
  };
  return cfg;
}
