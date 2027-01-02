import { expect, test, type Page } from '@playwright/test';

/**
 * Every page and the room at phone, tablet and desktop sizes: no sideways scrolling, nothing sticking out of the
 * screen, buttons big enough to tap on touch screens, and no errors in the console.
 */
const SIZES = [
  { name: 'small-phone', width: 360, height: 740, touch: true },
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'tablet', width: 768, height: 1024, touch: true },
  { name: 'laptop', width: 1280, height: 800, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
];
const PAGES = ['/', '/discover', '/discover/outsider-word', '/discover/khabsa-court', '/crew', '/me', '/me/settings', '/plus', '/create', '/join', '/login', '/register', '/packs'];

async function layoutProblems(page: Page, touch: boolean) {
  return page.evaluate((touch) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="button"], [role="tab"]'))) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (!r.width || !r.height || st.visibility === 'hidden' || st.display === 'none' || el.closest('[aria-hidden="true"], .sr-only, [inert]')) continue;
      // hidden inputs behind styled labels (file pickers, checkboxes drawn by CSS) are fine
      if (el instanceof HTMLInputElement && (el.type === 'file' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'range') && (r.width < 2 || st.opacity === '0')) continue;
      // inside a sideways-scrolling row (carousels, chips): scrolled, not clipped
      let scroller: HTMLElement | null = el.parentElement;
      let inScroller = false;
      while (scroller && scroller !== document.body) {
        const ox = getComputedStyle(scroller).overflowX;
        if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && scroller.scrollWidth > scroller.clientWidth + 1) {
          inScroller = true;
          break;
        }
        scroller = scroller.parentElement;
      }
      const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 30);
      if (!inScroller && (r.right > vw + 1 || r.left < -1)) out.push(`sticks out: "${label}" ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}`);
      if (touch && (r.width < 24 || r.height < 24) && !el.closest('p, li span') && el.tagName !== 'A') out.push(`too small to tap: "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return [...new Set(out)];
  }, touch);
}

for (const size of SIZES) {
  test(`every page fits the screen: ${size.name} ${size.width}px`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, locale: 'ar', hasTouch: size.touch, isMobile: size.touch && size.width < 700 });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text()) && errors.push(m.text()));
    // a guest session, so the pages that need one show their real content
    await page.goto('/create');
    await page.getByLabel('شو اسمك بالخبصة؟').fill('فاحص');
    await page.getByRole('button', { name: 'يلا نلعب!' }).click();
    await expect(page.getByTestId('create-submit')).toBeVisible();
    const problems: string[] = [];
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(300);
      for (const p of await layoutProblems(page, size.touch)) problems.push(`${path}: ${p}`);
    }
    // the room: lobby with the game picker, chat and players
    await page.goto('/create');
    await page.getByTestId('create-submit').click();
    await expect(page).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
    await expect(page.getByRole('button', { name: 'انسخ رمز الغرفة' })).toBeVisible();
    await page.waitForTimeout(500);
    for (const p of await layoutProblems(page, size.touch)) problems.push(`room: ${p}`);
    expect(problems, problems.join('\n')).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
