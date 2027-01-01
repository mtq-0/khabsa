import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';

/**
 * The Cloudflare Worker running in workerd (the real Workers runtime, locally, with simulated D1/R2/KV/Durable Objects):
 * bindings, static assets, the API on D1 (same routes as Node), a room Durable Object over WebSockets and the player's
 * own channel (invites, presence). Needs the Cloudflare client build (`npm run build:cf`) and the local D1 migrations
 * (`npm run cf:migrate:local`). The browser suite runs against the same Worker too (docs/CLOUDFLARE.md).
 */
type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;
let worker: Worker;
let base = '';
const ready = existsSync('dist/cloudflare/index.html');

beforeAll(async () => {
  if (!ready) return;
  worker = await unstable_startWorker({
    config: 'wrangler.jsonc',
    bindings: {
      SESSION_SECRET: { type: 'plain_text', value: 'worker-test-secret-worker-test-secret-0123' },
      PUBLIC_URL: { type: 'plain_text', value: 'http://localhost' },
      IP_RATE_LIMIT_SCALE: { type: 'plain_text', value: '100' },
    },
    dev: { server: { port: 0 }, inspector: false, persist: '.wrangler/state' },
  });
  await worker.ready;
  base = (await worker.url).toString().replace(/\/$/, '');
}, 120_000);
afterAll(async () => {
  await worker?.dispose();
});

const uniq = () => Math.random().toString(36).slice(2, 8);
async function register(name: string) {
  const u = uniq();
  const r = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-khabsa': '1' },
    body: JSON.stringify({ email: `${u}@khabsa.test`, password: 'very-secret-1', username: `w_${u}`, displayName: name }),
  });
  expect(r.status, await r.clone().text()).toBe(200);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  const { user } = (await r.json()) as { user: { id: string; username: string } };
  return { cookie, user };
}
const api = (cookie: string, path: string, body?: unknown) =>
  fetch(`${base}${path}`, body === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'content-type': 'application/json', 'x-khabsa': '1' }, body: JSON.stringify(body) });

/** a realtime channel like the browser's (src/client/cf/transport.ts) */
async function channel(cookie: string, path: string) {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}${path}`, { headers: { cookie } } as never);
  const events: { ev: string; p: unknown }[] = [];
  const waiting = new Map<number, (r: unknown) => void>();
  let seq = 0;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data)) as { t: string; id?: number; ev?: string; p?: unknown; r?: unknown };
    if (m.t === 'res') waiting.get(m.id!)?.(m.r);
    if (m.t === 'evt') events.push({ ev: m.ev!, p: m.p });
  });
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', () => reject(new Error(`could not open ${path}`)));
  });
  return {
    ws,
    events,
    req: <T = unknown>(ev: string, p?: unknown) =>
      new Promise<{ ok: boolean; data: T; code?: string }>((resolve) => {
        const id = ++seq;
        waiting.set(id, resolve as (r: unknown) => void);
        ws.send(JSON.stringify({ t: 'req', id, ev, p }));
      }),
    until: async (pred: (e: { ev: string; p: unknown }) => boolean, ms = 5000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const hit = events.find(pred);
        if (hit) return hit;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error('event did not arrive');
    },
  };
}

describe.skipIf(!ready)('Cloudflare Worker (local workerd)', () => {
  it('health: D1 schema, R2, KV, the Durable Objects and the secrets all answer', async () => {
    const r = await fetch(`${base}/api/health`);
    const h = (await r.json()) as { ok: boolean; checks: Record<string, { ok: boolean; error?: string }> };
    expect(h.checks, JSON.stringify(h.checks)).toMatchObject({ d1: { ok: true }, r2: { ok: true }, kv: { ok: true }, durableObjects: { ok: true }, secrets: { ok: true } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('serves the client, its assets and deep links (SPA fallback)', async () => {
    const home = await fetch(`${base}/`);
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('id="root"');
    for (const p of ['/discover', '/r/ABC234', '/plus']) expect((await fetch(`${base}${p}`)).status, p).toBe(200);
    const mp3 = await fetch(`${base}/audio/quick-chat/king.mp3`);
    expect(mp3.status).toBe(200);
    expect(mp3.headers.get('content-type')).toContain('audio/mpeg');
  });

  it('the API runs on D1 with the same security rules as Node (CSRF header, session cookie, JSON errors)', async () => {
    const { cookie, user } = await register('أبو سند');
    expect((await (await api(cookie, '/api/auth/me')).json()) as object).toMatchObject({ user: { id: user.id } });
    // a mutating call without the custom header is refused
    const csrf = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
    expect(csrf.status).toBe(403);
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
    const bad = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { cookie, 'content-type': 'application/json', 'x-khabsa': '1' }, body: '{oops' });
    expect(bad.status).toBe(400);
    expect((await api('', '/api/friends')).status).toBe(401);
  });

  it('a room lives in its Durable Object: join over WebSockets, personal state, chat to everybody, kick', async () => {
    const host = await register('المضيف');
    const pal = await register('الصاحب');
    const { code } = (await (await api(host.cookie, '/api/rooms', { gameId: 'outsider-word', name: 'سهرة' })).json()) as { code: string };
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const h = await channel(host.cookie, `/api/rooms/${code}/ws`);
    const joined = await h.req<{ code: string; hostId: string; members: unknown[] }>('room:join', { code });
    expect(joined.ok).toBe(true);
    expect(joined.data).toMatchObject({ code, hostId: host.user.id });
    const p = await channel(pal.cookie, `/api/rooms/${code}/ws`);
    expect((await p.req('room:join', { code })).ok).toBe(true);
    // the host sees the new player in the next state
    await h.until((e) => e.ev === 'room:state' && (e.p as { members: unknown[] }).members.length === 2);
    // the HTTP API asks the room itself
    expect((await (await api(pal.cookie, `/api/rooms/${code}`)).json()) as object).toMatchObject({ code, players: 2, member: true, name: 'سهرة' });
    // chat reaches both
    expect((await p.req('room:chat', { code, text: 'مرحبا شباب', clientId: 'c1' })).ok).toBe(true);
    await h.until((e) => e.ev === 'room:chat' && (e.p as { text: string }).text === 'مرحبا شباب');
    // another room's code is not reachable through this room's channel
    expect((await p.req('room:sync', { code: 'ZZZZZZ' })).code).toBe('ROOM_NOT_FOUND');
    // kick: the player is told, and cannot come back
    const kick = await h.req('room:action', { code, actionId: 'kick-0001', type: 'kick', payload: { userId: pal.user.id } });
    expect(kick.ok, JSON.stringify(kick)).toBe(true);
    await p.until((e) => e.ev === 'room:kicked');
    expect((await p.req('room:join', { code })).code).toBe('KICKED');
    h.ws.close();
    p.ws.close();
  });

  it("the player's own channel: presence for friends and room invitations pushed live", async () => {
    const a = await register('سلمى');
    const b = await register('زيد');
    // friends
    expect((await api(a.cookie, '/api/friends/request', { username: b.user.username })).status).toBe(200);
    expect((await api(b.cookie, '/api/friends/respond', { userId: a.user.id, accept: true })).status).toBe(200);
    const bOwn = await channel(b.cookie, '/api/ws');
    expect((await bOwn.req<{ now: number }>('presence:ping')).data.now).toBeGreaterThan(0);
    // b is online for a
    await expect
      .poll(async () => ((await (await api(a.cookie, '/api/friends')).json()) as { friends: { id: string; online: boolean }[] }).friends.find((f) => f.id === b.user.id)?.online, { timeout: 5000 })
      .toBe(true);
    // a invites b into a room: b's open tab gets it right away
    const { code } = (await (await api(a.cookie, '/api/rooms', {})).json()) as { code: string };
    const aRoom = await channel(a.cookie, `/api/rooms/${code}/ws`);
    expect((await aRoom.req('room:join', { code })).ok).toBe(true);
    const inv = await api(a.cookie, '/api/invites', { code, userId: b.user.id });
    expect(inv.status, await inv.clone().text()).toBe(200);
    const pushed = await bOwn.until((e) => e.ev === 'invite:new');
    expect(pushed.p).toMatchObject({ roomCode: code, from: { id: a.user.id } });
    // closing the tab takes b offline
    bOwn.ws.close();
    await expect
      .poll(async () => ((await (await api(a.cookie, '/api/friends')).json()) as { friends: { id: string; online: boolean }[] }).friends.find((f) => f.id === b.user.id)?.online, { timeout: 5000 })
      .toBe(false);
    aRoom.ws.close();
  });

  it('realtime connections need a session and a known origin', async () => {
    await expect(channel('', '/api/ws')).rejects.toThrow();
    const { cookie } = await register('غريب');
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/api/ws`, { headers: { cookie, origin: 'https://evil.example' } } as never);
    await expect(new Promise((resolve, reject) => ((ws.onopen = resolve), (ws.onerror = reject)))).rejects.toBeTruthy();
  });
});
