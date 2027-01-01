/**
 * KHABSA Worker (Cloudflare).
 *   /api/health                 every binding (D1, R2, KV, Durable Objects) and the deploy
 *   /api/ws                     a player's own realtime channel → their UserDO (invites, friend updates, presence)
 *   /api/rooms/:code/ws         a room's realtime channel → that room's RoomDO (the game runs there)
 *   /api/*, /media/*            the same routes as the Node server (src/server/http.ts) on D1, through the
 *                               Fastify-compatible router in http.ts
 *   everything else             the built client from Workers Static Assets (SPA fallback in wrangler.jsonc)
 *   cron                        PLUS renewals/expiry, expired sessions, stale presence, rooms whose object went quiet
 */
import type { Env } from './env.ts';
import { services, type Services } from './services.ts';
import { WorkerApp } from './http.ts';
import { doRealtime, doRoomDirectory } from './rooms.ts';
import { registerHttp } from '../server/http.ts';
import type { AppContext } from '../server/context.ts';
import { SESSION_COOKIE } from '../server/context.ts';
import { AppError, ERROR_MESSAGES_AR } from '../shared/errors.ts';
import { normalizeRoomCode, ROOM_CODE_RE } from '../shared/protocol.ts';
export { RoomDO } from './roomDO.ts';
export { UserDO } from './userDO.ts';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: SECURITY_HEADERS });
const failure = (code: keyof typeof ERROR_MESSAGES_AR, status: number) => json({ ok: false, code, message: ERROR_MESSAGES_AR[code] }, status);

type Check = { ok: boolean; ms: number; error?: string; skipped?: string };
async function check(name: string, fn: (() => Promise<unknown>) | null, skipped?: string): Promise<[string, Check]> {
  if (!fn) return [name, { ok: false, ms: 0, skipped }];
  const t0 = Date.now();
  try {
    await fn();
    return [name, { ok: true, ms: Date.now() - t0 }];
  } catch (e) {
    return [name, { ok: false, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) }];
  }
}

export async function health(env: Env) {
  const checks = Object.fromEntries(
    await Promise.all([
      check('d1', async () => {
        const r = await env.DB.prepare(`select count(*) as n from sqlite_master where type = 'table' and name in ('users', 'content_items', 'plus_subscriptions', 'presence')`).first<{ n: number }>();
        if (r?.n !== 4) throw new Error('schema missing: run the D1 migrations');
      }),
      check('r2', env.MEDIA ? async () => void (await env.MEDIA!.head('health/does-not-exist')) : null, 'R2 is not bound (enable R2 on the Cloudflare account); file bytes are kept in KV meanwhile'),
      check('kv', async () => {
        await env.CACHE.get('health');
      }),
      check('durableObjects', async () => {
        const r = await env.ROOMS.get(env.ROOMS.idFromName('health')).fetch('https://room/health');
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
      }),
      check('secrets', async () => {
        if (typeof env.SESSION_SECRET !== 'string' || env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET is not set (wrangler secret put SESSION_SECRET)');
      }),
    ]),
  );
  // a binding that is not configured yet is reported (skipped), not counted as healthy
  const ok = Object.values(checks).every((c) => c.ok || !!c.skipped);
  return { ok, env: env.KHABSA_ENV, version: env.KHABSA_VERSION ?? 'dev', checks };
}

// ------------------------------------------------------------------------- API
let api: { env: Env; app: WorkerApp; ctx: AppContext } | null = null;

function apiFor(env: Env, svc: Services) {
  if (api && api.env === env) return api;
  const ctx: AppContext = { ...svc, rooms: doRoomDirectory(env, svc.db), realtime: doRealtime(env, svc.db) };
  const app = new WorkerApp({ bodyLimit: 1024 * 1024, fileSizeLimit: 6 * 1024 * 1024, maxParamLength: 400 });
  registerHttp(app as never, ctx);
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ ok: false, code: 'NOT_FOUND', message: ERROR_MESSAGES_AR.NOT_FOUND }));
  api = { env, app, ctx };
  return api;
}

const clientIp = (req: Request) => req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? '0.0.0.0';

function readCookie(header: string | null, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) {
      try {
        return decodeURIComponent(v.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** a realtime connection: same checks as Socket.IO's handshake on Node (origin, session), then handed to the object */
async function upgrade(req: Request, env: Env, svc: Services, target: 'user' | { room: string }): Promise<Response> {
  if (req.headers.get('Upgrade') !== 'websocket') return failure('VALIDATION', 426);
  const origin = req.headers.get('origin');
  if (origin && !svc.config.allowedOrigins.includes(origin)) return failure('FORBIDDEN', 403);
  // per IP like every API request (many players share one IP behind a café or carrier NAT; per-player limits apply in the objects)
  if (!svc.limits.api.take(clientIp(req))) return failure('RATE_LIMITED', 429);
  const token = readCookie(req.headers.get('cookie'), SESSION_COOKIE);
  let user;
  try {
    user = await svc.sessions.resolve(token);
  } catch (e) {
    if (e instanceof AppError) return failure(e.code, e.status);
    throw e;
  }
  if (!user || !token) return failure('UNAUTHENTICATED', 401);
  const headers = new Headers({ Upgrade: 'websocket', 'x-khabsa-user-id': user.id, 'x-khabsa-token': token });
  const ns = target === 'user' ? env.USERS : env.ROOMS;
  const name = target === 'user' ? user.id : target.room;
  return ns.get(ns.idFromName(name)).fetch(`https://${target === 'user' ? 'user' : 'room'}/ws`, { headers });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path === '/api/health') {
      const h = await health(env);
      return json(h, h.ok ? 200 : 503);
    }
    if (!path.startsWith('/api/') && !path.startsWith('/media/')) return env.ASSETS.fetch(req);
    let svc: Services;
    try {
      svc = services(env);
      await svc.ready;
    } catch (e) {
      console.error('[worker] start failed', e instanceof Error ? e.message : e);
      return failure('SERVER_ERROR', 503);
    }
    if (path === '/api/ws') return upgrade(req, env, svc, 'user');
    const ws = path.match(/^\/api\/rooms\/([^/]+)\/ws$/);
    if (ws) {
      const code = normalizeRoomCode(decodeURIComponent(ws[1]));
      if (!ROOM_CODE_RE.test(code)) return failure('INVALID_CODE', 400);
      return upgrade(req, env, svc, { room: code });
    }
    return apiFor(env, svc).app.handle(req, clientIp(req));
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const svc = services(env);
    const jobs: [string, () => Promise<unknown>][] = [
      ['plus.expire', () => svc.plus.expireDue()],
      ['plus.reconcile', () => svc.plus.reconcile()],
      ['sessions.purge', () => svc.sessions.purgeExpired()],
      ['presence.purge', () => svc.db.query(`delete from presence where until < now()`)],
      [
        // an open room whose object has not written for a long time: wake it, its alarm sweeps it (closes it when idle)
        'rooms.wake',
        async () => {
          const r = await svc.db.query<{ code: string }>(`select code from rooms where status = 'open' and updated_at < now() - interval '90 minutes' limit 50`);
          for (const { code } of r.rows) await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(`https://room/info?code=${code}`);
        },
      ],
    ];
    ctx.waitUntil(
      (async () => {
        await svc.ready;
        for (const [name, job] of jobs) await job().catch((e: unknown) => console.error(`[cron] ${name}`, e instanceof Error ? e.message : e));
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
