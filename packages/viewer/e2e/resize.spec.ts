import { expect, test, type Locator, type Page } from '@playwright/test';
import { showSide } from './review-page.js';
import { graphPage, serveFixture, type Running } from './symbiote.js';

// The review's list, in the sidebar's place (V119, decision 1254), and the detail panel are as wide as
// the reviewer drags them, by mouse or keyboard, within limits that leave the page room; the widths
// are kept in the browser.
let symbiote: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveFixture('detectors');
});

test.afterAll(() => symbiote.stop());

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(graphPage(symbiote.url));
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
});

test.afterEach(() => expect(errors).toEqual([]));

const sidebar = (page: Page) =>
  page.locator('.sidenav', { has: page.getByRole('navigation', { name: 'Review' }) });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Symbol detail' });
// The canvas's pane, which keeps its 240 px beside the details, and the page, its 480 beside the list.
const canvas = (page: Page) => page.getByRole('region', { name: 'The graph' });
const main = (page: Page) => page.locator('.shell-main');
const sidebarHandle = (page: Page) => page.getByRole('separator', { name: 'Resize sidebar' });
const panelHandle = (page: Page) => page.getByRole('separator', { name: 'Resize symbol detail' });

const width = (locator: Locator) =>
  locator.evaluate((el) => Math.round(el.getBoundingClientRect().width));

/** Drags a handle sideways by `dx` pixels. */
async function drag(page: Page, handle: Locator, dx: number): Promise<void> {
  const box = await handle.boundingBox();
  if (!box) throw new Error('handle not drawn');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

/** Opens the first finding's symbol: the detail panel. */
async function openPanel(page: Page): Promise<void> {
  await showSide(page, 'Files');
  await page.locator('.finding-row').first().click();
  await expect(panel(page)).toBeVisible();
}

test('drags both wider and narrower, and remembers their widths', async ({ page }) => {
  // The sidebar's own width: 400 px at first, on every page (V119; the list's own was 360).
  expect(await width(sidebar(page))).toBe(400);
  const wide = await width(main(page));

  await drag(page, sidebarHandle(page), 60);
  await expect.poll(() => width(sidebar(page))).toBe(460);
  expect(await width(main(page))).toBe(wide - 60);

  // The panel is on the right: dragging its edge left widens it.
  // 376 px by default since fix/small-fixes (336 from V93, decision 887; 400 in V90).
  await openPanel(page);
  expect(await width(panel(page))).toBe(376);
  await drag(page, panelHandle(page), -150);
  await expect.poll(() => width(panel(page))).toBe(526);

  // Kept across a reload, and for the next symbol opened.
  await page.reload();
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  expect(await width(sidebar(page))).toBe(460);
  await openPanel(page);
  expect(await width(panel(page))).toBe(526);

  // A double-click restores the default, and that is kept too.
  await sidebarHandle(page).dblclick();
  await expect.poll(() => width(sidebar(page))).toBe(400);
  await panelHandle(page).dblclick();
  await expect.poll(() => width(panel(page))).toBe(376);
  await page.reload();
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  expect(await width(sidebar(page))).toBe(400);
});

test('stops at each one’s narrowest, and leaves the canvas room', async ({ page }) => {
  await drag(page, sidebarHandle(page), -500);
  await expect.poll(() => width(sidebar(page))).toBe(180);

  await openPanel(page);
  await drag(page, panelHandle(page), 400);
  await expect.poll(() => width(panel(page))).toBe(320);

  // As wide as it goes: the canvas keeps two fifths of the page (V119; 240 px until then), and the
  // list, dragged to its widest, takes from both.
  const canvasShare = async () => (await width(canvas(page))) / (await width(main(page)));
  await drag(page, panelHandle(page), -2000);
  await expect.poll(canvasShare).toBeCloseTo(0.4, 2);
  await drag(page, sidebarHandle(page), 2000);
  await expect.poll(() => width(sidebar(page))).toBe(480);
  await expect.poll(canvasShare).toBeCloseTo(0.4, 2);
  expect(await width(canvas(page))).toBeGreaterThan(240);
});

test('resizes from the keyboard', async ({ page }) => {
  const handle = sidebarHandle(page);
  await handle.focus();
  await expect(handle).toHaveAttribute('aria-valuenow', '400');
  await expect(handle).toHaveAttribute('aria-valuemin', '180');

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => width(sidebar(page))).toBe(416);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(() => width(sidebar(page))).toBe(352);
  await expect(handle).toHaveAttribute('aria-valuenow', '352');
  await page.keyboard.press('End');
  await expect.poll(() => width(sidebar(page))).toBe(480);
  await page.keyboard.press('Home');
  await expect.poll(() => width(sidebar(page))).toBe(180);

  // On the right, the left arrow widens the panel.
  await openPanel(page);
  await panelHandle(page).focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => width(panel(page))).toBe(392);
});

test('the selection is in view again once a resize ends', async ({ page }) => {
  await openPanel(page);
  const selected = page.locator('.react-flow__node-symbol', { has: page.locator('.selected') });
  await drag(page, panelHandle(page), -600);
  await expect
    .poll(async () => {
      const node = await selected.boundingBox();
      const view = await canvas(page).boundingBox();
      if (!node || !view) return false;
      // Picked at the reading zoom (V99: this change opens at 0.72): wider than a narrow canvas, a
      // card is centred in it.
      const across =
        node.width <= view.width
          ? node.x >= view.x && node.x + node.width <= view.x + view.width
          : Math.abs(node.x + node.width / 2 - (view.x + view.width / 2)) <= 2;
      return across && node.y >= view.y && node.y + node.height <= view.y + view.height;
    })
    .toBe(true);
});
