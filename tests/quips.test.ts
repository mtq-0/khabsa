import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { CHARACTER_QUIPS, DEFAULT_QUIPS, MOOD_ANIMATION, QUIP_MOODS, findQuip, quipsFor } from '../src/shared/quips.ts';
import { Player, startServer, waitFor, type TestServer } from './helpers/server.ts';

const words = (t: string) => t.trim().split(/\s+/).length;

describe('quip bank', () => {
  const all = [...DEFAULT_QUIPS, ...Object.values(CHARACTER_QUIPS).flat()];
  it('has short Arabic lines, unique ids and 10+ defaults per mood', () => {
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    for (const x of all) {
      expect(x.text).toMatch(/[\u0600-\u06FF]/);
      expect(words(x.text)).toBeGreaterThanOrEqual(2);
      expect(words(x.text)).toBeLessThanOrEqual(6);
    }
    for (const m of QUIP_MOODS) expect(DEFAULT_QUIPS.filter((x) => x.mood === m).length).toBeGreaterThanOrEqual(10);
  });
  it('every character has usable lines in every mood, and every mood has an animation', () => {
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++) for (const m of QUIP_MOODS) expect(quipsFor(i).some((x) => x.mood === m)).toBe(true);
    for (const m of QUIP_MOODS) expect(['idle', 'taunt', 'shock', 'victory']).toContain(MOOD_ANIMATION[m]);
    expect(new Set(Object.values(MOOD_ANIMATION))).toEqual(new Set(['idle', 'taunt', 'shock', 'victory']));
  });
  it('a character can only send the defaults and its own lines', () => {
    expect(findQuip('q-flex-1', 3)).not.toBeNull();
    expect(findQuip('c14-flex-1', 14)).not.toBeNull();
    expect(findQuip('c14-flex-1', 3)).toBeNull();
    expect(findQuip('nope', 3)).toBeNull();
    expect(findQuip({ x: 1 }, 3)).toBeNull();
  });
});

describe('quip chat over the real socket server', () => {
  let srv: TestServer;
  beforeAll(async () => {
    srv = await startServer();
  });
  afterAll(async () => {
    await srv?.close();
  });
  it('broadcasts a character_quip card, enforces the cooldown, refuses free text and unknown ids', async () => {
    const a = new Player(srv.url);
    await a.guest('أبو سند');
    await a.connect();
    const b = new Player(srv.url);
    await b.guest('سلمى');
    await b.connect();
    const { data } = await a.http('POST', '/api/rooms', {});
    const code = data.code as string;
    await a.join(code);
    await b.join(code);
    const got: Record<string, any>[] = [];
    b.socket!.on('room:chat', (m) => void got.push(m as unknown as Record<string, any>));
    const r = await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'q-flex-1' });
    expect(r.ok).toBe(true);
    await waitFor(() => got.some((m) => m.kind === 'character_quip'), 2000);
    const m = got.find((x) => x.kind === 'character_quip')!;
    expect(m).toMatchObject({ kind: 'character_quip', name: 'أبو سند', mood: 'flex', quipId: 'q-flex-1', text: 'أنا الأسطورة!' });
    expect(typeof m.characterId).toBe('number');
    expect(typeof m.userId).toBe('string');
    // cooldown
    const again = await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'q-taunt-1' });
    expect(again.ok).toBe(false);
    expect(again.code).toBe('RATE_LIMITED');
    // other player is not blocked by a's cooldown; unknown lines and other characters' lines are refused
    expect((await b.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'bogus' })).code).toBe('VALIDATION');
    expect((await b.emit('room:chat', { code, text: '<script>', clientId: randomUUID(), quipId: '<script>' })).ok).toBe(false);
    // a retry with the same client id is not delivered twice
    const id = randomUUID();
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'q-drama-1' });
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'q-drama-1' });
    expect(got.filter((x) => x.id === id)).toHaveLength(1);
    // normal text still works
    expect((await a.emit('room:chat', { code, text: 'مرحبا', clientId: randomUUID() })).ok).toBe(true);
    a.disconnect();
    b.disconnect();
  });
});
