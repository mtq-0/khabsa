import type { FastifyInstance } from 'fastify';
import { AppError, ERROR_MESSAGES_AR } from '../shared/errors.ts';
import { SESSION_COOKIE, type AppContext } from './context.ts';
import { mimeForKey } from './storage/storage.ts';
import { authRoutes } from './routes/auth.ts';
import { socialRoutes } from './routes/social.ts';
import { roomRoutes } from './routes/rooms.ts';
import { adminRoutes } from './routes/admin.ts';
import { plusRoutes } from './routes/plus.ts';

/**
 * Security hooks, error handling and every API route. Shared by the Node server (Fastify, app.ts) and the Cloudflare
 * Worker (the Fastify-compatible router in src/worker/http.ts), so both editions answer exactly the same way.
 */
export function registerHttp(app: FastifyInstance, ctx: AppContext) {
  // ------------------------------------------------------------ security
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    if (!ctx.limits.api.take(req.ip)) throw new AppError('RATE_LIMITED');
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      // CSRF: cookies are SameSite=Lax and every mutating call must carry a
      // custom header (cannot be sent cross-site without a CORS preflight) and
      // a same-origin Origin header when the browser provides one.
      // (MyFatoorah's server-to-server webhook cannot send our header; it is verified by re-checking with MyFatoorah instead)
      if (req.url !== '/api/plus/webhook' && req.headers['x-khabsa'] !== '1') throw new AppError('FORBIDDEN', 'طلب غير موثوق.');
      const origin = req.headers.origin;
      if (origin && ctx.config.env === 'production' && !ctx.config.allowedOrigins.includes(origin)) throw new AppError('FORBIDDEN', 'مصدر غير موثوق.');
    }
    try {
      req.user = await ctx.sessions.resolve(req.cookies[SESSION_COOKIE]);
    } catch (e) {
      if (e instanceof AppError && e.code === 'SESSION_EXPIRED') req.user = null;
      else throw e;
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    if (ctx.config.secureCookies) reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (!reply.hasHeader('Content-Security-Policy')) {
      const lk = ctx.config.livekit ? ` ${ctx.config.livekit.url} ${ctx.config.livekit.url.replace(/^ws/, 'http')}` : '';
      reply.header(
        'Content-Security-Policy',
        `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:${lk}; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`,
      );
    }
    if (req.url.startsWith('/api/') && !reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store');
    return payload;
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) return reply.status(err.status).send({ ok: false, code: err.code, message: err.message });
    const e = err as { statusCode?: number; code?: string; message: string };
    if (e.statusCode === 413 || e.code === 'FST_REQ_FILE_TOO_LARGE') return reply.status(413).send({ ok: false, code: 'VALIDATION', message: 'الملف أو الطلب كبير كثير.' });
    if (e.statusCode && e.statusCode < 500) return reply.status(e.statusCode).send({ ok: false, code: 'VALIDATION', message: ERROR_MESSAGES_AR.VALIDATION });
    req.log.error(err);
    console.error('[http] error', e.message);
    return reply.status(500).send({ ok: false, code: 'SERVER_ERROR', message: ERROR_MESSAGES_AR.SERVER_ERROR });
  });

  authRoutes(app, ctx);
  socialRoutes(app, ctx);
  roomRoutes(app, ctx);
  adminRoutes(app, ctx);
  plusRoutes(app, ctx);

  // ------------------------------------------------------------- static
  // public media (avatars) are stored in the database; file names are random uuids so they can be cached forever
  app.get('/media/avatars/:file', async (req, reply) => {
    const file = String((req.params as { file: string }).file);
    if (!/^[a-f0-9-]{36}\.(webp|jpg)$/.test(file)) throw new AppError('NOT_FOUND');
    const data = await ctx.storage.get(`public/avatars/${file}`);
    if (!data) throw new AppError('NOT_FOUND');
    return reply.header('Content-Type', mimeForKey(file)).header('Cache-Control', 'public, max-age=31536000, immutable').header('X-Content-Type-Options', 'nosniff').send(data);
  });
}
