import { expect, test, type Browser, type Page } from '@playwright/test';
import { QUICK_CHAT } from '../src/shared/quips.ts';

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

type Entry = { id: string; sound: string; gain: number; source: string };
const log = (p: Page) => p.evaluate(() => ((window as unknown as { __khabsaQuipAudio?: Entry[] }).__khabsaQuipAudio ?? []).map((e) => ({ ...e })));
const guest = async (page: Page, name: string) => {
  await page.getByLabel('شو اسمك بالخبصة؟').fill(name);
  await page.getByRole('button', { name: 'يلا نلعب!' }).click();
};

async function twoClients(browser: Browser) {
  const mk = async () => (await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar' })).newPage();
  const pa = await mk();
  const pb = await mk();
  const errors: string[] = [];
  const bad: string[] = [];
  for (const p of [pa, pb]) {
    p.on('pageerror', (e) => errors.push(String(e)));
    // no spoken clips: the page never downloads an audio file for quick chat
    p.on('request', (r) => (r.url().includes('/audio/') || /\.(mp3|ogg|wav|m4a)(\?|$)/.test(r.url())) && bad.push(r.url()));
  }
  await pa.goto('/create');
  await guest(pa, 'أبو سند');
  await pa.getByTestId('create-submit').click();
  await expect(pa).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  await pb.goto(pa.url());
  await guest(pb, 'سلمى');
  await expect(pa.getByTestId('players-list').locator('li')).toHaveCount(2);
  return { pa, pb, errors, bad };
}

test('no speech files: the old voice clips are gone', async ({ request }) => {
  for (const file of ['king.mp3', 'scandal.mp3', 'not-me.mp3']) expect((await request.get(`/audio/quick-chat/${file}`)).headers()['content-type'] ?? '').not.toContain('audio');
});

test('every one of the ten lines plays its own non-verbal sound once on the sender and once on the other client, in both directions, no audio files', async ({ browser }) => {
  test.setTimeout(240_000);
  const { pa, pb, errors, bad } = await twoClients(browser);
  for (let i = 0; i < 10; i++) {
    const qa = QUICK_CHAT[i];
    const qb = QUICK_CHAT[(i + 5) % 10];
    await Promise.all([pa.getByTestId(`quip-${qa.id}`).click(), pb.getByTestId(`quip-${qb.id}`).click()]);
    await expect(pb.locator(`[data-testid="quip-card"][data-quip="${qa.id}"]`).last()).toBeVisible();
    await expect(pa.locator(`[data-testid="quip-card"][data-quip="${qb.id}"]`).last()).toBeVisible();
    await expect.poll(async () => (await log(pa)).length, { timeout: 5000 }).toBe((i + 1) * 2);
    await expect.poll(async () => (await log(pb)).length, { timeout: 5000 }).toBe((i + 1) * 2);
    await expect(pa.getByTestId('quip-cooldown')).toHaveCount(0, { timeout: 6000 });
  }
  await pa.waitForTimeout(800); // nothing arrives late or twice
  const la = await log(pa);
  const lb = await log(pb);
  expect(la).toHaveLength(20);
  expect(lb).toHaveLength(20);
  for (const q of QUICK_CHAT) {
    // A: local for its own line, remote for B's line (the same line comes from B in a different round)
    expect(la.find((e) => e.id === q.id)?.sound).toBe(q.reaction);
    expect(la.filter((e) => e.id === q.id && e.source === 'local'), `A local ${q.id}`).toHaveLength(1);
    expect(la.filter((e) => e.id === q.id && e.source === 'remote'), `A remote ${q.id}`).toHaveLength(1);
    expect(lb.filter((e) => e.id === q.id && e.source === 'local'), `B local ${q.id}`).toHaveLength(1);
    expect(lb.filter((e) => e.id === q.id && e.source === 'remote'), `B remote ${q.id}`).toHaveLength(1);
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

test('re-sent history after a reload stays quiet; the emote-sound switch silences only the emotes, not the rest', async ({ browser }) => {
  test.setTimeout(120_000);
  const { pa, pb, errors } = await twoClients(browser);
  await pa.getByTestId('quip-king').click();
  await expect.poll(async () => (await log(pb)).length).toBe(1);
  // B reloads: the room replays its chat history, an old message must stay quiet
  await pb.reload();
  await pb.waitForTimeout(1000);
  expect(await log(pb)).toHaveLength(0);

  // B switches the phrase voice off: A still hears its own tap, B sees the card but hears no phrase
  await expect(pb.getByTestId('sound-toggle').first()).toHaveAttribute('aria-pressed', 'false');
  await pb.getByTestId('quipvoice-toggle').first().click();
  await expect(pb.getByTestId('quipvoice-toggle').first()).toHaveAttribute('data-on', '0');
  await expect(pb.getByTestId('sound-toggle').first()).toHaveAttribute('aria-pressed', 'false'); // sound effects stay on
  await expect(pa.getByTestId('quip-cooldown')).toHaveCount(0, { timeout: 6000 });
  await pa.getByTestId('quip-scandal').click();
  await expect(pb.locator('[data-testid="quip-card"][data-quip="scandal"]').last()).toBeVisible();
  await pb.waitForTimeout(800);
  expect(await log(pb)).toHaveLength(0);
  expect((await log(pa)).map((e) => e.id)).toEqual(['king', 'scandal']);
  // and back on
  await pb.getByTestId('quipvoice-toggle').first().click();
  await expect(pa.getByTestId('quip-cooldown')).toHaveCount(0, { timeout: 6000 });
  await pa.getByTestId('quip-chill').click();
  await expect.poll(async () => (await log(pb)).map((e) => e.id)).toEqual(['chill']);
  expect(errors).toEqual([]);
});

test('the emote volume is its own setting: it is saved and used as the playback gain', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar' });
  const p = await ctx.newPage();
  await p.goto('/create');
  await guest(p, 'أبو سند');
  await p.getByTestId('create-submit').click();
  await expect(p).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  const room = p.url();
  await p.goto('/settings');
  const slider = p.getByTestId('quip-volume');
  await slider.focus();
  await slider.evaluate((el) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '0.3');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await p.waitForTimeout(600);
  await p.goto(room);
  await p.getByTestId('quip-respect').click();
  await expect.poll(async () => (await log(p)).length).toBe(1);
  expect((await log(p))[0].gain).toBeCloseTo(0.3, 1);
});
