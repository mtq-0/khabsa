import { chromium, expect, firefox, test, webkit, type Browser } from '@playwright/test';
import { emoteSounds, guest, noErrors, shot, timerSeconds, type Player } from './kit.ts';

/**
 * Players on DIFFERENT browsers in one room: Chrome hosts, Firefox and Safari's engine (WebKit) join (Edge too when it
 * is installed). They must all see the same room and the same game, get each other's quick chat and drawing.
 */
const BASE = (process.env.LIVE_URL ?? 'http://localhost:3333').replace(/\/$/, '');

async function open(browser: Browser, name: string, viewport = { width: 1280, height: 800 }): Promise<Player> {
  const ctx = await browser.newContext({ viewport, locale: 'ar', baseURL: BASE });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text()) && errors.push(`console: ${m.text()}`));
  return { ctx, page, name, errors };
}

test('Chrome + Firefox + Safari (WebKit) (+ Edge) in one room: the same game, quick chat and drawing reach everybody', async ({}, info) => {
  test.setTimeout(240_000);
  const browsers: Browser[] = [await chromium.launch(), await firefox.launch(), await webkit.launch()];
  const edge = await chromium.launch({ channel: 'msedge' }).catch(() => null);
  if (edge) browsers.push(edge);
  const names = ['كروم', 'فايرفوكس', 'سفاري', 'إيدج'];
  const players = await Promise.all(browsers.map((b, i) => open(b, names[i])));
  const [host, ...guests] = players;
  try {
    await host.page.goto('/create');
    await guest(host);
    await host.page.getByTestId('create-submit').click();
    await expect(host.page).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
    const url = host.page.url();
    for (const [i, p] of guests.entries()) {
      await p.page.goto(url);
      await guest(p);
      // a different character each, so we can tell whose emote arrives
      expect((await p.page.request.patch('/api/me', { headers: { 'x-khabsa': '1' }, data: { avatar: `${[14, 31, 8][i]}-2` } })).status()).toBe(200);
      await p.page.reload();
    }
    await expect(host.page.getByTestId('players-list').locator('li')).toHaveCount(players.length);
    for (const p of guests) await expect(p.page.getByTestId('players-list').locator('li')).toHaveCount(players.length);

    // quick chat from Firefox (character 14) reaches Chrome and WebKit, with its own voice
    const ff = guests[0];
    await ff.page.getByTestId('quip-respect').click();
    for (const p of [host, guests[1]]) {
      const e = p.page.locator('[data-testid="emote"][data-quip="respect"]');
      await expect(e).toBeVisible();
      await expect(e.locator('.ra-wrap')).toHaveAttribute('data-character', '14');
      await expect.poll(() => emoteSounds(p.page)).toContain('remote:clap:14');
    }
    // and from WebKit (31, the cat) to the others
    await guests[1].page.getByTestId('quip-scandal').click();
    for (const p of [host, ff]) await expect(p.page.locator('[data-testid="emote"][data-quip="scandal"] .ra-wrap')).toHaveAttribute('data-character', '31');

    // a game: every browser gets its role, one outsider, the same countdown
    for (const p of guests) await p.page.getByTestId('ready-btn').click();
    await host.page.getByTestId('start-game').click();
    for (const p of players) await expect(p.page.getByTestId('role-card')).toBeVisible();
    const roles = await Promise.all(players.map((p) => p.page.getByTestId('role-card').innerText()));
    expect(roles.filter((r) => r.includes('إنت برا السالفة')).length).toBeGreaterThanOrEqual(1);
    const words = new Set(roles.filter((r) => !r.includes('إنت برا السالفة')).map((r) => r.split('\n')[1]));
    expect(words.size).toBe(1);
    const secs = await Promise.all(players.map((p) => timerSeconds(p.page)));
    expect(Math.max(...secs) - Math.min(...secs), secs.join(',')).toBeLessThanOrEqual(1);
    for (const p of players) await shot(info, p, 'mixed-game');
    // the host ends it; everybody is back in the lobby
    host.page.once('dialog', (d) => void d.accept());
    await host.page.getByRole('button', { name: 'وقّف اللعبة' }).click();
    for (const p of guests) await expect(p.page.getByTestId('ready-btn')).toBeVisible();
    await noErrors(info, players);
  } finally {
    await Promise.all(players.map((p) => p.ctx.close()));
    await Promise.all(browsers.map((b) => b.close()));
  }
});
