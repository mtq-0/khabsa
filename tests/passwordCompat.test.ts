import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';
import { hashPassword, verifyPassword } from '../src/server/auth/auth.ts';

/**
 * Existing accounts must keep working after the move: hashes made on Render (Node) verify in the Worker (workerd), and
 * hashes made in the Worker verify on Render (so Render stays a working fallback). Same code, same scrypt parameters.
 */
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
const call = async (body: object) => (await (await worker.fetch('http://x/', { method: 'POST', body: JSON.stringify(body) })).json()) as { stored?: string; ok?: boolean; ms: number };

beforeAll(async () => {
  worker = await unstable_startWorker({ config: 'tests/fixtures/scrypt-worker/wrangler.jsonc', dev: { server: { port: 0 }, inspector: false } });
  await worker.ready;
}, 120_000);
afterAll(async () => {
  await worker?.dispose();
});

describe('password hashes: Render (Node) <-> Cloudflare (workerd)', () => {
  it('a Render hash verifies in the Worker; a wrong password does not', async () => {
    for (const pw of ['أبو-سند-2027!', 'simple-password-1', 'كلمة سر فيها مسافات وإيموجي 🎲']) {
      const stored = await hashPassword(pw);
      expect((await call({ op: 'verify', password: pw, stored })).ok, pw).toBe(true);
      expect((await call({ op: 'verify', password: pw + 'x', stored })).ok).toBe(false);
    }
  });
  it('a Worker hash verifies on Render (fallback keeps working after a password change on Cloudflare)', async () => {
    const r = await call({ op: 'hash', password: 'changed-on-cloudflare' });
    expect(r.stored).toMatch(/^scrypt\$16384\$/);
    expect(await verifyPassword('changed-on-cloudflare', r.stored!)).toBe(true);
    // scrypt N=16384 costs tens of ms of CPU per login: above the Workers Free 10 ms limit, fine on Paid (30 s)
    expect(r.ms).toBeGreaterThan(5);
  });
});
