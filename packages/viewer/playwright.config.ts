import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
import { E2E_PAGE_KEY } from './e2e/page-key.js';

// Containers with a preinstalled Chromium (whose revision may not match this Playwright) use it
// directly; CI installs Playwright's own with `playwright install chromium`.
const preinstalled = '/opt/pw-browsers/chromium';

// No spec reads the developer's git config (fix-ci-green): a CI runner has none, so a spec that
// leaned on the developer's identity passed here and failed there. Workers inherit it.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // A state waited for gets 15 s, not Playwright's 5 (AR2): under other workspaces' checks (load
  // 13-16) merges and logs took longer than 5 s to show what they then showed.
  expect: { timeout: 15_000 },
  fullyParallel: false,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    viewport: { width: 1440, height: 900 },
    // Every page writes as the page Symbiote opened (SC1): the harness's servers take this key.
    extraHTTPHeaders: { 'x-symbiote-key': E2E_PAGE_KEY },
    launchOptions: {
      ...(existsSync(preinstalled) ? { executablePath: preinstalled } : {}),
      // The scrollbars the app shows (V119): Playwright hides them, and a pane that scrolls was
      // 10 px narrower for the person than for its spec.
      ignoreDefaultArgs: ['--hide-scrollbars'],
      // Letters as wide as the app draws them (V119): a headless browser rounds each one to whole
      // pixels, so a word cut in Symbiote's window by 1 px was whole in its spec.
      args: ['--font-render-hinting=slight'],
    },
  },
});
