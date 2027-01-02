import { expect, test } from '@playwright/test';
import { guest, layoutProblems, newPlayer, noErrors, shot } from './kit.ts';

const PAGES = ['/', '/discover', '/discover/outsider-word', '/discover/draw-guess', '/crew', '/me', '/me/settings', '/plus', '/create', '/join', '/packs'];

test('every page loads and fits the screen, with no errors', async ({ browser }, info) => {
  const p = await newPlayer(browser, info, 'زائر');
  const touch = !!info.project.use.hasTouch;
  // signed out first: the public pages and the sign-in forms
  for (const path of ['/', '/discover', '/login', '/register']) {
    await p.page.goto(path);
    await expect(p.page.locator('main')).toBeVisible();
  }
  await p.page.goto('/create');
  await guest(p);
  const problems: string[] = [];
  for (const path of PAGES) {
    await p.page.goto(path);
    await p.page.waitForLoadState('networkidle');
    await expect(p.page.locator('main')).not.toBeEmpty();
    for (const x of await layoutProblems(p.page, touch)) problems.push(`${path}: ${x}`);
  }
  await shot(info, p, 'discover');
  expect(problems, problems.join('\n')).toEqual([]);
  await noErrors(info, [p]);
});

test('navigation: the menu, browser back and forward, old links redirect, unknown pages show 404', async ({ browser }, info) => {
  const p = await newPlayer(browser, info, 'مستكشف');
  await p.page.goto('/');
  const nav = info.project.use.isMobile || (info.project.use.viewport?.width ?? 1366) < 768 ? 'التنقل السفلي' : 'التنقل الرئيسي';
  const menu = p.page.getByRole('navigation', { name: nav });
  await menu.getByRole('link', { name: 'اكتشف' }).click();
  await expect(p.page).toHaveURL(/\/discover$/);
  await menu.getByRole('link', { name: 'الشلة' }).click();
  await expect(p.page).toHaveURL(/\/crew/);
  await p.page.goBack();
  await expect(p.page).toHaveURL(/\/discover$/);
  await p.page.goBack();
  await expect(p.page).toHaveURL(/\/$/);
  await p.page.goForward();
  await expect(p.page).toHaveURL(/\/discover$/);
  // a game's page from the library, and back
  await p.page.locator('a[href="/discover/taboo"]').first().click();
  await expect(p.page).toHaveURL(/\/discover\/taboo$/);
  await p.page.goBack();
  await expect(p.page).toHaveURL(/\/discover$/);
  // old links keep working
  for (const [from, to] of [['/games', /\/discover$/], ['/games/taboo', /\/discover\/taboo$/], ['/friends', /\/crew/], ['/settings', /\/me\/settings$/]] as const) {
    await p.page.goto(from);
    await expect(p.page, from).toHaveURL(to);
  }
  await p.page.goto('/this/does/not/exist');
  await expect(p.page.getByText('404')).toBeVisible();
  await noErrors(info, [p]);
});

test('accounts: register, the session survives a refresh, a setting is saved, logout, wrong and right password', async ({ browser }, info) => {
  const p = await newPlayer(browser, info, 'حساب');
  const id = `${info.project.name.replace(/[^a-z]/g, '').slice(0, 8)}${Date.now() % 100000}`;
  const email = `${id}@example.com`;
  await p.page.goto('/register');
  await p.page.getByLabel('الإيميل').fill(email);
  await p.page.getByLabel('كلمة السر').fill('very-secret-1');
  await p.page.getByLabel('اسم المستخدم (إنجليزي)').fill(id);
  await p.page.getByLabel('الاسم الظاهر').fill('لاعب التجربة');
  await p.page.getByRole('button', { name: 'سجّل' }).click();
  await expect(p.page).toHaveURL(/\/$/);
  // refresh: still signed in
  await p.page.goto('/me/settings');
  await p.page.reload();
  const reduce = p.page.locator('label', { hasText: 'تقليل الحركة' }).getByRole('switch');
  const before = await reduce.getAttribute('aria-checked');
  await reduce.click();
  await expect(reduce).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  await p.page.waitForTimeout(800);
  await p.page.reload();
  await expect(p.page.locator('label', { hasText: 'تقليل الحركة' }).getByRole('switch')).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  // logout
  await p.page.getByRole('button', { name: 'تسجيل خروج' }).click();
  await expect(p.page).toHaveURL(/\/$/);
  expect(((await (await p.page.request.get('/api/auth/me')).json()) as { user: unknown }).user).toBeNull();
  // wrong password: a clear message; right password: in
  await p.page.goto('/login');
  await p.page.getByLabel('الإيميل').fill(email);
  await p.page.getByLabel('كلمة السر').fill('wrong-password');
  await p.page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(p.page.getByText(/غلط|خطأ/).first()).toBeVisible();
  await p.page.getByLabel('كلمة السر').fill('very-secret-1');
  await p.page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(p.page).toHaveURL(/\/$/);
  await noErrors(info, [p]);
});
