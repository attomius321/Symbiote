import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { showGraph, serveCommits, wholeFirst, type RunningCommits } from './symbiote.js';
import { compareBar, gitMenu, scopeOf, startComparing } from './git-page.js';

// `symbiote view` without revisions (V9): the commits page, the history of every branch as a graph
// (V10); picked pairs are analyzed on demand, each at /diff/<base>..<head>/.
let symbiote: RunningCommits;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveCommits();
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

// No first-time intro (decision 1157; V39's koi before): someone with a fresh config folder opens
// on the first page, the Overview, with nothing over it; nothing is asked for one or kept.
test('a fresh config opens on the first page with nothing over it, and keeps no record', async ({
  page,
}) => {
  const home = mkdtempSync(join(tmpdir(), 'symbiote-e2e-home-'));
  const fresh = await serveCommits({ HOME: home, XDG_CONFIG_HOME: join(home, '.config') });
  try {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/intro') asked.push(request.method());
    });
    await page.goto(fresh.url);
    await expect(page).toHaveURL(/\/overview$/);
    await expect(page.locator('.overview')).toBeVisible();
    await expect(page.locator('.intro')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.intro')).toHaveCount(0);
    expect(asked).toEqual([]);
    expect((await page.request.get(`${fresh.url}api/intro`)).status()).toBe(404);
    expect(existsSync(join(home, '.config', 'symbiote', 'intro.json'))).toBe(false);
  } finally {
    fresh.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

const short = (sha: string | undefined) => (sha ?? '').slice(0, 7);
/** The row whose subject is, or starts with, `subject`. */
const row = (page: Page, subject: string) =>
  page.locator('.commit', {
    has: page.locator('.commit-subject').getByText(new RegExp(`^${subject}(,|$)`)),
  });
const symbol = (page: Page, name: string) =>
  page.locator('.react-flow__node-symbol', {
    has: page.locator('.symbol-name', { hasText: name }),
  });

// The labels of a row take half of its line: the long ones give way, `main` stays `main` (V119).
test('a short branch name is whole beside long ones', async ({ page }) => {
  const names = ['fix/rounding', 'work/saved-carts', 'work/search-and-filters-of-the-catalog'];
  const branch = (...args: string[]) =>
    execFileSync('git', ['branch', ...args], { cwd: symbiote.repo });
  for (const name of names) branch(name, 'main');
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${symbiote.url}git`);
    const refs = row(page, 'Add half').locator('.ref');
    await expect(refs).toHaveText(['main', 'work/search-and-filters-of-the-catalog', '+2']);
    const cut = await refs
      .locator('.ref-name')
      .evaluateAll((all) => all.map((name) => name.scrollWidth - name.clientWidth));
    expect(cut[0], 'main is whole').toBe(0);
    expect(cut[1], 'the long one gives way').toBeGreaterThan(0);
  } finally {
    branch('-D', ...names);
  }
});

// Three short names are wider than half of a narrow column (V119): they lay under the title. There
// the first name is shown, whole, and the others counted.
test('in a narrow column a row shows its first name and counts the others, never over its title', async ({
  page,
}) => {
  const names = ['hotfix', 'next', 'release/2.4', 'release/2.5'];
  const branch = (...args: string[]) =>
    execFileSync('git', ['branch', ...args], { cwd: symbiote.repo });
  for (const name of names) branch(name, 'main');
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${symbiote.url}git`);
    const about = row(page, 'Add half').locator('.commit-about');
    const chips = about.locator('.commit-refs > :visible');
    await expect(chips).toHaveText(['main', /^(hotfix|next|release)/, '+3']);
    for (const width of [700, 720, 900, 1120, 1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      // A second name is shown while there is room for some of it. Asked until it is so: the sidebar
      // comes and goes a render after the window's width.
      await expect(chips, `at ${width} px`).toHaveText(
        width === 700 || width === 1280 ? ['main', /./, '+3'] : ['main', '+4'],
      );
      const line = await about.evaluate((about) => {
        const shown = [...about.querySelectorAll<HTMLElement>('.commit-refs > *')].filter(
          (chip) => chip.offsetWidth > 0,
        );
        const name = shown[0]!.querySelector('.ref-name')!;
        return {
          chips: Math.max(...shown.map((chip) => chip.getBoundingClientRect().right)),
          title: about.querySelector('.commit-subject')!.getBoundingClientRect().left,
          cut: name.scrollWidth - name.clientWidth,
        };
      });
      expect(line.chips, `at ${width} px the chips end before the title`).toBeLessThan(line.title);
      expect(line.cut, `at ${width} px main is whole`).toBe(0);
    }
    // Its tip names each of them.
    await page.setViewportSize({ width: 720, height: 900 });
    const tip = (await chips.last().getAttribute('data-tip')) ?? '';
    expect(tip.split('\n').sort()).toEqual(names);
  } finally {
    branch('-D', ...names);
  }
});

test('lists every branch as a graph, the current branch on the left', async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit-subject')).toHaveText([
    'Sketch a topic',
    'Try a wobble',
    /^Add half, and a subject that runs on/,
    'Add cube',
    'Add square',
    'head',
    'base',
  ]);
  // HEAD stands out: its branch's chip in the accent, a bold subject, a hollow dot (V119).
  await expect(row(page, 'Add half').locator('.ref')).toHaveText(['main']);
  await expect(page.locator('.ref-head')).toHaveCount(1);
  await expect(page.locator('.commit.head .commit-subject')).toHaveText(/^Add half/);
  await expect(row(page, 'Add half').locator('.head-ring')).toHaveCount(1);
  await expect(page.locator('.head-ring')).toHaveCount(1);
  await expect(row(page, 'Sketch a topic').locator('.ref')).toHaveText(['origin/topic']);
  await expect(row(page, 'Try a wobble').locator('.ref')).toHaveText(['wip']);
  await expect(row(page, 'head').locator('.ref')).toHaveText(['feature']);
  // Tags show on their commits' rows; a commit only a tag reaches is not listed.
  await expect(row(page, 'Add cube').locator('.ref')).toHaveText(['v1']);
  await expect(row(page, 'Old release')).toHaveCount(0);
  // A row shows a few refs; "+N" names the rest (in git's order).
  const refs = row(page, 'base').locator('.ref');
  await expect(refs).toHaveCount(3);
  await expect(refs.last()).toHaveText('+2');
  const shown = await refs.evaluateAll((badges) => badges.slice(0, 2).map((b) => b.textContent));
  const folded = (await refs.last().getAttribute('data-tip'))?.split('\n') ?? [];
  expect([...shown, ...folded].sort()).toEqual(['r1', 'r2', 'r3', 'r4']);
  // main is lane 0, the straight line on the left; the cursor starts on HEAD.
  for (const subject of ['Add half', 'Add cube', 'Add square', 'head', 'base']) {
    await expect(row(page, subject).locator('.commit-dot')).toHaveClass(/lane-0/);
  }
  for (const subject of ['Sketch a topic', 'Try a wobble']) {
    await expect(row(page, subject).locator('.commit-dot')).not.toHaveClass(/lane-0/);
  }
  await expect(page.locator('.commit.cursor .commit-subject')).toHaveText(/^Add half/);
  // "Go to HEAD" goes back to it from anywhere.
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(page.locator('.commit.cursor .commit-subject')).toHaveText('Add square');
  await gitMenu(page, 'Go to HEAD');
  await expect(page.locator('.commit.cursor .commit-subject')).toHaveText(/^Add half/);
  // One commit is compared with its parent by picking it alone: no button per row (the details
  // pane's "Review This Commit" is not one, V66b).
  await expect(page.getByRole('button', { name: 'This commit', exact: true })).toHaveCount(0);
  // A long subject is cut, not the page: no sideways scroll, every row's end and Compare in view.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect(row(page, 'Add half').locator('.commit-date')).toBeInViewport();
  await startComparing(page);
  await expect(page.getByRole('button', { name: 'Compare', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('opens in browse mode: a click selects a row and picks nothing', async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
  // The page's keys, from the ⋯ menu (V119; behind a "?" since V29b): gone with Escape.
  const keys = page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
  await expect(keys).toHaveCount(0);
  await gitMenu(page, 'Keyboard Shortcuts');
  for (const [key, does] of [
    ['j', 'The next and the previous commit'],
    ['f', 'Find a commit'],
    ['c', 'Check out what is at the commit'],
    ['d', 'Hide or show the details'],
    ['/', 'Filter the branches'],
    ['x', 'Pick the commit to compare; pick another, or one with its parent'],
    ['o', 'Open its changes in VS Code'],
  ] as const) {
    await expect(keys.getByRole('definition').filter({ hasText: does })).toHaveCount(1);
    await expect(keys.getByText(key, { exact: true }).first()).toBeVisible();
  }
  await expect(keys).toContainText(
    'A branch at the left: a double-click checks it out, a right-click has what else it does.',
  );
  await page.keyboard.press('Escape');
  await expect(keys).toHaveCount(0);
  await expect(page.locator('.commit-pick')).toHaveCount(0);
  await expect(compareBar(page)).toHaveCount(0);
  // Clicking rows to look at them moves the selection (the cursor) only.
  for (const subject of ['Add cube', 'head', 'Try a wobble']) {
    await row(page, subject).click();
    await expect(row(page, subject)).toHaveClass(/cursor/);
  }
  await expect(page.locator('.commit.cursor')).toHaveCount(1);
  await expect(page.locator('.commit.picked')).toHaveCount(0);
  // Enter compares nothing; the page stays.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  // A row's menu opens on the selected row, with nothing picked on the way.
  await page.keyboard.press('c');
  await expect(page.getByRole('menuitem', { name: 'Check out branch wip' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.commit.picked')).toHaveCount(0);
});

test('compare mode: from the menu, picks, and Escape to leave', async ({ page }) => {
  const [, head, , cube] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await startComparing(page);
  await expect(compareBar(page)).toBeVisible();
  await expect(page.locator('.commit-pick')).toHaveCount(7);
  await expect(page.locator('.compare-label')).toHaveText(
    'Pick two commits, or one to compare with its parent',
  );
  await row(page, 'Add cube').click();
  await row(page, 'head').click();
  await expect(page.locator('.commit.picked')).toHaveCount(2);
  await expect(page.locator('.compare-label')).toHaveText(
    `${short(head)} → ${short(cube)}, 2 commits`,
  );
  // Escape leaves, and the picks go with it.
  await page.keyboard.press('Escape');
  await expect(compareBar(page)).toHaveCount(0);
  await expect(page.locator('.commit-pick')).toHaveCount(0);
  await expect(page.locator('.commit.picked')).toHaveCount(0);
  // Back in: nothing picked; the menu's entry and the bar's Cancel leave too (V119).
  for (const leave of [
    () => gitMenu(page, 'Stop Comparing'),
    () => compareBar(page).getByRole('button', { name: 'Cancel' }).click(),
  ]) {
    await startComparing(page);
    await expect(page.locator('.commit.picked')).toHaveCount(0);
    await row(page, 'Add cube').click();
    await expect(page.locator('.commit.picked')).toHaveCount(1);
    await leave();
    await expect(page.locator('.commit.picked')).toHaveCount(0);
    await expect(compareBar(page)).toHaveCount(0);
  }
  // A menu takes Escape first: compare mode stays.
  await startComparing(page);
  await row(page, 'Add cube').click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(compareBar(page)).toBeVisible();
});

test("compare mode moves nothing on the toolbar or in the table's head", async ({ page }) => {
  for (const width of [1280, 760]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`${symbiote.url}git`);
    await expect(page.locator('.commit')).toHaveCount(7);
    const places = () =>
      page
        .locator('.git-bar :is(button, select, input), .commits-columns > *')
        .evaluateAll((parts) =>
          parts.map((part) => {
            const { x, y, width: wide } = part.getBoundingClientRect();
            return [x, y, wide].map(Math.round);
          }),
        );
    const off = await places();
    expect(off.length).toBeGreaterThan(8);
    await startComparing(page);
    await expect(compareBar(page)).toBeVisible();
    expect(await places(), `at ${width} px`).toEqual(off);
  }
});

test('x turns compare mode on and picks the selected row', async ({ page }) => {
  const [, , , cube, half] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
  // The cursor starts on HEAD.
  await page.keyboard.press('x');
  await expect(compareBar(page)).toBeVisible();
  await expect(page.locator('.commit.picked .commit-subject')).toHaveText(/^Add half/);
  await expect(page.locator('.compare-label')).toHaveText(
    `${short(cube)} → ${short(half)}, 1 commit`,
  );
});

test('a scope switch keeps compare mode and clears the picks', async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  await startComparing(page);
  await row(page, 'Add cube').click();
  await expect(page.locator('.commit.picked')).toHaveCount(1);
  await scopeOf(page).selectOption({ label: 'This Branch (main)' });
  await expect(page.locator('.commit')).toHaveCount(5);
  await expect(compareBar(page)).toBeVisible();
  await expect(page.locator('.commit-pick')).toHaveCount(5);
  await expect(page.locator('.commit.picked')).toHaveCount(0);
});

test('shows errors under the title, with no compare bar', async ({ page }) => {
  await page.route('**/api/refs', (route) => route.fulfill({ status: 500, body: 'refs broke' }));
  await page.goto(`${symbiote.url}git`);
  await row(page, 'Add cube').click({ button: 'right' });
  await expect(page.getByRole('alert')).toHaveText('Could not read the branches: refs broke');
});

test("narrows to the current branch's commits, kept in the URL", async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  await expect(scopeOf(page)).toHaveValue('all');
  await scopeOf(page).selectOption({ label: 'This Branch (main)' });
  await expect(page).toHaveURL(`${symbiote.url}git?scope=current`);
  await expect(page.locator('.commit')).toHaveCount(5);
  await page.reload();
  await expect(page.locator('.commit')).toHaveCount(5);
  await expect(scopeOf(page)).toHaveValue('current');
  await scopeOf(page).selectOption({ label: 'All Branches' });
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
});

test('picks two commits, analyzes them, and goes back', async ({ page }) => {
  const [, head, , cube] = symbiote.shas;
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  await page.goto(`${symbiote.url}git`);
  await startComparing(page);
  await row(page, 'Add cube').click();
  await row(page, 'head').click();
  await expect(page.locator('.compare-label')).toHaveText(
    `${short(head)} → ${short(cube)}, 2 commits`,
  );
  await page.getByRole('button', { name: 'Compare', exact: true }).click();

  await expect(page).toHaveURL(`${symbiote.url}diff/${head}..${cube}/`);
  // Named by its pair while it is analyzed and once it is (V90).
  await expect(page.locator('.page-name-line h1')).toContainText(`${short(head)} → ${short(cube)}`);
  // It opens on its files (V60); the graph is a click away.
  await expect(page.locator('.files-list .changes-file')).toHaveCount(1);
  await expect(page.locator('.file-path')).toHaveText('src/math.ts');
  await showGraph(page);
  await expect(symbol(page, 'square').locator('.symbol')).toHaveClass(/tone-added/);
  await expect(symbol(page, 'cube').locator('.symbol')).toHaveClass(/tone-added/);
  await expect(symbol(page, 'half')).toHaveCount(0);
  // The commits page's styles leave the review sidebar's own progress bar alone.
  await expect(page.getByRole('progressbar', { name: 'Review progress' })).toHaveCSS(
    'margin-top',
    '0px',
  );

  // Kept: a reload shows it at once.
  await page.reload();
  await expect(symbol(page, 'cube')).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);

  await page.getByRole('link', { name: 'Back to Git' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
  // Back in browse mode.
  await expect(compareBar(page)).toHaveCount(0);
});

test('compares one commit with its parent, from the keyboard too', async ({ page }) => {
  const [, , , cube, half] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await startComparing(page);
  await row(page, 'Add half').click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`${symbiote.url}diff/${cube}..${half}/`);
  await showGraph(page);
  await expect(symbol(page, 'half').locator('.symbol')).toHaveClass(/tone-added/);
  await expect(symbol(page, 'cube')).toHaveCount(0);

  // j/k move, x picks, Enter compares: the newest alone, against its parent (kept: at once).
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
  // The cursor starts on HEAD.
  await page.keyboard.press('x');
  await expect(page.locator('.compare-label')).toHaveText(
    `${short(cube)} → ${short(half)}, 1 commit`,
  );
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${symbiote.url}diff/${cube}..${half}/`);
});

test('stops an analysis', async ({ page }) => {
  const [base, , , , half] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await startComparing(page);
  await row(page, 'base').click();
  await row(page, 'Add half').click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page).toHaveURL(`${symbiote.url}diff/${base}..${half}/`);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
});

test('analyzes a diff URL opened anew', async ({ page }) => {
  const [base, head] = symbiote.shas;
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  await page.goto(`${symbiote.url}diff/${base}..${head}/`);
  await showGraph(page);
  await expect(symbol(page, 'triple')).toBeVisible();
  // A picked pair has no names: short SHAs, not the full ones twice; the head's title (V72).
  await expect(page.locator('.bar .revisions')).toHaveText(`${short(base)} → ${short(head)}`);
});
