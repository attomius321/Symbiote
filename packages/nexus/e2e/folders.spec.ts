import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  cacheFolder,
  homeFolder,
  recorded,
  startNexus,
  stopRecorded,
  type Served,
} from './nexus.js';

import {
  field,
  groups,
  inspector,
  overviewOf,
  pageErrors,
  row,
  rowNames,
  RUNNING,
  tab,
} from './parts.js';

// This PC's folders (NX2): a Symbiote opened in one, stopped and started again, with real
// `symbiote view`s started by the nexus, on a home and a cache of the spec's own. Since NX5 a
// folder is typed in the field (decision 910): its repositories (the end of the way down, decision
// 554) and folders are rows, the picked one's inspector opens it. Its keys and the address kept by
// a reload are list.spec.ts's.

/** Picks a repository listed, then opens its Symbiote from its inspector. */
async function openIn(page: Page, name: string): Promise<void> {
  await row(page, name).click();
  await expect(inspector(page).locator('h2')).toHaveText(name);
  await inspector(page)
    .getByRole('button', { name: `Open ${name}` })
    .click();
}

test.describe('The projects window: folders', () => {
  const cleanup: (() => unknown)[] = [];
  test.afterEach(async () => {
    for (const step of cleanup.splice(0).reverse()) await step();
  });

  /** A home with `projects/` (alpha and beta, repositories; notes, a folder) and a cache. */
  function setUp() {
    const home = homeFolder(['alpha', 'beta'], ['notes']);
    const cache = cacheFolder();
    cleanup.push(
      () => home.remove(),
      () => cache.remove(),
      () => stopRecorded(cache.dir),
    );
    return { home, cache: cache.dir };
  }

  async function nexus(cache: string, home: string): Promise<Served> {
    const served = await startNexus(cache, home);
    cleanup.push(() => served.stop());
    return served;
  }

  test('lists a folder typed, the repositories marked, and opens a Symbiote in one', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache } = setUp();
    const served = await nexus(cache, home.dir);
    await page.goto(served.url);

    // No Symbiote runs, nothing known: home's folders.
    await expect(rowNames(page)).toHaveText(['projects']);
    await field(page).fill('~/projects/');
    // The repositories say what they have checked out; the folders, with their icon, are rows too.
    await expect(rowNames(page)).toHaveText(['alpha', 'beta', 'notes']);
    await expect(row(page, 'alpha')).toContainText('main');
    await expect(row(page, 'alpha').locator('.nexus-lead .icon')).toHaveCount(0);
    await expect(row(page, 'notes').locator('.nexus-lead .icon')).toBeVisible();
    expect(new URL(page.url()).hash).toBe(`#folders:${encodeURIComponent(home.projects)}`);
    await expect(page).toHaveTitle('Projects — Symbiote');

    // A repository is the end of the way down (decision 554): typing into one lists its holder.
    await field(page).fill('~/projects/alpha/');
    await expect(rowNames(page)).toHaveText(['alpha', 'beta', 'notes']);
    await expect(inspector(page).locator('h2')).toHaveText('alpha');

    // Opened from its inspector: its tab, its frame; one Symbiote recorded.
    await inspector(page).getByRole('button', { name: 'Open alpha' }).click();
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(recorded(cache)).toHaveLength(1);

    // Back on Projects: alpha runs; its inspector shows its tab.
    await tab(page, 'Projects').click();
    await expect(field(page)).toHaveValue('');
    await expect(inspector(page).locator('h2')).toHaveText('alpha');
    await expect(row(page, 'alpha').locator(RUNNING)).toBeVisible();
    await inspector(page).getByRole('button', { name: 'Show alpha' }).click();
    await expect(tab(page, /alpha/)).toHaveAttribute('aria-selected', 'true');
    expect(recorded(cache)).toHaveLength(1);

    // Opened again (a folder inside it, as a second click or another window would): no second one.
    const again = await page.evaluate(
      async (folder) => {
        const res = await fetch('/api/symbiotes', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
          body: JSON.stringify({ folder }),
        });
        return (await res.json()) as { symbiote: { root: string } };
      },
      join(home.projects, 'alpha', 'src'),
    );
    expect(again.symbiote.root).toBe(join(home.projects, 'alpha'));
    expect(recorded(cache)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('says why a Symbiote did not open', async ({ page }) => {
    const errors = pageErrors(page);
    const { home, cache } = setUp();
    // Marked a repository (its `.git`), which git does not take for one.
    mkdirSync(join(home.projects, 'broken', '.git'), { recursive: true });
    const served = await nexus(cache, home.dir);
    await page.goto(`${served.url}#folders:${encodeURIComponent(home.projects)}`);
    await openIn(page, 'broken');
    await expect(inspector(page).getByRole('alert')).toHaveText(
      `broken did not open: symbiote: not inside a git working tree: ${join(home.projects, 'broken')}`,
    );
    await expect(inspector(page).getByRole('button', { name: 'Try Again: broken' })).toBeVisible();
    await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
    expect(recorded(cache)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('stops a Symbiote after a question, and starts it again', async ({ page }) => {
    const errors = pageErrors(page);
    const { home, cache } = setUp();
    const served = await nexus(cache, home.dir);
    await page.goto(`${served.url}#folders:${encodeURIComponent(home.projects)}`);
    await openIn(page, 'alpha');
    await expect(overviewOf(page, 'alpha')).toBeVisible();

    await tab(page, 'Projects').click();
    const stop = page.getByRole('button', { name: 'Stop alpha' });
    await stop.click();
    const question = page.getByRole('alertdialog', { name: 'Stop alpha?' });
    await expect(question).toBeVisible();
    // Its two buttons are of one width, whatever their words and the text size.
    for (const size of ['', 'large']) {
      await page.locator('html').evaluate((root, to) => (root.dataset.textSize = to), size);
      const widths = await question
        .getByRole('button')
        .evaluateAll((all) => all.map((button) => button.getBoundingClientRect().width.toFixed(1)));
      expect(widths, size).toEqual([widths[0], widths[0]]);
    }
    // Staying is the default: Escape keeps it.
    await expect(question.getByRole('button', { name: 'Keep Running' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
    await expect(stop).toBeFocused();
    expect(recorded(cache)).toHaveLength(1);

    await stop.click();
    await question.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(tab(page, /alpha/)).toHaveText('alphastopped');
    expect(recorded(cache)).toEqual([]);
    await expect(groups(page)).toHaveText(['Opened before', 'Home']);

    await tab(page, /alpha/).click();
    await expect(page.locator('.nexus-stopped')).toContainText('alpha stopped');
    await page.getByRole('button', { name: 'Start Again' }).click();
    await expect(tab(page, /alpha/)).toHaveText('alpha');
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(recorded(cache)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('frames a Symbiote once this browser reaches it, as WSL forwards a new port late', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { home, cache } = setUp();
    const served = await nexus(cache, home.dir);
    // A browser on Windows reaches a WSL port only once WSL forwards it, 18–858 ms after the
    // Symbiote listens (fix/first-time-symbiote-from-nexus): each Symbiote's address is refused
    // here for a second from the first request to it.
    const own = new URL(served.url).origin;
    const firstAsked = new Map<string, number>();
    await page.route(/^http:\/\/127\.0\.0\.1:\d+\//, (route) => {
      const { origin } = new URL(route.request().url());
      if (origin === own) return route.continue();
      const since = firstAsked.get(origin) ?? Date.now();
      firstAsked.set(origin, since);
      return Date.now() - since < 1000 ? route.abort('connectionrefused') : route.continue();
    });
    await page.goto(`${served.url}#folders:${encodeURIComponent(home.projects)}`);
    await openIn(page, 'alpha');
    await expect(overviewOf(page, 'alpha')).toBeVisible();

    // Started again, on another port: framed once that one answers too.
    await tab(page, 'Projects').click();
    await page.getByRole('button', { name: 'Stop alpha' }).click();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await tab(page, /alpha/).click();
    await page.getByRole('button', { name: 'Start Again' }).click();
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    expect(firstAsked.size).toBe(2);
    expect(errors).toEqual([]);
  });

  test('a Symbiote started from the nexus serves on after the nexus stops', async ({ page }) => {
    const { home, cache } = setUp();
    const first = await startNexus(cache, home.dir);
    await page.goto(`${first.url}#folders:${encodeURIComponent(home.projects)}`);
    await openIn(page, 'beta');
    await expect(overviewOf(page, 'beta')).toBeVisible();
    const url = await page.locator('iframe[title="beta"]').getAttribute('src');
    await first.stop();

    const status = await fetch(new URL('api/status', url ?? ''));
    expect(status.status).toBe(200);
    // A nexus opened later finds it.
    const second = await nexus(cache, home.dir);
    await page.goto(second.url);
    await expect(tab(page, /beta/)).toHaveAttribute('title', '~/projects/beta\nmain');
  });
});
