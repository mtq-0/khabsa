import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse, rateLimit, requireAdmin, requireRegistered, type AppContext } from '../context.ts';

/**
 * KHABSA PLUS routes.
 *   GET  /api/plus              the player's subscription, plans and payment history
 *   POST /api/plus/checkout     { plan } -> { url } (MyFatoorah payment page), registered accounts only
 *   GET  /api/plus/callback     MyFatoorah sends the browser back here (?paymentId=…); verified server-to-server, then -> /plus?status=…
 *   POST /api/plus/cancel       stop renewals (PLUS stays until the end of the paid period)
 *   POST /api/plus/webhook      MyFatoorah webhook (V2); only triggers a server-to-server re-check, the payload is not trusted
 *   GET  /api/admin/plus        admin diagnostics (key works, payment methods, Recurring known?)
 *   POST /api/admin/plus/check-recurring   ask MyFatoorah whether Recurring is enabled (one unpaid test invoice)
 */
export function plusRoutes(app: FastifyInstance, ctx: AppContext) {
  const plus = ctx.plus;
  app.get('/api/plus', async (req) => plus.state(req.user?.id ?? null));

  app.post('/api/plus/checkout', async (req) => {
    const u = requireRegistered(req);
    rateLimit(ctx, 'auth', `plus:${u.id}`);
    const body = parse(z.object({ plan: z.enum(['weekly', 'monthly']) }), req.body);
    return plus.checkout({ id: u.id, name: u.display_name, email: u.email }, body.plan);
  });

  app.get('/api/plus/callback', async (req, reply) => {
    rateLimit(ctx, 'auth', `plus-cb:${req.ip}`);
    const q = req.query as { paymentId?: string; PaymentId?: string };
    const id = String(q.paymentId ?? q.PaymentId ?? '');
    const result = /^[0-9A-Za-z-]{1,64}$/.test(id) ? await plus.confirmByPaymentId(id) : 'unknown';
    return reply.redirect(`/plus?status=${result}`, 303);
  });

  app.post('/api/plus/cancel', async (req) => {
    const u = requireRegistered(req);
    rateLimit(ctx, 'auth', `plus:${u.id}`);
    await plus.cancel(u.id);
    return plus.state(u.id);
  });

  app.post('/api/plus/webhook', async (req) => {
    rateLimit(ctx, 'auth', `plus-wh:${req.ip}`);
    await plus.webhook(req.body).catch((e: unknown) => console.error('[plus] webhook', e instanceof Error ? e.message : e));
    return { ok: true };
  });

  app.get('/api/admin/plus', async (req) => {
    requireAdmin(req);
    return plus.diagnose();
  });
  app.post('/api/admin/plus/check-recurring', async (req) => {
    requireAdmin(req);
    return { recurring: await plus.checkRecurring() };
  });
}
