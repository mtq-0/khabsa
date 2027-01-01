import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

/**
 * KHABSA PLUS against the REAL MyFatoorah sandbox (https://apitest.myfatoorah.com), with a test card.
 * Opt-in and needs internet: MYFATOORAH_API_KEY=<test key> npx playwright test -c playwright.plus.config.ts
 * The key is read from the environment only (MyFatoorah publishes its demo key at docs.myfatoorah.com/docs/test-token).
 */
const PORT = 3334;
export default defineConfig({
  ...base,
  testIgnore: undefined,
  testMatch: /plus-myfatoorah\.spec\.ts/,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    ...(base.webServer as object),
    command: 'node src/server/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    env: {
      ...((base.webServer as { env?: Record<string, string> } | undefined)?.env ?? {}),
      PORT: String(PORT),
      PUBLIC_URL: `http://localhost:${PORT}`,
      STORAGE_DIR: '.tools/e2e-plus-storage',
      MYFATOORAH_API_KEY: process.env.MYFATOORAH_API_KEY ?? '',
      MYFATOORAH_API_BASE: 'https://apitest.myfatoorah.com',
      // the sandbox account is in KWD
      MYFATOORAH_CURRENCY: 'KWD',
      PLUS_SALES_ENABLED: 'true',
    },
  },
});
