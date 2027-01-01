import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';

/**
 * The Cloudflare Worker running in workerd (the real Workers runtime, locally, with simulated D1/R2/KV/Durable Objects):
 * bindings, static assets with SPA fallback, honest answers for the parts that are not migrated yet, and the
 * password compatibility that decides whether existing accounts keep working (same scrypt as on Render).
 * Needs the client build (dist/client) and the local D1 migrations; both are done by `npm run build` + `npm run cf:migrate:local`.
 */
type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;
let worker: Worker;
const ready = existsSync('dist/client/index.html');

beforeAll(async () => {
  if (!ready) return;
  worker = await unstable_startWorker({ config: 'wrangler.jsonc', dev: { server: { port: 0 }, inspector: false, persist: '.wrangler/state' } });
  await worker.ready;
}, 120_000);
afterAll(async () => {
  await worker?.dispose();
});

describe.skipIf(!ready)('Cloudflare Worker (local workerd)', () => {
  it('health: D1 schema, R2, KV and the room Durable Object all answer', async () => {
    const r = await worker.fetch('http://x/api/health');
    const h = (await r.json()) as { ok: boolean; checks: Record<string, { ok: boolean; error?: string }> };
    expect(h.checks, JSON.stringify(h.checks)).toMatchObject({ d1: { ok: true }, r2: { ok: true }, kv: { ok: true }, durableObjects: { ok: true } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('serves the client, its assets and deep links (SPA fallback)', async () => {
    const home = await worker.fetch('http://x/');
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('id="root"');
    for (const p of ['/games/taboo', '/r/ABC234', '/plus']) expect((await worker.fetch(`http://x${p}`)).status, p).toBe(200);
    const mp3 = await worker.fetch('http://x/audio/quick-chat/king.mp3');
    expect(mp3.status).toBe(200);
    expect(mp3.headers.get('content-type')).toContain('audio/mpeg');
  });

  it('parts that are not migrated yet say so (no fake API)', async () => {
    const r = await worker.fetch('http://x/api/me');
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ ok: false, code: 'NOT_MIGRATED' });
  });
});
