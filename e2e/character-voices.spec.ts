import { expect, test } from '@playwright/test';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { REACTIONS } from '../src/shared/quips.ts';

/**
 * Every character's vocalizations rendered by the real browser audio engine (OfflineAudioContext on /characters-check):
 * all 32 characters x 12 reactions make real, clean, even-level sound, and the voices are really different (pitch).
 */
type M = { c: number; r: string; peak: number; rms: number; brightness: number; pitch: number; length: number };

test('all 32 voices x 12 reactions: audible, not clipping, the same loudness, short, and different from each other', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/characters-check');
  await page.waitForFunction(() => !!(window as unknown as { __measureVocal?: unknown }).__measureVocal);
  const res: M[] = await page.evaluate(async (R) => {
    const f = (window as unknown as { __measureVocal: (c: number, r: string) => Promise<Omit<M, 'c' | 'r'>> }).__measureVocal;
    const out: M[] = [];
    for (let c = 0; c < 32; c++) for (const r of R) out.push({ c, r, ...(await f(c, r)) });
    return out;
  }, [...REACTIONS]);
  expect(res).toHaveLength(AVATAR_CHARACTERS.length * REACTIONS.length);
  for (const x of res) {
    expect(x.rms, `${x.c} ${x.r} audible`).toBeGreaterThan(0.015);
    expect(x.peak, `${x.c} ${x.r} no clipping`).toBeLessThan(0.9);
    expect(x.length, `${x.c} ${x.r} short`).toBeLessThan(2.4);
  }
  // every voice at the same level (within 20 %)
  for (let c = 0; c < 32; c++) {
    const mine = res.filter((x) => x.c === c);
    const mean = mine.reduce((a, x) => a + x.rms, 0) / mine.length;
    expect(mean, `${AVATAR_CHARACTERS[c]} level`).toBeGreaterThan(0.06);
    expect(mean, `${AVATAR_CHARACTERS[c]} level`).toBeLessThan(0.09);
  }
  // you can hear who it is: the greeting's pitch follows the voice (camel < men < women < kid < cat)
  const greet = (n: string) => res.find((x) => x.r === 'greet' && x.c === AVATAR_CHARACTERS.indexOf(n as never))!.pitch;
  expect(greet('الجمل أبو سنام')).toBeLessThan(greet('أبو العبد'));
  expect(greet('أبو العبد')).toBeLessThan(greet('أم العبد'));
  expect(greet('أم العبد')).toBeLessThan(greet('الولد الشقي'));
  expect(greet('الولد الشقي')).toBeLessThan(greet('بسبس قطّة الحارة'));
  // and no two characters produce the same sound for the same reaction
  for (const r of REACTIONS) {
    const prints = res.filter((x) => x.r === r).map((x) => `${x.rms.toFixed(4)}/${Math.round(x.brightness)}/${Math.round(x.pitch)}`);
    expect(new Set(prints).size, r).toBe(32);
  }
});
