import { expect, test, devices } from '@playwright/test';

test('quick quips: one tap sends an animated character card to the other tab, with a cooldown', async ({ browser }) => {
  const a = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar' });
  const b = await browser.newContext({ ...devices['Pixel 7'], locale: 'ar' });
  const pa = await a.newPage();
  const pb = await b.newPage();
  const errors: string[] = [];
  for (const p of [pa, pb]) p.on('pageerror', (e) => errors.push(String(e)));

  await pa.goto('/create');
  await pa.getByLabel('شو اسمك بالخبصة؟').fill('أبو سند');
  await pa.getByRole('button', { name: 'يلا نلعب!' }).click();
  await pa.getByTestId('create-submit').click();
  await expect(pa).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  const code = pa.url().split('/').pop()!;
  await pb.goto(`/r/${code}`);
  await pb.getByLabel('شو اسمك بالخبصة؟').fill('سلمى');
  await pb.getByRole('button', { name: 'يلا نلعب!' }).click();
  await expect(pa.getByTestId('players-list').locator('li')).toHaveCount(2);

  // the bar is above the chat input, with mood tabs and the player's own mini avatar on every button
  await expect(pa.getByTestId('quip-bar')).toBeVisible();
  await expect(pa.getByTestId('quip-list').locator('button').first().locator('img')).toBeVisible();
  await pa.getByTestId('quip-tab-flex').click();
  const flexButtons = pa.getByTestId('quip-list').locator('button');
  expect(await flexButtons.count()).toBeGreaterThanOrEqual(10);
  await pa.getByTestId('quip-q-flex-1').click();

  // phone: open the chat tab and see the card, animated on arrival
  await pb.getByRole('tab', { name: /الشات/ }).click();
  const card = pb.getByTestId('quip-card').first();
  await expect(card).toBeVisible();
  await expect(card).toContainText('أنا الأسطورة!');
  await expect(card).toContainText('أبو سند');
  await expect(card).toHaveAttribute('data-mood', 'flex');
  expect(await card.locator('img').first().getAttribute('class')).toContain('char-victory');
  await pb.screenshot({ path: '.tmp/shots/quip-card-mobile.png' });

  // cooldown: the buttons are disabled and a countdown shows, then they come back
  await expect(pa.getByTestId('quip-cooldown')).toBeVisible();
  await expect(pa.getByTestId('quip-q-flex-2')).toBeDisabled();
  await pa.screenshot({ path: '.tmp/shots/quip-bar-desktop.png' });
  await expect(pa.getByTestId('quip-q-flex-2')).toBeEnabled({ timeout: 8000 });

  // the other player sends one too (their own cooldown is separate), text chat still works
  await pb.getByRole('tab', { name: /الشات/ }).click();
  await pb.getByTestId('quip-tab-drama').click();
  await pb.getByTestId('quip-q-drama-1').click();
  await pa.getByTestId('chat-input').fill('أهلاً يا شلة');
  await pa.getByTestId('chat-input').press('Enter');
  await expect(pa.getByTestId('chat-list')).toContainText('ما كنت متوقعها منك!');
  await expect(pa.getByTestId('chat-list')).toContainText('أهلاً يا شلة');
  expect(await pa.getByTestId('quip-card').last().locator('img').first().getAttribute('class')).toContain('char-shock');

  // a refresh replays the history as still cards (no animation)
  await pa.reload();
  await expect(pa.getByTestId('quip-card').first()).toBeVisible();
  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});

test('reduced motion: character animations are switched off', async ({ browser }) => {
  const c = await browser.newContext({ reducedMotion: 'reduce', locale: 'ar' });
  const p = await c.newPage();
  await p.goto('/create');
  await p.getByLabel('شو اسمك بالخبصة؟').fill('زيد');
  await p.getByRole('button', { name: 'يلا نلعب!' }).click();
  await p.getByTestId('create-submit').click();
  await p.getByTestId('quip-q-flex-1').or(p.getByTestId('quip-tab-flex')).first().waitFor();
  await p.getByTestId('quip-tab-flex').click();
  await p.getByTestId('quip-q-flex-1').click();
  const img = p.getByTestId('quip-card').first().locator('img').first();
  await expect(img).toBeVisible();
  expect(await img.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await c.close();
});
