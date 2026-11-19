import type { Page } from '@playwright/test';

// The page key of every symbiote view the e2e harness starts (SC1, decision 930): set as the
// server's `SYMBIOTE_PAGE_KEY` and sent by every spec's page (`playwright.config.ts`), so a spec
// opens any address and writes. The specs of the key itself pass none, and open what Symbiote
// prints or opens.
export const E2E_PAGE_KEY = 'e2e-page-key';

/**
 * Nucleus's key of every symbiote view the harness starts (SC1, decision 931): a spec that plays
 * Nucleus's bridge runs it with this `SYMBIOTE_NUCLEUS_KEY`, as Symbiote's MCP file sets it.
 */
export const E2E_NUCLEUS_KEY = 'e2e-nucleus-key';

/**
 * The page keeps the key in its origin's storage, as a page Symbiote opened does (fix/flaky-e2e-
 * specs): Playwright's `extraHTTPHeaders` (`playwright.config.ts`) reach only a live page's
 * requests, not one it sends as it goes (a draft saved on `pagehide`), which `symbiote view`
 * then refused for want of the key.
 */
export async function keepPageKey(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    try {
      window.localStorage.setItem('symbiote.viewer.key', key);
    } catch {
      // Storage blocked: the headers still carry the key.
    }
  }, E2E_PAGE_KEY);
}
