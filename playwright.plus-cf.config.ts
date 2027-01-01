import { defineConfig } from '@playwright/test';
import plus from './playwright.plus.config.ts';

/** the PLUS sandbox test against a running Worker (wrangler dev with the MyFatoorah test key in .dev.vars, or staging) */
export default defineConfig({ ...plus, webServer: undefined, use: { ...plus.use, baseURL: process.env.LIVE_URL ?? 'http://localhost:8787' } });
