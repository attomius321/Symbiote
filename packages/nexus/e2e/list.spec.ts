import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  cacheFolder,
  homeFolder,
  settingsFolder,
  startNexus,
  stopRecorded,
  worktree,
  type Served,
} from './nexus.js';
import {
  field,
  groups,
  inspector,
  pageErrors,
  picked,
  rowNames,
  rows,
  RUNNING,
  scanned,
  tab,
  table,
} from './parts.js';

// NX5 (decisions 908–916): one field over the repositories the nexus knows, paths completing in
// it, the table in its groups and the picked repository's inspector beside it (V119). NX6
// (decisions 925, 926): home scanned at the start and on the button of its head, its folders a tree
// under the groups. Real `symbiote view`s started by the nexus, on a home, a cache and a settings
// folder of the spec's own.

test.describe('The projects window: the table and the inspector (NX5)', () => {
  const cleanup: (() => unknown)[] = [];
  test.afterEach(async () => {
    for (const step of cleanup.splice(0).reverse()) await step();
  });

  /** A home with `projects/` (alpha and beta, repositories; notes, a folder), a cache, settings. */
  function setUp() {
    const home = homeFolder(['alpha', 'beta'], ['notes']);
    const cache = cacheFolder();
    const settings = settingsFolder();
    cleanup.push(
      () => home.remove(),
      () => cache.remove(),
      () => settings.remove(),
      () => stopRecorded(cache.dir),
    );
    return { home, cache: cache.dir, settings };
  }

  async function nexus(cache: string, home: string, config: string): Promise<Served> {
    const served = await startNexus(cache, home, config);
    cleanup.push(() => served.stop());
    return served;
  }

  test('finds a repository by part of its path, the match marked; the inspector follows the pick', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);

    // Home as a tree (decision 926): its first level, scanned at the start.
    await expect(groups(page)).toHaveText(['Home']);
    await expect(rowNames(page)).toHaveText(['projects']);
    await expect(scanned(page)).toContainText('2 repositories in');
    // There is always a pick: the first row, its inspector beside the table.
    await expect(picked(page)).toHaveCount(1);
    await expect(inspector(page).locator('h2')).toHaveText('projects');
    await expect(inspector(page)).toContainText('No git repository here');

    // Any part of the path, folders too: every folder of home's scan, flat, by path. The group's
    // head says how many of how many.
    await field(page).fill('proj');
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    await expect(table(page).locator('mark').first()).toHaveText('proj');
    await field(page).fill('ET');
    await expect(rowNames(page)).toHaveText(['beta']);
    await expect(table(page).locator('.nexus-group-count')).toHaveText('1 of 4');
    await expect(table(page).locator('.nexus-row-name mark')).toHaveText('et');
    await expect(inspector(page).locator('h2')).toHaveText('beta');
    await expect(rows(page).locator(RUNNING)).toHaveCount(0);
    await expect(inspector(page).getByRole('button', { name: 'Open beta' })).toBeVisible();
    await field(page).fill('nothing such');
    await expect(rows(page)).toHaveCount(0);
    await expect(table(page)).toContainText(
      'No project or folder of your home has “nothing such” in its path.',
    );

    // Esc clears; → opens the picked folder, ↑↓ move the pick, the focus staying in the field.
    await field(page).press('Escape');
    await expect(field(page)).toHaveValue('');
    await expect(rowNames(page)).toHaveText(['projects']);
    await field(page).press('ArrowRight');
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    await expect(rows(page).first()).toHaveAttribute('aria-expanded', 'true');
    await field(page).press('ArrowRight');
    await expect(picked(page).locator('.nexus-row-name')).toHaveText('alpha');
    await field(page).press('ArrowDown');
    await expect(picked(page).locator('.nexus-row-name')).toHaveText('beta');
    await expect(inspector(page).locator('h2')).toHaveText('beta');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveAttribute('aria-activedescendant', /.+/);
    // ← goes to the folder holding it, then closes it.
    await field(page).press('ArrowLeft');
    await expect(inspector(page).locator('h2')).toHaveText('projects');
    await field(page).press('ArrowLeft');
    await expect(rowNames(page)).toHaveText(['projects']);
    // The chevron opens it too; a click picks, and opens nothing.
    await rows(page).first().locator('[data-toggle]').click();
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    await rows(page).nth(2).click();
    await expect(inspector(page).locator('h2')).toHaveText('beta');
    await expect(page.locator('.nexus-tabs [role="tab"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('opens a repository with Enter, shows it running, and keeps it under Opened before once stopped', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);

    await field(page).fill('beta');
    await field(page).press('Enter');
    await expect(tab(page, /beta/)).toHaveAttribute('aria-selected', 'true', { timeout: 20_000 });
    await tab(page, 'Projects').click();
    await expect(groups(page)).toHaveText(['Running', 'Home']);
    await field(page).fill('');
    await expect(picked(page).locator('.nexus-row-name')).toHaveText('beta');
    await expect(picked(page).locator(RUNNING)).toBeVisible();
    // Its facts: the folder, the branch, the changes, since when, where it serves.
    await expect(inspector(page).locator('dt')).toHaveText([
      'Folder',
      'Branch',
      'Changes',
      'Running',
      'Serves at',
    ]);
    await expect(inspector(page).locator('dd').nth(2)).toHaveText('None');
    await expect(inspector(page).locator('dd').nth(4)).toHaveText(/^127\.0\.0\.1:\d+$/);
    // Enter on a running one shows its tab.
    await field(page).press('Enter');
    await expect(tab(page, /beta/)).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'Projects').click();

    // Stop, after the question; then beta is one opened before.
    await inspector(page).getByRole('button', { name: 'Stop beta' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(groups(page)).toHaveText(['Opened before', 'Home'], {
      timeout: 15_000,
    });
    await expect(rowNames(page)).toHaveText(['beta', 'projects']);
    expect(errors).toEqual([]);
  });

  test('completes a path: Tab, → into a folder, Backspace after a / up one', async ({ page }) => {
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);

    await field(page).fill('~/pro');
    await expect(groups(page)).toHaveText(['In ~, starting with “pro”']);
    await expect(rowNames(page)).toHaveText(['projects']);
    await expect(page.locator('.nexus-ghost-rest')).toHaveText('jects/');
    await field(page).press('Tab');
    await expect(field(page)).toHaveValue('~/projects/');
    await expect(field(page)).toBeFocused();
    await expect(groups(page)).toHaveText(['In ~/projects']);
    await expect(rowNames(page)).toHaveText(['alpha', 'beta', 'notes']);
    await field(page).press('n');
    await expect(groups(page)).toHaveText([
      'In ~/projects, starting with “n”',
      'Also in ~/projects',
    ]);
    await expect(rowNames(page)).toHaveText(['notes', 'alpha', 'beta']);
    await expect(inspector(page).locator('h2')).toHaveText('notes');
    await field(page).press('ArrowRight');
    await expect(field(page)).toHaveValue('~/projects/notes/');
    await field(page).press('Backspace');
    await expect(field(page)).toHaveValue('~/projects/');
    await field(page).press('Backspace');
    await expect(field(page)).toHaveValue('~/');
    // Open… types ~/ into the field.
    await field(page).fill('alpha');
    await page.getByRole('button', { name: 'Open…' }).click();
    await expect(field(page)).toHaveValue('~/');
    await expect(field(page)).toBeFocused();
    // The address names the folder typed: a reload keeps it.
    await field(page).fill('~/projects/');
    await expect(page).toHaveURL(new RegExp(`#folders:${encodeURIComponent(home.projects)}$`));
    await page.reload();
    await expect(field(page)).toHaveValue('~/projects/');
    await expect(rowNames(page)).toHaveText(['alpha', 'beta', 'notes']);
  });

  test('scans home at the start and when asked only: a folder made meanwhile shows after', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache, settings } = setUp();
    let served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);

    await expect(page.locator('.nexus-welcome')).toContainText('No project is open yet');
    await expect(scanned(page)).toContainText('2 repositories in');
    const scannedAt = () =>
      (JSON.parse(readFileSync(join(cache, 'nexus', 'scan.json'), 'utf8')) as { at: string }).at;
    const at = scannedAt();
    // A repository made after the start: not listed, the list read again every 2 s meanwhile.
    const gamma = join(home.projects, 'gamma');
    mkdirSync(gamma);
    execFileSync('git', ['init', '-q'], { cwd: gamma });
    await field(page).press('ArrowRight');
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    await page.waitForTimeout(4500);
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    expect(scannedAt()).toBe(at);

    await scanned(page).getByRole('button', { name: 'Scan home again' }).click();
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'gamma', 'notes']);
    await expect(scanned(page)).toContainText('3 repositories in');
    expect(scannedAt()).not.toBe(at);

    // The next nexus scans at its start.
    await served.stop();
    served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);
    await expect(scanned(page)).toContainText('3 repositories in');
    expect(errors).toEqual([]);
  });

  test("shows a repository's other checkouts, and what lies beside it", async ({ page }) => {
    const { home, cache, settings } = setUp();
    worktree(
      join(home.projects, 'alpha'),
      join(home.projects, 'alpha.worktrees', 'feature'),
      'feature/x',
    );
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);

    await field(page).fill('alpha');
    await expect(rowNames(page)).toHaveText(['alpha', 'alpha.worktrees', 'feature']);
    await expect(inspector(page).locator('h2')).toHaveText('alpha');
    const checkouts = inspector(page).getByRole('group', { name: 'Checkouts of this repository' });
    await expect(checkouts.locator('.nexus-row-name')).toHaveText(['alpha', 'feature']);
    await expect(checkouts).toContainText('feature/x');
    const beside = inspector(page).getByRole('group', { name: 'Beside it in ~/projects' });
    await expect(beside.locator('.nexus-row-name')).toHaveText([
      'alpha.worktrees',
      'beta',
      'notes',
    ]);
    // A folder of the path lists itself in the table; so does one that lies beside it.
    const path = inspector(page).locator('dd').first();
    await expect(path).toHaveText('~/projects/alpha');
    await path.getByRole('button', { name: 'projects' }).click();
    await expect(field(page)).toHaveValue('~/projects/');
    await expect(groups(page)).toHaveText(['In ~/projects']);
    await beside.getByRole('button', { name: 'notes' }).click();
    await expect(field(page)).toHaveValue('~/projects/notes/');
  });

  test('opens the ⋯ of the picked project: Escape closes it and gives the focus back', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);
    await field(page).fill('beta');
    const more = inspector(page).getByRole('button', { name: 'More actions for beta' });
    await more.click();
    const menu = page.getByRole('menu', { name: 'More actions for beta' });
    await expect(menu.getByRole('menuitem')).toHaveText(['Pin', 'Copy Path']);
    // Its keys: ↓ to the first, ↑ round to the last.
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Pin' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(menu.getByRole('menuitem', { name: 'Copy Path' })).toBeFocused();
    // The table is read every 2 s: the menu stays open over it.
    await page.waitForTimeout(2500);
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();

    await more.click();
    await menu.getByRole('menuitem', { name: 'Copy Path' }).click();
    await expect(inspector(page).getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      join(home.projects, 'beta'),
    );
    // Said for a moment, then it is the ⋯ again.
    await expect(more).toBeVisible({ timeout: 4000 });
  });

  test('/ and Ctrl K put the focus in the field', async ({ page }) => {
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.goto(served.url);
    await expect(rowNames(page)).toHaveText(['projects']);
    await inspector(page).locator('h2').click();
    await expect(field(page)).not.toBeFocused();
    await page.keyboard.press('/');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('');
    await inspector(page).locator('h2').click();
    await page.keyboard.press('Control+k');
    await expect(field(page)).toBeFocused();
  });

  test('stands the table over the inspector in a narrow window', async ({ page }) => {
    const { home, cache, settings } = setUp();
    const served = await nexus(cache, home.dir, settings.dir);
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto(served.url);
    await expect(inspector(page).locator('h2')).toHaveText('projects');
    const over = await table(page).boundingBox();
    const under = await inspector(page).boundingBox();
    expect(over && under && under.y >= over.y + over.height).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      900,
    );
  });
});
