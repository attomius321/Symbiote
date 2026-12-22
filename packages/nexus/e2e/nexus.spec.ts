import { expect, test } from '@playwright/test';
import { squareCorners } from '../../viewer/e2e/corners.js';
import {
  cacheFolder,
  homeFolder,
  repository,
  startNexus,
  startView,
  stopRecorded,
  type Served,
} from './nexus.js';
import {
  field,
  frameOf,
  groups,
  inspector,
  overviewOf,
  pageErrors,
  rowNames,
  rows,
  rowsIn,
  RUNNING,
  scanned,
  tab,
  table,
  tabs,
} from './parts.js';

// The projects window (NX1b, V119): real `symbiote view` servers found through their records, as
// tabs of one toolbar beside Projects, the one page of its own: a table of every repository known.

test.describe('Symbiote nexus', () => {
  const cleanup: (() => unknown)[] = [];
  test.afterEach(async () => {
    for (const step of cleanup.splice(0).reverse()) await step();
  });

  /** A repository served by `symbiote view` on the spec's cache, stopped and removed after. */
  async function symbiote(name: string, cache: string): Promise<Served & { dir: string }> {
    const repo = repository(name);
    cleanup.push(() => repo.remove());
    const served = await startView(repo.dir, cache);
    cleanup.push(() => served.stop());
    return { ...served, dir: repo.dir };
  }

  async function nexus(cache: string, home?: string): Promise<Served> {
    const served = await startNexus(cache, home);
    cleanup.push(() => served.stop());
    return served;
  }

  function cacheDir(): string {
    const cache = cacheFolder();
    cleanup.push(() => cache.remove());
    return cache.dir;
  }

  test('lists the running Symbiotes, as tabs; a tab shows its Symbiote in a frame', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const cache = cacheDir();
    const alpha = await symbiote('alpha', cache);
    await symbiote('beta', cache);
    const served = await nexus(cache);
    await page.goto(served.url);

    // Projects: the table, first; what runs, its branch, its changes, when it started.
    await expect(groups(page)).toHaveText(['Running', 'Home']);
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).nth(0)).toContainText('alpha');
    await expect(rows(page).nth(0)).toContainText(alpha.dir);
    await expect(rows(page).nth(0)).toContainText('main');
    await expect(rows(page).nth(0)).toContainText('None');
    await expect(rows(page).nth(0)).toContainText(/\d\d:\d\d$/);
    await expect(rows(page).nth(0).locator(RUNNING)).toBeVisible();
    await expect(rows(page).nth(1)).toContainText('beta');
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
    // Projects first, then the Symbiotes with their dots; a tab's tooltip says where and which branch.
    await expect(tabs(page)).toHaveText(['Projects', 'alpha', 'beta']);
    await expect(tab(page, 'Projects').locator(RUNNING)).toHaveCount(0);
    await expect(tab(page, /alpha/).locator(RUNNING)).toBeVisible();
    await expect(tab(page, /alpha/)).toHaveAttribute('title', `${alpha.dir}\nmain`);
    await expect(page).toHaveTitle('Projects — Symbiote');

    // A Symbiote's tab: its Overview, in a frame of its own.
    await tab(page, /alpha/).click();
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    await expect(page.locator('.nexus-home')).toBeHidden();
    await expect(page).toHaveTitle('alpha · main — Symbiote');
    expect(new URL(page.url()).hash).toBe(`#${encodeURIComponent(alpha.dir)}`);

    // A reload comes back to it.
    await page.reload();
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('keeps a Symbiote loaded while another is shown, and adds no history of its own', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const cache = cacheDir();
    const alpha = await symbiote('alpha', cache);
    const beta = await symbiote('beta', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    const length = await page.evaluate(() => history.length);

    await tab(page, /alpha/).click();
    const alphaFrame = frameOf(page, 'alpha');
    await alphaFrame.getByRole('link', { name: 'Settings' }).click();
    const frame = page.frame({ url: (url) => url.href.startsWith(alpha.url) });
    const onSettings = () => expect.poll(() => frame?.url()).toMatch(/\/settings(\?|$)/);
    await onSettings();
    await frame?.evaluate(() => ((window as unknown as { kept: number }).kept = 1));

    await tab(page, /beta/).click();
    await expect(overviewOf(page, 'beta')).toBeVisible();
    await expect(page.locator(`iframe[title="alpha"]`)).toBeHidden();

    await tab(page, /alpha/).click();
    // The same page, never loaded again: on Settings, with what was left in it.
    await expect(alphaFrame.locator('.page-head h1')).toBeVisible();
    await onSettings();
    expect(await frame?.evaluate(() => (window as unknown as { kept?: number }).kept)).toBe(1);
    expect(page.frames().filter((f) => f.url().startsWith(beta.url))).toHaveLength(1);

    // Switching tabs added no entry; Settings, in alpha's frame, added its own.
    expect(await page.evaluate(() => history.length)).toBe(length + 1);
    expect(errors).toEqual([]);
  });

  test('gives a new Symbiote its tab; one that stops is marked, and comes back', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const cache = cacheDir();
    const alpha = await symbiote('alpha', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    const running = rowsIn(page, 'Running');
    await expect(running).toHaveCount(1);

    // Within the 2 s between reads.
    const gamma = await symbiote('gamma', cache);
    await expect(tab(page, /gamma/)).toBeVisible({ timeout: 4000 });
    await expect(running).toHaveCount(2);
    await tab(page, /gamma/).click();
    await expect(overviewOf(page, 'gamma')).toBeVisible();

    // gamma stops: its tab stays, marked, its frame unloaded.
    await gamma.stop();
    await expect(tab(page, /gamma/)).toHaveText('gammastopped', { timeout: 4000 });
    await expect(tab(page, /gamma/).locator('.nexus-dot.stopped')).toBeVisible();
    await expect(page.locator('.nexus-stopped')).toContainText('gamma stopped');
    await expect(page.locator('iframe[title="gamma"]')).toHaveCount(0);
    await expect(page).toHaveTitle('gamma, stopped — Symbiote');

    // Served again (another port): the same tab takes it back.
    const again = await startView(gamma.dir, cache);
    cleanup.push(() => again.stop());
    await expect(tab(page, /gamma/)).toHaveText('gamma', { timeout: 4000 });
    await expect(tab(page, /gamma/).locator(RUNNING)).toBeVisible();
    await expect(overviewOf(page, 'gamma')).toBeVisible();
    const gammaFrame = page.locator('iframe[title="gamma"]');
    await expect(gammaFrame).toHaveAttribute('data-url', again.url);
    // Framed with an open token (SC1), traded by the framed page for its key: it writes.
    await expect(gammaFrame).toHaveAttribute('src', new RegExp(`^${again.url}#k=[\\w-]{43}$`));
    const framed = page.frame({ url: (url) => url.href.startsWith(again.url) });
    await expect
      .poll(() =>
        framed?.evaluate(async () => {
          const key = localStorage.getItem('symbiote.viewer.key') ?? '';
          const res = await fetch('/api/session', { headers: { 'x-symbiote-key': key } });
          return ((await res.json()) as { page: boolean }).page;
        }),
      )
      .toBe(true);

    // alpha, never opened, stops: its tab just leaves.
    await alpha.stop();
    await expect(tab(page, /alpha/)).toHaveCount(0, { timeout: 4000 });

    // A stopped tab closes, from its page or by its ×.
    await again.stop();
    await expect(tab(page, /gamma/)).toHaveText('gammastopped', { timeout: 4000 });
    await expect(page.getByRole('button', { name: 'Close gamma' })).toBeVisible();
    await page.locator('.nexus-stopped').getByRole('button', { name: 'Close Tab' }).click();
    await expect(tab(page, /gamma/)).toHaveCount(0);
    // Both ran here: they are ones opened before (decision 912).
    await expect(groups(page)).toHaveText(['Opened before', 'Home']);
    await expect(rowNames(page)).toHaveCount(2);
    expect(new URL(page.url()).hash).toBe('');
    expect(errors).toEqual([]);
  });

  test('says when no project is open yet, and how to open one', async ({ page }) => {
    // Home's folders under the words (decision 926).
    const home = homeFolder(['alpha'], ['notes']);
    cleanup.push(() => home.remove());
    const served = await nexus(cacheDir(), home.dir);
    await page.goto(served.url);
    await expect(table(page)).toContainText(
      'No project is open yet' +
        'Pick a folder of your home and open it. One that is no git repository becomes one with ' +
        'git init, after you say yes. Run symbiote view in a repository, and it shows here by ' +
        'itself.',
    );
    await expect(tabs(page)).toHaveText(['Projects']);
    await expect(rowNames(page)).toHaveText(['projects']);
    await expect(scanned(page)).toContainText('1 repository in 4 folders, read at');

    // A home without a folder: the words alone; it can be scanned again.
    const empty = await nexus(cacheDir());
    await page.goto(empty.url);
    await expect(
      table(page).getByRole('heading', { name: 'No project is open yet' }),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(scanned(page)).toContainText('0 repositories in 1 folder, read at');
    await expect(scanned(page).getByRole('button', { name: 'Scan home again' })).toBeVisible();
    await expect(inspector(page)).toHaveText('No project picked');
  });

  test('opens a repository typed by its path; it joins the running ones (decision 908)', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const cache = cacheDir();
    const home = homeFolder(['alpha', 'beta', 'gamma'], ['notes']);
    cleanup.push(() => home.remove());
    cleanup.push(() => stopRecorded(cache));
    const alpha = await startView(`${home.projects}/alpha`, cache);
    cleanup.push(() => alpha.stop());
    const served = await nexus(cache, home.dir);
    await page.goto(served.url);

    const names = rowNames(page);
    // Running, then home's tree (decision 926).
    await expect(names).toHaveText(['alpha', 'projects']);
    // The address names no folder until the person types one.
    expect(new URL(page.url()).hash).toBe('');
    await field(page).fill('~/projects/');
    await expect(names).toHaveText(['alpha', 'beta', 'gamma', 'notes']);
    await expect(rows(page).locator(RUNNING)).toHaveCount(1);
    await field(page).press('ArrowDown');
    await expect(inspector(page).locator('h2')).toHaveText('beta');
    await field(page).press('Enter');
    await expect(tab(page, /beta/)).toHaveAttribute('aria-selected', 'true');
    await expect(overviewOf(page, 'beta')).toBeVisible();

    // beta runs now: back on Projects, under Running with alpha.
    await tab(page, 'Projects').click();
    await expect(groups(page)).toHaveText(['Running', 'Home']);
    await expect(names).toHaveText(['alpha', 'beta', 'projects']);
    expect(errors).toEqual([]);
  });

  test('a framed Symbiote writes, and uses the clipboard, as in a tab of its own', async ({
    page,
    context,
  }) => {
    const errors = pageErrors(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const cache = cacheDir();
    const alpha = await symbiote('alpha', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    await tab(page, /alpha/).click();
    await overviewOf(page, 'alpha').click();
    const framed = page.frame({ url: (url) => url.href.startsWith(alpha.url) });

    // Copied in the frame (its `allow`), by the call its copy buttons make.
    await framed?.evaluate(() => navigator.clipboard.writeText('copied in alpha'));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('copied in alpha');

    // Written from the frame: with its page's key, past the server's own-origin check.
    const written = await framed?.evaluate(async () => {
      const key = localStorage.getItem('symbiote.viewer.key') ?? '';
      const res = await fetch('/api/appearance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1', 'x-symbiote-key': key },
        body: JSON.stringify({ glass: 40 }),
      });
      return { status: res.status, answer: (await res.json()) as unknown };
    });
    expect(written).toMatchObject({ status: 200, answer: { glass: 40 } });
    expect(errors).toEqual([]);
  });

  test('draws its tabs round on the toolbar: one row, one width, the picked one filled', async ({
    page,
  }) => {
    // fix/fix-nexus-top-left: the tabs had taken their look from classes that left the viewer's
    // stylesheet, and fell back to the browser's grey button. They are the page's own now (V119).
    const cache = cacheDir();
    await symbiote('alpha', cache);
    await symbiote('beta', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    await expect(tabs(page)).toHaveCount(3);
    const drawn = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('.nexus-bar')!;
      return {
        bar: bar.getBoundingClientRect().height,
        tabs: [...bar.querySelectorAll<HTMLElement>('[role="tab"]')].map((node) => {
          const box = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            top: box.top,
            height: box.height,
            width: Math.round(box.width),
            ground: style.backgroundColor !== 'rgba(0, 0, 0, 0)',
            border: style.borderTopWidth,
            picked: node.getAttribute('aria-selected') === 'true',
          };
        }),
      };
    });
    // The toolbar is the window's title bar, 52 px with its hairline; the tabs 30, in its middle.
    expect(drawn.bar).toBe(52);
    const one = { top: 10.5, height: 30, width: drawn.tabs[0]?.width, border: '0px' };
    expect(drawn.tabs).toEqual([
      { ...one, picked: true, ground: true },
      { ...one, picked: false, ground: false },
      { ...one, picked: false, ground: false },
    ]);
  });

  test('moves between tabs with the arrow keys', async ({ page }) => {
    const cache = cacheDir();
    await symbiote('alpha', cache);
    await symbiote('beta', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    await expect(tabs(page)).toHaveCount(3);
    await tab(page, 'Projects').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, /alpha/)).toBeFocused();
    await page.keyboard.press('End');
    await expect(tab(page, /beta/)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
  });

  test('finds a project from a Symbiote’s tab: typing goes to Projects, Escape back', async ({
    page,
  }) => {
    // The field is on the toolbar of every tab (V119).
    const cache = cacheDir();
    await symbiote('alpha', cache);
    await symbiote('beta', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    await tab(page, /alpha/).click();
    await expect(overviewOf(page, 'alpha')).toBeVisible();

    // Nothing is picked in sight: a key that moves the pick or acts on it shows the table first.
    await field(page).click();
    await expect(field(page)).toHaveAttribute('aria-expanded', 'false');
    await field(page).press('Enter');
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
    await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(tabs(page)).toHaveCount(3);

    await tab(page, /alpha/).click();
    await field(page).click();
    await field(page).press('Escape');
    await expect(page.locator('iframe[title="alpha"]')).toBeFocused();
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');

    await field(page).pressSequentially('bet');
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
    await expect(rowNames(page)).toHaveText(['beta']);
    await expect(field(page)).toBeFocused();
    await field(page).press('Enter');
    await expect(tab(page, /beta/)).toHaveAttribute('aria-selected', 'true');
    await expect(overviewOf(page, 'beta')).toBeVisible();
  });

  test('has round corners when it floats: Projects, a Symbiote, one that stopped (V119)', async ({
    page,
  }) => {
    const cache = cacheDir();
    const alpha = await symbiote('alpha', cache);
    const served = await nexus(cache);
    await page.goto(served.url);
    await expect(rows(page)).toHaveCount(1);
    expect(await squareCorners(page)).toEqual([]);
    await tab(page, /alpha/).click();
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(await squareCorners(page)).toEqual([]);
    await alpha.stop();
    await expect(page.locator('.nexus-stopped')).toBeVisible();
    expect(await squareCorners(page)).toEqual([]);
  });

  test('is grey behind another window, a Symbiote in front in it too (V119)', async ({ page }) => {
    const cache = cacheDir();
    await symbiote('alpha', cache);
    const served = await nexus(cache);
    // Symbiote's window, as its preload tells the page of it.
    await page.addInitScript(() => {
      if (window.parent !== window) return;
      const app = { platform: 'linux', frame: 'own', maximized: true, window: () => undefined };
      Object.assign(window, { symbioteApp: app });
    });
    await page.goto(served.url);
    await tab(page, /alpha/).click();
    await overviewOf(page, 'alpha').click();
    await expect(page.locator('iframe[title="alpha"]')).toBeFocused();
    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-window-focus');
    // Another window comes in front: with the focus in a frame, no event says so to this page.
    await page.evaluate(() => (document.hasFocus = () => false));
    await expect(html).toHaveAttribute('data-window-focus', 'away');
    await expect(tab(page, /alpha/)).toHaveCSS('opacity', '0.62');
    await page.evaluate(() => (document.hasFocus = () => true));
    await expect(html).not.toHaveAttribute('data-window-focus');
  });
});
