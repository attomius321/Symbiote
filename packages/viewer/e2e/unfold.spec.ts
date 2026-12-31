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

// The words of a narrow window's ended past the window: its line is a sign near the end there.
test('an agent’s ask grows from its line on the toolbar, inside the page at any width', async ({
  page,
}) => {
  const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
  const ask = {
    id: 'a1',
    tool: 'clean_up',
    words: 'Clean up 2 workspaces',
    by: { via: 'nucleus' },
    at: minutes(-1),
    until: minutes(9),
    items: [
      { id: 'i1', name: 'feature/discount-code', words: 'merged into main today' },
      { id: 'i2', name: 'fix/cart-total', words: 'merged into main', cant: 'It has new commits' },
    ],
  };
  await page.route('**/api/mcp/asks', (route) => route.fulfill({ json: { asks: [ask] } }));
  const line = page.locator('.asks .capsule');
  const opened = page.locator('.asks .capsule-pop');
  for (const width of [2560, 1440, 1160, 1100, 900, 800]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${symbiote.url}git`);
    await expect(opened).toBeVisible();
    // At rest: as it unfolds it springs a little past its size.
    const from = await growsFrom(opened);
    const [box, own] = await Promise.all([line.boundingBox(), opened.boundingBox()]);
    const { x, width: wide } = (await page.locator('.page-head').boundingBox())!;
    expect(Math.abs(from.x - (box!.x + box!.width / 2)), `from its line, ${width}`).toBeLessThan(2);
    expect(own!.x, `its left, ${width}`).toBeGreaterThanOrEqual(x + 12);
    expect(own!.x + own!.width, `its right, ${width}`).toBeLessThanOrEqual(x + wide - 12);
    // The line has its own room on the toolbar: beside the page's name, not a line under it.
    expect(box!.y, `on the first line, ${width}`).toBeLessThan(20);
  }
});
