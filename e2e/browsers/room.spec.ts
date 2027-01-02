import { expect, test, type Browser, type TestInfo } from '@playwright/test';
import { emoteSounds, goOffline, goOnline, guest, newPlayer, noErrors, shot, showTab, timerSeconds, type Player } from './kit.ts';

/** three separate sessions of this browser in one room: the host creates it, the others join with the code */
async function room(browser: Browser, info: TestInfo) {
  const host = await newPlayer(browser, info, 'المضيف');
  const p2 = await newPlayer(browser, info, 'سلمى');
  // the third player uses the address by IP: Socket.IO's client listens for the browser's "offline" event on every host
  // except "localhost", and real players are never on localhost (see the reconnect test)
  const p3 = await newPlayer(browser, info, 'زيد', { baseURL: (info.project.use.baseURL ?? 'http://localhost:3333').replace('localhost', '127.0.0.1') });
  const all = [host, p2, p3];
  await host.page.goto('/create');
  await guest(host);
  // each one picks a different character for their account
  for (const [i, p] of all.entries()) {
    if (i) {
      await p.page.goto('/join');
      await guest(p);
    }
    expect((await p.page.request.patch('/api/me', { headers: { 'x-khabsa': '1' }, data: { avatar: `${[3, 14, 31][i]}-1` } })).status()).toBe(200);
  }
  await host.page.goto('/create');
  await host.page.getByTestId('create-submit').click();
  await expect(host.page).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  const code = host.page.url().split('/').pop()!;
  for (const p of [p2, p3]) {
    // by typing the code, as people do (lower case, with spaces)
    await p.page.goto('/join');
    await p.page.getByTestId('join-code').fill(` ${code.toLowerCase().slice(0, 3)} ${code.toLowerCase().slice(3)} `);
    await p.page.getByTestId('join-submit').click();
    await expect(p.page).toHaveURL(new RegExp(`/r/${code}$`));
  }
  await showTab(host.page, /اللاعبين/);
  await expect(host.page.getByTestId('players-list').locator('li')).toHaveCount(3);
  return { host, p2, p3, all, code };
}

const close = async (all: Player[]) => Promise.all(all.map((p) => p.ctx.close()));

test('a room: join by code, the same game for everybody with a synchronised timer, quick chat with the sender\'s character and voice, a dialog', async ({ browser }, info) => {
  const { host, p2, p3, all } = await room(browser, info);
  // the invite dialog opens and closes (Escape), the room is still there
  await showTab(host.page, /اللعبة/);
  await host.page.getByTestId('invite-btn').first().click();
  await expect(host.page.getByRole('dialog')).toBeVisible();
  await host.page.keyboard.press('Escape');
  await expect(host.page.getByRole('dialog')).toHaveCount(0);

  // everybody ready, the host starts مين برا السالفة
  for (const p of [p2, p3]) {
    await showTab(p.page, /اللعبة/);
    await p.page.getByTestId('ready-btn').click();
  }
  await expect(host.page.getByTestId('start-game')).toBeEnabled();
  await host.page.getByTestId('start-game').click();
  for (const p of all) {
    await showTab(p.page, /اللعبة/);
    await expect(p.page.getByTestId('role-card')).toBeVisible();
  }
  // exactly one outsider, the others share the word
  const roles = await Promise.all(all.map((p) => p.page.getByTestId('role-card').innerText()));
  expect(roles.filter((r) => r.includes('إنت برا السالفة')).length).toBe(1);
  // the same countdown on every screen (within a second)
  const secs = await Promise.all(all.map((p) => timerSeconds(p.page)));
  expect(Math.max(...secs) - Math.min(...secs), secs.join(',')).toBeLessThanOrEqual(1);
  await Promise.all(all.map((p) => shot(info, p, 'game')));

  // quick chat: Salma's character (14) pops up on the others' screens with its reaction; the sound is its own voice
  await showTab(p2.page, /الشات/);
  await p2.page.getByTestId('quip-gotcha').click();
  for (const p of [host, p3]) {
    const e = p.page.locator('[data-testid="emote"][data-quip="gotcha"]');
    await expect(e).toBeVisible();
    await expect(e.locator('.ra-wrap')).toHaveAttribute('data-character', '14');
    await expect(e).toHaveAttribute('data-reaction', 'laugh');
  }
  await showTab(host.page, /الشات/);
  await expect(host.page.locator('[data-testid="quip-card"][data-quip="gotcha"]')).toBeVisible();
  // sound: Web Audio runs in this browser, and it is character 14's voice on every screen
  await expect.poll(() => emoteSounds(p2.page)).toEqual(['local:laugh:14']);
  await expect.poll(() => emoteSounds(host.page)).toEqual(['remote:laugh:14']);
  // plain chat
  await host.page.getByTestId('chat-input').fill('يلا يا شباب');
  await host.page.getByTestId('chat-input').press('Enter');
  await showTab(p3.page, /الشات/);
  await expect(p3.page.getByTestId('chat-list')).toContainText('يلا يا شباب');
  await noErrors(info, all);
  await close(all);
});

test('refresh, a dropped network and the host leaving: players come back to the same room, a new host takes over', async ({ browser }, info) => {
  const { host, p2, p3, all, code } = await room(browser, info);
  // a refresh keeps the session and the seat
  await p2.page.reload();
  await expect(p2.page).toHaveURL(new RegExp(`/r/${code}$`));
  await showTab(p2.page, /اللاعبين/);
  await expect(p2.page.getByTestId('players-list').locator('li')).toHaveCount(3);
  // the network drops: the others see "disconnected", then the player is back by itself
  await goOffline(p3);
  await showTab(host.page, /اللاعبين/);
  await expect(host.page.getByTestId('players-list')).toContainText('منقطع', { timeout: 60_000 });
  await goOnline(p3);
  await expect(host.page.getByTestId('players-list')).not.toContainText('منقطع', { timeout: 60_000 });
  // the host leaves the room: somebody else becomes the host and can start
  host.page.once('dialog', (d) => void d.accept());
  await host.page.getByRole('button', { name: 'اطلع من الغرفة' }).first().click();
  await expect(host.page).not.toHaveURL(/\/r\//);
  await showTab(p2.page, /اللاعبين/);
  await expect(p2.page.getByTestId('players-list').locator('li')).toHaveCount(2, { timeout: 20_000 });
  await showTab(p2.page, /اللعبة/);
  await showTab(p3.page, /اللعبة/);
  // exactly one of the two is the new host (the start button is the host's)
  await expect
    .poll(async () => (await p2.page.getByTestId('start-game').count()) + (await p3.page.getByTestId('start-game').count()), { timeout: 20_000 })
    .toBe(1);
  await noErrors(info, all);
  await close(all);
});

test('drawing works with this browser\'s pointer / touch input and reaches the other players', async ({ browser }, info) => {
  const a = await newPlayer(browser, info, 'رسام');
  const b = await newPlayer(browser, info, 'مخمن');
  await a.page.goto('/create?game=draw-guess');
  await guest(a);
  await a.page.getByTestId('create-submit').click();
  await expect(a.page).toHaveURL(/\/r\//);
  await b.page.goto(a.page.url());
  await guest(b);
  await showTab(b.page, /اللعبة/);
  await b.page.getByTestId('ready-btn').click();
  await showTab(a.page, /اللعبة/);
  await a.page.getByTestId('start-game').click();
  const drawer = await Promise.race([a, b].map((p) => p.page.getByTestId('draw-choice').first().waitFor({ timeout: 20_000 }).then(() => p)));
  const other = drawer === a ? b : a;
  await drawer.page.getByTestId('draw-choice').first().click();
  const canvas = drawer.page.getByTestId('draw-canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  // a real stroke with this browser's input (mouse on desktop, touch-emulated pointer on phones)
  await drawer.page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await drawer.page.mouse.down();
  for (let i = 1; i <= 12; i++) await drawer.page.mouse.move(box.x + box.width * (0.2 + i * 0.05), box.y + box.height * (0.3 + (i % 3) * 0.08));
  await drawer.page.mouse.up();
  // the guesser's canvas gets ink
  const inked = () =>
    other.page.getByTestId('draw-canvas').evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 16) if (d[i] > 0 && (d[i - 1] < 200 || d[i - 2] < 200 || d[i - 3] < 200)) n++;
      return n;
    });
  await expect.poll(inked, { timeout: 15_000 }).toBeGreaterThan(20);
  await shot(info, other, 'drawing');
  await noErrors(info, [a, b]);
  await Promise.all([a, b].map((p) => p.ctx.close()));
});
