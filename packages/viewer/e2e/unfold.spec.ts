import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// What opens unfolds from what was clicked (V119): the point it grows from is its button's middle, or
// the pointer, also where a window's edge moved the panel.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveWorkspaces();
});

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

test.afterAll(() => symbiote.stop());

/** The point of the window a panel grows from, and its box once it is open. */
const growsFrom = (panel: Locator) =>
  panel.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished));
    const box = element.getBoundingClientRect();
    const [x = 0, y = 0] = getComputedStyle(element).transformOrigin.split(' ').map(parseFloat);
    return { x: box.left + x, y: box.top + y, top: box.top, bottom: box.bottom };
  });

/** Opens `button`'s panel and says how far from the button's middle it grows, along the window. */
async function offBy(button: Locator, panel: Locator): Promise<number> {
  const from = await button.boundingBox();
  await button.click();
  await expect(panel).toBeVisible();
  return Math.abs((await growsFrom(panel)).x - ((from?.x ?? 0) + (from?.width ?? 0) / 2));
}

const row = (page: Page) => page.locator('.commit').first();

test("a panel grows from its button: a toolbar's menus and a “?”", async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  await expect(row(page)).toBeVisible();
  const head = page.locator('.page-head');
  const menu = page.getByRole('menu');
  expect(await offBy(head.getByRole('button', { name: 'More actions' }), menu)).toBeLessThan(2);
  await page.keyboard.press('Escape');

  await page.goto(`${symbiote.url}monitor`);
  const help = head.getByRole('button', { name: 'About the Monitor' });
  expect(await offBy(help, page.locator('.help-tip.pinned'))).toBeLessThan(2);
});

test("a row's menu grows from the pointer, up where the window ends under it", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 240 });
  await page.goto(`${symbiote.url}git`);
  await expect(row(page)).toBeVisible();
  const box = await row(page).boundingBox();
  const at = { x: (box?.x ?? 0) + 120, y: (box?.y ?? 0) + 10 };
  await page.mouse.click(at.x, at.y, { button: 'right' });
  const menu = page.getByRole('menu').first();
  await expect(menu).toBeVisible();
  const from = await growsFrom(menu);
  expect(Math.abs(from.x - at.x)).toBeLessThan(2);
  expect(Math.abs(from.y - at.y)).toBeLessThan(2);
});
