import { expect, test, type Browser, type Page } from '@playwright/test';
import { QUICK_CHAT } from '../src/shared/quips.ts';

/**
 * Quick-chat emotes: the SENDER's own character (the avatar on their account) pops up big on every screen, makes the line's
 * face, does its body reaction with its own hands, shows the written line, and goes away. Never the viewer's own avatar.
 */
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

const guest = async (page: Page, name: string, avatar: string) => {
  await page.getByLabel('شو اسمك بالخبصة؟').fill(name);
  await page.getByRole('button', { name: 'يلا نلعب!' }).click();
  await expect(page.getByLabel('شو اسمك بالخبصة؟')).toHaveCount(0);
  // each player chooses a different character for their account
  const r = await page.request.patch('/api/me', { headers: { 'x-khabsa': '1' }, data: { avatar } });
  expect(r.status()).toBe(200);
};

async function room(browser: Browser, viewport = { width: 1366, height: 900 }) {
  const mk = async () => (await browser.newContext({ viewport, locale: 'ar', hasTouch: viewport.width < 700 })).newPage();
  const a = await mk();
  const b = await mk();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(String(e)));
  await a.goto('/create');
  await guest(a, 'أبو سند', '3-1');
  await a.reload();
  await a.getByTestId('create-submit').click();
  await expect(a).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  await b.goto('/join');
  await guest(b, 'سلمى', '17-4');
  await b.goto(a.url());
  await expect(a.getByTestId('players-list').locator('li')).toHaveCount(2);
  return { a, b, errors };
}

test("the sender's own character performs the emote on the other player's screen, with its reaction, the written line and the sound", async ({ browser }) => {
  const { a, b, errors } = await room(browser);
  const q = QUICK_CHAT.find((x) => x.id === 'respect')!;
  await a.getByTestId(`quip-${q.id}`).click();
  // on B: A's character (index 3), not B's (17)
  const onB = b.getByTestId('emote').first();
  await expect(onB).toBeVisible();
  await expect(onB).toHaveAttribute('data-quip', q.id);
  await expect(onB).toHaveAttribute('data-reaction', 'clap');
  await expect(onB.locator('.ra-wrap')).toHaveAttribute('data-character', '3');
  await expect(onB.locator('.ra-wrap')).toHaveAttribute('data-expression', 'respect');
  await expect(onB.locator('[data-reaction="clap"] .ge-hand')).toHaveCount(2);
  await expect(onB.getByTestId('emote-text')).toHaveText(q.text);
  // the hands really move
  const anim = await onB.locator('.ge-hand').first().evaluate((e) => getComputedStyle(e).animationName);
  expect(anim).toBe('geClapL');
  // A sees its own emote too, marked as its own
  await expect(a.getByTestId('emote').first()).toHaveAttribute('data-mine', '1');
  await expect(a.getByTestId('emote').first().locator('.ra-wrap')).toHaveAttribute('data-character', '3');
  // a non-verbal sound on both: no speech, no file
  // the sound is A's character's OWN voice (character 3) on both screens, never B's (17)
  const sounds = (p: Page) => p.evaluate(() => ((window as unknown as { __khabsaQuipAudio?: { sound: string; source: string; character: number }[] }).__khabsaQuipAudio ?? []).map((e) => `${e.source}:${e.sound}:${e.character}`));
  await expect.poll(() => sounds(b)).toEqual(['remote:clap:3']);
  await expect.poll(() => sounds(a)).toEqual(['local:clap:3']);
  // it goes away by itself
  await expect(b.getByTestId('emote')).toHaveCount(0, { timeout: 6000 });

  // B answers: now B's character (17) on A's screen
  await b.getByTestId('quip-gotcha').click();
  const onA = a.getByTestId('emote').first();
  await expect(onA.locator('.ra-wrap')).toHaveAttribute('data-character', '17');
  await expect(onA).toHaveAttribute('data-reaction', 'laugh');
  await expect(onA.getByTestId('emote-text')).toHaveText('تعيش وتوكل غيرها');
  // and B's laugh is in B's voice
  await expect.poll(() => sounds(a)).toEqual(['local:clap:3', 'remote:laugh:17']);
  expect(errors).toEqual([]);
});

test('all ten emotes work, each with its own reaction; spam is blocked by the cooldown; one emote per player on screen', async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, errors } = await room(browser);
  for (const q of QUICK_CHAT) {
    await expect(a.getByTestId(`quip-${q.id}`)).toBeEnabled({ timeout: 6000 });
    await a.getByTestId(`quip-${q.id}`).click();
    // a second tap right away is refused by the cooldown (the button is disabled)
    await expect(a.getByTestId(`quip-${q.id}`)).toBeDisabled();
    const e = b.locator(`[data-testid="emote"][data-quip="${q.id}"]`);
    await expect(e).toBeVisible();
    await expect(e).toHaveAttribute('data-reaction', q.reaction);
    await expect(e.locator(`g[data-reaction="${q.reaction}"]`)).toHaveCount(1);
    await expect(b.getByTestId('emote')).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

test('on a phone the emote fits the screen and does not block the game (clicks pass through)', async ({ browser }) => {
  const { a, b } = await room(browser, { width: 360, height: 740 });
  await b.getByRole('tab', { name: /الشات/ }).click().catch(() => {});
  await b.getByTestId('quip-king').click();
  const e = a.getByTestId('emote').first();
  await expect(e).toBeVisible();
  await a.waitForTimeout(500);
  const box = (await e.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(361);
  expect(await a.getByTestId('emote-stage').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
});
