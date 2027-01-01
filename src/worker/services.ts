import type { Env } from './env.ts';
import { loadConfig, type Config } from '../server/config.ts';
import type { Db } from '../server/db/db.ts';
import { SessionStore } from '../server/auth/auth.ts';
import { ContentRepo } from '../server/content/content.ts';
import { StatsService } from '../server/stats/stats.ts';
import { Platform } from '../server/platform.ts';
import { ImageSigner, Storage } from '../server/storage/storage.ts';
import { VoiceService } from '../server/voice/voice.ts';
import { IceService, iceConfigFromEnv } from '../server/voice/ice.ts';
import { TmdbService } from '../server/content/tmdb.ts';
import { limits, type Limits } from '../server/security/rateLimit.ts';
import { MyFatoorahClient } from '../server/plus/myfatoorah.ts';
import { PlusService } from '../server/plus/plus.ts';
import { createD1Db } from './d1Db.ts';
import { kvBlobs, r2Blobs } from './blobs.ts';

/** the services every part of the Worker uses (HTTP routes, room and user Durable Objects), one set per isolate */
export interface Services {
  config: Config;
  db: Db;
  storage: Storage;
  sessions: SessionStore;
  content: ContentRepo;
  stats: StatsService;
  platform: Platform;
  signer: ImageSigner;
  voice: VoiceService;
  ice: IceService;
  tmdb: TmdbService;
  limits: Limits;
  plus: PlusService;
  /** resolves once PLUS has loaded who has access (await it before serving) */
  ready: Promise<void>;
}

/** the Worker's vars and secrets as the string map the server's config loader reads */
export function envStrings(env: Env): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'string') out[k] = v;
  // cookies are Secure and the origin check is on: staging and production are both served over https
  out.NODE_ENV = 'production';
  return out;
}

let cached: { env: Env; services: Services } | null = null;

export function services(env: Env): Services {
  if (cached && cached.env === env) return cached.services;
  const src = envStrings(env);
  const config = loadConfig({ seedOnBoot: false, clientDir: '', storageDir: '' }, src);
  const db = createD1Db(env.DB);
  const s: Services = {
    config,
    db,
    storage: new Storage(db, null, env.MEDIA ? r2Blobs(env.MEDIA) : kvBlobs(env.CACHE)),
    sessions: new SessionStore(db, config.sessionDays),
    content: new ContentRepo(db),
    stats: new StatsService(db),
    platform: new Platform(db),
    signer: new ImageSigner(config.sessionSecret),
    voice: new VoiceService(config.livekit),
    ice: new IceService(iceConfigFromEnv(src as NodeJS.ProcessEnv)),
    tmdb: new TmdbService(config.tmdb),
    limits: limits(config.ipRateLimitScale),
    plus: new PlusService(db, {
      client: config.plus.apiKey ? new MyFatoorahClient({ apiKey: config.plus.apiKey, apiBase: config.plus.apiBase }) : null,
      salesEnabled: config.plus.salesEnabled,
      currency: config.plus.currency,
      paymentMethodId: config.plus.paymentMethodId,
      publicUrl: config.publicUrl,
      retryCount: config.plus.retryCount,
    }),
    ready: Promise.resolve(),
  };
  s.ready = s.plus.init().catch((e: unknown) => {
    // retried by the next request
    cached = null;
    throw e;
  });
  cached = { env, services: s };
  return s;
}
