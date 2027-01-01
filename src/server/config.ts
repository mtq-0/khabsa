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

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const env = (process.env.NODE_ENV as Config['env']) ?? 'development';
  const port = Number(process.env.PORT ?? 3000);
  // Render sets RENDER_EXTERNAL_URL automatically, so PUBLIC_URL is optional there
  const publicUrl = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, '');
  let sessionSecret = process.env.SESSION_SECRET ?? '';
  if (!sessionSecret) {
    if (env === 'production') throw new Error('SESSION_SECRET is required in production (32+ random bytes).');
    sessionSecret = randomBytes(32).toString('hex');
  }
  if (env === 'production' && sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
  const lkUrl = process.env.LIVEKIT_URL;
  const lkKey = process.env.LIVEKIT_API_KEY;
  const lkSecret = process.env.LIVEKIT_API_SECRET;
  const cfg: Config = {
    env,
    port,
    host: process.env.HOST ?? '0.0.0.0',
    publicUrl,
    allowedOrigins: [publicUrl, ...list(process.env.ALLOWED_ORIGINS)],
    databaseUrl: process.env.DATABASE_URL ?? 'pglite:./data/pglite',
    sessionSecret,
    sessionDays: Number(process.env.SESSION_DAYS ?? 30),
    secureCookies: publicUrl.startsWith('https://'),
    storageDir: process.env.STORAGE_DIR ?? './storage',
    clientDir: process.env.CLIENT_DIR ?? './dist/client',
    adminEmails: list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
    livekit: lkUrl && lkKey && lkSecret ? { url: lkUrl, apiKey: lkKey, apiSecret: lkSecret } : null,
    trustProxy: process.env.TRUST_PROXY === 'true',
    seedOnBoot: process.env.SEED_ON_BOOT !== 'false',
    roomIdleMinutes: Number(process.env.ROOM_IDLE_MINUTES ?? 30),
    ipRateLimitScale: Math.max(1, Number(process.env.IP_RATE_LIMIT_SCALE ?? 1)),
    tmdb: {
      token: process.env.TMDB_TOKEN || process.env.TMDB_API_KEY || null,
      apiBase: process.env.TMDB_API_BASE ?? 'https://api.themoviedb.org/3',
      imageBase: process.env.TMDB_IMAGE_BASE ?? 'https://image.tmdb.org/t/p',
    },
    plus: {
      apiKey: process.env.MYFATOORAH_API_KEY || null,
      // test by default; live accounts set their country's base, e.g. https://api.myfatoorah.com for Jordan
      apiBase: process.env.MYFATOORAH_API_BASE ?? 'https://apitest.myfatoorah.com',
      currency: process.env.MYFATOORAH_CURRENCY ?? 'JOD',
      paymentMethodId: Number(process.env.MYFATOORAH_PAYMENT_METHOD_ID ?? 2),
      salesEnabled: process.env.PLUS_SALES_ENABLED === 'true',
      retryCount: Math.min(5, Math.max(0, Number(process.env.MYFATOORAH_RETRY_COUNT ?? 3))),
    },
    ...overrides,
  };
  return cfg;
}
