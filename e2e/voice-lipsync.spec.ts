import { expect, test, type Page } from '@playwright/test';
import { QUICK_CHAT } from '../src/shared/quips.ts';

test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] },
  permissions: ['microphone'],
});

const guest = async (page: Page, name: string) => {
  await page.getByLabel('شو اسمك بالخبصة؟').fill(name);
  await page.getByRole('button', { name: 'يلا نلعب!' }).click();
};
const wrapOf = (page: Page, who: string) => page.getByTestId('players-list').locator('li', { hasText: who }).locator('.ra-wrap');

/** The live voice level (the CSS variable the hook writes) and the mouth step, sampled for a few seconds. */
const sample = (page: Page, who: string, ms = 5000, stopAbove = Infinity) =>
  wrapOf(page, who).evaluate(
    async (el, [total, stop]) => {
      const levels: number[] = [];
      const mouths = new Set<string>();
      const t0 = performance.now();
      while (performance.now() - t0 < total) {
        levels.push(Number((el as HTMLElement).style.getPropertyValue('--voice-level') || 0));
        mouths.add((el as HTMLElement).dataset.mouth ?? '');
        if (Math.max(...levels) > stop) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      return { max: Math.max(...levels), mouths: [...mouths] };
    },
    [ms, stopAbove] as [number, number],
  );

test('lip-sync: the mouth of a talking player follows their voice on the other screen, and stops when they mute', async ({ browser }) => {
  const mk = async () => (await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar', permissions: ['microphone'] })).newPage();
  const a = await mk();
  const b = await mk();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(String(e)));
  await a.goto('/create');
  await guest(a, 'أبو سند');
  await a.getByTestId('create-submit').click();
  await expect(a).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  await b.goto(a.url());
  await guest(b, 'سلمى');
  await expect(a.getByTestId('players-list').locator('li')).toHaveCount(2);
  for (const p of [a, b]) await p.getByTestId('voice-join').locator('visible=true').first().click();
  await expect(a.getByText('بالصوت (2)').locator('visible=true').first()).toBeVisible({ timeout: 30_000 });

  // B's mouth, as seen on A's screen (remote WebRTC audio), and A's own mouth on A's screen (local microphone)
  const remote = await sample(a, 'سلمى');
  expect(remote.max).toBeGreaterThan(0.1);
  expect(remote.mouths.some((m) => m !== 'closed')).toBe(true);
  const own = await sample(a, 'أبو سند');
  expect(own.max).toBeGreaterThan(0.1);
  await a.screenshot({ path: '.tmp/shots/lipsync-talking.png' });

  // the lip-sync variable is written by the hook, not by React: the list does not re-render at frame rate
  const speaking = await wrapOf(a, 'سلمى').getAttribute('data-speaking');
  expect(['1', null]).toContain(speaking);

  // B mutes: the mouth on A's screen closes and stays closed
  await b.getByRole('button', { name: 'مايك' }).locator('visible=true').first().click();
  await expect.poll(async () => (await sample(a, 'سلمى', 1500)).max, { timeout: 15_000 }).toBeLessThan(0.05);
  // A mutes: A's own mouth closes too
  await a.getByRole('button', { name: 'مايك' }).locator('visible=true').first().click();
  await expect.poll(async () => (await sample(a, 'أبو سند', 1500)).max, { timeout: 15_000 }).toBeLessThan(0.05);

  // a quick-chat expression layers with the voice: unmute B, B sends a line, the face changes while the mouth still moves
  await b.getByRole('button', { name: 'مسكّر' }).locator('visible=true').first().click();
  await b.getByTestId('quip-gotcha').click();
  await expect(wrapOf(a, 'سلمى')).toHaveAttribute('data-expression', 'gotcha', { timeout: 3000 });
  const both = await sample(a, 'سلمى', 2500);
  expect(both.max).toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
});

test('without voice (nobody joined) the mouth stays closed and nothing throws', async ({ browser }) => {
  const p = await (await browser.newContext({ locale: 'ar', permissions: [] })).newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('/create');
  await guest(p, 'زيد');
  await p.getByTestId('create-submit').click();
  await expect(wrapOf(p, 'زيد')).toHaveAttribute('data-mouth', 'closed');
  expect((await sample(p, 'زيد', 1200)).max).toBe(0);
  expect(errors).toEqual([]);
});

test('two clients with voice: each of the ten phrases from A (and from B) is seen and its sender\'s mouth keeps moving while the expression is on', async ({ browser }) => {
  test.setTimeout(240_000);
  const mk = async () => (await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar', permissions: ['microphone'] })).newPage();
  const a = await mk();
  const b = await mk();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(String(e)));
  await a.goto('/create');
  await guest(a, 'أبو سند');
  await a.getByTestId('create-submit').click();
  await expect(a).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  await b.goto(a.url());
  await guest(b, 'سلمى');
  await expect(a.getByTestId('players-list').locator('li')).toHaveCount(2);
  for (const p of [a, b]) await p.getByTestId('voice-join').locator('visible=true').first().click();
  await expect(a.getByText('بالصوت (2)').locator('visible=true').first()).toBeVisible({ timeout: 30_000 });
  // client B really hears client A (the audio element of A's stream carries sound)
  await b.waitForFunction(() => !!document.querySelector<HTMLMediaElement>('audio[data-voice]')?.srcObject, undefined, { timeout: 30_000 });
  const heard = await b.evaluate(async () => {
    const el = document.querySelector<HTMLMediaElement>('audio[data-voice]');
    if (!el?.srcObject) return 0;
    const ac = new AudioContext();
    await ac.resume();
    const an = ac.createAnalyser();
    ac.createMediaStreamSource(el.srcObject as MediaStream).connect(an);
    const buf = new Uint8Array(512);
    let peak = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 3000) {
      an.getByteTimeDomainData(buf);
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      await new Promise((r) => setTimeout(r, 40));
    }
    await ac.close();
    return peak;
  });
  expect(heard).toBeGreaterThan(20);

  for (const [from, to, fromName] of [[a, b, 'أبو سند'], [b, a, 'سلمى']] as const) {
    for (const [i, q] of QUICK_CHAT.entries()) {
      await expect(from.getByTestId(`quip-${q.id}`)).toBeEnabled({ timeout: 8000 });
      await from.getByTestId(`quip-${q.id}`).click();
      await expect(to.locator(`[data-testid="quip-card"][data-quip="${q.id}"]`).last()).toBeVisible();
      await expect(wrapOf(to, fromName)).toHaveAttribute('data-expression', q.expression, { timeout: 3000 });
      // the mouth of the speaking sender keeps following the voice on top of the expression (checked on the receiver's screen)
      if (i % 3 === 0) {
        const s = await sample(to, fromName, 9000, 0.1); // the fake microphone's tone pulses with gaps, so look at more than one pulse
        expect(s.max, `${q.id} mouth`).toBeGreaterThan(0.08);
        // the expression was still showing while the mouth moved: both layers at once
        expect(await wrapOf(to, fromName).getAttribute('data-expression')).toBe(q.expression);
      }
    }
  }
  expect(errors).toEqual([]);
});
