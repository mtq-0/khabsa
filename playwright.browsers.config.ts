import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

/**
 * The cross-browser suite: the same tests in every browser engine and on phone emulation, plus one "mixed" project
 * where players on different engines share a room. Runs in CI (.github/workflows/ci.yml, job `browsers`) where
 * every browser is installed with its system libraries. Locally: `npx playwright test -c playwright.browsers.config.ts --project=chromium`.
 *
 * What it is NOT: a real iPhone, a real Android phone, or Samsung Internet. WebKit on Linux is the engine Safari uses,
 * with iPhone screen size, touch and user agent; Android emulation is Chromium with a Pixel 7's screen and touch.
 */
const desktop = { viewport: { width: 1366, height: 768 } };
export default defineConfig({
  ...base,
  testDir: 'e2e/browsers',
  testIgnore: undefined,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: { ...base.use, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...desktop }, testIgnore: /mixed/ },
    { name: 'msedge', use: { ...devices['Desktop Edge'], ...desktop, channel: 'msedge' }, testIgnore: /mixed|viewports/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], ...desktop }, testIgnore: /mixed/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], ...desktop }, testIgnore: /mixed/ },
    { name: 'android-chrome', use: { ...devices['Pixel 7'] }, testIgnore: /mixed|viewports/ },
    { name: 'iphone-safari', use: { ...devices['iPhone 14'] }, testIgnore: /mixed|viewports/ },
    { name: 'mixed', testMatch: /mixed/ },
  ],
});
