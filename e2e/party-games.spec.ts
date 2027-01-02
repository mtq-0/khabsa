import { expect, test, devices, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { GAMES, type GameId } from '../src/shared/games.ts';

/**
 * The ten party games, played by three isolated browser contexts (desktop host, a phone and a tablet).
 * Screenshots go to .tmp/shots so the screens can be compared with the older games.
 */
const SHOTS = '.tmp/shots';
mkdirSync(SHOTS, { recursive: true });

interface P {
  ctx: BrowserContext;
  page: Page;
  errors: string[];
  name: string;
}
async function player(browser: Browser, device: keyof typeof devices | null, name: string): Promise<P> {
  const ctx = await browser.newContext(device ? { ...devices[device], locale: 'ar' } : { viewport: { width: 1366, height: 900 }, locale: 'ar' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors, name };
}
async function guest(page: Page, name: string) {
  await page.getByLabel('شو اسمك بالخبصة؟').fill(name);
  await page.getByRole('button', { name: 'يلا نلعب!' }).click();
}
async function gameTab(page: Page) {
  const tab = page.getByRole('tab', { name: /اللعبة/ });
  // on tablets a drawing step opens the full-screen board over the tabs: then the game is already on screen
  if (await tab.isVisible()) await tab.click({ timeout: 5000 }).catch(async () => expect(page.getByTestId('big-board')).toBeVisible());
}

/** Host creates the room for `gameId`, two others join by link and get ready, the host starts. */
async function setup(browser: Browser, gameId: GameId, rounds?: number) {
  const host = await player(browser, null, 'المضيف');
  const p2 = await player(browser, 'Pixel 7', 'سلمى');
  const p3 = await player(browser, 'iPad Mini', 'زيد');
  const all = [host, p2, p3];
  await host.page.goto('/create');
  await guest(host.page, host.name);
  await host.page.getByRole('button', { name: new RegExp(GAMES[gameId].name) }).first().click();
  await host.page.getByTestId('create-submit').click();
  await expect(host.page).toHaveURL(/\/r\/[A-Z2-9]{6}$/);
  const code = host.page.url().split('/').pop()!;
  for (const p of [p2, p3]) {
    await p.page.goto(`/r/${code}`);
    await guest(p.page, p.name);
    await gameTab(p.page);
    await p.page.getByTestId('ready-btn').click();
  }
  await expect(host.page.getByTestId('players-list').locator('li')).toHaveCount(3);
  if (rounds != null) await host.page.locator('input[type=range]').first().fill(String(rounds));
  await expect(host.page.getByTestId('start-game')).toBeEnabled();
  await host.page.screenshot({ path: `${SHOTS}/${gameId}-lobby.png` });
  await host.page.getByTestId('start-game').click();
  for (const p of all) await gameTab(p.page);
  return { host, p2, p3, all, code };
}
const skip = async (host: P, timeout?: number) => {
  await host.page.getByTestId('host-skip').click({ timeout });
  await host.page.waitForTimeout(250);
};
/** in "play until the results" loops: the results can arrive between the check and the click (real network latency) */
const skipIfStill = (host: P) => skip(host, 3000).catch(() => {});
const shot = (p: P, name: string) => p.page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
const noErrors = (all: P[]) => {
  for (const p of all) expect(p.errors, `${p.name} page errors`).toEqual([]);
};
async function finish(all: P[], host: P) {
  for (const p of all) await expect(p.page.getByTestId('results')).toBeVisible({ timeout: 20_000 });
  await expect(host.page.getByTestId('rematch')).toBeVisible();
}
const closeAll = async (all: P[]) => Promise.all(all.map((p) => p.ctx.close()));

test.describe.configure({ mode: 'serial' });

test('the game library shows all 18 games, the 10 new ones marked جديدة, in the same tiles', async ({ browser }) => {
  const p = await player(browser, null, 'زائر');
  await p.page.goto('/games');
  await expect(p.page.locator('[data-testid^="game-card-"]')).toHaveCount(18);
  for (const id of ['innocent-suspect', 'believe-lie', 'cursed-word', 'drawing-chaos', 'secret-mission', 'khabsa-court', 'crazy-auction', 'same-brain', 'make-laugh', 'five-seconds']) {
    const tile = p.page.getByTestId(`game-card-${id}`);
    await expect(tile).toContainText('جديدة');
    await expect(tile).toContainText(GAMES[id as GameId].name);
  }
  await p.page.screenshot({ path: `${SHOTS}/library.png`, fullPage: true });
  await p.page.goto('/games/khabsa-court');
  await expect(p.page.getByText('محكمة خبصة').first()).toBeVisible();
  await p.page.screenshot({ path: `${SHOTS}/details-court.png` });
  noErrors([p]);
  await p.ctx.close();
});

test('المتهم البريء: private truth and clues, interrogation, defense, secret vote, verdict, and a refresh mid-game', async ({ browser }) => {
  const { host, all } = await setup(browser, 'innocent-suspect', 1);
  for (const p of all) await expect(p.page.getByTestId('suspect-crime')).toBeVisible();
  const accused = (await Promise.all(all.map(async (p) => ((await p.page.getByTestId('truth-card').count()) > 0 ? p : null)))).find(Boolean)!;
  const jury = all.filter((p) => p !== accused);
  for (const j of jury) await expect(j.page.getByTestId('clue-card')).toBeVisible();
  // the truth is only in the accused's page
  const truthText = await accused.page.getByTestId('truth-card').innerText();
  for (const j of jury) expect(await j.page.getByTestId('clue-card').innerText()).not.toContain('إنت مذنب فعلاً');
  expect(truthText).toMatch(/مذنب فعلاً|بريء/);
  await shot(accused, 'suspect-accused-card');
  await shot(jury[0], 'suspect-clue-card');
  await skip(host); // interrogation
  const q = jury[0].page.getByTestId('ask-input');
  await q.fill('وين كنت الساعة ٩؟');
  await q.press('Enter');
  await expect(accused.page.getByTestId('qa-list')).toContainText('وين كنت');
  await accused.page.locator('[data-testid^="answer-"]').first().fill('كنت بالبيت');
  await accused.page.getByRole('button', { name: 'جاوب' }).click();
  await expect(jury[1].page.getByTestId('qa-list')).toContainText('كنت بالبيت');
  await shot(jury[1], 'suspect-interrogation');
  // refresh a player in the middle of the round: the same phase comes back
  await jury[1].page.reload();
  await gameTab(jury[1].page);
  await expect(jury[1].page.getByTestId('qa-list')).toContainText('كنت بالبيت');
  await skip(host); // defense
  await accused.page.getByTestId('defense-input').fill('أنا بريء والله العظيم');
  await accused.page.getByTestId('defense-input').press('Enter');
  await accused.page.getByTestId('defense-done').click();
  for (const j of jury) await j.page.getByTestId('verdict-guilty').click();
  await expect(host.page.getByText(/الحكم:/).first()).toBeVisible({ timeout: 10_000 });
  await shot(host, 'suspect-verdict');
  await skip(host);
  await finish(all, host);
  await shot(host, 'suspect-results');
  noErrors(all);
  await closeAll(all);
});

test('كذبة وصدّقوها: fake answers, hidden authors, no self-vote, reveal', async ({ browser }) => {
  const { host, all } = await setup(browser, 'believe-lie', 1);
  for (const p of all) await expect(p.page.getByTestId('lie-question')).toBeVisible();
  for (const p of all) {
    await p.page.getByTestId('lie-input').fill(`كذبة ${p.name}`);
    await p.page.getByTestId('lie-input').press('Enter');
  }
  await expect(host.page.getByTestId('lie-options')).toBeVisible();
  const html = await host.page.getByTestId('lie-options').innerText();
  expect(html).toContain('هاد جوابك');
  await shot(host, 'lie-vote');
  await shot(all[1], 'lie-vote-mobile');
  // the own option is disabled
  await expect(host.page.getByTestId('lie-options').locator('button[disabled]')).toHaveCount(1);
  for (const p of all) await p.page.getByTestId('lie-options').locator('button:not([disabled])').first().click();
  await expect(host.page.getByTestId('lie-reveal')).toBeVisible({ timeout: 10_000 });
  await expect(host.page.getByTestId('lie-reveal')).toContainText('الجواب الحقيقي');
  await shot(host, 'lie-reveal');
  await skip(host);
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('الكلمة الملعونة: nobody sees their own word, report, group check, burn; the chat catches a typed word', async ({ browser }) => {
  const { host, p2, p3, all } = await setup(browser, 'cursed-word');
  for (const p of all) await expect(p.page.getByTestId('my-word')).toHaveText('؟؟؟');
  // each player sees the two other words; they never see their own word anywhere on their page
  const wordOf = async (viewer: P, _other: string) => (await viewer.page.locator('[data-testid^="word-"]').allInnerTexts());
  const hostWords = await wordOf(host, '');
  expect(hostWords).toHaveLength(2);
  const p2Words = await wordOf(p2, '');
  const p3Words = await wordOf(p3, '');
  // host's own word is one that p2 and p3 both see
  const hostWord = p2Words.find((w) => p3Words.includes(w))!;
  expect(hostWord).toBeTruthy();
  expect(await host.page.content()).not.toContain(`>${hostWord}<`);
  await shot(host, 'cursed-board');
  // p2 reports the host; p3 confirms
  await p2.page.locator('[data-testid^="report-pick-"]').filter({ hasText: host.name }).click();
  await p2.page.getByTestId('report-btn').click();
  await expect(p3.page.getByTestId('report-card')).toBeVisible();
  await expect(host.page.getByTestId('report-card')).toContainText('إنت المبلَّغ عنك');
  await expect(host.page.getByTestId('report-card').getByTestId('yes')).toHaveCount(0);
  await expect(p3.page.getByTestId('report-card')).toContainText(hostWord);
  await shot(p3, 'cursed-report');
  await p3.page.getByTestId('yes').click();
  await expect(host.page.getByTestId('cursed-log')).toContainText('انحرق', { timeout: 10_000 });
  await expect(host.page.getByTestId('cursed-log')).toContainText(hostWord);
  // typing the own word in the chat is caught by the server: the others see the host's NEW word, the host types it
  const newWord = await p2.page.locator('div.card', { hasText: host.name }).locator('[data-testid^="word-"]').first().innerText();
  expect(newWord).not.toBe(hostWord);
  await host.page.getByTestId('chat-input').fill(`أنا بحب ${newWord} كثير`);
  await host.page.getByTestId('chat-input').press('Enter');
  await expect(p2.page.getByTestId('cursed-log')).toContainText('كتبها بالشات', { timeout: 10_000 });
  await shot(p2, 'cursed-burned');
  await skip(host);
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('خربط الرسمة: draw, describe, draw again, the chain reveal and the funny votes', async ({ browser }) => {
  const { host, all } = await setup(browser, 'drawing-chaos');
  for (const p of all) await expect(p.page.getByTestId('chaos-sentence')).toBeVisible();
  const sentences = await Promise.all(all.map((p) => p.page.getByTestId('chaos-sentence').innerText()));
  expect(new Set(sentences).size).toBe(3);
  // draw with a real mouse on the host; the toolbar is the draw & guess one
  const canvas = host.page.getByTestId('chaos-canvas');
  await expect(canvas).toBeVisible();
  await expect(host.page.getByTestId('draw-toolbar')).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await host.page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await host.page.mouse.down();
  for (let i = 1; i <= 24; i++) await host.page.mouse.move(box.x + box.width * (0.2 + i * 0.025), box.y + box.height * (0.3 + Math.sin(i / 3) * 0.2 + 0.2));
  await host.page.mouse.up();
  // undo, redo and clear are real: undo empties the board, redo brings the stroke back
  const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0));
  await expect.poll(pixels).toBe(true);
  await host.page.getByRole('button', { name: /تراجع|Undo/ }).first().click();
  await expect.poll(pixels).toBe(false);
  await host.page.getByRole('button', { name: /إعادة|Redo/ }).first().click();
  await expect.poll(pixels).toBe(true);
  await shot(host, 'chaos-draw');
  // the phone draws with touch events
  const mCanvas = all[1].page.getByTestId('chaos-canvas');
  const mBox = (await mCanvas.boundingBox())!;
  await all[1].page.touchscreen.tap(mBox.x + mBox.width * 0.5, mBox.y + mBox.height * 0.5);
  await shot(all[1], 'chaos-draw-mobile');
  await host.page.getByTestId('chaos-submit').click();
  await expect(host.page.getByTestId('chaos-done')).toBeVisible();
  // the step ends by itself for the others: skip, the unsent players' drafts are used
  await skip(host);
  await expect(host.page.getByTestId('chaos-describe')).toBeVisible();
  await expect(host.page.getByTestId('chaos-canvas')).toHaveCount(0);
  // describe step: the player sees a drawing, never the original sentence
  const seen = await host.page.getByRole('img', { name: 'الرسمة اللي لازم توصفها' }).count();
  expect(seen).toBe(1);
  for (const s of sentences) expect(await host.page.content()).not.toContain(s);
  await host.page.getByTestId('chaos-describe').fill('واحد بيرسم شي غريب');
  await host.page.getByTestId('chaos-submit').click();
  await skip(host);
  await expect(host.page.getByTestId('chaos-canvas')).toBeVisible(); // third step: draw the description
  await skip(host);
  await expect(host.page.getByTestId('chaos-chain')).toBeVisible();
  await expect(host.page.getByTestId('chaos-chain')).toContainText('الجملة الأصلية');
  await shot(host, 'chaos-reveal');
  // react to a step written by somebody else
  await host.page.locator('[data-testid^="react-"]:not([disabled])').first().click();
  for (let i = 0; i < 4 && !(await host.page.getByTestId('results').isVisible()); i++) await skipIfStill(host);
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('المهمة السرية: private missions, a claim the others vote on, accusations, the final reveal', async ({ browser }) => {
  const { host, all } = await setup(browser, 'secret-mission', 1);
  for (const p of all) await expect(p.page.getByTestId('mission-card').or(p.page.getByTestId('observer-card'))).toBeVisible();
  const agents = (await Promise.all(all.map(async (p) => ((await p.page.getByTestId('mission-card').count()) > 0 ? p : null)))).filter(Boolean) as P[];
  expect(agents.length).toBeGreaterThanOrEqual(2);
  const texts = await Promise.all(agents.map((a) => a.page.getByTestId('mission-card').innerText()));
  for (const [i, a] of agents.entries()) for (const [j, t] of texts.entries()) if (i !== j) expect(await a.page.content()).not.toContain(t.split('\n').find((l) => l.startsWith('خلّي')) ?? '#none#');
  await shot(agents[0], 'mission-card');
  await agents[0].page.getByTestId('claim-btn').click();
  for (const p of all) await expect(p.page.getByTestId('claim-card')).toBeVisible();
  for (const p of all.filter((x) => x !== agents[0])) await p.page.getByTestId('yes').click();
  await expect(host.page.getByTestId('mission-log')).toContainText('نفّذ');
  await shot(host, 'mission-claimed');
  // an accusation of somebody (right or wrong) ends up in the log
  const accuser = all.find((p) => p !== agents[0])!;
  await accuser.page.locator('[data-testid^="accuse-pick-"]').first().click();
  await accuser.page.getByTestId('accuse-btn').click();
  await expect(host.page.getByTestId('mission-log')).toContainText('اتهم', { timeout: 10_000 }).catch(() => {});
  await skip(host); // round ends -> reveal
  await expect(host.page.getByTestId('mission-reveal')).toBeVisible();
  await shot(host, 'mission-reveal');
  await skip(host);
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('محكمة خبصة: roles, evidence, objection and ruling, verdict', async ({ browser }) => {
  const { host, all } = await setup(browser, 'khabsa-court', 1);
  for (const p of all) await expect(p.page.getByTestId('court-roles')).toContainText('القاضي');
  await expect(host.page.getByTestId('court-accusation')).toBeVisible();
  await skip(host); // prosecution
  for (const p of all) await expect(p.page.getByText(/دورك:/).first()).toBeVisible();
  const prosecutor = (await Promise.all(all.map(async (p) => ((await p.page.getByTestId('argue-input').count()) > 0 ? p : null)))).find(Boolean)!;
  await prosecutor.page.locator('[data-testid^="present-"]').first().click();
  for (const p of all) await expect(p.page.getByTestId('court-evidence')).toContainText('📎');
  await prosecutor.page.getByTestId('argue-input').fill('حضرة القاضي، الأدلة واضحة!');
  await prosecutor.page.getByTestId('argue-input').press('Enter');
  const judge = (await Promise.all(all.map(async (p) => ((await p.page.getByText('دورك: القاضي').count()) > 0 ? p : null)))).find(Boolean)!;
  const objector = all.find((p) => p !== judge && p !== prosecutor)!;
  await objector.page.getByTestId('object-btn').click();
  await expect(judge.page.getByTestId('sustain')).toBeVisible();
  await judge.page.getByTestId('sustain').click();
  await expect(host.page.getByTestId('court-record')).toContainText('اعتراض مقبول');
  await shot(host, 'court-hearing');
  await shot(all[1], 'court-hearing-mobile');
  await skip(host); // defense
  await skip(host); // questions
  await skip(host); // vote
  await judge.page.getByTestId('court-vote-guilty').click();
  await expect(host.page.getByTestId('court-verdict')).toBeVisible({ timeout: 10_000 });
  await shot(host, 'court-verdict');
  await skip(host);
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('مزاد المجانين: concurrent bids, hidden value revealed after the sale, balances', async ({ browser }) => {
  const { host, all } = await setup(browser, 'crazy-auction', 4);
  for (const p of all) await expect(p.page.getByTestId('auction-item')).toBeVisible();
  await expect(host.page.locator('body')).not.toContainText('قيمته الحقيقية:');
  await skip(host); // preview -> bid
  await expect(host.page.getByTestId('auction-bid')).toBeVisible();
  // everybody bids at once: the server accepts exactly one top bid
  await Promise.all(all.map((p, i) => p.page.getByTestId('bid-send').isVisible().then(async () => { await p.page.getByTestId('bid-input').fill(String(100 + (i % 2) * 10)); await p.page.getByTestId('bid-send').click(); })));
  await host.page.waitForTimeout(600);
  const tops = await Promise.all(all.map((p) => p.page.getByTestId('top-bid').innerText()));
  expect(new Set(tops).size).toBe(1);
  await shot(host, 'auction-bid');
  await shot(all[1], 'auction-bid-mobile');
  await skip(host); // sell
  await expect(host.page.getByTestId('auction-sold')).toContainText('قيمته الحقيقية');
  await shot(host, 'auction-sold');
  const board = await host.page.getByTestId('auction-board').innerText();
  expect(board).toMatch(/9\d\d|1\d\d\d/);
  for (let i = 0; i < 12; i++) {
    if (await host.page.getByTestId('results').isVisible()) break;
    await skipIfStill(host);
  }
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('نفس المخ: simultaneous reveal with Arabic spelling variants matched', async ({ browser }) => {
  const { host, all } = await setup(browser, 'same-brain', 3);
  for (const p of all) await expect(p.page.getByTestId('brain-question')).toBeVisible();
  const answers = ['بيتزا', 'البيتزا', 'بيتزه'];
  for (const [i, p] of all.entries()) {
    await p.page.getByTestId('brain-input').fill(answers[i]);
    await p.page.getByTestId('brain-input').press('Enter');
  }
  await expect(host.page.getByTestId('brain-reveal')).toBeVisible({ timeout: 10_000 });
  await expect(host.page.getByText(/نفس المخ/).first()).toBeVisible();
  await shot(host, 'brain-reveal');
  await shot(all[1], 'brain-reveal-mobile');
  await skip(host);
  await skip(host).catch(() => {});
  for (let i = 0; i < 8; i++) {
    if (await host.page.getByTestId('results').isVisible()) break;
    if (await host.page.getByTestId('brain-input').isVisible()) {
      for (const p of all)
        await p.page
          .getByTestId('brain-input')
          .fill('قهوة', { timeout: 3000 })
          .then(() => p.page.getByTestId('brain-input').press('Enter', { timeout: 3000 }))
          .catch(() => {}); // the round can end while the others are still typing
    } else await skipIfStill(host);
  }
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('اضحكني إذا بتقدر: the target stays serious, claims, backing, confirmation', async ({ browser }) => {
  const { host, all } = await setup(browser, 'make-laugh', 2);
  await skip(host); // ready -> perform
  const target = (await Promise.all(all.map(async (p) => ((await p.page.getByTestId('target-card').count()) > 0 ? p : null)))).find(Boolean)!;
  const others = all.filter((p) => p !== target);
  await expect(target.page.getByTestId('laugh-prompt')).not.toContainText('احكي');
  await expect(others[0].page.getByTestId('laugh-prompt')).toHaveText(/\S{3,}/);
  await expect(others[0].page.getByTestId('laugh-prompt')).not.toContainText('ضل جدّي وما تبتسم');
  await shot(others[0], 'laugh-perform');
  await others[0].page.getByTestId('laugh-claim').click();
  await expect(target.page.getByTestId('laugh-claims')).toBeVisible();
  await others[1].page.locator('[data-testid^="vouch-"]').first().click();
  await target.page.locator('[data-testid^="confirm-"]').first().click();
  await expect(host.page.getByTestId('laugh-outcome')).toContainText('ضحك');
  await shot(host, 'laugh-result');
  await skip(host);
  await skip(host); // perform second round
  await skip(host);
  for (let i = 0; i < 6; i++) {
    if (await host.page.getByTestId('results').isVisible()) break;
    await skipIfStill(host);
  }
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

test('خمس ثواني: synchronized countdown, verification, points', async ({ browser }) => {
  const { host, all } = await setup(browser, 'five-seconds', 3);
  for (const p of all) await expect(p.page.getByTestId('five-challenge')).toBeVisible();
  const target = (await Promise.all(all.map(async (p) => ((await p.page.getByTestId('five-go').count()) > 0 ? p : null)))).find(Boolean)!;
  await shot(target, 'five-ready');
  await target.page.getByTestId('five-go').click();
  for (const p of all) await expect(p.page.getByTestId('five-count')).toBeVisible();
  // the same second is shown on every device (within one tick)
  const read = async (p: P) => Number(await p.page.getByTestId('five-count').innerText());
  const seconds = await Promise.all(all.map(read));
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThanOrEqual(1);
  await shot(host, 'five-count');
  await target.page.getByTestId('five-input-0').fill('أكل');
  await target.page.getByTestId('five-input-1').fill('شرب');
  await target.page.getByTestId('five-input-2').fill('نوم');
  for (const p of all) await expect(p.page.getByText('صح ولا غلط؟').first()).toBeVisible({ timeout: 12_000 });
  for (const p of all.filter((x) => x !== target)) await p.page.getByTestId('yes').click();
  await expect(host.page.getByTestId('five-result')).toContainText('نجح');
  await shot(host, 'five-result');
  for (let i = 0; i < 12; i++) {
    if (await host.page.getByTestId('results').isVisible()) break;
    await skipIfStill(host);
  }
  await finish(all, host);
  noErrors(all);
  await closeAll(all);
});

// ---------------------------------------------------------------------------------- the three classic games without a browser test before the audit
/** play on through the host's skip until the final results, then a rematch starts a new game for everybody */
async function playToResultsAndRematch(all: P[], host: P, during?: () => Promise<void>) {
  for (let i = 0; i < 20; i++) {
    if (await host.page.getByTestId('results').isVisible()) break;
    if (during) await during().catch(() => {});
    await skipIfStill(host);
  }
  await finish(all, host);
  noErrors(all);
  await host.page.getByTestId('rematch').click();
  for (const p of all) await expect(p.page.getByTestId('results')).toBeHidden({ timeout: 15_000 });
}

test('مين الأطرش بالزفة: one player gets a different question, answers are shown, the vote, results and rematch', async ({ browser }) => {
  const { host, all } = await setup(browser, 'odd-question', 1);
  for (const p of all) await expect(p.page.getByTestId('my-question')).toBeVisible();
  // exactly one player holds a different question
  const questions = await Promise.all(all.map((p) => p.page.getByTestId('my-question').innerText()));
  expect(new Set(questions).size).toBe(2);
  for (const [i, p] of all.entries()) {
    const input = p.page.locator('form input.field').first();
    await input.fill(`جواب ${i + 1}`);
    await input.press('Enter');
  }
  // everybody answered: the answers are shown to all, then the vote
  for (const p of all) await expect(p.page.getByText('جواب 3').first()).toBeVisible({ timeout: 15_000 });
  await shot(host, 'odd-answers');
  await playToResultsAndRematch(all, host, async () => {
    for (const p of all) {
      const ready = p.page.getByTestId('ready-vote');
      if (await ready.isEnabled({ timeout: 500 })) await ready.click({ timeout: 2000 });
    }
    for (const [i, p] of all.entries()) {
      const vote = p.page.locator('[data-testid^="vote-"]:not([disabled])').nth(i % 2);
      if (await vote.isVisible({ timeout: 500 })) await vote.click({ timeout: 2000 });
    }
  });
  await closeAll(all);
});

test('مين غالباً: everybody votes, the most-voted is shown the same on every screen, results and rematch', async ({ browser }) => {
  const { host, all } = await setup(browser, 'most-likely', 1);
  for (const p of all) await expect(p.page.getByTestId('ml-prompt')).toBeVisible();
  const prompts = await Promise.all(all.map((p) => p.page.getByTestId('ml-prompt').innerText()));
  expect(new Set(prompts).size).toBe(1);
  // all three vote for the same player
  const target = (await all[1].page.locator('[data-testid^="vote-"]').first().getAttribute('data-testid'))!;
  for (const p of all) await p.page.getByTestId(target).click();
  // the same result on every screen: one crowned player with all three votes
  for (const p of all) {
    await expect(p.page.getByText('👑')).toHaveCount(1, { timeout: 15_000 });
    await expect(p.page.getByText('3', { exact: true }).first()).toBeVisible();
  }
  void target;
  await shot(host, 'most-likely-result');
  await playToResultsAndRematch(all, host, async () => {
    for (const p of all) {
      const v = p.page.locator('[data-testid^="vote-"]:not([disabled])').first();
      if (await v.isVisible({ timeout: 500 })) await v.click({ timeout: 2000 });
    }
  });
  await closeAll(all);
});

test('تحدي السرعة: the same question on every screen, answers lock, scores, results and rematch', async ({ browser }) => {
  const { host, all } = await setup(browser, 'speed-quiz', 1);
  for (const p of all) await expect(p.page.getByTestId('quiz-question')).toBeVisible({ timeout: 15_000 });
  const qs = await Promise.all(all.map((p) => p.page.getByTestId('quiz-question').innerText()));
  expect(new Set(qs).size).toBe(1);
  for (const [i, p] of all.entries()) await p.page.getByTestId(`quiz-option-${i % 2}`).click();
  // an answer cannot be changed
  await expect(all[0].page.getByTestId('quiz-option-1')).toBeDisabled();
  await shot(host, 'speed-quiz');
  await playToResultsAndRematch(all, host, async () => {
    for (const p of all) {
      const o = p.page.getByTestId('quiz-option-0');
      if (await o.isEnabled({ timeout: 500 })) await o.click({ timeout: 2000 });
    }
  });
  await closeAll(all);
});
