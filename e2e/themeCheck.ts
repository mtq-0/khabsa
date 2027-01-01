/** Shared browser flow: the day / night switch (server and GitHub Pages suites). */
import { expect, type Page } from '@playwright/test';

const lum = (rgb: string) => {
  const m = rgb.match(/[\d.]+/g)!.map(Number);
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Page colors, plus every heading with the solid background really behind it (the hero has its own color in both themes). */
const colors = (page: Page) =>
  page.evaluate(() => {
    const behind = (el: Element | null): string => {
      for (let e = el; e; e = e.parentElement) {
        const bg = getComputedStyle(e).backgroundColor;
        if (bg !== 'transparent' && !/^rgba\(.*, 0(\.\d+)?\)$/.test(bg)) return bg;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const headings = [...document.querySelectorAll('h1, h2')].map((h) => ({ name: h.textContent ?? '', text: getComputedStyle(h).color, bg: behind(h) }));
    return { bg: getComputedStyle(document.body).backgroundColor, headings, theme: document.documentElement.dataset.theme ?? '', meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '' };
  });

const readable = (c: Awaited<ReturnType<typeof colors>>) => {
  expect(c.headings.length).toBeGreaterThan(1);
  for (const h of c.headings) expect(contrast(h.text, h.bg), `${c.theme}: ${h.name} ${h.text} on ${h.bg}`).toBeGreaterThan(7);
};

export async function checkThemeToggle(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const toggle = page.getByTestId('theme-toggle').first();
  await expect(toggle).toBeVisible();

  // night is the default
  let c = await colors(page);
  expect(c.theme).toBe('dark');
  expect(lum(c.bg)).toBeLessThan(0.05);
  readable(c);

  // switch to day: light background, dark readable text, theme-color meta follows
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  c = await colors(page);
  expect(lum(c.bg)).toBeGreaterThan(0.8);
  readable(c);
  expect(c.meta).toBe('#fbf4ee');
  await expect(toggle).toHaveAttribute('aria-label', 'غيّر لوضع الليل');

  // the choice survives a reload, and is applied before the first paint (no dark flash)
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect((await colors(page)).theme).toBe('light');
  await expect(page.getByTestId('theme-toggle').first()).toHaveAttribute('data-theme-now', 'light');

  // and back to night
  await page.getByTestId('theme-toggle').first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  c = await colors(page);
  expect(lum(c.bg)).toBeLessThan(0.05);
  expect(errors).toEqual([]);
}
