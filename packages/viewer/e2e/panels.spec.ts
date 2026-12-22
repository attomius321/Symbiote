import { expect, test, type Locator, type Page } from '@playwright/test';
import { graphPage, serveFixture, serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// V34: the sidebar and a workspace's inspector are as wide as the person drags them, by mouse
// or keyboard, within limits that leave the main area and the terminal room; the widths are kept
// in the browser. The diff's own panels: resize.spec.ts.
let running: { stop(): void }[] = [];
const errors: string[] = [];
const serve = async (): Promise<RunningWorkspaces> => {
  const served = await serveWorkspaces();
  running.push(served);
  return served;
};

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  for (const served of running) served.stop();
  running = [];
  expect(errors).toEqual([]);
});

const POLL = { timeout: 12_000 };
const BRANCH = 'feature/add-a-half-function';
const sidenav = (page: Page) => page.getByRole('complementary', { name: 'Pages and workspaces' });
const main = (page: Page) => page.locator('.shell-main');
const sidenavHandle = (page: Page) => page.getByRole('separator', { name: 'Resize sidebar' });
const workspace = (page: Page) => page.getByRole('region', { name: `Workspace ${BRANCH}` });
const inspector = (page: Page) => workspace(page).getByRole('complementary', { name: 'Inspector' });
const terminal = (page: Page) => workspace(page).locator('.workspace-main');
const inspectorHandle = (page: Page) => page.getByRole('separator', { name: 'Resize inspector' });
const history = async (page: Page, url: string) => {
  await page.goto(`${url}history`);
  await expect(page.locator('.commit').first()).toBeVisible();
};
const start = async (page: Page) => {
  await sidenav(page).getByRole('link', { name: 'New Workspace' }).click();
  const form = page.getByRole('region', { name: 'New Workspace' });
  await form.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await form.getByRole('textbox', { name: 'Goal' }).fill('Add a half function');
  await form.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  await expect(form).toBeHidden();
  await expect(inspector(page)).toBeVisible();
};
/** The size the fake agent last printed: its terminal's columns. */
const columns = async (page: Page) => {
  const text = (await workspace(page).locator('.xterm-rows').textContent()) ?? '';
  return Number([...text.matchAll(/\[(\d+)x(\d+)\]/g)].at(-1)?.[1] ?? 0);
};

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

test('drags the sidebar wider and narrower; kept across a reload and while it is hidden', async ({
  page,
}) => {
  const symbiote = await serve();
  await history(page, symbiote.url);
  // 400 px at first since fix/small-fixes (260 from V93): side-panels.spec.ts.
  expect(await width(sidenav(page))).toBe(400);
  const wide = await width(main(page));

  await drag(page, sidenavHandle(page), 60);
  await expect.poll(() => width(sidenav(page))).toBe(460);
  expect(await width(main(page))).toBe(wide - 60);

  await page.reload();
  await expect(page.locator('.commit').first()).toBeVisible();
  expect(await width(sidenav(page))).toBe(460);

  // Hidden, it is away, its handle with it, and the page takes its room (V119; a strip of icons
  // before); shown again, the width it had.
  await page.keyboard.press('[');
  await expect(sidenav(page)).toBeHidden();
  await expect(sidenavHandle(page)).toBeHidden();
  expect(await width(main(page))).toBe(wide + 400);
  await page.keyboard.press('[');
  await expect.poll(() => width(sidenav(page))).toBe(460);

  // A double-click restores the default, and that is kept too.
  await sidenavHandle(page).dblclick();
  await expect.poll(() => width(sidenav(page))).toBe(400);
  await page.reload();
  await expect(page.locator('.commit').first()).toBeVisible();
  expect(await width(sidenav(page))).toBe(400);
});

test('the sidebar stops at 180 and 480 px, and leaves the main area 480 px', async ({ page }) => {
  const symbiote = await serve();
  await history(page, symbiote.url);
  await drag(page, sidenavHandle(page), -500);
  await expect.poll(() => width(sidenav(page))).toBe(180);
  await drag(page, sidenavHandle(page), 1000);
  await expect.poll(() => width(sidenav(page))).toBe(480);

  // A narrow window: 400 px at first too, the main area keeping 520.
  await page.setViewportSize({ width: 920, height: 900 });
  await sidenavHandle(page).dblclick();
  await expect.poll(() => width(sidenav(page))).toBe(400);
  await drag(page, sidenavHandle(page), 1000);
  await expect.poll(() => width(main(page))).toBe(480);
  expect(await width(sidenav(page))).toBe(440);
});

test('resizes the sidebar from the keyboard', async ({ page }) => {
  const symbiote = await serve();
  await history(page, symbiote.url);
  const handle = sidenavHandle(page);
  await handle.focus();
  // 400 px at first since fix/small-fixes (260 since V93, 300 since V79, 264 since V61, 240
  // before).
  await expect(handle).toHaveAttribute('aria-valuenow', '400');
  await expect(handle).toHaveAttribute('aria-valuemin', '180');
  await expect(handle).toHaveAttribute('aria-valuemax', '480');

  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => width(sidenav(page))).toBe(384);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(() => width(sidenav(page))).toBe(320);
  await expect(handle).toHaveAttribute('aria-valuenow', '320');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => width(sidenav(page))).toBe(336);
  await page.keyboard.press('Home');
  await expect.poll(() => width(sidenav(page))).toBe(180);
  await page.keyboard.press('End');
  await expect.poll(() => width(sidenav(page))).toBe(480);
});

test('narrow: the sidebar is a drawer, without a handle', async ({ page }) => {
  const symbiote = await serve();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await expect(sidenavHandle(page)).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(sidenav(page)).toBeVisible();
  await expect(sidenavHandle(page)).toBeHidden();
});

test("a review's list stands in the sidebar's place, as wide as the person made it (V119)", async ({
  page,
}) => {
  const diff = await serveFixture('callers');
  running.push(diff);
  await page.goto(graphPage(diff.url));
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
  const list = page.getByRole('navigation', { name: 'Review' });
  await expect(list).toBeVisible();
  await drag(page, sidenavHandle(page), 60);
  await expect
    .poll(() => main(page).evaluate((el) => Math.round(el.getBoundingClientRect().x)))
    .toBe(460);
  await page.reload();
  await expect(list).toBeVisible();
  expect(await main(page).evaluate((el) => Math.round(el.getBoundingClientRect().x))).toBe(460);

  // One place, one width: the workspaces', on the next page.
  await history(page, new URL('/', diff.url).toString());
  await expect(sidenav(page)).toBeVisible();
  expect(await width(sidenav(page))).toBe(460);
});

test("drags a workspace's inspector wider and narrower; the terminal follows", async ({ page }) => {
  const symbiote = await serve();
  await history(page, symbiote.url);
  await start(page);
  // 340 px at first since fix/small-fixes (300 since V93, decision 885; 256 from V89).
  expect(await width(inspector(page))).toBe(340);
  await expect.poll(() => columns(page), POLL).toBeGreaterThan(0);
  const before = await columns(page);

  // The panel is on the right: dragging its edge left widens it.
  await drag(page, inspectorHandle(page), -144);
  await expect.poll(() => width(inspector(page))).toBe(484);
  // 144 px is 18 cells of 8 px (Geist Mono at 14 px since V85; 16 of 9 px at V61's 15).
  await expect.poll(() => columns(page), POLL).toBe(before - 18);

  await page.reload();
  await expect(inspector(page)).toBeVisible();
  expect(await width(inspector(page))).toBe(484);

  // Hidden and shown again, the width it had.
  await workspace(page).getByRole('button', { name: 'Hide the inspector' }).click();
  await expect(inspector(page)).toBeHidden();
  await expect(inspectorHandle(page)).toHaveCount(0);
  await workspace(page).getByRole('button', { name: 'Show the inspector' }).click();
  await expect.poll(() => width(inspector(page))).toBe(484);

  await inspectorHandle(page).dblclick();
  await expect.poll(() => width(inspector(page))).toBe(340);
});

test("a workspace's inspector stops at 260 px, and leaves the terminal 480 px", async ({
  page,
}) => {
  const symbiote = await serve();
  await history(page, symbiote.url);
  await start(page);
  // 260 px at least since V119: each line is a name and what it says (200 before, a list of files).
  await drag(page, inspectorHandle(page), 500);
  await expect.poll(() => width(inspector(page))).toBe(260);
  await drag(page, inspectorHandle(page), -2000);
  await expect.poll(() => width(terminal(page))).toBe(480);

  // From the keyboard: on the right, the left arrow widens it.
  const handle = inspectorHandle(page);
  await handle.focus();
  await page.keyboard.press('Home');
  await expect.poll(() => width(inspector(page))).toBe(260);
  await expect(handle).toHaveAttribute('aria-valuenow', '260');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => width(inspector(page))).toBe(276);
  await page.keyboard.press('End');
  await expect.poll(() => width(terminal(page))).toBe(480);
});
