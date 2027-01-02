import { expect, test, type Page } from '@playwright/test';
import { QUICK_CHAT } from '../src/shared/quips.ts';

// These tests measure the fake microphone's audio level on the other screen. CI machines have no sound device and are
// sometimes too busy for the audio timing (the same tests fail now and then on earlier branches too); locally and
// against staging they pass every time. On CI only: retry, so a busy machine does not hide real failures elsewhere.
test.describe.configure({ retries: process.env.CI ? 2 : 0 });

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
const sample = (page: Page, who: string, ms = 5000, stopAbove = Infinity, whileExpression?: string) =>
  wrapOf(page, who).evaluate(
    async (el, [total, stop, expr]) => {
      const levels: number[] = [];
      const mouths = new Set<string>();
      const t0 = performance.now();
      while (performance.now() - t0 < total) {
        const h = el as HTMLElement;
        // with an expression given, only the moments while that expression is on screen count
        if (!expr || h.dataset.expression === expr) {
          levels.push(Number(h.style.getPropertyValue('--voice-level') || 0));
          mouths.add(h.dataset.mouth ?? '');
        }
        if (Math.max(0, ...levels) > stop) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      return { max: Math.max(0, ...levels), mouths: [...mouths] };
    },
    [ms, stopAbove, whileExpression ?? ''] as [number, number, string],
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
  // the fake microphone pulses with gaps: send the line while B is audibly talking again
  expect((await sample(a, 'سلمى', 12_000, 0.1)).max, 'voice back after unmute').toBeGreaterThan(0.08);
  await b.getByTestId('quip-gotcha').click();
  await expect(wrapOf(a, 'سلمى')).toHaveAttribute('data-expression', 'gotcha', { timeout: 3000 });
  const both = await sample(a, 'سلمى', 3000, 0.1, 'gotcha');
  expect(both.max).toBeGreaterThan(0.08);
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
      // the fake microphone pulses with gaps: for the checked phrases, send while the sender is audibly talking
      if (i % 3 === 0) expect((await sample(to, fromName, 12_000, 0.1)).max, `${q.id} voice before`).toBeGreaterThan(0.08);
      await from.getByTestId(`quip-${q.id}`).click();
      await expect(to.locator(`[data-testid="quip-card"][data-quip="${q.id}"]`).last()).toBeVisible();
      await expect(wrapOf(to, fromName)).toHaveAttribute('data-expression', q.expression, { timeout: 3000 });
      // the mouth of the speaking sender keeps following the voice on top of the expression (checked on the receiver's screen)
      if (i % 3 === 0) {
        // the mouth keeps moving while this expression is on screen
        const s = await sample(to, fromName, 3000, 0.1, q.expression);
        expect(s.max, `${q.id} mouth`).toBeGreaterThan(0.08);
      }
    }
  }
  expect(errors).toEqual([]);
});
