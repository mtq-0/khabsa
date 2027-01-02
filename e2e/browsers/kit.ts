import { expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

/**
 * Helpers for the cross-browser suite (playwright.browsers.config.ts). Everything here works the same in Chromium,
 * Edge, Firefox and WebKit: no Chromium-only flags, no fake media devices.
 */
export interface Player {
  ctx: BrowserContext;
  page: Page;
  name: string;
  /** page errors and console errors seen during the test (checked at the end, attached to the report) */
  errors: string[];
  /** unhandled promise rejections in the app */
  unhandled?: string[];
}

/** a new, separate browser session with the project's device settings (viewport, touch, mobile user agent...) */
export async function newPlayer(browser: Browser, info: TestInfo, name: string, extra: Parameters<Browser['newContext']>[0] = {}): Promise<Player> {
  const u = info.project.use;
  const ctx = await browser.newContext({
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    locale: 'ar',
    baseURL: u.baseURL,
    ...extra,
  });
  const errors: string[] = [];
  // promises the app leaves rejected without a handler, reported even across reloads (see noErrors)
  const unhandled: string[] = [];
  await ctx.exposeBinding('__khabsaUnhandled', (_src, msg: string) => void unhandled.push(msg));
  await ctx.addInitScript(() =>
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason as { message?: string } | undefined;
      void (window as unknown as { __khabsaUnhandled: (m: string) => Promise<void> }).__khabsaUnhandled(String(r?.message ?? r));
    }),
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    // resources the test blocks on purpose (offline) and the browser's own noise are not app errors
    // (Firefox logs a font download cut short by a page reload as "download failed ... status=2152398850", NS_BINDING_ABORTED)
    if (m.type() === 'error' && !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|WebSocket connection to .* failed|NS_ERROR_NET|NS_BINDING_ABORTED|status=2152398850|favicon/i.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  return { ctx, page, name, errors, unhandled };
}

export async function guest(p: Player) {
  await p.page.getByLabel('شو اسمك بالخبصة؟').fill(p.name);
  await p.page.getByRole('button', { name: 'يلا نلعب!' }).click();
  await expect(p.page.getByLabel('شو اسمك بالخبصة؟')).toHaveCount(0);
}

/** the room page on phones is split into tabs */
export async function showTab(page: Page, name: RegExp) {
  const tab = page.getByRole('tab', { name });
  if (await tab.isVisible().catch(() => false)) await tab.click();
}

/**
 * WebKit reports every same-origin request that a page navigation cancels as a page error "Fetch API cannot load <url>
 * due to access control checks", even when the app handles the rejection (it is not a CORS problem: the requests are
 * same-origin and the same flows pass in Chromium and Firefox). Those are ignored ONLY when the app left no rejection
 * unhandled, which the page itself reports (newPlayer records `unhandledrejection`).
 */
const WEBKIT_CANCELLED = /^pageerror: .*\/api\/[^ ]* due to access control checks\.$/;

export async function noErrors(info: TestInfo, players: Player[]) {
  const all = players.flatMap((p) => [
    ...p.errors.filter((e) => !(WEBKIT_CANCELLED.test(e) && !(p.unhandled ?? []).length)).map((e) => `${p.name}: ${e}`),
    ...(p.unhandled ?? []).map((e) => `${p.name}: unhandled rejection: ${e}`),
  ]);
  if (all.length) await info.attach('console-errors', { body: all.join('\n'), contentType: 'text/plain' });
  expect(all, all.join('\n')).toEqual([]);
}

export async function shot(info: TestInfo, p: Player, label: string) {
  await info.attach(`${label}-${p.name}`, { body: await p.page.screenshot(), contentType: 'image/png' });
}

/** sideways scrolling, controls sticking out of the screen, tap targets too small on touch screens */
export async function layoutProblems(page: Page, touch: boolean) {
  return page.evaluate((touch) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="button"], [role="tab"]'))) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (!r.width || !r.height || st.visibility === 'hidden' || st.display === 'none' || el.closest('[aria-hidden="true"], .sr-only, [inert]')) continue;
      if (el instanceof HTMLInputElement && ['file', 'checkbox', 'radio', 'range'].includes(el.type) && (r.width < 2 || st.opacity === '0')) continue;
      let sc: HTMLElement | null = el.parentElement;
      let inScroller = false;
      while (sc && sc !== document.body) {
        const ox = getComputedStyle(sc).overflowX;
        if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && sc.scrollWidth > sc.clientWidth + 1) {
          inScroller = true;
          break;
        }
        sc = sc.parentElement;
      }
      const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 30);
      if (!inScroller && (r.right > vw + 1 || r.left < -1)) out.push(`sticks out: "${label}" ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}`);
      if (touch && (r.width < 24 || r.height < 24) && !el.closest('p, li span') && el.tagName !== 'A') out.push(`too small to tap: "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return [...new Set(out)];
  }, touch);
}

/** the emote sound log (fx/quickChatAudio.ts) */
export const emoteSounds = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __khabsaQuipAudio?: { sound: string; source: string; character: number }[] }).__khabsaQuipAudio ?? []).map((e) => `${e.source}:${e.sound}:${e.character}`));

/** the seconds a visible countdown shows */
export async function timerSeconds(page: Page): Promise<number> {
  const t = page.getByRole('timer').locator('visible=true').first();
  await expect(t).toBeVisible();
  return Number((await t.innerText()).trim());
}

/**
 * A real network cut that works the same in every engine. The player's realtime connection runs through the test
 * (Playwright routeWebSocket), so the test can drop it and refuse new ones until the network "comes back"; HTTP goes
 * offline too, and the browser's `offline` / `online` events fire as they do on a real phone or laptop.
 * (Playwright's offline emulation alone leaves open WebSockets alone in Firefox and WebKit.)
 * Call `withNetworkSwitch` before the player opens the app.
 */
export async function withNetworkSwitch(p: Player) {
  let down = false;
  const open = new Set<{ close(o?: { code?: number; reason?: string }): Promise<void> }>();
  await p.ctx.routeWebSocket(/\/socket\.io\//, (ws) => {
    if (down) return void ws.close({ code: 1006, reason: 'offline' });
    const server = ws.connectToServer();
    open.add(ws);
    open.add(server);
    ws.onClose(() => void server.close().catch(() => {}));
    server.onClose(() => void ws.close().catch(() => {}));
  });
  return {
    async off() {
      down = true;
      await p.ctx.setOffline(true);
      for (const c of [...open]) await c.close({ code: 1006, reason: 'offline' }).catch(() => {});
      open.clear();
      await p.page.evaluate(() => window.dispatchEvent(new Event('offline')));
    },
    async on() {
      down = false;
      await p.ctx.setOffline(false);
      await p.page.evaluate(() => window.dispatchEvent(new Event('online')));
    },
  };
}
