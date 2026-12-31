import { expect, test, type Page } from '@playwright/test';
import type { WorkspaceCheck } from '@symbiote/core';
import { approveBranch } from './approve.js';
import { hiveMocks, manyRows, mockOverview, normalMocks, overviewNow } from './overview-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';
import { collectTargets, crowded } from './targets.js';
import { tones } from './tones.js';

// The Overview (V91, decisions 848–859; V119, decisions 1267, 1268): first in the sidebar and the page
// `/` opens, in both modes. What waits says what it takes to decide it, and its action is the workspace
// page's own (Answer, Approve Plan, Review, Merge), on real workspaces with a fake agent; each part of
// both Overviews over the drawings' records, answered by `page.route` (overview-data.ts).
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const POLL = { timeout: 15_000 };
const overview = (page: Page) => page.locator('.overview');
const part = (page: Page, name: string) =>
  overview(page).getByRole('region', { name, exact: true });
const post = (page: Page, path: string, body: unknown) =>
  page.evaluate(
    async ([path, body]) => {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
    },
    [path, body] as const,
  );
const start = (page: Page, branch: string, title: string, planFirst: boolean) =>
  post(page, '/api/workspaces', {
    branch,
    kind: 'feature',
    title,
    parts: { goal: `${title}.` },
    planFirst,
  });
/** What waits, by its workspace's title. */
const item = (page: Page, title: string) =>
  part(page, 'Waiting for you')
    .locator('.inbox-item')
    .filter({ has: page.getByRole('heading', { name: title }) });
/** The lines of a part beside it. */
const lines = (page: Page, name: string) => part(page, name).locator('.side-line');

test('the root opens the Overview, first in the sidebar; t comes back to it; empty, it says how to begin', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(symbiote.url);
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page).toHaveTitle(/^Overview · /);
  const pages = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
  await expect(pages.first()).toHaveAccessibleName('Overview');
  await expect(pages.first()).toHaveAttribute('aria-current', 'page');
  // Where the checkout is, the status bar's words until V119.
  await expect(overview(page).locator('.page-line')).toHaveText(/^main [0-9a-f]{7}/, POLL);
  await expect(part(page, 'Waiting for you')).toContainText('No Open Workspaces');
  await expect(part(page, 'Waiting for you')).toContainText(
    'What it needs from you shows up here.',
  );
  // Nothing went on today: nothing stands beside it.
  await expect(overview(page).getByRole('complementary')).toHaveCount(0);

  await page.keyboard.press('g');
  await expect(page).toHaveURL(/\/git$/);
  await page.keyboard.press('t');
  await expect(page).toHaveURL(/\/overview$/);
  await part(page, 'Waiting for you').getByRole('button', { name: 'New Workspace' }).click();
  await expect(page).toHaveURL(/\/start/);
});

test("what waits: each workspace with its own words and one action, the workspace page's own", async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}overview`);
  const plan = 'feature/save-a-cart';
  const review = 'feature/discount-code';
  const asks = 'feature/shipping-tax';
  await start(page, plan, 'Save a cart', true);
  await start(page, review, 'Discount code', false);
  await start(page, asks, 'Shipping tax', false);
  // A plan, plan first and no commits: Plan ready, and what it says first.
  symbiote.report(
    plan,
    '# Plan: Save a cart\n\n**Goal**\n\nOne saved cart an account, kept as `JSON`.\n\n1. Save it.',
  );
  // Commits and a report: Ready to review.
  symbiote.commit(review, 'src/code.ts', 'export const code = 1;\n', 'Add a code');
  symbiote.report(review, 'A code takes a percentage off, in `src/code.ts`.');
  // A permission it waits on.
  symbiote.hook(asks, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'pnpm test' },
  });
  symbiote.session(asks, { state: 'blocked', waitingFor: 'permission prompt' });
  // The list is read again on a page's load: none was listed when it was first read.
  await page.reload();

  const waits = item(page, 'Save a cart');
  await expect(waits).toContainText('Plan ready', POLL);
  await expect(waits).toContainText('One saved cart an account, kept as JSON.');
  await expect(waits.locator('code')).toHaveText('JSON');
  await expect(waits.getByRole('link', { name: 'Read the Plan' })).toHaveAttribute(
    'href',
    `/?branch=${encodeURIComponent(plan)}&thread`,
  );
  await expect(item(page, 'Discount code')).toContainText('Ready to review', POLL);
  await expect(item(page, 'Discount code')).toContainText(`${review}, 1 commit`);
  await expect(item(page, 'Discount code')).toContainText('A code takes a percentage off');
  // The command it asks to run, whole.
  await expect(item(page, 'Shipping tax')).toContainText('Asks permission', POLL);
  await expect(item(page, 'Shipping tax').locator('pre')).toHaveText('pnpm test');

  // Answer: the workspace on its terminal, which has the keys (decision 834).
  await item(page, 'Shipping tax').getByRole('button', { name: 'Answer' }).click();
  await expect(page).toHaveURL(new RegExp(`\\?branch=${encodeURIComponent(asks)}$`));
  const panel = (branch: string) => page.getByRole('region', { name: `Workspace ${branch}` });
  await expect(panel(asks).locator('.agent-terminal .xterm-helper-textarea')).toBeFocused(POLL);

  // Approve Plan: the workspace opens and its own button is pressed there, once (decision 1268).
  await page.goto(`${symbiote.url}overview`);
  await waits.getByRole('button', { name: 'Approve Plan' }).click();
  await expect(page).toHaveURL(new RegExp(`\\?branch=${encodeURIComponent(plan)}$`));
  const typed = panel(plan).locator('.agent-terminal .xterm-rows');
  await expect(typed).toContainText('got: Your plan is approved.', POLL);
  await page.reload();
  await expect(panel(plan).locator('.agent-terminal .xterm-helper-textarea')).toBeVisible(POLL);
  await page.waitForTimeout(500);
  await expect(typed).not.toContainText('got: Your plan is approved.');

  // Review: its change, as its page's Review opens it.
  await page.goto(`${symbiote.url}overview`);
  await item(page, 'Discount code').getByRole('button', { name: 'Review' }).click();
  await expect(page).toHaveURL(/\/review\//, POLL);
});

test('an approved branch: Merge, the workspace page’s own; queued, it goes on beside the list', async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}overview`);
  const branch = 'feature/discount-code';
  await start(page, branch, 'Discount code', false);
  symbiote.commit(branch, 'src/code.ts', 'export const code = 1;\n', 'Add a code');
  symbiote.report(branch, 'A code takes a percentage off.');
  await approveBranch(page, symbiote.url, branch);
  await page.goto(`${symbiote.url}overview`);
  const approved = item(page, 'Discount code');
  await expect(approved).toContainText('Approved', POLL);
  await approved
    .getByRole('button', { name: /^Merge/ })
    .first()
    .click();
  await expect(lines(page, 'Merging')).toContainText('Discount code', POLL);
});

test("normal mode's page: what waits with its words, and what goes on beside it", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // The records' own clock: before 04:00 they stand at noon, and every age here was "now".
  const now = overviewNow();
  await page.clock.setFixedTime(now);
  await mockOverview(page, normalMocks(now));
  await page.goto(`${symbiote.url}overview`);

  // The oldest first: the review (6 min), the plan (4), the report (2), the question (1).
  const waits = part(page, 'Waiting for you').locator('.inbox-item');
  await expect(waits.getByRole('heading')).toHaveText([
    'Add a discount code',
    'Save a cart for later',
    'Which search library fits the catalog?',
    'Charge tax on shipping',
  ]);
  await expect(waits.locator('.inbox-at')).toHaveText(['6m', '4m', '2m', '1m']);
  // The first findings of a change analyzed in this run (V93, decision 892), its warnings summed.
  await expect(
    waits.nth(0).getByRole('list', { name: 'Findings' }).getByRole('listitem'),
  ).toHaveText([
    'applyPercent was removed but is still used by receiptLines',
    '4 warnings: 3 unused additions, 1 changed signature',
  ]);
  await expect(waits.nth(0).locator('code')).toHaveText(['applyPercent', 'receiptLines']);
  await expect(waits.nth(1)).toContainText('One saved cart an account');
  await expect(waits.nth(3)).toContainText('Tax shipping for EU orders only?');
  await expect(waits.nth(3).getByRole('list', { name: 'Its answers' })).toHaveText(
    'EU onlyEverywhere',
  );
  await expect(waits.locator('.button')).toHaveText([
    'Review',
    'Read the Plan',
    'Approve Plan',
    'Read the Report',
    'Answer',
  ]);
  // One next step: the first one's.
  await expect(waits.locator('.button:not(.secondary)')).toHaveText('Review');

  await expect(lines(page, 'Working')).toHaveText([
    /Show stock levels on product pagesRunning npm test\. Claude Code, Opus 5\.5\d:\d\d/,
    /Paginate the order historyEditing src\/orders\/list\.ts\. Codex\d:\d\d/,
  ]);
  await expect(lines(page, 'Merging')).toContainText('Checking the merge: npm test');
  // 12 s and on of the last check's 40.
  const bar = part(page, 'Merging').getByRole('progressbar');
  await expect
    .poll(async () => Number(await bar.getAttribute('aria-valuenow')))
    .toBeGreaterThanOrEqual(30);
  const merged = lines(page, 'Merged today');
  await expect(merged).toHaveCount(3);
  await expect(merged.first()).toContainText('Email a receipt after checkout');
  await expect(merged.first()).toContainText('3c1e0f2, pushed, approved by you');
  const today = lines(page, 'Earlier today');
  await expect(today.first()).toContainText('Asked you a question');
  await expect(part(page, 'Earlier today')).toContainText('Plan ready');
  await expect(part(page, 'Earlier today')).toContainText('Merged into main, pushed');

  // What goes on hides, and stays hidden (decision 1255).
  const beside = overview(page).getByRole('complementary', { name: 'What goes on' });
  await expect(beside).toBeVisible();
  await page.keyboard.press(']');
  await expect(beside).toHaveCount(0);
  await page.reload();
  await expect(waits).toHaveCount(4);
  await expect(beside).toHaveCount(0);
  await overview(page)
    .getByRole('button', { name: /^Show the inspector/ })
    .click();
  await expect(beside).toBeVisible();

  // Normal mode's Done today folds (decision 859; V93's name), kept in this browser; its rows say
  // when each merged.
  const done = page.locator('.sidenav .group-done');
  await expect(done.getByRole('button', { name: /Done today/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(done.locator('.workspace-row')).toHaveCount(0);
  await done.getByRole('button', { name: /Done today/ }).click();
  await expect(done.locator('.workspace-row')).toHaveCount(3);
  await expect(done.locator('.ws-row-when').first()).toHaveText(/^\d\d:\d\d$/);
  await page.reload();
  await expect(done.locator('.workspace-row')).toHaveCount(3);
});

test("a row's bin stands on the row's own ground, no word under it, whatever its title and its time", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const now = overviewNow();
  const mocks = normalMocks(now);
  const long = 'Record the approved stack and why each part of it was chosen in CLAUDE.md';
  // Merged a week ago: one line, no time after its title. And a landed merge's: two lines.
  const earlier = mocks.list.workspaces.find((w) => w.branch === 'fix/webhooks')!;
  Object.assign(earlier, { title: long, lastAction: new Date(now - 7 * 86_400_000).toISOString() });
  const landed = mocks.merges.merges.find((m) => m.state === 'landed')!;
  Object.assign(
    mocks.list.workspaces.find((w) => w.branch === landed.branch)!,
    { title: long },
  );
  await mockOverview(page, mocks);
  await page.goto(`${symbiote.url}overview`);
  await page
    .locator('.sidenav')
    .getByRole('button', { name: /^Earlier/ })
    .click();
  for (const row of [
    page.locator(`.sidenav .group-earlier [data-branch="${earlier.branch}"]`),
    page.locator(`.sidenav [data-merge="${landed.branch}"]`),
  ]) {
    await expect(row).toContainText(long);
    await row.scrollIntoViewIfNeeded();
    const before = (await row.boundingBox())!;
    await row.hover();
    const bin = row.locator('.card-remove');
    await expect(bin).toHaveCSS('opacity', '1');
    // Its sign away: what is left in its place is what it was drawn over.
    await bin.locator('.icon').evaluate((icon) => (icon.style.visibility = 'hidden'));
    const under = await page.screenshot({ clip: (await bin.boundingBox())! });
    expect(await tones(page, under), 'a word under the bin').toBeLessThan(12);
    await bin.locator('.icon').evaluate((icon) => (icon.style.visibility = ''));
    // It ends where the times and the counts over it do, and the row stays as it was.
    const [edge, sign] = await row.evaluate((el) => {
      const mark = el.querySelector('.card-remove path')!.getBoundingClientRect();
      const words = el.querySelector('.ws-row-head')!.getBoundingClientRect();
      return [words.right, mark.right];
    });
    expect(Math.abs(edge - sign), 'the bin from the line of the times').toBeLessThanOrEqual(1);
    expect(await row.boundingBox()).toEqual(before);
    await page.mouse.move(800, 600);
  }
});

test('a change that Symbiote checks is not the person’s turn yet; once it has, its rows say how much is left', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const now = overviewNow();
  await page.clock.setFixedTime(now);
  const mocks = normalMocks(now);
  const discount = mocks.list.workspaces.find((w) => w.branch === 'feature/discount-code');
  const change = (agent: 'checking' | 'ready', check: WorkspaceCheck) => {
    if (discount) Object.assign(discount, { agent: { ...discount.agent, state: agent }, check });
  };
  change('checking', { state: 'running', since: new Date(now - 90_000).toISOString() });
  await mockOverview(page, mocks);
  await page.goto(`${symbiote.url}overview`);
  const row = page.locator('.sidenav [data-branch="feature/discount-code"]');
  await expect(row).toContainText('Checking');
  await expect(lines(page, 'Working').filter({ hasText: 'Add a discount code' })).toContainText(
    'Symbiote checks the change',
  );
  await expect(item(page, 'Add a discount code')).toHaveCount(0);

  change('ready', { state: 'done', left: 5 });
  await page.reload();
  await expect(row).toContainText('5 to check');
  await expect(item(page, 'Add a discount code').locator('.inbox-what')).toHaveText(
    /^Ready to review.*, 5 to check$/,
  );
});

test("Hive mode's page: a stopped one with why, in flight, landed today; the day and the limits beside", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await mockOverview(page, hiveMocks());
  await page.goto(`${symbiote.url}overview`);
  await expect(overview(page)).toHaveAttribute('data-mode', 'hive');

  await expect(overview(page).getByRole('button', { name: 'Turn Off Hive…' })).toBeVisible();
  await expect(overview(page).getByRole('button', { name: 'New Goal' })).toBeVisible();
  await expect(overview(page).locator('.page-line')).toHaveText(
    'Hive lands in main through the merge queue',
  );

  const stopped = overview(page).getByRole('region', {
    name: 'Stopped: Import products from a supplier feed',
  });
  await expect(stopped).toContainText('Stopped after 3 of 3 rounds. The check still fails');
  await expect(stopped.getByRole('link', { name: 'Read Why' })).toHaveAttribute(
    'href',
    '/?branch=feature%2Fimport-feed&run',
  );

  const flight = part(page, 'In flight').locator('tbody tr');
  await expect(flight).toHaveCount(4);
  await expect(flight.nth(0)).toContainText('Checking 4 of 4: pnpm test:e2e');
  await expect(flight.nth(0)).toContainText('2 of 3');
  await expect(flight.nth(0)).toContainText('$1.92');
  await expect(flight.nth(1)).toContainText('Reviewing: vitest run test/search');
  await expect(flight.nth(2)).toContainText('Editing src/catalog/stock.ts');
  await expect(flight.nth(3)).toContainText('Landing in main: checking the merge');
  await expect(flight.nth(0).getByRole('img')).toHaveAccessibleName(/Write done, Check now/);
  // All kinds: by a workspace's kind.
  await part(page, 'In flight').getByLabel('Which kinds').selectOption('fix');
  await expect(flight).toHaveCount(1);

  const landed = part(page, 'Landed today').locator('tbody tr');
  await expect(landed).toHaveCount(5);
  await expect(landed.first()).toContainText('Add a discount code');
  await expect(landed.first()).toContainText('2 rounds, 1 defect');
  await expect(landed.first()).toContainText('20c37bc');
  await expect(landed.last()).toContainText('Answered');

  const today = part(page, 'Today');
  await expect(today).toContainText('4, all pushed');
  await expect(today).toContainText('1 proven by a failing test');
  await expect(today).toContainText('18 minutes, the median');
  await expect(today).toContainText(/\$\d+\.\d\d, \$0\.80 a landing/);

  const limits = part(page, 'Limits');
  await expect(limits).toContainText('Hive pauses at 90 %. Resets at ');
  await expect(limits).toContainText('$5.00 a workspace');
  await expect(limits).toContainText('Reviewer');
  await expect(limits).toContainText('The merge queue');
  await expect(limits.getByRole('meter').first()).toHaveAttribute('aria-valuenow', '41');

  await expect(lines(page, 'Earlier today').first()).toContainText('Check failed: pnpm test:e2e');

  // Its targets are 24 px or spaced (WCAG 2.2, 2.5.8), as every page's (targets.spec.ts).
  expect(crowded(await page.evaluate(collectTargets))).toEqual([]);
});

// fix/overview-fits-the-page, V119: the page never scrolls; what waits scrolls under the toolbar, what
// goes on beside it. On a wide window what waits stands in two columns, a row's buttons on one line.
const SIZES = [
  [1440, 900],
  [2560, 1360],
  [1366, 768],
  [1000, 700],
] as const;

// fix/look-pass: columns of a fixed width cut a time of hours ("1:0…"), and names beside free room.
test("Hive's tables: each column as wide as its words, a name cut only where none has room", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  const mocks = hiveMocks();
  const slow = mocks.list.workspaces.find((w) => w.hive?.live)!;
  slow.created = new Date(Date.now() - 3_753_000).toISOString();
  await mockOverview(page, mocks);
  await page.goto(`${symbiote.url}overview`);
  const flight = part(page, 'In flight').locator('tbody tr');
  await expect(flight.filter({ hasText: /1:02:\d\d/ })).toHaveCount(1);
  await expect(page.locator('.overview-table')).toHaveCount(2);
  for (const [width, size] of [
    [1440, 'default'],
    [1440, 'large'],
    [1100, 'large'],
    [2560, 'large'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const read = await page.evaluate((to) => {
      document.documentElement.dataset.textSize = to;
      const wordsOf = (cell: Element) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return Math.max(...[...range.getClientRects()].map((box) => box.width), 0);
      };
      return [...document.querySelectorAll('.overview-table')].map((table) => {
        const rows = [...table.querySelectorAll('tr')].map((row) => [...row.children]);
        const cut = (cell: Element) =>
          [cell, ...cell.children].some((box) => box.scrollWidth > box.clientWidth + 1);
        return {
          cut: rows.flatMap((row) => row.slice(1).filter(cut)).map((cell) => cell.textContent),
          names: rows.filter((row) => cut(row[0]!)).length,
          free: rows[0]!
            .slice(1)
            .map((head, i) =>
              Math.round(
                head.clientWidth - 20 - Math.max(...rows.map((row) => wordsOf(row[i + 1]!))),
              ),
            ),
        };
      });
    }, size);
    for (const [i, { cut, names, free }] of read.entries()) {
      const at = `table ${i + 1} at ${width} px, ${size} text`;
      expect.soft(cut, `${at}: cut beside its name`).toEqual([]);
      if (names > 0)
        expect.soft(Math.max(...free), `${at}: free beside a cut name`).toBeLessThan(6);
    }
  }
});

test('the page fits its window: each pane scrolls, what waits under the toolbar; two columns where it is wide', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const expectFits = async (mode: string, scroller: string, row: string) => {
    for (const [width, height] of SIZES) {
      const at = `${mode} at ${width}×${height}`;
      await page.setViewportSize({ width, height });
      await page.goto(`${symbiote.url}overview`);
      await expect(page.locator(`${scroller} ${row}`).nth(5)).toBeVisible(POLL);
      // What landed is the day's, a request of its own: under load it came after what flies.
      if (mode !== 'normal mode')
        await expect(page.locator(`${scroller} table`)).toHaveCount(2, POLL);
      await page.evaluate(() => document.fonts.ready);
      const read = await page.evaluate(
        ([scroller, row]) => {
          const root = document.scrollingElement!;
          const pane = document.querySelector<HTMLElement>(scroller!)!;
          const bar = document.querySelector('.overview .page-head')!.getBoundingClientRect();
          const first = pane.querySelector('h2')!.getBoundingClientRect();
          const rows = [...pane.querySelectorAll(row!)].map((r) => r.getBoundingClientRect());
          const feet = [...pane.querySelectorAll('.inbox-acts')].map((r) =>
            r.getBoundingClientRect(),
          );
          pane.scrollTop = pane.scrollHeight;
          return {
            root: [root.scrollHeight - root.clientHeight, root.scrollWidth - root.clientWidth],
            over: pane.scrollWidth - pane.clientWidth,
            // A toolbar of two lines is over nothing: the pane begins under it.
            top: pane.getBoundingClientRect().top - (bar.height > 60 ? bar.bottom : bar.top),
            clear: first.top - bar.bottom,
            scrolled: pane.scrollTop,
            columns: new Set(rows.slice(0, 2).map((r) => Math.round(r.x))).size,
            tables: new Set(
              [...pane.querySelectorAll('table')].map((t) =>
                Math.round(t.getBoundingClientRect().x),
              ),
            ).size,
            feet: feet.slice(0, 2).map((r) => Math.round(r.bottom)),
          };
        },
        [scroller, row],
      );
      expect.soft(read.root, `${at}: the window does not scroll`).toEqual([0, 0]);
      expect.soft(read.over, `${at}: nothing stands out at the side`).toBeLessThanOrEqual(0);
      expect.soft(read.top, `${at}: its scroller begins at the toolbar's top`).toBeCloseTo(0, 0);
      expect.soft(read.clear, `${at}: its first words are clear of the toolbar`).toBeGreaterThan(8);
      expect.soft(read.scrolled, `${at}: the pane scrolls`).toBeGreaterThan(0);
      if (mode !== 'normal mode') {
        // What flies beside what landed: over 1,750 px a row's figures stood far from its name.
        expect.soft(read.tables, `${at}: tables side by side`).toBe(width >= 2000 ? 2 : 1);
        continue;
      }
      expect.soft(read.columns, `${at}: columns`).toBe(width >= 2000 ? 2 : 1);
      if (width >= 2000) expect.soft(read.feet[0], `${at}: buttons on one line`).toBe(read.feet[1]);
    }
  };
  await mockOverview(page, manyRows(normalMocks()));
  await expectFits('normal mode', '.inbox-pane', '.inbox-item');

  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await page.unrouteAll();
  await mockOverview(page, manyRows(hiveMocks(), 12));
  await expectFits('Hive mode', '.hive-pane', 'tbody tr');
});
