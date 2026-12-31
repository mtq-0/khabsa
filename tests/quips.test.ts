import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { EXPRESSIONS, EXPRESSION_MS, QUICK_CHAT, QUIP_COOLDOWN_MS, findQuip } from '../src/shared/quips.ts';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { characterLayerHtml, characterLayers } from '../src/shared/characters.ts';
import { mouthFor } from '../src/client/voice/useVoiceLevel.ts';
import { Player, startServer, waitFor, type TestServer } from './helpers/server.ts';

describe('quick chat bank: exactly the ten Jordanian phrases', () => {
  it('has the ten phrases, each with its expression', () => {
    expect(QUICK_CHAT.map((q) => [q.text, q.expression])).toEqual([
      ['مش أنا!', 'excuse'],
      ['شو الخبصة هاي؟', 'drama'],
      ['يا زلمة', 'drama'],
      ['أحلى غش', 'taunt'],
      ['فضيحة!', 'drama'],
      ['عادي عادي', 'excuse'],
      ['كفو والله', 'flex'],
      ['لا تصدّقوا', 'excuse'],
      ['تعيش وتوكل غيرها', 'taunt'],
      ['أنا الملك', 'flex'],
    ]);
    expect(new Set(QUICK_CHAT.map((q) => q.id)).size).toBe(10);
    expect(QUIP_COOLDOWN_MS).toBeGreaterThanOrEqual(3000);
    expect(QUIP_COOLDOWN_MS).toBeLessThanOrEqual(4000);
    expect(EXPRESSION_MS).toBe(3500);
    expect(EXPRESSIONS).toEqual(['idle', 'taunt', 'excuse', 'drama', 'flex']);
  });
  it('only ids of the bank are found', () => {
    expect(findQuip('qc-7')?.text).toBe('كفو والله');
    expect(findQuip('qc-11')).toBeNull();
    expect(findQuip('q-flex-1')).toBeNull();
    expect(findQuip({ x: 1 })).toBeNull();
    expect(findQuip('x'.repeat(100))).toBeNull();
  });
});

describe('layered characters', () => {
  it('every character except the camel and the cat is split into body, eyes, brows, mouth and headwear', () => {
    let whole = 0;
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++) {
      const l = characterLayers(i);
      const html = characterLayerHtml(i);
      if (!l) {
        whole++;
        expect(html).toContain('ra-whole');
        continue;
      }
      for (const k of ['pre', 'eyes', 'brows', 'mouth', 'post'] as const) expect(html).toContain(`class="ra-${k}"`);
      expect(l.eyes.length).toBeGreaterThan(10);
      expect(l.mouth.length).toBeGreaterThan(10);
      expect(html).not.toMatch(/<script|onload=|onerror=/i);
    }
    expect(whole).toBe(2);
  });
  it('the mouth opens in three steps', () => {
    expect(mouthFor(0)).toBe('closed');
    expect(mouthFor(0.2)).toBe('half');
    expect(mouthFor(0.8)).toBe('open');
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
  it('broadcasts a character_quip card, enforces the cooldown, refuses free text and unknown ids; the payload has player, character, quip, text and expression', async () => {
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
    const r = await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'qc-10' });
    expect(r.ok).toBe(true);
    await waitFor(() => got.some((m) => m.kind === 'character_quip'), 2000);
    const m = got.find((x) => x.kind === 'character_quip')!;
    expect(m).toMatchObject({ kind: 'character_quip', name: 'أبو سند', expression: 'flex', quipId: 'qc-10', text: 'أنا الملك' });
    expect(typeof m.characterId).toBe('number');
    expect(typeof m.userId).toBe('string');
    // cooldown
    const again = await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'qc-4' });
    expect(again.ok).toBe(false);
    expect(again.code).toBe('RATE_LIMITED');
    // other player is not blocked by a's cooldown; unknown lines and other characters' lines are refused
    expect((await b.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'bogus' })).code).toBe('VALIDATION');
    expect((await b.emit('room:chat', { code, text: '<script>', clientId: randomUUID(), quipId: '<script>' })).ok).toBe(false);
    // a retry with the same client id is not delivered twice
    const id = randomUUID();
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'qc-2' });
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'qc-2' });
    expect(got.filter((x) => x.id === id)).toHaveLength(1);
    // normal text still works
    expect((await a.emit('room:chat', { code, text: 'مرحبا', clientId: randomUUID() })).ok).toBe(true);
    a.disconnect();
    b.disconnect();
  });
});
