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
  // exactly the ten Jordanian phrases
  expect(await pa.getByTestId('quip-list').locator('button').allInnerTexts()).toEqual(['مش أنا!', 'شو الخبصة هاي؟', 'يا زلمة', 'أحلى غش', 'فضيحة!', 'عادي عادي', 'كفو والله', 'لا تصدّقوا', 'تعيش وتوكل غيرها', 'أنا الملك']);
  await pa.getByTestId('quip-qc-10').click();
  // the sender's own character in the player list makes the expression at once
  const mine = pa.getByTestId('players-list').locator('li', { hasText: 'أبو سند' }).locator('.ra-wrap');
  await expect(mine).toHaveAttribute('data-expression', 'flex', { timeout: 1500 });

  // phone: open the chat tab and see the card, animated on arrival
  await pb.getByRole('tab', { name: /الشات/ }).click();
  const card = pb.getByTestId('quip-card').first();
  await expect(card).toBeVisible();
  await expect(card).toContainText('أنا الملك');
  await expect(card).toContainText('أبو سند');
  await expect(card).toHaveAttribute('data-expression', 'flex');
  // the card's character is the layered one, making the flex face
  await expect(card.locator('svg.ra-flex')).toBeVisible();
  await expect(card.locator('svg .ra-eyes')).toHaveCount(1);
  await expect(card.locator('svg .ra-mouth')).toHaveCount(1);
  await pb.screenshot({ path: '.tmp/shots/quip-card-mobile.png' });

  // cooldown: the buttons are disabled and a countdown shows, then they come back
  await expect(pa.getByTestId('quip-cooldown')).toBeVisible();
  await expect(pa.getByTestId('quip-qc-7')).toBeDisabled();
  await pa.screenshot({ path: '.tmp/shots/quip-bar-desktop.png' });
  await expect(pa.getByTestId('quip-qc-7')).toBeEnabled({ timeout: 8000 });
  // synced on the other tab too, and back to idle after about 3.5 s
  await expect(pa.getByTestId('players-list').locator('li', { hasText: 'أبو سند' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'idle');

  // the other player sends one too (their own cooldown is separate), text chat still works
  await pb.getByRole('tab', { name: /الشات/ }).click();
  await pb.getByTestId('quip-qc-2').click();
  // the peer's character shows the drama face on the first tab's player list right away
  await expect(pa.getByTestId('players-list').locator('li', { hasText: 'سلمى' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'drama', { timeout: 3000 });
  await expect(pa.getByTestId('players-list').locator('li', { hasText: 'سلمى' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'idle', { timeout: 6000 });
  await pa.getByTestId('chat-input').fill('أهلاً يا شلة');
  await pa.getByTestId('chat-input').press('Enter');
  await expect(pa.getByTestId('chat-list')).toContainText('شو الخبصة هاي؟');
  await expect(pa.getByTestId('chat-list')).toContainText('أهلاً يا شلة');
  await expect(pa.getByTestId('quip-card').last().locator('svg.ra-drama')).toBeVisible();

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
  await p.getByTestId('quip-qc-10').click();
  const svg = p.getByTestId('quip-card').first().locator('svg.ra-flex');
  await expect(svg).toBeVisible();
  // no body motion, but the face still changes (the eyes squint for flex)
  expect(await svg.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  expect(await svg.locator('.ra-eyes').evaluate((e) => getComputedStyle(e).transform)).not.toBe('none');
  await c.close();
});
