import { expect, test, devices, type Page } from '@playwright/test';

/** KHABSA 2.0 structure on the P2P edition (staging): navigation, the play key, sheets, URLs, redirects, discover, a two-player room. */
const watch = (p: Page) => {
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  return errors;
};

test('desktop: rail, play key, sheets (open, Esc, ✕, outside), discover collections, old URLs, settings', async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar' })).newPage();
  const errors = watch(p);
  await p.goto('');
  await expect(p.getByTestId('home-hero')).toBeVisible();
  const rail = p.getByTestId('app-rail');
  await expect(rail).toBeVisible();
  // destinations
  await rail.getByRole('link', { name: 'اكتشف' }).click();
  await expect(p).toHaveURL(/#\/discover$/);
  await expect(p.getByRole('heading', { name: 'المكتبة' })).toBeVisible();
  await p.getByTestId('collection-quick').click();
  await expect(p).toHaveURL(/c=quick/);
  const quick = await p.locator('[data-testid^="game-card-"]').count();
  expect(quick).toBeGreaterThan(0);
  expect(quick).toBeLessThan(18);
  await p.getByTestId('collection-quick').click();
  await expect(p.locator('[data-testid^="game-card-"]')).toHaveCount(18);
  await p.getByTestId('family-party').click();
  await expect(p).toHaveURL(/family=party/);
  await p.getByTestId('library-search').fill('مين');
  await expect(p.locator('[data-testid^="game-card-"]').first()).toBeVisible();
  // a game page
  await p.goto('#/discover');
  await p.getByTestId('game-card-taboo').click();
  await expect(p).toHaveURL(/#\/discover\/taboo$/);
  await expect(p.getByTestId('create-with-game')).toBeVisible();
  // the play key opens the new-room sheet; Esc, ✕ and outside close it back to the hub
  await rail.getByTestId('rail-play').click();
  await expect(p).toHaveURL(/#\/create$/);
  await expect(p.getByTestId('sheet-create')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(p).toHaveURL(/#\/$/);
  await p.getByTestId('create-room').click();
  await expect(p.getByTestId('sheet-create')).toBeVisible();
  await p.getByRole('link', { name: 'سكّر' }).click();
  await expect(p.getByTestId('sheet-create')).toHaveCount(0);
  await p.goto('#/join?code=abc234');
  await expect(p.getByTestId('sheet-join')).toBeVisible();
  await p.getByTestId('sheet-join').click({ position: { x: 5, y: 5 } });
  await expect(p).toHaveURL(/#\/$/);
  // old addresses move
  await p.goto('#/games');
  await expect(p).toHaveURL(/#\/discover$/);
  await p.goto('#/settings');
  await expect(p).toHaveURL(/#\/me\/settings$/);
  await rail.getByRole('link', { name: 'أنا' }).click();
  await expect(p).toHaveURL(/#\/me\/settings$/);
  // theme toggle from the rail
  await rail.getByTestId('theme-toggle').click();
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light');
  await rail.getByTestId('theme-toggle').click();
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('phone: dock, play key, join ticket, a room with two players from the new hub', async ({ browser }) => {
  const host = await (await browser.newContext({ ...devices['iPhone 13'], locale: 'ar' })).newPage();
  const errors = watch(host);
  await host.goto('');
  const dock = host.getByRole('navigation', { name: 'التنقل السفلي' });
  await expect(dock).toBeVisible();
  await dock.getByRole('link', { name: 'اكتشف' }).click();
  await expect(host).toHaveURL(/#\/discover$/);
  await dock.getByRole('link', { name: 'الساحة' }).click();
  await expect(host).toHaveURL(/#\/$/);
  await dock.getByRole('link', { name: 'العب' }).click();
  await expect(host.getByTestId('sheet-create')).toBeVisible();
  await host.getByLabel('شو اسمك بالخبصة؟').fill('أبو سند');
  await host.getByRole('button', { name: 'يلا نلعب!' }).click();
  await host.getByTestId('create-submit').click();
  await expect(host).toHaveURL(/#\/r\/[A-Z2-9]{6}$/);
  // the arena: no app navigation
  await expect(dock).toHaveCount(0);
  const code = host.url().split('/').pop()!;
  // a friend types the code in the ticket on the hub
  const friend = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ar' })).newPage();
  watch(friend);
  await friend.goto('');
  await friend.getByLabel('رمز الغرفة').fill(code);
  await friend.getByRole('button', { name: 'ادخل' }).click();
  await expect(friend.getByTestId('sheet-join')).toBeVisible();
  await friend.getByLabel('شو اسمك بالخبصة؟').fill('سلمى');
  await friend.getByRole('button', { name: 'يلا نلعب!' }).click();
  await friend.getByTestId('join-code').press('Enter').catch(() => {});
  await expect(friend).toHaveURL(new RegExp(`#/r/${code}$`), { timeout: 30_000 });
  await expect(host.getByTestId('players-list').locator('li')).toHaveCount(2, { timeout: 30_000 });
  expect(errors).toEqual([]);
});
