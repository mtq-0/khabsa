import { describe, expect, it } from 'vitest';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { QUICK_CHAT, REACTIONS } from '../src/shared/quips.ts';
import { CHARACTER_VOICES, voiceOf } from '../src/client/characters/voices.ts';
import { planVocal } from '../src/client/fx/vocal.ts';
import { quipVocal } from '../src/client/fx/quickChatAudio.ts';

const idx = (name: string) => AVATAR_CHARACTERS.indexOf(name as never);
const print = (i: number, r: (typeof REACTIONS)[number]) => {
  const v = voiceOf(i);
  const p = planVocal(v, r, i);
  // what a listener hears: the voice (pitch, throat, rasp, breath, tremble) and what it does (sounds, timing, contour, extras)
  return JSON.stringify([v.pitch, v.tract, v.rasp, v.breath, v.shake, p.syllables.map((s) => [s.sound, s.glide, +s.t.toFixed(3), +s.d.toFixed(3), +s.p0.toFixed(2), +s.p1.toFixed(2), s.trill]), p.extras.map((e) => e.kind)]);
};

describe('every character has its own voice', () => {
  it('one voice per selectable character, and no two are set up alike', () => {
    expect(CHARACTER_VOICES).toHaveLength(AVATAR_CHARACTERS.length);
    const keys = CHARACTER_VOICES.map((v) => JSON.stringify([v.pitch, v.tract, v.breath, v.rasp, v.shake, v.tempo, v.range, v.laugh, v.quirk]));
    expect(new Set(keys).size).toBe(CHARACTER_VOICES.length);
    // no two characters share the same basic voice (pitch and throat size together)
    const basic = CHARACTER_VOICES.map((v) => `${v.pitch}/${v.tract}`);
    expect(new Set(basic).size).toBe(CHARACTER_VOICES.length);
  });

  it('the same reaction sounds different for every character (all 12 reactions, all 32 characters)', () => {
    for (const r of REACTIONS) {
      const prints = AVATAR_CHARACTERS.map((_, i) => print(i, r));
      expect(new Set(prints).size, r).toBe(AVATAR_CHARACTERS.length);
    }
  });

  it('a character sounds different for each of its reactions', () => {
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++) {
      const plans = REACTIONS.map((r) => JSON.stringify(planVocal(voiceOf(i), r, i).syllables.map((s) => [s.sound, s.p0, s.p1, s.d]).concat(planVocal(voiceOf(i), r, i).extras.map((e) => [e.kind]) as never)));
      expect(new Set(plans).size, AVATAR_CHARACTERS[i]).toBe(REACTIONS.length);
    }
  });

  it('short, and light enough for phones (a handful of sounds per reaction)', () => {
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++)
      for (const r of REACTIONS) {
        const p = planVocal(voiceOf(i), r, i);
        expect(p.length, `${i} ${r}`).toBeGreaterThan(0.15);
        expect(p.length, `${i} ${r}`).toBeLessThan(2.4);
        expect(p.syllables.length + p.extras.length, `${i} ${r}`).toBeLessThanOrEqual(14);
        for (const s of p.syllables) expect(s.p0 * voiceOf(i).pitch).toBeGreaterThan(40);
      }
  });

  it('the voices fit the characters: the camel is the deepest, the cat the highest, the women and the kid above the men', () => {
    const pitch = (n: string) => voiceOf(idx(n)).pitch;
    const all = CHARACTER_VOICES.map((v) => v.pitch);
    expect(pitch('الجمل أبو سنام')).toBe(Math.min(...all));
    expect(pitch('بسبس قطّة الحارة')).toBe(Math.max(...all));
    for (const w of ['أم العبد', 'البنت المهضومة', 'تيتا', 'أم العروس', 'الدكتورة', 'خالتو الحشرية', 'الفنّانة']) for (const m of ['أبو العبد', 'البدوي', 'الحكم', 'العريس']) expect(pitch(w), `${w} > ${m}`).toBeGreaterThan(pitch(m));
    expect(pitch('الولد الشقي')).toBeGreaterThan(pitch('البنت المهضومة'));
    // the old ones tremble, the cat meows, the camel gurgles, the wedding women ululate
    for (const o of ['الحجّي أبو صالح', 'تيتا', 'سيدو']) expect(voiceOf(idx(o)).shake).toBeGreaterThan(0.3);
    expect(planVocal(voiceOf(idx('بسبس قطّة الحارة')), 'laugh', idx('بسبس قطّة الحارة')).syllables.every((s) => s.glide?.length)).toBe(true);
    expect(planVocal(voiceOf(idx('الجمل أبو سنام')), 'laugh', 30).syllables.every((s) => (s.rasp ?? 0) >= 0.3)).toBe(true);
    expect(planVocal(voiceOf(idx('أم العروس')), 'celebrate', idx('أم العروس')).syllables.some((s) => s.trill)).toBe(true);
  });

  it('a quick-chat line uses the reaction of that line, in the voice of the given character', () => {
    for (const q of QUICK_CHAT) {
      expect(quipVocal(q.id, 14).reaction).toBe(q.reaction);
      expect(JSON.stringify(quipVocal(q.id, 14))).toBe(JSON.stringify(planVocal(voiceOf(14), q.reaction, 14)));
      expect(JSON.stringify(quipVocal(q.id, 14))).not.toBe(JSON.stringify(quipVocal(q.id, 8)));
    }
  });

  it('nothing in a plan is a word: only vowels, hums, breath and noises', () => {
    for (let i = 0; i < AVATAR_CHARACTERS.length; i++)
      for (const r of REACTIONS) for (const s of planVocal(voiceOf(i), r, i).syllables) expect(['a', 'e', 'i', 'o', 'u', 'm', 'kh', 'h']).toContain(s.sound);
  });
});
