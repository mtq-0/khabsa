import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Server } from 'socket.io';
import { ERROR_MESSAGES_AR } from '../shared/errors.ts';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.ts';
import type { Config } from './config.ts';
import { createDb, migrate, type Db } from './db/db.ts';
import { seed } from './db/seed/seed.ts';
import { SessionStore } from './auth/auth.ts';
import { ContentRepo } from './content/content.ts';
import { StatsService } from './stats/stats.ts';
import { Platform } from './platform.ts';
import { RoomManager } from './rooms/RoomManager.ts';
import { attachSockets, PresenceTracker } from './rooms/sockets.ts';
import { localRealtime, localRoomDirectory } from './rooms/directory.ts';
import { ImageSigner, Storage } from './storage/storage.ts';
import { VoiceService } from './voice/voice.ts';
import { IceService, iceConfigFromEnv } from './voice/ice.ts';
import { TmdbService } from './content/tmdb.ts';
import { limits } from './security/rateLimit.ts';
import { createEngines } from './games/registry.ts';
import type { AppContext } from './context.ts';
import { registerHttp } from './http.ts';
import { MyFatoorahClient } from './plus/myfatoorah.ts';
import { PlusService } from './plus/plus.ts';

export interface BuiltApp {
  app: FastifyInstance;
  ctx: AppContext;
  /** the in-process rooms (Node edition) */
  rooms: RoomManager;
  close(): Promise<void>;
}

export async function buildApp(config: Config, opts: { db?: Db; log?: boolean } = {}): Promise<BuiltApp> {
  const db = opts.db ?? (await createDb(config.databaseUrl));
  if (config.databaseUrl.startsWith('pglite:') && config.databaseUrl !== 'pglite:memory') await mkdir(config.databaseUrl.slice(7), { recursive: true }).catch(() => {});
  await migrate(db, (m) => console.log('[db]', m));
  const storage = new Storage(db, config.storageDir);
  if (config.seedOnBoot) await seed(db, storage, (m) => console.log('[seed]', m));

  const app = Fastify({
    // request-level logs are off; errors are logged by the error handler
    logger: opts.log ? { level: 'warn' } : false,
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024,
    // signed image tokens are passed as a path parameter
    routerOptions: { maxParamLength: 400 },
  });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 6 * 1024 * 1024, files: 1, fields: 5 } });

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    path: '/socket.io',
    cors: config.env === 'production' ? { origin: config.allowedOrigins, credentials: true } : { origin: true, credentials: true },
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 20_000,
    pingTimeout: 25_000,
    connectionStateRecovery: { maxDisconnectionDuration: 60_000, skipMiddlewares: false },
  });

  const signer = new ImageSigner(config.sessionSecret);
  const voice = new VoiceService(config.livekit);
  const platform = new Platform(db);
  const content = new ContentRepo(db);
  const stats = new StatsService(db);
  const presence = new PresenceTracker();
  // KHABSA PLUS: the room host's subscription unlocks PLUS games for everybody in the room
  const plus = new PlusService(db, {
    client: config.plus.apiKey ? new MyFatoorahClient({ apiKey: config.plus.apiKey, apiBase: config.plus.apiBase }) : null,
    salesEnabled: config.plus.salesEnabled,
    currency: config.plus.currency,
    paymentMethodId: config.plus.paymentMethodId,
    publicUrl: config.publicUrl,
    retryCount: config.plus.retryCount,
  });
  await plus.init();
  const rooms = new RoomManager({
    db,
    io,
    content,
    stats,
    platform,
    engines: createEngines({ sign: (id, viewer) => signer.sign(id, viewer) }),
    voiceAvailable: voice.available,
    isPlus: (userId) => plus.isPlus(userId),
    idleMinutes: config.roomIdleMinutes,
    onKick: (room, userId) => void voice.removeParticipant(room.id, userId),
  });
  const ctx: AppContext = { config, db, sessions: new SessionStore(db, config.sessionDays), content, stats, platform, rooms: localRoomDirectory(rooms), realtime: localRealtime(io, presence), storage, signer, voice, tmdb: new TmdbService(config.tmdb), ice: new IceService(iceConfigFromEnv()), limits: limits(config.ipRateLimitScale), plus };

  registerHttp(app, ctx);

  const clientDir = resolve(config.clientDir);
  const hasClient = existsSync(join(clientDir, 'index.html'));
  if (hasClient) {
    await app.register(fastifyStatic, {
      root: clientDir,
      prefix: '/',
      wildcard: false,
      setHeaders(res, path) {
        res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/media/') || req.url.startsWith('/socket.io')) {
      return reply.status(404).send({ ok: false, code: 'NOT_FOUND', message: ERROR_MESSAGES_AR.NOT_FOUND });
    }
    if (hasClient && req.method === 'GET') return reply.header('Cache-Control', 'no-cache').sendFile('index.html', clientDir);
    return reply.status(404).send('Not found');
  });

  attachSockets(io, ctx, presence, rooms);
  const restored = await rooms.restore();
  if (restored) console.log(`[rooms] restored ${restored} rooms`);
  const purge = setInterval(() => void ctx.sessions.purgeExpired().catch(() => {}), 3600_000);
  purge.unref();
  // PLUS: expire ended periods and catch up with renewals that a missed webhook did not report
  const plusTick = setInterval(() => void plus.reconcile().catch((e: unknown) => console.error('[plus] reconcile', e instanceof Error ? e.message : e)), 3 * 3600_000);
  plusTick.unref();

  return {
    app,
    ctx,
    rooms,
    async close() {
      clearInterval(purge);
      clearInterval(plusTick);
      await rooms.shutdown();
      io.close();
      await app.close();
      for (const l of Object.values(ctx.limits)) l.dispose();
      if (!opts.db) await db.close();
    },
  };
}
