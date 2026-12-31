import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EXPRESSION_MS, QUICK_CHAT, QUIP_COOLDOWN_MS, QUIP_IDS, asExpression, checkQuipRequest, findQuip, isQuipId } from '../src/shared/quips.ts';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { characterLayerHtml, characterLayers, characterParts } from '../src/shared/characters.ts';
import { QUICK_QUIPS, QUIP_VISUALS } from '../src/client/characters/quickQuips.ts';
import { effectiveLevel, levelFromRms, mouthFor, rmsOf, smoothLevel } from '../src/client/voice/voiceLevel.ts';
import { Player, startServer, waitFor, type TestServer } from './helpers/server.ts';

const css = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');
const EXPECTED: [string, string, string, string][] = [
  ['not_me', 'مش أنا!', 'quipNotMe', 'sweat'],
  ['what_chaos', 'شو الخبصة هاي؟', 'quipWhatChaos', 'question'],
  ['ya_zalameh', 'يا زلمة', 'quipYaZalameh', 'sigh'],
  ['nice_cheat', 'أحلى غش', 'quipNiceCheat', 'glint'],
  ['scandal', 'فضيحة!', 'quipScandal', 'burst'],
  ['chill', 'عادي عادي', 'quipChill', 'waves'],
  ['respect', 'كفو والله', 'quipRespect', 'sparkles'],
  ['dont_believe', 'لا تصدّقوا', 'quipDontBelieve', 'urgent'],
  ['gotcha', 'تعيش وتوكل غيرها', 'quipGotcha', 'laugh'],
  ['king', 'أنا الملك', 'quipKing', 'crown'],
];

describe('the ten quick-chat phrases', () => {
  it('are exactly these ten, in order, each with its own id and its own expression', () => {
    expect(QUICK_CHAT.map((q) => [q.id, q.text])).toEqual(EXPECTED.map(([id, text]) => [id, text]));
    expect(QUIP_IDS).toHaveLength(10);
    expect(new Set(QUICK_CHAT.map((q) => q.expression)).size).toBe(10);
    for (const q of QUICK_CHAT) expect(q.expression).toBe(q.id);
    expect(QUIP_COOLDOWN_MS).toBeGreaterThanOrEqual(3000);
    expect(QUIP_COOLDOWN_MS).toBeLessThanOrEqual(4000);
    expect(EXPRESSION_MS).toBe(3500);
  });
  it('have ten unique looks: different faces, FX and animation ids, and every animation keyframe exists in the CSS', () => {
    expect(QUIP_VISUALS).toHaveLength(10);
    for (const [id, , animation, fx] of EXPECTED) {
      const v = QUICK_QUIPS[id as keyof typeof QUICK_QUIPS];
      expect(v.id).toBe(id);
      expect(v.animation).toBe(animation);
      expect(v.fx).toBe(fx);
      expect(css).toContain(`@keyframes ${animation} {`);
      expect(css).toContain(`.ra-x-${id} { animation: ${animation} `);
      expect(css).toContain(`@keyframes fx${fx[0].toUpperCase()}${fx.slice(1)} {`.replace('fxSweat', 'fxSweat'));
      // every face part is real SVG
      for (const part of [v.eyes, v.brows, v.mouth, v.fxMarkup]) expect(part).toMatch(/<(path|ellipse|circle|g|text|rect)/);
      expect(v.fxMarkup).toContain(`fx-${fx === 'crown' ? 'crown' : fx}`);
    }
    for (const key of ['animation', 'fx', 'eyes', 'brows', 'mouth', 'fxMarkup'] as const) expect(new Set(QUIP_VISUALS.map((v) => v[key])).size, key).toBe(10);
    expect(new Set(QUIP_VISUALS.map((v) => v.card.bg)).size).toBeGreaterThanOrEqual(9);
    // visually identifiable with the animation paused: the face is in the markup, not in the keyframes
    const faces = QUIP_VISUALS.map((v) => v.eyes + v.brows + v.mouth + v.cheeks);
    expect(new Set(faces).size).toBe(10);
  });
  it('the reduced-motion rules keep the faces and drop the movement', () => {
    const block = css.slice(css.indexOf('/* reduced motion: the faces stay'));
    expect(block).toContain('prefers-reduced-motion: reduce');
    expect(block).toContain("[class*='ra-x-'] { animation: quipSoft");
    expect(block).toContain('.ra-fx .fx { animation: none');
    expect(block).toContain('.reduce-motion');
    expect(block).not.toMatch(/ra-has-face[^{]*\{[^}]*opacity: 1/); // the expression face is never hidden by the rules
  });
  it('an unknown or old expression is just idle', () => {
    expect(asExpression('king')).toBe('king');
    expect(asExpression('flex')).toBe('idle');
    expect(asExpression(undefined)).toBe('idle');
    expect(isQuipId('flex')).toBe(false);
  });
});

describe('quick-chat request validation (shared by the socket server and the P2P host)', () => {
  it('accepts the configured phrase with or without its text and expression', () => {
    expect(checkQuipRequest({ quipId: 'king' })).toMatchObject({ ok: true });
    expect(checkQuipRequest({ quipId: 'king', text: 'أنا الملك', expression: 'king' })).toMatchObject({ ok: true });
    expect(checkQuipRequest({ quipId: 'king', text: '' })).toMatchObject({ ok: true });
  });
  it('rejects unknown ids, injected text and mismatched expressions', () => {
    for (const bad of [{}, { quipId: 'nope' }, { quipId: 42 }, { quipId: '<script>' }, { quipId: 'king', text: 'أنا الفقير' }, { quipId: 'king', text: '<b>x</b>' }, { quipId: 'king', expression: 'chill' }, { quipId: 'king', expression: 'flex' }, { quipId: 'q-flex-1' }]) {
      expect(checkQuipRequest(bad as never).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(findQuip('king')?.text).toBe('أنا الملك');
    expect(findQuip({})).toBeNull();
  });
});

describe('layered characters', () => {
  it('every character except the camel and the cat is split into body, eyes, brows, mouth and headwear', () => {
    let whole = 0;
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++) {
      const l = characterLayers(i);
      const p = characterParts(i);
      const html = characterLayerHtml(i);
      expect(p.layered).toBe(!!l);
      if (!l) {
        whole++;
        expect(html).toContain('ra-whole');
        continue;
      }
      for (const k of ['pre', 'eyes', 'brows', 'mouth', 'post'] as const) expect(html).toContain(`class="ra-${k}"`);
      expect(p.skin).toMatch(/^#[0-9a-f]{6}$/i);
      expect(html).not.toMatch(/<script|onload=|onerror=/i);
    }
    expect(whole).toBe(2);
  });
});

describe('voice level (lip-sync maths)', () => {
  const buf = (amp: number) => Uint8Array.from({ length: 512 }, (_, i) => 128 + Math.round(Math.sin(i / 3) * amp));
  it('silence is 0, speech is between 0 and 1, and a loud voice caps at 1', () => {
    expect(rmsOf(new Uint8Array(512).fill(128))).toBe(0);
    expect(levelFromRms(rmsOf(buf(0)))).toBe(0);
    expect(levelFromRms(rmsOf(buf(1)))).toBe(0); // below the noise floor
    const mid = levelFromRms(rmsOf(buf(14)));
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(1);
    expect(levelFromRms(rmsOf(buf(120)))).toBe(1);
    expect(rmsOf([])).toBe(0);
  });
  it('is smoothed: it rises fast, falls slowly and snaps tiny tails to zero', () => {
    const up = smoothLevel(0, 1);
    expect(up).toBeGreaterThan(0.5);
    expect(up).toBeLessThan(1);
    const down = smoothLevel(1, 0);
    expect(down).toBeGreaterThan(0.6);
    expect(smoothLevel(0.021, 0)).toBe(0);
    let l = 1;
    for (let i = 0; i < 40; i++) l = smoothLevel(l, 0);
    expect(l).toBe(0);
  });
  it('the mouth has three states', () => {
    expect([0, 0.1, 0.2, 0.41, 0.5, 1].map(mouthFor)).toEqual(['closed', 'closed', 'half', 'half', 'open', 'open']);
  });
  it('muted microphone, no stream (disconnected, permission denied) and remote muted players give 0', () => {
    expect(effectiveLevel({ raw: 0.8, isMe: true, muted: true, hasStream: true })).toBe(0);
    expect(effectiveLevel({ raw: 0.8, isMe: true, muted: false, hasStream: false })).toBe(0);
    expect(effectiveLevel({ raw: 0.8, isMe: false, muted: false, hasStream: false })).toBe(0);
    expect(effectiveLevel({ raw: 0.8, isMe: true, muted: false, hasStream: true })).toBe(0.8);
    // our mute button does not silence somebody else's mouth (they send silence themselves)
    expect(effectiveLevel({ raw: 0.6, isMe: false, muted: true, hasStream: true })).toBe(0.6);
    expect(effectiveLevel({ raw: 7, isMe: false, muted: false, hasStream: true })).toBe(1);
  });
});

describe('quick chat over the real socket server', () => {
  let srv: TestServer;
  beforeAll(async () => {
    srv = await startServer();
  });
  afterAll(async () => {
    await srv?.close();
  });
  it('broadcasts every one of the ten as a character_quip card, enforces the cooldown per player and refuses tampering', async () => {
    const a = new Player(srv.url);
    await a.guest('أبو سند');
    await a.connect();
    const b = new Player(srv.url);
    await b.guest('سلمى');
    await b.connect();
    const stranger = new Player(srv.url);
    await stranger.guest('غريب');
    await stranger.connect();
    const { data } = await a.http('POST', '/api/rooms', {});
    const code = data.code as string;
    await a.join(code);
    await b.join(code);
    const got: Record<string, any>[] = [];
    b.socket!.on('room:chat', (m) => void got.push(m as unknown as Record<string, any>));

    // all ten, from A (its cooldown is per player, so the tests move the clock by using fresh players for each bar press)
    for (const [i, q] of QUICK_CHAT.entries()) {
      const sender = i % 2 === 0 ? a : b;
      // each player may send every other phrase, 3.5 s apart: we wait out the cooldown only where the same player sends again
      if (i >= 2) await new Promise((r) => setTimeout(r, QUIP_COOLDOWN_MS + 50));
      const r = await sender.emit('room:chat', { code, text: q.text, clientId: randomUUID(), quipId: q.id, expression: q.expression });
      expect(r.ok, `${q.id}: ${r.message}`).toBe(true);
      await waitFor(() => got.some((m) => m.quipId === q.id), 3000);
      const m = got.find((x) => x.quipId === q.id)!;
      expect(m).toMatchObject({ kind: 'character_quip', name: sender === a ? 'أبو سند' : 'سلمى', expression: q.expression, text: q.text });
      expect(typeof m.characterId).toBe('number');
      expect(m.userId).toBeTruthy();
    }
  }, 60_000);
  it('cooldown: the same player is refused, another player is not blocked; tampering and strangers are refused', async () => {
    const a = new Player(srv.url);
    await a.guest('أبو سند');
    await a.connect();
    const b = new Player(srv.url);
    await b.guest('سلمى');
    await b.connect();
    const out = new Player(srv.url);
    await out.guest('غريب');
    await out.connect();
    const { data } = await a.http('POST', '/api/rooms', {});
    const code = data.code as string;
    await a.join(code);
    await b.join(code);
    expect((await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'king' })).ok).toBe(true);
    const again = await a.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'chill' });
    expect(again.ok).toBe(false);
    expect(again.code).toBe('RATE_LIMITED');
    expect((await b.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'chill' })).ok).toBe(true); // A's cooldown does not block B
    // tampering: another text, another expression, unknown ids, old ids, markup
    for (const bad of [
      { quipId: 'scandal', text: 'نص حر' },
      { quipId: 'scandal', expression: 'king' },
      { quipId: 'bogus' },
      { quipId: 'q-flex-1' },
      { quipId: '<script>alert(1)</script>' },
    ]) {
      const r = await b.emit('room:chat', { code, text: (bad as { text?: string }).text ?? '', clientId: randomUUID(), ...bad });
      expect(r.ok, JSON.stringify(bad)).toBe(false);
      expect(r.code).toBe('VALIDATION');
    }
    // somebody who is not in the room cannot post one, and cannot pretend to be somebody else
    expect((await out.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'king' })).code).toBe('NOT_MEMBER');
    // a retry with the same client id is delivered once
    const got: Record<string, any>[] = [];
    a.socket!.on('room:chat', (m) => void got.push(m as unknown as Record<string, any>));
    await new Promise((r) => setTimeout(r, QUIP_COOLDOWN_MS + 50));
    // the sender is the authenticated player, whatever identity fields the request pretends to carry
    const spoof = await b.emit('room:chat', { code, text: '', clientId: randomUUID(), quipId: 'scandal', userId: a.user!.id, playerId: a.user!.id, name: 'أبو سند' } as never);
    expect(spoof.ok).toBe(true);
    await waitFor(() => got.some((x) => x.quipId === 'scandal'), 2000);
    expect(got.find((x) => x.quipId === 'scandal')).toMatchObject({ userId: b.user!.id, name: 'سلمى' });
    await new Promise((r) => setTimeout(r, QUIP_COOLDOWN_MS + 50));
    const id = randomUUID();
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'respect' });
    await b.emit('room:chat', { code, text: '', clientId: id, quipId: 'respect' });
    await new Promise((r) => setTimeout(r, 200));
    expect(got.filter((x) => x.id === id)).toHaveLength(1);
    // normal text still works
    expect((await a.emit('room:chat', { code, text: 'مرحبا', clientId: randomUUID() })).ok).toBe(true);
    for (const p of [a, b, out]) p.disconnect();
  }, 30_000);
});
