import { expect, test } from '@playwright/test';

/** The GitHub Pages edition (the host's browser is the server): a quip travels host -> peer and peer -> host. */
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });
type Entry = { id: string; file: string; source: string };
const audioLog = (p: import('@playwright/test').Page) => p.evaluate(() => ((window as unknown as { __khabsaQuipAudio?: Entry[] }).__khabsaQuipAudio ?? []).map((e) => ({ ...e })));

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
  await peer.page.getByTestId('quip-nice_cheat').click();
  await expect(host.page.getByTestId('quip-card').first()).toContainText('أحلى غش');
  await expect(host.page.getByTestId('quip-card').first().locator('svg.ra-x-nice_cheat')).toBeVisible();
  expect(await host.page.getByTestId('quip-card').first().locator('svg').evaluate((e) => getComputedStyle(e).animationName)).toBe('quipNiceCheat');
  await expect(host.page.getByTestId('players-list').locator('li', { hasText: 'سلمى' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'nice_cheat', { timeout: 3000 });
  await expect(host.page.getByTestId('quip-card').first()).toContainText('سلمى');
  // the peer's own cooldown is enforced by the host's room manager too
  await expect(peer.page.getByTestId('quip-not_me')).toBeDisabled();
  // the spoken phrase: once on the sender, once on the host, no 404 for the clip
  await expect.poll(async () => (await audioLog(peer.page)).map((e) => `${e.source}:${e.file}`)).toEqual(['local:nice-cheat.mp3']);
  await expect.poll(async () => (await audioLog(host.page)).map((e) => `${e.source}:${e.file}`)).toEqual(['remote:nice-cheat.mp3']);
  // host -> peer
  await host.page.getByTestId('quip-scandal').click();
  await expect(peer.page.getByTestId('quip-card').last()).toContainText('فضيحة!');
  await expect(peer.page.getByTestId('quip-card').last()).toHaveAttribute('data-expression', 'scandal');
  expect(await peer.page.getByTestId('quip-card').last().locator('svg').evaluate((e) => getComputedStyle(e).animationName)).toBe('quipScandal');
  await expect(peer.page.getByTestId('players-list').locator('li', { hasText: 'أبو سند' }).locator('.ra-wrap')).toHaveAttribute('data-expression', 'scandal', { timeout: 3000 });
  await expect.poll(async () => (await audioLog(peer.page)).map((e) => `${e.source}:${e.file}`)).toEqual(['local:nice-cheat.mp3', 'remote:scandal.mp3']);
  // all ten work through the host's room manager (the peer sends each, one per cooldown)
  for (const id of ['what_chaos', 'ya_zalameh', 'scandal', 'chill', 'respect', 'dont_believe', 'gotcha', 'king']) {
    await expect(peer.page.getByTestId(`quip-${id}`)).toBeEnabled({ timeout: 6000 });
    await peer.page.getByTestId(`quip-${id}`).click();
    await expect(host.page.locator(`[data-testid="quip-card"][data-quip="${id}"]`).last()).toBeVisible({ timeout: 8000 });
  }
  await host.ctx.close();
  await peer.ctx.close();
});
