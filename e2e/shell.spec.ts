import { expect, test } from '@playwright/test';

/** The page shell: exactly one #root, the splash inside it is served first and replaced by the app on the first render. */
test('index.html has one #root; the splash is served, then React replaces it', async ({ page, request }) => {
  const html = await (await request.get('/')).text();
  expect(html.match(/id="root"/g)).toHaveLength(1);
  expect(html).toContain('class="ks"');
  await page.goto('/');
  await expect(page.getByTestId('play-now')).toBeVisible();
  expect(await page.locator('[id="root"]').count()).toBe(1);
  await expect(page.locator('.ks')).toHaveCount(0);
});
