import { expect, test, type Browser, type Page } from '@playwright/test';
import { serveFixture, serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Symbiote's window has no title bar of its own (N1c; V119, decision 1254): the toolbar and the
// sidebar's top are it. So it shows a page as a browser does, all of it where it is there; only the
// window's buttons are added, before what stands first at its left. The app is Chromium with its
// preload's `window.symbioteApp`, which look.js reads before the first paint; a fake stands in for
// it here, on Linux's own frame (N1d). The real app's own specs are app.spec.ts (Electron, Xvfb).

const BAR = 52;

let running: { stop(): void }[] = [];
const errors: string[] = [];

test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
  for (const served of running) served.stop();
  running = [];
  expect(errors).toEqual([]);
});

const serve = async (): Promise<RunningWorkspaces> => {
  const served = await serveWorkspaces();
  running.push(served);
  return served;
};

/**
 * A page of its own, as a browser shows it or (`app`) as Symbiote's window does. Nothing moves in
 * it: a wheel that turns is drawn elsewhere at each look.
 */
async function open(browser: Browser, app: boolean, width = 1440): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
  });
  if (app) {
    await context.addInitScript(() => {
      Object.assign(window, {
        symbioteApp: {
          platform: 'linux',
          frame: 'own',
          maximized: false,
          titleBar: () => undefined,
          window: () => undefined,
          onWindowState: () => () => undefined,
        },
      });
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  return page;
}

/** What `selector` finds that is drawn: each element and where, in whole pixels. */
async function drawn(page: Page, selector: string): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(
    (selector) =>
      [...document.querySelectorAll(`:is(${selector}):not(svg *)`)].flatMap((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        if (width === 0 || height === 0) return [];
        const name = [element.localName, ...element.classList].join('.');
        return `${name} ${[x, y, width, height].map(Math.round).join(' ')}`;
      }),
    selector,
  );
}

/** The app draws all that `selector` finds where the browser does; looked at again as it changes. */
async function expectSame(inBrowser: Page, inApp: Page, selector: string): Promise<void> {
  await expect(async () => {
    const [seen, shown] = await Promise.all([drawn(inBrowser, selector), drawn(inApp, selector)]);
    expect(seen.length).toBeGreaterThan(5);
    expect(shown).toEqual(seen);
  }).toPass({ timeout: 15_000 });
}

/** The page: its toolbar, its panes. */
const PAGE = '.shell-main, .shell-main *';
/** Without its toolbar, whose words make room for the window's buttons with the sidebar away. */
const PANES = `:is(${PAGE}):not(.page-head *)`;
/** The sidebar, but for the project's name, or a page's way back in its place: they make room for
    the window's buttons with it there. */
const SIDEBAR =
  '.sidenav, .sidenav *:not(.window-buttons, .window-buttons *, .sidenav-brand, .sidenav-brand *, .page-sidebar-back, .page-sidebar-back *)';

const buttons = (page: Page) => page.getByRole('group', { name: 'Window', exact: true });
/** Where the window's three are drawn: each a circle of 12 px, 20 px apart. */
const circles = (page: Page) => drawn(page, '.window-buttons svg');
const THERE = ['svg 20 20 12 12', 'svg 40 20 12 12', 'svg 60 20 12 12'];

test('a workspace: the browser’s page, its terminals’ tabs, the project’s name after the buttons', async ({
  browser,
}) => {
  const symbiote = await serve();
  const inBrowser = await open(browser, false);
  await inBrowser.goto(symbiote.url);
  await inBrowser.evaluate(async () => {
    const response = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ branch: 'feature/add-clamp', brief: 'Add clamp.', planFirst: false }),
    });
    if (!response.ok) throw new Error(await response.text());
  });
  const address = `${symbiote.url}?branch=feature%2Fadd-clamp`;
  await inBrowser.goto(address);
  await inBrowser.getByRole('button', { name: 'More actions' }).first().click();
  await inBrowser.getByRole('menuitem', { name: 'New Terminal' }).click();
  await expect(inBrowser.getByRole('tab', { name: 'Shell 1' })).toBeVisible();

  const inApp = await open(browser, true);
  for (const page of [inBrowser, inApp]) {
    await page.goto(address);
    // Its shell, which writes nothing more, under the tabs of its two terminals.
    await page.getByRole('tab', { name: 'Shell 1' }).click();
    await expect(page.locator('.agent-terminal .xterm-rows').last()).toContainText('shell$');
  }
  // Not xterm's own: it sizes itself again as its font comes.
  await expectSame(inBrowser, inApp, `:is(${PAGE}):not(.xterm *)`);
  await expectSame(inBrowser, inApp, SIDEBAR);
  // The name's 20 px from the window's edge are the buttons' in the app.
  const name = (page: Page) => page.locator('.sidenav-brand').boundingBox();
  expect(await name(inBrowser)).toMatchObject({ x: 20 });
  expect(await circles(inApp)).toEqual(THERE);
  expect(await name(inApp)).toMatchObject({ x: 90 });
});

test('the window’s buttons stay where they are as the sidebar goes; nothing outside the toolbar’s 52 px', async ({
  browser,
}) => {
  const symbiote = await serve();
  const page = await open(browser, true);
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  const outside = () =>
    page.locator('.sidenav-top, .page-head').evaluateAll(
      (bars, height) =>
        bars.flatMap((bar) => {
          const { top, bottom } = bar.getBoundingClientRect();
          if (bottom === 0) return [];
          return top !== 0 || bottom !== height
            ? [`${bar.className} ${top}–${bottom}`]
            : [...bar.querySelectorAll('*')].flatMap((child) => {
                const box = child.getBoundingClientRect();
                const out = box.height > 0 && (box.top < top || box.bottom > bottom);
                return out ? [`${child.localName}.${child.getAttribute('class')}`] : [];
              });
        }),
      BAR,
    );
  expect(await outside()).toEqual([]);
  expect(await circles(page)).toEqual(THERE);
  await page.getByRole('button', { name: 'Hide the sidebar' }).click();
  await expect(page.locator('.page-head').getByRole('group', { name: 'Window' })).toBeVisible();
  await expect(buttons(page)).toHaveCount(1);
  expect(await circles(page)).toEqual(THERE);
  expect(await outside()).toEqual([]);
  // The page's name, in the toolbar, is the window's title too, for the taskbar.
  await page.keyboard.press('s');
  await expect(page).toHaveTitle(/^Settings · .+ — Symbiote$/);
});

test('every page of the shell: the browser’s page', async ({ browser }) => {
  test.setTimeout(120_000);
  const symbiote = await serve();
  const inBrowser = await open(browser, false);
  const inApp = await open(browser, true);
  for (const path of [
    'overview',
    'live',
    'nucleus',
    'git',
    'skills',
    'monitor',
    'issues',
    'workspace-history',
    'settings',
    'start',
  ]) {
    await test.step(path, async () => {
      for (const page of [inBrowser, inApp]) {
        await page.goto(symbiote.url + path);
        await expect(page.locator('.page-head h1')).toBeVisible();
        // The first window starts Nucleus; the second shares it once it runs.
        if (path !== 'nucleus') continue;
        await expect(page.locator('.xterm-rows').first()).toContainText('Fake Claude Code');
      }
      await expectSame(inBrowser, inApp, PAGE);
      await expectSame(inBrowser, inApp, SIDEBAR);
      if (path !== 'settings') return;
      // The way back over Settings' list: after the window's buttons, as the project's name is.
      const back = (page: Page) => page.locator('.page-sidebar-back .back-button').boundingBox();
      expect(await back(inBrowser)).toMatchObject({ x: 10, y: 12, height: 28 });
      expect(await back(inApp)).toMatchObject({ x: 90, y: 12, height: 28 });
    });
  }
});

test('narrow: the button that shows the sidebar after the window’s; the sidebar from the window’s top', async ({
  browser,
}) => {
  const symbiote = await serve();
  const inBrowser = await open(browser, false, 800);
  const inApp = await open(browser, true, 800);
  for (const page of [inBrowser, inApp]) {
    await page.goto(`${symbiote.url}git`);
    await expect(page.locator('.commit').first()).toBeVisible();
  }
  await expectSame(inBrowser, inApp, PANES);
  const show = (page: Page) => page.getByRole('button', { name: 'Show the sidebar' });
  const own = await buttons(inApp).boundingBox();
  expect((await show(inApp).boundingBox())?.x).toBeGreaterThanOrEqual(
    (own?.x ?? 0) + (own?.width ?? 0),
  );
  for (const page of [inBrowser, inApp]) await show(page).click();
  await expectSame(inBrowser, inApp, SIDEBAR);
  const drawer = inApp.locator('.sidenav').first();
  expect(await drawer.boundingBox()).toMatchObject({ x: 0, y: 0, height: 900 });
  await expect(drawer.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
});

test('a diff of symbiote view: the browser’s page, the window’s buttons at its left', async ({
  browser,
}) => {
  const diff = await serveFixture('callers');
  running.push(diff);
  const inBrowser = await open(browser, false);
  const inApp = await open(browser, true);
  for (const page of [inBrowser, inApp]) {
    await page.goto(diff.url);
    await expect(page.getByLabel('Files', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    });
  }
  await expectSame(inBrowser, inApp, PANES);
  await expect(buttons(inApp)).toHaveCount(1);
  expect(await circles(inApp)).toEqual(THERE);
});
