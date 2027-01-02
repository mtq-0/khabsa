import { expect, test } from '@playwright/test';
import { guest, layoutProblems, newPlayer, noErrors, showTab } from './kit.ts';

/** the screen sizes people use, portrait and landscape: every page and a live room must fit, in this browser engine */
const SIZES: [number, number][] = [
  [320, 568],
  [360, 800],
  [375, 812],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];
const PAGES = ['/', '/discover', '/discover/khabsa-court', '/crew', '/me', '/me/settings', '/plus', '/create', '/join'];

for (const [w, h] of SIZES) {
  test(`${w}x${h}: every page and the room fit, nothing overlaps the screen edge`, async ({ browser }, info) => {
    const touch = w < 1024;
    const p = await newPlayer(browser, info, `${w}`, { viewport: { width: w, height: h }, hasTouch: touch && info.project.name !== 'firefox' ? true : undefined, isMobile: undefined });
    await p.page.goto('/create');
    await guest(p);
    const problems: string[] = [];
    for (const path of PAGES) {
      await p.page.goto(path);
      await p.page.waitForLoadState('networkidle');
      for (const x of await layoutProblems(p.page, touch)) problems.push(`${path}: ${x}`);
    }
    await p.page.goto('/create');
    await p.page.getByTestId('create-submit').click();
    await expect(p.page).toHaveURL(/\/r\//);
    await expect(p.page.getByRole('button', { name: 'انسخ رمز الغرفة' })).toBeVisible();
    for (const tab of [/اللعبة/, /الشات/, /اللاعبين/]) {
      await showTab(p.page, tab);
      await p.page.waitForTimeout(250);
      for (const x of await layoutProblems(p.page, touch)) problems.push(`room ${tab.source}: ${x}`);
    }
    await info.attach(`room-${w}x${h}`, { body: await p.page.screenshot(), contentType: 'image/png' });
    expect(problems, problems.join('\n')).toEqual([]);
    await noErrors(info, [p]);
    await p.ctx.close();
  });
}
