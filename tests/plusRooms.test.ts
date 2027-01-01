import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GAMES, type GameId } from '../src/shared/games.ts';
import { Player, startServer, waitFor, type TestServer } from './helpers/server.ts';

/**
 * The room rule over the real socket server: the HOST's PLUS unlocks a PLUS game for everybody in the room,
 * nobody else needs a subscription; without a subscribed host the game cannot be picked or started.
 * No game is PLUS yet (all existing games stay free), so one is marked PLUS for this test only.
 */
const PLUS_GAME: GameId = 'most-likely';
let srv: TestServer;

beforeAll(async () => {
  srv = await startServer();
  GAMES[PLUS_GAME].plus = true;
});
afterEach(() => {
  GAMES[PLUS_GAME].plus = true;
});
afterAll(async () => {
  GAMES[PLUS_GAME].plus = undefined;
  await srv?.close();
});

async function guests(n: number) {
  const out: Player[] = [];
  for (let i = 0; i < n; i++) {
    const p = new Player(srv.url);
    await p.guest(`ضيف${i + 1}`);
    await p.connect();
    out.push(p);
  }
  return out;
}
/** give a player PLUS the way a confirmed payment does (a paid subscription row), then reload the access cache */
async function grantPlus(userId: string) {
  const db = srv.built.ctx.db;
  await db.query(`insert into plus_subscriptions (user_id, plan, status, auto_renew, period_end) values ($1, 'monthly', 'active', true, now() + interval '30 days')`, [userId]);
  await srv.built.ctx.plus.init();
}

describe('KHABSA PLUS rooms: the host decides', () => {
  it('a subscribed host opens a PLUS game to friends without PLUS; an unsubscribed host cannot', async () => {
    const [host, a, b] = await guests(3);
    const { data } = await host.http('POST', '/api/rooms', { gameId: 'outsider-word' });
    const code = data.code as string;
    for (const p of [host, a, b]) await p.join(code);

    // no PLUS: the PLUS game is refused, nothing changes
    const refused = await host.act(code, 'select-game', { gameId: PLUS_GAME });
    expect(refused.code).toBe('PLUS_REQUIRED');
    expect(host.last.selectedGame).toBe('outsider-word');
    expect(host.last.plus).toBe(false);

    // the host subscribes: the room says PLUS for everybody, the game can be picked and started
    await grantPlus(host.user!.id);
    expect((await host.act(code, 'select-game', { gameId: PLUS_GAME })).ok).toBe(true);
    await waitFor(() => a.last.selectedGame === PLUS_GAME && b.last.selectedGame === PLUS_GAME);
    expect(a.last.plus && b.last.plus).toBe(true);
    for (const p of [a, b]) expect((await p.act(code, 'ready', { ready: true })).ok).toBe(true);
    expect((await host.act(code, 'start')).ok).toBe(true);
    await waitFor(() => [host, a, b].every((p) => p.last.status === 'playing' && p.last.game?.gameId === PLUS_GAME));
    // the friends really play: they are in the game's player list
    expect(host.last.game!.players).toEqual(expect.arrayContaining([a.user!.id, b.user!.id]));
    expect((await host.act(code, 'end-game')).ok).toBe(true);
    await waitFor(() => host.last.status === 'lobby');

    // a friend without PLUS becomes host: the PLUS game can no longer be started in this room
    expect((await host.act(code, 'transfer-host', { userId: a.user!.id })).ok).toBe(true);
    await waitFor(() => a.last.hostId === a.user!.id);
    expect(a.last.plus).toBe(false);
    expect((await host.act(code, 'ready', { ready: true })).ok).toBe(true);
    expect((await b.act(code, 'ready', { ready: true })).ok).toBe(true);
    expect((await a.act(code, 'start')).code).toBe('PLUS_REQUIRED');
    // every free game keeps working for the non-PLUS host
    expect((await a.act(code, 'select-game', { gameId: 'taboo' })).ok).toBe(true);
    for (const p of [host, a, b]) p.disconnect();
  });

  it('all existing games are free: none is PLUS', () => {
    GAMES[PLUS_GAME].plus = undefined;
    expect(Object.values(GAMES).filter((g) => g.plus)).toEqual([]);
  });

  it('the PLUS API: a guest sees plans (not sold on this test server), cannot check out; the webhook needs no CSRF header', async () => {
    const [g] = await guests(1);
    const st = await g.http('GET', '/api/plus');
    expect(st.status).toBe(200);
    expect(st.data).toMatchObject({ available: false, currency: 'JOD', active: false, subscription: null });
    expect(st.data.plans.map((p: { price: number }) => p.price)).toEqual([1.49, 4.99]);
    expect((await g.http('POST', '/api/plus/checkout', { plan: 'weekly' })).status).toBe(403);
    const wh = await fetch(srv.url + '/api/plus/webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ Data: { Invoice: { Id: '123' } } }) });
    expect(wh.status).toBe(200);
    // the callback never trusts its query: an unknown payment goes back to /plus as unknown
    const cb = await fetch(srv.url + '/api/plus/callback?paymentId=forged', { redirect: 'manual' });
    expect(cb.status).toBe(303);
    expect(cb.headers.get('location')).toBe('/plus?status=unknown');
    expect((await g.http('GET', '/api/admin/plus')).status).toBe(403);
    g.disconnect();
  });
});
