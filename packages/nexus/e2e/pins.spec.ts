import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  cacheFolder,
  homeFolder,
  recorded,
  startNexus,
  startView,
  stopRecorded,
  type Served,
} from './nexus.js';

import {
  choose,
  field,
  groups,
  inspector,
  overviewOf,
  pageErrors,
  row,
  rowNames,
  rowsIn,
  RUNNING,
  tab,
  tabs,
} from './parts.js';

// Pins (NX4, decisions 617–620), in the table since NX5 (decisions 908, 909): a pinned repository
// not running is under Pinned, a running one under Running with its pin's mark; a pinned folder and
// a pin whose folder is gone are under Pinned too. Kept in the settings folder from one nexus to the
// next; nothing starts but by the person. Since V119 Pin and Unpin are in the ⋯ of the picked one.
// Real `symbiote view`s, on a home, a cache and a settings folder of the spec's own.

/** A group's row names. */
const namesIn = (page: Page, group: string) => rowsIn(page, group).locator('.nexus-row-name');

test.describe('The projects window: pins', () => {
  const cleanup: (() => unknown)[] = [];
  test.afterEach(async () => {
    for (const step of cleanup.splice(0).reverse()) await step();
  });

  /** A home with `projects/` (alpha and beta, repositories; notes, a folder), a cache, settings. */
  function setUp() {
    const home = homeFolder(['alpha', 'beta'], ['notes']);
    const cache = cacheFolder();
    const config = mkdtempSync(join(tmpdir(), 'symbiote-e2e-nexus-config-'));
    cleanup.push(
      () => home.remove(),
      () => cache.remove(),
      () => rmSync(config, { recursive: true, force: true }),
      () => stopRecorded(cache.dir),
    );
    return { home, cache: cache.dir, config, pinsFile: join(config, 'symbiote', 'nexus.json') };
  }

  async function nexus(cache: string, home: string, config: string): Promise<Served> {
    const served = await startNexus(cache, home, config);
    cleanup.push(() => served.stop());
    return served;
  }

  const pinsIn = (file: string) =>
    (JSON.parse(readFileSync(file, 'utf8')) as { pinned: string[] }).pinned;

  test('keeps a pinned repository under Pinned from one nexus to the next, started only by the person', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache, config, pinsFile } = setUp();
    const first = await startNexus(cache, home.dir, config);
    cleanup.push(() => first.stop());
    // An old Folders address: the folder typed in the field (decision 910).
    await page.goto(`${first.url}#folders:${encodeURIComponent(home.projects)}`);
    await expect(field(page)).toHaveValue('~/projects/');
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
    await expect(tabs(page)).toHaveText(['Projects']);

    // Pinned from its ⋯: under Pinned once the field is cleared, not running.
    await row(page, 'alpha').click();
    await choose(page, 'Pin');
    await field(page).fill('');
    await expect(groups(page)).toHaveText(['Pinned', 'Home']);
    await expect(namesIn(page, 'Pinned')).toHaveText(['alpha']);
    await expect(row(page, 'alpha')).toContainText(
      join(home.projects, 'alpha').replace(home.dir, '~'),
    );
    await expect(row(page, 'alpha').locator(RUNNING)).toHaveCount(0);
    expect(pinsIn(pinsFile)).toEqual([join(home.projects, 'alpha')]);
    await page.waitForTimeout(500);
    expect(recorded(cache)).toEqual([]);

    // Another nexus, the same settings: still pinned, and still nothing runs.
    await first.stop();
    const second = await nexus(cache, home.dir, config);
    await page.goto(second.url);
    await expect(namesIn(page, 'Pinned')).toHaveText(['alpha']);
    await page.waitForTimeout(500);
    expect(recorded(cache)).toEqual([]);

    // The person's start: its inspector. Its tab, then back on Projects under Running, pinned.
    await inspector(page).getByRole('button', { name: 'Open alpha' }).click();
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(recorded(cache)).toHaveLength(1);
    await tab(page, 'Projects').click();
    await expect(groups(page)).toHaveText(['Running', 'Home']);
    await expect(row(page, 'alpha').locator(RUNNING)).toBeVisible();
    await expect(row(page, 'alpha').locator('.nexus-row-pin')).toBeVisible();
    await expect(row(page, 'alpha')).toContainText('None');

    // Stopped: under Pinned again, not running.
    await inspector(page).getByRole('button', { name: 'Stop alpha' }).click();
    await page
      .getByRole('alertdialog', { name: 'Stop alpha?' })
      .getByRole('button', { name: 'Stop', exact: true })
      .click();
    await expect(groups(page)).toHaveText(['Pinned', 'Home']);
    expect(recorded(cache)).toEqual([]);

    // Unpinned: it has run here, so it is one opened before.
    await choose(page, 'Unpin');
    await expect(groups(page)).toHaveText(['Opened before', 'Home']);
    expect(pinsIn(pinsFile)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('pins a running Symbiote: it stays under Running, by name, marked', async ({ page }) => {
    const errors = pageErrors(page);
    const { home, cache, config, pinsFile } = setUp();
    for (const name of ['alpha', 'beta']) {
      const view = await startView(join(home.projects, name), cache);
      cleanup.push(() => view.stop());
    }
    const served = await nexus(cache, home.dir, config);
    await page.goto(served.url);
    await expect(namesIn(page, 'Running')).toHaveText(['alpha', 'beta']);

    await row(page, 'beta').click();
    await choose(page, 'Pin');
    await expect(row(page, 'beta').locator('.nexus-row-pin')).toBeVisible();
    await expect(namesIn(page, 'Running')).toHaveText(['alpha', 'beta']);
    // The focus stays on the ⋯, which has Unpin now.
    const more = inspector(page).getByRole('button', { name: 'More actions for beta' });
    await expect(more).toBeFocused();
    await more.click();
    await expect(page.getByRole('menuitem')).toHaveText(['Unpin', 'Copy Path']);
    await page.keyboard.press('Escape');
    await expect(row(page, 'alpha').locator('.nexus-row-pin')).toHaveCount(0);
    expect(pinsIn(pinsFile)).toEqual([join(home.projects, 'beta')]);
    expect(errors).toEqual([]);
  });

  test('keeps a pinned folder under Pinned, from one nexus to the next; its inspector lists it', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache, config, pinsFile } = setUp();
    const first = await startNexus(cache, home.dir, config);
    cleanup.push(() => first.stop());
    await page.goto(`${first.url}#folders:${encodeURIComponent(home.dir)}`);
    await row(page, 'projects').click();
    await expect(inspector(page).locator('h2')).toHaveText('projects');
    await choose(page, 'Pin');
    await expect(row(page, 'projects').locator('.nexus-row-pin')).toBeVisible();
    expect(pinsIn(pinsFile)).toEqual([home.projects]);

    // Another nexus, the same settings: the pin is there, a folder.
    await first.stop();
    const second = await nexus(cache, home.dir, config);
    await page.goto(second.url);
    await expect(namesIn(page, 'Pinned')).toHaveText(['projects']);
    await expect(row(page, 'projects')).toContainText('~/projects');
    // Under Pinned the group says it, not a mark.
    await expect(row(page, 'projects').locator('.nexus-row-pin')).toHaveCount(0);
    await expect(inspector(page).getByRole('group', { name: 'In ~/projects' })).toContainText(
      'alpha',
    );
    // Go In shows its folders in home's tree (decision 929).
    await inspector(page).getByRole('button', { name: 'Go In: projects' }).click();
    await expect(field(page)).toHaveValue('');
    await expect(namesIn(page, 'Home')).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    await expect(inspector(page).locator('h2')).toHaveText('projects');

    // Unpinned.
    await field(page).fill('');
    await choose(page, 'Unpin');
    // Nothing pinned or known any more: a first run's words, home's tree.
    await expect(page.locator('.nexus-welcome')).toBeVisible();
    await expect(rowNames(page)).toHaveText(['projects', 'alpha', 'beta', 'notes']);
    expect(pinsIn(pinsFile)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('keeps a pin whose folder is gone, says so, and unpins it', async ({ page }) => {
    const errors = pageErrors(page);
    const { home, cache, config, pinsFile } = setUp();
    const gone = join(home.projects, 'gone');
    mkdirSync(join(config, 'symbiote'), { recursive: true });
    writeFileSync(
      pinsFile,
      JSON.stringify({ pinned: [join(home.projects, 'notes'), gone, join(home.projects, 'beta')] }),
    );
    const served = await nexus(cache, home.dir, config);
    await page.goto(served.url);
    await expect(namesIn(page, 'Pinned')).toHaveText(['beta', 'gone', 'notes']);
    await expect(row(page, 'gone')).toContainText('No longer there');

    await row(page, 'gone').click();
    await expect(inspector(page)).toContainText('~/projects/gone is no longer there');
    await inspector(page).getByRole('button', { name: 'Unpin gone' }).click();
    await expect(namesIn(page, 'Pinned')).toHaveText(['beta', 'notes']);
    expect(pinsIn(pinsFile)).toEqual([join(home.projects, 'notes'), join(home.projects, 'beta')]);
    expect(errors).toEqual([]);
  });
});
