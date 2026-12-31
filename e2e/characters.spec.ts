import { expect, test, type Page } from '@playwright/test';
import { AVATAR_CHARACTERS } from '../src/shared/avatars.ts';
import { QUIP_IDS } from '../src/shared/quips.ts';

/**
 * The mandatory check of every selectable character (all of AVATAR_CHARACTERS), in a real browser:
 * mouth, voice reaching the mouth, idle, all 10 expressions, all 10 animations, FX, SVG references, nothing hidden.
 */
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

const FX: Record<string, string> = { not_me: 'fx-sweat', what_chaos: 'fx-question', ya_zalameh: 'fx-sigh', nice_cheat: 'fx-glint', scandal: 'fx-burst', chill: 'fx-waves', respect: 'fx-sparkles', dont_believe: 'fx-urgent', gotcha: 'fx-laugh', king: 'fx-crown' };
const ANIM: Record<string, string> = { not_me: 'quipNotMe', what_chaos: 'quipWhatChaos', ya_zalameh: 'quipYaZalameh', nice_cheat: 'quipNiceCheat', scandal: 'quipScandal', chill: 'quipChill', respect: 'quipRespect', dont_believe: 'quipDontBelieve', gotcha: 'quipGotcha', king: 'quipKing' };

const open = async (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/characters-check');
  await expect(page.getByTestId('characters-check')).toBeVisible();
  await expect(page.locator('[data-testid^="cc-char-"]')).toHaveCount(AVATAR_CHARACTERS.length);
  return errors;
};
const setLevel = (page: Page, v: number) => page.getByTestId('cc-level').evaluate((el, val) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  set.call(el, String(val));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);

test('all characters: idle breathing, nothing hidden, SVG references valid, four mouth states with a growing opening', async ({ page }) => {
  const errors = await open(page);
  const n = AVATAR_CHARACTERS.length;
  expect(n).toBeGreaterThanOrEqual(32);
  const idle = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => {
    const svg = w.querySelector('svg')!;
    const ids = new Set([...svg.querySelectorAll('[id]')].map((e) => e.id));
    const refs = [...svg.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]).concat([...svg.outerHTML.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
    const vis = (sel: string) => {
      const e = svg.querySelector(sel) as SVGGraphicsElement | null;
      if (!e) return false;
      const cs = getComputedStyle(e);
      const b = e.getBBox();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.9 && b.width > 1 && b.height > 1;
    };
    return {
      i: Number((w as HTMLElement).dataset.character),
      anim: getComputedStyle(svg).animationName,
      missing: refs.filter((r) => !ids.has(r)),
      pre: vis('.ra-pre'), eyes: vis('.ra-eyes'), mouth: vis('.ra-mouth'), brows: vis('.ra-brows'),
      hasVmouth: !!svg.querySelector('.ra-vmouth'),
      post: svg.querySelector('.ra-post')!.innerHTML.length === 0 || vis('.ra-post'),
    };
  }));
  expect(idle).toHaveLength(n);
  for (const c of idle) {
    expect(c.anim, `idle animation #${c.i}`).not.toBe('none');
    expect(c.missing, `broken SVG refs #${c.i}`).toEqual([]);
    expect(c.pre && c.eyes && c.mouth && c.post, `artwork visible #${c.i} ${JSON.stringify(c)}`).toBe(true);
    expect(c.hasVmouth, `voice mouth #${c.i}`).toBe(true);
  }

  const levels = [0, 0.1, 0.25, 0.7];
  const want = ['closed', 'slight', 'half', 'open'];
  const heights: number[][] = AVATAR_CHARACTERS.map(() => []);
  for (let k = 0; k < levels.length; k++) {
    await setLevel(page, levels[k]);
    await page.waitForTimeout(200);
    const r = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => {
      const v = w.querySelector('.ra-vmouth') as SVGGraphicsElement;
      const b = v.getBoundingClientRect();
      return { mouth: (w as HTMLElement).dataset.mouth, level: (w as HTMLElement).style.getPropertyValue('--voice-level'), op: Number(getComputedStyle(v).opacity), h: b.height, w: b.width };
    }));
    r.forEach((x, i) => {
      expect(x.mouth, `mouth state #${i} at ${levels[k]}`).toBe(want[k]);
      expect(Number(x.level)).toBeCloseTo(levels[k], 1);
      if (k === 0) expect(x.op, `closed mouth hides the opening #${i}`).toBeLessThan(0.05);
      else expect(x.op, `opening shows #${i}`).toBeGreaterThan(0.9);
      heights[i].push(x.h);
    });
  }
  heights.forEach((h, i) => {
    expect(h[1], `opening grows #${i}`).toBeGreaterThan(h[0]);
    expect(h[2], `opening grows #${i}`).toBeGreaterThan(h[1]);
    expect(h[3], `opening grows #${i}`).toBeGreaterThan(h[2]);
  });
  expect(errors).toEqual([]);
});

test('all characters: all 10 expressions render with their own animation and FX, keep the artwork and keep lip-sync', async ({ page }) => {
  const errors = await open(page);
  await setLevel(page, 0.6);
  for (const id of QUIP_IDS) {
    await page.getByTestId(`cc-expr-${id}`).click();
    await expect(page.locator(`.ra-wrap[data-expression="${id}"]`)).toHaveCount(AVATAR_CHARACTERS.length);
    const r = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => {
      const svg = w.querySelector('svg')!;
      const q = (s: string) => svg.querySelector(s);
      const box = (s: string) => {
        const e = q(s) as SVGGraphicsElement | null;
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return { w: b.width, h: b.height };
      };
      const sb = svg.getBoundingClientRect();
      const inside = (s: string) => {
        const e = q(s) as SVGGraphicsElement | null;
        if (!e) return false;
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.right > sb.left && b.left < sb.right && b.bottom > sb.top && b.top < sb.bottom;
      };
      return {
        i: Number((w as HTMLElement).dataset.character),
        anim: getComputedStyle(svg).animationName,
        cls: svg.getAttribute('class') ?? '',
        face: box('.ra-xface'), eyes: box('.ra-xeyes'), fx: svg.querySelectorAll('.ra-fx .fx').length, fxCls: q('.ra-fx')?.innerHTML ?? '',
        faceIn: inside('.ra-xface'), eyesIn: inside('.ra-xeyes'), fxIn: inside('.ra-fx'),
        preOk: Number(getComputedStyle(q('.ra-pre')!).opacity) > 0.9 && (q('.ra-pre') as SVGGraphicsElement).getBBox().width > 1,
        mouth: (w as HTMLElement).dataset.mouth, vop: Number(getComputedStyle(q('.ra-vmouth')!).opacity),
        lvl: (w as HTMLElement).style.getPropertyValue('--voice-level'),
      };
    }));
    for (const c of r) {
      const tag = `#${c.i} ${id}`;
      expect(c.anim, `animation ${tag}`).toBe(ANIM[id]);
      expect(c.cls).toContain(`ra-x-${id}`);
      expect(c.face?.w, `expression mouth ${tag}`).toBeGreaterThan(0);
      expect(c.eyes?.w, `expression eyes ${tag}`).toBeGreaterThan(0);
      expect(c.faceIn && c.eyesIn && c.fxIn, `expression drawn on the character ${tag}`).toBe(true);
      expect(c.fx, `fx ${tag}`).toBeGreaterThan(0);
      expect(c.fxCls, `fx class ${tag}`).toContain(FX[id]);
      expect(c.preOk, `body visible ${tag}`).toBe(true);
      // lip-sync keeps working on top of the expression
      expect(c.mouth, `lip-sync ${tag}`).toBe('open');
      expect(c.vop).toBeGreaterThan(0.9);
    }
  }
  expect(errors).toEqual([]);
});

test('all characters: the real voice-analyser path moves every mouth (live audio stream into each character)', async ({ page }) => {
  const errors = await open(page);
  await page.getByTestId('cc-live').click();
  await page.getByTestId('cc-amp').fill('0');
  await page.waitForTimeout(500);
  const quiet = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => (w as HTMLElement).dataset.mouth));
  expect(quiet.every((m) => m === 'closed')).toBe(true);
  await page.getByTestId('cc-amp').fill('0.5');
  await page.waitForFunction(() => [...document.querySelectorAll('.ra-wrap')].every((w) => Number((w as HTMLElement).style.getPropertyValue('--voice-level') || 0) > 0.1), undefined, { timeout: 15_000 });
  const loud = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => ({ m: (w as HTMLElement).dataset.mouth, s: (w as HTMLElement).dataset.speaking })));
  for (const [i, c] of loud.entries()) {
    expect(c.m, `mouth open #${i}`).not.toBe('closed');
    expect(c.s, `speaking #${i}`).toBe('1');
  }
  // an expression on top of live audio keeps the mouth moving
  await page.getByTestId('cc-expr-king').click();
  await page.waitForTimeout(400);
  const k = await page.locator('.ra-wrap').evaluateAll((els) => els.map((w) => Number((w as HTMLElement).style.getPropertyValue('--voice-level'))));
  expect(k.every((v) => v > 0.1)).toBe(true);
  expect(errors).toEqual([]);
});
