import { expect, test } from '@playwright/test';

/** Real MyFatoorah sandbox: register, subscribe weekly, pay with a test card, come back verified, see history, cancel. */
test('KHABSA PLUS: real sandbox checkout, server-side verification, status, history and cancel', async ({ page }) => {
  test.skip(!process.env.MYFATOORAH_API_KEY, 'set MYFATOORAH_API_KEY to a MyFatoorah test key');
  test.setTimeout(180_000);
  const id = Date.now().toString(36);
  await page.goto('/register');
  await page.locator('#email').fill(`plus-${id}@khabsa.test`);
  await page.locator('#pw').fill('plus-test-password-1');
  await page.locator('#un').fill(`plus_${id}`);
  await page.locator('#dn').fill('مشترك تجربة');
  await page.locator('form button[type=submit]').last().click();
  await expect(page).not.toHaveURL(/\/register/, { timeout: 15_000 });

  await page.goto('/plus');
  await expect(page.getByTestId('plan-weekly')).toContainText('1.49');
  await expect(page.getByTestId('plan-monthly')).toContainText('4.99');
  await page.getByTestId('buy-weekly').click();
  // MyFatoorah's own page (the card is never entered on KHABSA)
  await page.waitForURL(/myfatoorah\.com/i, { timeout: 30_000 });
  await page.fill('#cardholdername', 'KHABSA TEST');
  await page.fill('#cardnumber', '5123450000000008');
  await page.fill('#expirationdate', '0139');
  // the security-code field can live in the gateway's iframe
  let cvvDone = false;
  for (const f of page.frames()) {
    const c = f.getByRole('textbox', { name: /CVV|Security Code/i }).first();
    if (await c.isVisible().catch(() => false)) {
      await c.fill('100');
      cvvDone = true;
      break;
    }
  }
  expect(cvvDone).toBe(true);
  await page.getByRole('button', { name: /Pay Now|ادفع/ }).click();
  // 3-D Secure test page (if shown), then back to /api/plus/callback -> /plus
  for (let i = 0; i < 40 && !/localhost:3334\/plus/.test(page.url()); i++) {
    for (const f of page.frames()) {
      const b = f.locator('input[type=submit], button:has-text("Submit")').first();
      if (await b.isVisible().catch(() => false)) await b.click().catch(() => {});
    }
    await page.waitForTimeout(1500);
  }
  await expect(page).toHaveURL(/localhost:3334\/plus/, { timeout: 30_000 });
  await expect(page.getByTestId('plus-status')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('plus-history')).toContainText('مدفوع');
  const st = await (await page.request.get('/api/plus')).json();
  expect(st.active).toBe(true);
  expect(st.subscription.plan).toBe('weekly');
  expect(st.payments[0]).toMatchObject({ status: 'paid', amount: 1.49 });
  if (st.subscription.autoRenew) {
    page.once('dialog', (d) => void d.accept());
    await page.getByTestId('plus-cancel').click();
    await expect(page.getByTestId('plus-state')).toContainText('ملغي');
  }
});
