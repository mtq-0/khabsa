import { expect, test } from '@playwright/test';

/** The GitHub Pages edition (the host's browser is the server): a quip travels host -> peer and peer -> host. */
test('Pages edition: quick quips reach the other peer as character cards, with the cooldown', async ({ browser }) => {
  const mk = async (name: string) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ar' });
    const page = await ctx.newPage();
    return { ctx, page, name };
  };
  const host = await mk('أبو سند');
  const peer = await mk('سلمى');
  const guest = async (p: { page: import('@playwright/test').Page; name: string }) => {
    await p.page.getByLabel('شو اسمك بالخبصة؟').fill(p.name);
    await p.page.getByRole('button', { name: 'يلا نلعب!' }).click();
  };
  await host.page.goto('#/create');
  await guest(host);
  await host.page.getByTestId('create-submit').click();
  await expect(host.page).toHaveURL(/#\/r\/[A-Z2-9]{6}$/);
  const code = host.page.url().split('/').pop()!;
  await peer.page.goto(`#/r/${code}`);
  await guest(peer);
  await expect(host.page.getByTestId('players-list').locator('li')).toHaveCount(2);

  // peer -> host
  await peer.page.getByTestId('quip-qc-4').click();
  await expect(host.page.getByTestId('quip-card').first()).toContainText('أحلى غش');
  await expect(host.page.getByTestId('players-list').locator('li', { hasText: 'سلمى' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'taunt', { timeout: 3000 });
  await expect(host.page.getByTestId('quip-card').first()).toContainText('سلمى');
  // the peer's own cooldown is enforced by the host's room manager too
  await expect(peer.page.getByTestId('quip-qc-1')).toBeDisabled();
  // host -> peer
  await host.page.getByTestId('quip-qc-5').click();
  await expect(peer.page.getByTestId('quip-card').last()).toContainText('فضيحة!');
  await expect(peer.page.getByTestId('quip-card').last()).toHaveAttribute('data-expression', 'drama');
  await expect(peer.page.getByTestId('players-list').locator('li', { hasText: 'أبو سند' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'drama', { timeout: 3000 });
  await host.ctx.close();
  await peer.ctx.close();
});
