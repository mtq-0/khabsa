import { expect, test } from '@playwright/test';
import sharp from 'sharp';

/**
 * Pictures are re-encoded by the browser (canvas) and the server accepts only that output. This proves a real browser's
 * output passes the server check, for the kinds of files people pick: a phone photo with EXIF/GPS, a PNG with transparency.
 */
test('avatar upload: a phone JPEG with EXIF and a transparent PNG both come out as a clean picture', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('الإيميل').fill('up@example.com');
  await page.getByLabel('كلمة السر').fill('very-secret-1');
  await page.getByLabel('اسم المستخدم (إنجليزي)').fill('up_user');
  await page.getByLabel('الاسم الظاهر').fill('رافع الصور');
  await page.getByRole('button', { name: 'سجّل' }).click();
  await expect(page).toHaveURL(/\/$/);

  const phone = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#2a6' } })
    .jpeg({ quality: 90 })
    .withExif({ IFD0: { Make: 'PhoneCo', Model: 'X', ImageDescription: 'GPS 31.95N 35.93E' } })
    .toBuffer();
  const transparent = await sharp({ create: { width: 300, height: 500, channels: 4, background: { r: 255, g: 45, b: 114, alpha: 0.4 } } }).png().toBuffer();

  await page.goto('/me/settings');
  const input = page.locator('input[type=file]').first();
  for (const [name, mimeType, buffer] of [
    ['phone.jpg', 'image/jpeg', phone],
    ['sticker.png', 'image/png', transparent],
  ] as const) {
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/avatar'));
    await input.setInputFiles({ name, mimeType, buffer });
    const res = await saved;
    expect(res.status(), name).toBe(200);
    const url = ((await res.json()) as { user: { avatarUrl: string } }).user.avatarUrl;
    expect(url).toMatch(/^\/media\/avatars\/[a-f0-9-]{36}\.(webp|jpg)$/);
    const img = await page.request.get(url);
    expect(img.headers()['content-type']).toMatch(/^image\/(webp|jpeg)$/);
    const body = await img.body();
    // nothing of the original file's metadata is left, and it is a small square
    expect(body.includes(Buffer.from('PhoneCo'))).toBe(false);
    const meta = await sharp(body).metadata();
    expect([meta.width, meta.height]).toEqual([256, 256]);
    expect(meta.exif).toBeUndefined();
  }
});
