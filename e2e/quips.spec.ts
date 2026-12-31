import { expect, test, devices, type BrowserContext, type Page } from '@playwright/test';
import { QUICK_CHAT } from '../src/shared/quips.ts';
import { QUICK_QUIPS } from '../src/client/characters/quickQuips.ts';

const PHRASES = QUICK_CHAT.map((q) => q.text);

async function twoClients(browser: import('@playwright/test').Browser) {
  const a: BrowserContext = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar' });
  const b: BrowserContext = await browser.newContext({ ...devices['Pixel 7'], locale: 'ar' });
  const pa = await a.newPage();
  const pb = await b.newPage();
  const errors: string[] = [];
  for (const p of [pa, pb]) p.on('pageerror', (e) => errors.push(String(e)));
  await pa.goto('/create');
  await pa.getByLabel('شو اسمك بالخبصة؟').fill('أبو سند');
  await pa.getByRole('button', { name: 'يلا نلعب!' }).click();
  await pa.getByTestId('create-submit').click();
  await expect(pa).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  await pb.goto(pa.url());
  await pb.getByLabel('شو اسمك بالخبصة؟').fill('سلمى');
  await pb.getByRole('button', { name: 'يلا نلعب!' }).click();
  await expect(pa.getByTestId('players-list').locator('li')).toHaveCount(2);
  await pb.getByRole('tab', { name: /الشات/ }).click();
  return { a, b, pa, pb, errors };
}
const avatarOf = (page: Page, who: string) => page.getByTestId('players-list').locator('li', { hasText: who }).locator('.ra-wrap');

test('quick chat: exactly the ten phrases; each one reaches the other client as its own card, face and animation, both directions', async ({ browser }) => {
  test.setTimeout(180_000);
  const { a, b, pa, pb, errors } = await twoClients(browser);
  expect(await pa.getByTestId('quip-list').locator('button').allInnerTexts()).toEqual(PHRASES);
  expect(await pb.getByTestId('quip-list').locator('button').allInnerTexts()).toEqual(PHRASES);

  const seenAnim = new Set<string>();
  const seenFx = new Set<string>();
  // ten rounds: A sends phrase i, B sends phrase (i + 5) % 10 at the same moment (their cooldowns are separate)
  for (let i = 0; i < 10; i++) {
    const qa = QUICK_CHAT[i];
    const qb = QUICK_CHAT[(i + 5) % 10];
    await Promise.all([pa.getByTestId(`quip-${qa.id}`).click(), pb.getByTestId(`quip-${qb.id}`).click()]);
    // own character reacts at once
    await expect(avatarOf(pa, 'أبو سند')).toHaveAttribute('data-expression', qa.expression, { timeout: 1500 });
    for (const [viewer, sender, q, name] of [[pb, pa, qa, 'أبو سند'], [pa, pb, qb, 'سلمى']] as const) {
      void sender;
      const card = viewer.locator(`[data-testid="quip-card"][data-quip="${q.id}"]`).last();
      await expect(card).toBeVisible();
      await expect(card).toContainText(q.text);
      await expect(card).toContainText(name);
      await expect(card).toHaveAttribute('data-expression', q.expression);
      // the character in the card shows this quip's own face, animation and FX
      const svg = card.locator(`svg.ra-x-${q.id}`);
      await expect(svg).toBeVisible();
      // the camel and the cat are drawn in one piece: they get the animation and FX but no separate face layers
      if ((await svg.locator('.ra-whole').count()) === 0) {
        await expect(svg.locator('.ra-xface')).toHaveCount(1);
        await expect(svg.locator('.ra-xmouth')).toHaveCount(1);
      }
      await expect(svg.locator(`.ra-fx .fx-${QUICK_QUIPS[q.id].fx}`)).toHaveCount(1);
      const anim = await svg.evaluate((e) => getComputedStyle(e).animationName);
      expect(anim).toBe(QUICK_QUIPS[q.id].animation);
      seenAnim.add(anim);
      seenFx.add(QUICK_QUIPS[q.id].fx);
      // the sender's persistent profile avatar shows the same expression on this client too
      await expect(avatarOf(viewer, name)).toHaveAttribute('data-expression', q.expression, { timeout: 3000 });
    }
    if (i === 0) {
      await pb.screenshot({ path: '.tmp/shots/quip-card-mobile.png' });
      // cooldown feedback: buttons disabled with a countdown, only for the player who sent
      await expect(pa.getByTestId('quip-cooldown')).toBeVisible();
      await expect(pa.getByTestId('quip-king')).toBeDisabled();
    }
    // back to idle after about 3.5 s, and the buttons come back
    await expect(avatarOf(pa, 'أبو سند')).toHaveAttribute('data-expression', 'idle', { timeout: 6000 });
    await expect(avatarOf(pb, 'سلمى')).toHaveAttribute('data-expression', 'idle', { timeout: 6000 });
    await expect(pa.getByTestId('quip-king')).toBeEnabled({ timeout: 6000 });
  }
  expect(seenAnim.size).toBe(10);
  expect(seenFx.size).toBe(10);
  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});

test('quick chat: one player cooling down never blocks another; repeats from the same player replace, not stack; rejoin restores the history', async ({ browser }) => {
  const { a, b, pa, pb, errors } = await twoClients(browser);
  await pa.getByTestId('quip-scandal').click();
  await expect(pa.getByTestId('quip-chill')).toBeDisabled();
  await expect(pb.getByTestId('quip-chill')).toBeEnabled(); // B is not blocked by A's cooldown
  await pb.getByTestId('quip-chill').click();
  await expect(pa.locator('[data-quip="chill"]')).toBeVisible();
  // A, after the cooldown, sends another: A's profile avatar shows the new face only (one expression at a time)
  await expect(pa.getByTestId('quip-chill')).toBeEnabled({ timeout: 6000 });
  await pa.getByTestId('quip-king').click();
  await expect(avatarOf(pb, 'أبو سند')).toHaveAttribute('data-expression', 'king', { timeout: 3000 });
  expect(await avatarOf(pb, 'أبو سند').locator('svg').evaluate((e) => [...e.classList].filter((c) => c.startsWith('ra-x-')))).toEqual(['ra-x-king']);
  await expect(pb.locator('[data-testid="quip-card"]')).toHaveCount(3);
  // B drops off the network and comes back: the history is still there (cards as still pictures), new quips still arrive
  await pb.waitForTimeout(500);
  await b.setOffline(true);
  await pb.waitForTimeout(1000);
  await b.setOffline(false);
  await expect(pb.locator('[data-testid="quip-card"]')).toHaveCount(3, { timeout: 60_000 });
  await pb.waitForTimeout(6000); // older than the 5.5 s a card is "live"
  await pb.reload();
  await pb.getByRole('tab', { name: /الشات/ }).click();
  await expect(pb.locator('[data-testid="quip-card"]')).toHaveCount(3);
  await expect(pb.locator('[data-testid="quip-card"] svg[class*="ra-x-"]')).toHaveCount(0); // old cards are still pictures
  await expect(pa.getByTestId('quip-king')).toBeEnabled({ timeout: 6000 });
  await pa.getByTestId('quip-gotcha').click();
  await expect(pb.locator('[data-quip="gotcha"]')).toBeVisible({ timeout: 10_000 });
  // plain text chat still works next to the cards
  await pa.getByTestId('chat-input').fill('أهلاً يا شلة');
  await pa.getByTestId('chat-input').press('Enter');
  await expect(pb.getByTestId('chat-list')).toContainText('أهلاً يا شلة');
  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});

test('reduced motion: no shaking or zooming, but every face is still different and visible', async ({ browser }) => {
  const c = await browser.newContext({ reducedMotion: 'reduce', locale: 'ar', viewport: { width: 1366, height: 900 } });
  const p = await c.newPage();
  await p.goto('/create');
  await p.getByLabel('شو اسمك بالخبصة؟').fill('زيد');
  await p.getByRole('button', { name: 'يلا نلعب!' }).click();
  await p.getByTestId('create-submit').click();
  const faces = new Set<string>();
  for (const q of QUICK_CHAT.slice(0, 3)) {
    await p.getByTestId(`quip-${q.id}`).click();
    const svg = p.locator(`[data-testid="quip-card"][data-quip="${q.id}"] svg.ra-x-${q.id}`).last();
    await expect(svg).toBeVisible();
    expect(await svg.evaluate((e) => getComputedStyle(e).animationName)).toBe('quipSoft'); // an opacity fade instead of the movement
    expect(await svg.locator('.ra-fx .fx').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    faces.add((await svg.locator('.ra-xface').count()) ? await svg.locator('.ra-xface').innerHTML() : q.id);
    await p.waitForTimeout(3700);
  }
  expect(faces.size).toBe(3);
  await c.close();
});
