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
  await peer.page.getByTestId('quip-tab-taunt').click();
  await peer.page.getByTestId('quip-q-taunt-1').click();
  await expect(host.page.getByTestId('quip-card').first()).toContainText('يا عيب الشوم!');
  await expect(host.page.getByTestId('quip-card').first()).toContainText('سلمى');
  // the peer's own cooldown is enforced by the host's room manager too
  await expect(peer.page.getByTestId('quip-q-taunt-2')).toBeDisabled();
  // host -> peer
  await host.page.getByTestId('quip-tab-drama').click();
  await host.page.getByTestId('quip-q-drama-1').click();
  await expect(peer.page.getByTestId('quip-card').last()).toContainText('ما كنت متوقعها منك!');
  await expect(peer.page.getByTestId('quip-card').last()).toHaveAttribute('data-mood', 'drama');
  await host.ctx.close();
  await peer.ctx.close();
});
