import { expect, test } from '@playwright/test';
import { setShown, showSide } from './review-page.js';
import { graphPage, serveFixture, type Running } from './symbiote.js';

// Layouts are made in a worker (V8e): the page stays usable while one is made, the canvas keeps
// the last layout until the next arrives, and a view laid out before comes back at once.
let symbiote: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveFixture('callers');
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const symbols = (page: import('@playwright/test').Page) => page.locator('.react-flow__node-symbol');

test('the change list shows while the first layout is made', async ({ page }) => {
  // Hold the worker back: no layout can arrive until it is let through.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/layout-worker*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(graphPage(symbiote.url));

  await expect(page.locator('.layout-pending')).toHaveText('Laying out…');
  await showSide(page, 'Changes');
  await expect(page.locator('.list-item').first()).toBeVisible();
  await expect(symbols(page)).toHaveCount(0);

  release();
  await expect(symbols(page).first()).toBeVisible();
  await expect(page.locator('.layout-pending')).toHaveCount(0);
});

test('a view laid out before comes back at once', async ({ page }) => {
  await page.goto(graphPage(symbiote.url));
  await expect(symbols(page).first()).toBeVisible();
  const all = await symbols(page).count();

  await setShown(page, 'Unchanged code', false);
  await expect.poll(() => symbols(page).count()).toBeLessThan(all);
  await expect(page.locator('.layout-pending')).toHaveCount(0);

  // Watch for the note from now on: back to the first view, it never shows.
  await page.evaluate(() => {
    const flag = globalThis as unknown as { pendingSeen: boolean };
    flag.pendingSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('.layout-pending')) flag.pendingSeen = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await setShown(page, 'Unchanged code', true);
  await expect(symbols(page)).toHaveCount(all);
  expect(
    await page.evaluate(() => (globalThis as unknown as { pendingSeen: boolean }).pendingSeen),
  ).toBe(false);
});

// V119: the canvas is clear until the person asks for the small map, once: this browser keeps it.
test('the small map shows once asked for, and stays as set over a reload', async ({ page }) => {
  await page.goto(graphPage(symbiote.url));
  await expect(symbols(page).first()).toBeVisible();
  const map = page.locator('.react-flow__minimap');
  await expect(map).toHaveCount(0);
  await setShown(page, 'Small map', true);
  await expect(map).toBeVisible();
  // Over the button that shows and hides it, not under or on it.
  const show = page.getByRole('button', { name: 'Show', exact: true });
  const [box, button] = [await map.boundingBox(), await show.boundingBox()];
  expect(box!.y + box!.height).toBeLessThanOrEqual(button!.y);
  expect(box!.x + box!.width).toBeCloseTo(button!.x + button!.width, 0);

  await page.reload();
  await expect(map).toBeVisible();
  await setShown(page, 'Small map', false);
  await expect(map).toHaveCount(0);
  await page.reload();
  await expect(symbols(page).first()).toBeVisible();
  await expect(map).toHaveCount(0);
});
