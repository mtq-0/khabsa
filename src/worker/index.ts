/**
 * KHABSA Worker (Cloudflare). Stage 2: infrastructure and staging.
 *   /api/health   checks every binding (D1, R2, KV, Durable Objects) and reports the deploy
 *   /api/*        not migrated yet: answered honestly with 503 NOT_MIGRATED (the API moves here in stage 3, rooms in stage 4)
 *   everything else: the built client from Workers Static Assets (SPA fallback in wrangler.jsonc)
 * Render keeps serving production until the cut-over (stage 12).
 */
import type { Env } from './env.ts';
export { RoomDO } from './roomDO.ts';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: SECURITY_HEADERS });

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
        const r = await env.DB.prepare(`select count(*) as n from sqlite_master where type = 'table' and name in ('users', 'content_items', 'plus_subscriptions')`).first<{ n: number }>();
        if (r?.n !== 3) throw new Error('schema missing: run the D1 migrations');
      }),
      check('r2', env.MEDIA ? async () => void (await env.MEDIA!.head('health/does-not-exist')) : null, 'R2 is not bound (enable R2 on the Cloudflare account)'),
      check('kv', async () => {
        await env.CACHE.get('health');
      }),
      check('durableObjects', async () => {
        const stub = env.ROOMS.get(env.ROOMS.idFromName('health'));
        const r = await stub.fetch('https://room/health');
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
      }),
    ]),
  );
  // a binding that is not configured yet is reported (skipped), not counted as healthy
  const ok = Object.values(checks).every((c) => c.ok || !!c.skipped);
  return { ok, env: env.KHABSA_ENV, version: env.KHABSA_VERSION ?? 'dev', checks };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') {
      const h = await health(env);
      return json(h, h.ok ? 200 : 503);
    }
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) {
      return json({ ok: false, code: 'NOT_MIGRATED', message: 'هالجزء لسا ما انتقل لـ Cloudflare (مرحلة ٣ و٤). السيرفر الحالي على Render.' }, 503);
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
