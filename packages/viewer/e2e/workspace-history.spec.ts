import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// History (V77): the finished workspaces under Monitor (`h`), the picked one beside the list,
// read only — its Thread (its activity in it since V111), Brief and Changes — from Symbiote's files
// and git.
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
const HALF = 'feature/add-a-half-function';
const OLD = 'fix/scout-effort';

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();

/** Writes a file under the repository's `symbiote/`, its folders made. */
function put(path: string, text: string) {
  const file = join(symbiote.repo, 'symbiote', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

const lines = (values: unknown[]) => values.map((v) => `${JSON.stringify(v)}\n`).join('');

const at = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/**
 * A fix finished two days ago, before V77 (no `tip`): its brief, a report in its thread, one
 * recorded command; its branch gone, never merged.
 */
function oldFix() {
  put(
    `workspaces/${OLD}.json`,
    JSON.stringify({
      about: 'A workspace started in Symbiote.',
      agent: { kind: 'claude', hooks: true, activity: true, effort: 'high', started: at(50) },
      base: symbiote.shas[0],
      branch: OLD,
      brief: '# Fix: Scout effort\n\n## What happens\nScout starts at the wrong level.\n',
      created: at(50),
      finished: at(48),
      kind: 'fix',
      planFirst: false,
      title: 'Scout effort',
      worktree: `${symbiote.repo}.worktrees/fix-scout-effort`,
    }),
  );
  put(
    `threads/${OLD}.jsonl`,
    lines([
      { at: at(49.9), session: 's', kind: 'prompt', text: 'Fix the level.' },
      { at: at(49), session: 's', kind: 'report', text: 'Scout now starts at the **set** level.' },
    ]),
  );
  put(
    `activity/${OLD}.jsonl`,
    lines([
      {
        at: at(49.5),
        session: 's',
        id: 't1',
        tool: 'Bash',
        phase: 'start',
        subject: 'pnpm check',
        input: 'pnpm check',
      },
      { at: at(49.4), session: 's', id: 't1', tool: 'Bash', phase: 'end', exit: 0 },
    ]),
  );
}

/** Starts Add a half function, commits, merges it into main and cleans it up from its page. */
async function finishHalf(page: Page) {
  await page.goto(`${symbiote.url}start`);
  const start = page.getByRole('region', { name: 'New Workspace' });
  await start.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await start.getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
  await start.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  await expect(start).toBeHidden();
  symbiote.commit(HALF, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(HALF, { state: 'done' });
  git('merge', '--quiet', '--no-ff', '-m', `Merge ${HALF}: Add a half function`, HALF);
  await page.reload();
  const head = page.getByRole('region', { name: `Workspace ${HALF}` }).locator('.workspace-top');
  const cleanUp = head.getByRole('button', { name: 'Clean Up', exact: true });
  await expect(cleanUp).toBeVisible(POLL);
  await cleanUp.click();
  // Its page gone, the Overview (V91; Git before).
  await expect(page).toHaveURL(`${symbiote.url}overview`, POLL);
}

const list = (page: Page) => page.getByRole('navigation', { name: 'Finished workspaces' });
const rowOf = (page: Page, branch: string) => list(page).locator(`[data-branch="${branch}"]`);
const picked = (page: Page, branch: string) =>
  page.getByRole('region', { name: `Workspace ${branch}` });

// V119: a cell's text broke anywhere, so a table gave a name of 17 letters half its width while the
// column beside it had 1,000 px to spare; on a real report, "settings.spec:100" as "…:100" and "6".
test("a report's table: no name is broken in two, and one wider than the pane scrolls by itself", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  oldFix();
  const table = (cells: string[][]) =>
    [cells[0]!, cells[0]!.map(() => '---'), ...cells.slice(1)]
      .map((row) => `| ${row.join(' | ')} |`)
      .join('\n');
  const words =
    'a wait of its own for the page it had just left, and then the next test’s own page';
  const paths = Array.from({ length: 6 }, (_, i) => `\`theNameOfAFunctionThatTellsAllItDoes${i}\``);
  put(
    `threads/${OLD}.jsonl`,
    lines([
      { at: at(49.9), session: 's', kind: 'prompt', text: 'Fix the level.' },
      {
        at: at(49),
        session: 's',
        kind: 'report',
        text: [
          'What failed:',
          table([
            ['Test', 'Why'],
            ['`settings.spec:1006`', [words, words, words, words].join('; ')],
            ['`orchestrator.spec:214`', words],
          ]),
          'Where:',
          table([paths, paths]),
        ].join('\n\n'),
      },
    ]),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${symbiote.url}workspace-history?branch=${encodeURIComponent(OLD)}`);
  const tables = picked(page, OLD).locator('.spine-text table');
  await expect(tables).toHaveCount(2, POLL);
  const lines_ = await tables
    .first()
    .locator('td:first-child code')
    .evaluateAll((names) => names.map((name) => name.getClientRects().length));
  expect(lines_, 'the lines each name takes').toEqual([1, 1]);
  const [text, first, wide] = await Promise.all(
    [picked(page, OLD).locator('.spine-text').last(), tables.first(), tables.last()].map((it) =>
      it.evaluate((el) => ({ shown: el.clientWidth, whole: el.scrollWidth })),
    ),
  );
  expect(first!.whole, 'the first fits').toBeLessThanOrEqual(first!.shown + 1);
  expect(wide!.whole, 'the second is wider than the pane').toBeGreaterThan(text!.shown);
  expect(wide!.shown, 'and scrolls in it').toBeLessThanOrEqual(text!.shown);
  expect(text!.whole, 'the message itself does not').toBeLessThanOrEqual(text!.shown);
});

test('History, under Monitor: the cleaned-up workspaces, the picked one read only (V77)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await finishHalf(page);
  oldFix();

  // Its link under Monitor and Issues (IS1), and h.
  const pages = page.getByRole('navigation', { name: 'Pages' });
  // The Overview first (V91), Live second (V117c).
  await expect(pages.getByRole('link').nth(5)).toHaveAccessibleName('Monitor');
  await expect(pages.getByRole('link').nth(6)).toHaveAccessibleName('Issues');
  await expect(pages.getByRole('link').nth(7)).toHaveAccessibleName('History');
  await page.keyboard.press('h');
  await expect(page).toHaveURL(`${symbiote.url}workspace-history`);
  await expect(pages.getByRole('link', { name: 'History' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('.page-head h1')).toHaveText('History');
  await expect(page.locator('.page-line')).toContainText('2 finished workspaces');

  // The newest first, by day; none picked, the newest is shown.
  await expect(list(page).locator('h2')).toHaveText(['Today', /\S/]);
  await expect(list(page).locator('.history-row')).toHaveCount(2);
  await expect(rowOf(page, HALF)).toHaveAttribute('aria-current', 'true');
  // When it was merged: one of the week's merges (V119, decision 1267), counted in the toolbar.
  await expect(rowOf(page, HALF).locator('.history-outcome')).toHaveText(
    /^Merged \d\d:\d\d$/,
    POLL,
  );
  await expect(page.locator('.page-line')).toContainText('1 branch merged this week');
  await expect(rowOf(page, OLD)).toContainText('Not merged');
  const half = picked(page, HALF);
  await expect(half.locator('h2')).toContainText('Add a half function');
  const merge = git('log', '-1', '--format=%h', '--abbrev=7', 'main');
  await expect(half.locator('.history-facts')).toHaveText(
    new RegExp(`^Claude Code, .*1 commit\\. Merged into main at \\d\\d:\\d\\d as ${merge}$`),
    POLL,
  );
  // Read only: its three tabs, Thread first (V111), no terminal, no shells, no reply, no Clean up.
  await expect(half.getByRole('tab')).toHaveText(['Thread', 'Brief', 'Changes']);
  await expect(half.getByRole('tab', { name: 'Thread' })).toHaveAttribute('aria-selected', 'true');
  await expect(
    half.getByRole('button', { name: /Clean Up|Stop the Agent|New Shell/i }),
  ).toHaveCount(0);
  await expect(half.locator('textarea')).toHaveCount(0);
  // Its commit is in its Thread, in the work folded there, though its branch is gone.
  expect(git('branch', '--list', HALF)).toBe('');
  const work = half.locator('.spine-fold-line');
  await expect(work).toContainText('1 commit', POLL);
  await work.click();
  await expect(half.getByRole('list', { name: 'Thread' })).toContainText('Add half');
  await half.getByRole('tab', { name: 'Changes' }).click();
  await expect(half.getByRole('region', { name: 'Commits' })).toContainText('Add half');
  await expect(half.getByRole('region', { name: 'Files' })).toContainText('half.ts');
  await expect(half.getByRole('region', { name: 'Not committed' })).toHaveCount(0);
  await expect(page).toHaveURL(
    `${symbiote.url}workspace-history?branch=${encodeURIComponent(HALF)}&changes`,
  );

  // Search narrows the rows; Esc clears it.
  const search = page.getByRole('searchbox', { name: 'Search finished workspaces' });
  await search.fill('wrong level');
  await expect(list(page).locator('.history-row')).toHaveCount(1);
  await expect(rowOf(page, OLD)).toBeVisible();
  await search.press('Escape');
  await expect(list(page).locator('.history-row')).toHaveCount(2);

  // The arrows move the pick; the tab stays; the address keeps both through a reload.
  await rowOf(page, HALF).focus();
  await page.keyboard.press('ArrowDown');
  const old = picked(page, OLD);
  await expect(old).toBeVisible();
  await expect(rowOf(page, OLD)).toBeFocused();
  await old.getByRole('tab', { name: 'Brief' }).click();
  await expect(old.locator('.markdown')).toContainText('Scout starts at the wrong level.');
  await expect(old).toContainText('Started with Claude Code at high effort.');
  await page.reload();
  await expect(picked(page, OLD).getByRole('tab', { name: 'Brief' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // Its thread and its recorded command, from Symbiote's files.
  await picked(page, OLD).getByRole('tab', { name: 'Thread' }).click();
  await expect(picked(page, OLD).getByRole('list', { name: 'Thread' })).toContainText(
    'Scout now starts at the set',
  );
  // As recorded, from the pop-up beside the views (V119).
  await picked(page, OLD).getByRole('combobox', { name: 'Show' }).selectOption('Raw Events');
  await expect(picked(page, OLD).locator('.activity-raw')).toContainText('pnpm check');
  await picked(page, OLD).getByRole('combobox', { name: 'Show' }).selectOption('Timeline');
  // Exported from History too (V84): its record says when it finished.
  await picked(page, OLD).getByRole('button', { name: 'Export' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download Markdown' }).click(),
  ]);
  const exported = readFileSync(await download.path(), 'utf8');
  expect(exported).toContain(`branch: "${OLD}"`);
  expect(exported).toMatch(/\nfinished: "/);
  expect(exported).toContain('calls: 1');

  // A finished workspace's old address moves here.
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(HALF)}`);
  await expect(page).toHaveURL(
    `${symbiote.url}workspace-history?branch=${encodeURIComponent(HALF)}`,
    POLL,
  );
  await expect(picked(page, HALF)).toBeVisible();
});

/**
 * A workspace Hive drove, finished an hour ago, and Hive's record of it with `reviews`; `spent`,
 * its writer's spend as Clean up kept it, when given.
 */
function hiveWorkspace(
  branch: string,
  title: string,
  reviews: { verdict: string; cost?: number }[],
  spent?: { writer?: number; at: string },
) {
  const at = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  put(
    `workspaces/${branch}.json`,
    JSON.stringify({
      about: 'A workspace started in Symbiote.',
      agent: { kind: 'claude', hooks: true, activity: true, started: at(3) },
      base: symbiote.shas[0],
      branch,
      brief: `# Feature: ${title}\n\n## Goal\nDo it.\n`,
      created: at(3),
      finished: at(1),
      hive: true,
      kind: 'feature',
      planFirst: false,
      title,
      worktree: `${symbiote.repo}.worktrees/${branch.replace('/', '-')}`,
      ...(spent ? { spent } : {}),
    }),
  );
  put(
    `hive/${branch}.json`,
    JSON.stringify({
      branch,
      step: 'landed',
      round: reviews.length || 1,
      rounds: 3,
      since: at(1),
      started: at(3),
      checks: [],
      reviews: reviews.map((r, i) => ({
        round: i + 1,
        at: symbiote.shas[0],
        ms: 60_000,
        findings: [],
        ...r,
      })),
    }),
  );
}

test('History says what a Hive workspace cost, its split in the tooltip (V113)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  oldFix();
  // Its writer's spend kept at Clean up; two reviews with a cost, one that could not run.
  hiveWorkspace(
    'feature/hive-kept',
    'Kept cost',
    [
      { verdict: 'changes', cost: 1.2 },
      { verdict: 'unavailable' },
      { verdict: 'approved', cost: 2.1 },
    ],
    { writer: 9.04, at: new Date().toISOString() },
  );
  // Cleaned up before V113: its writer's transcript, read once and kept.
  const transcript = join(symbiote.repo, '..', 'v113-writer.jsonl');
  writeFileSync(transcript, `${JSON.stringify({ type: 'cost-state', totalCostUSD: 4.5 })}\n`);
  put(
    'threads/feature/hive-filled.jsonl',
    lines([
      {
        at: new Date().toISOString(),
        session: 's',
        kind: 'start',
        source: 'startup',
        transcript,
      },
    ]),
  );
  hiveWorkspace('feature/hive-filled', 'Filled in', [{ verdict: 'approved', cost: 0.5 }]);
  // Nothing of its writer left to read; a review that failed without a cost.
  hiveWorkspace('feature/hive-unknown', 'Unknown writer', [
    { verdict: 'changes', cost: 0.75 },
    { verdict: 'failed' },
  ]);
  await page.goto(`${symbiote.url}workspace-history`);
  await expect(list(page).locator('.history-row')).toHaveCount(4);

  const kept = rowOf(page, 'feature/hive-kept').locator('.history-cost');
  await expect(kept).toHaveText('$12.34');
  await expect(kept).toHaveAttribute(
    'data-tip',
    'Cost $12.34\nWriter (Claude Code) $9.04\n2 reviews $3.30\nAt list prices',
  );
  // The agent is named in the tooltip.
  await expect(rowOf(page, 'feature/hive-kept')).not.toContainText('Claude Code');
  await kept.hover();
  await expect(page.getByRole('tooltip')).toContainText('Writer (Claude Code) $9.04');
  await expect(rowOf(page, 'feature/hive-filled').locator('.history-cost')).toHaveText('$5.00');
  const unknown = rowOf(page, 'feature/hive-unknown').locator('.history-cost');
  await expect(unknown).toHaveText('≥ $0.75');
  await expect(unknown).toHaveAttribute(
    'data-tip',
    'Cost ≥ $0.75\nWriter (Claude Code) not known: its transcripts could not be read\n1 review $0.75, 1 more not known\nAt list prices',
  );
  // Normal mode: nothing new.
  await expect(rowOf(page, OLD).locator('.history-cost')).toHaveCount(0);

  // The picked one's line.
  await rowOf(page, 'feature/hive-kept').click();
  const card = picked(page, 'feature/hive-kept').locator('.history-facts .history-cost');
  await expect(card).toHaveText('$12.34');
  await expect(card).toHaveAttribute('data-tip', /^Cost \$12\.34\n/);
  await rowOf(page, 'feature/hive-unknown').click();
  await expect(
    picked(page, 'feature/hive-unknown').locator('.history-facts .history-cost'),
  ).toHaveText('≥ $0.75');
  await rowOf(page, OLD).click();
  await expect(picked(page, OLD).locator('.history-facts')).toContainText('Claude Code');
  await expect(picked(page, OLD).locator('.history-cost')).toHaveCount(0);

  // The filled-in spend is kept in its record: its transcript can go.
  const record = JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote/workspaces/feature/hive-filled.json'), 'utf8'),
  ) as { spent?: { writer?: number } };
  expect(record.spent?.writer).toBe(4.5);
});

test('History a pane at a time in a narrow window, and one kind of work (V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  oldFix();
  hiveWorkspace('feature/hive-kept', 'Kept cost', [{ verdict: 'approved', cost: 0.5 }]);
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto(`${symbiote.url}workspace-history`);
  // None named: the list, not the newest one.
  await expect(list(page).locator('.history-row')).toHaveCount(2);
  await expect(page.locator('.history-workspace')).toHaveCount(0);

  // One kind of work.
  const kind = page.getByRole('combobox', { name: 'Kind of work' });
  await kind.selectOption('Fix');
  await expect(list(page).locator('.history-row')).toHaveCount(1);
  await expect(rowOf(page, OLD)).toBeVisible();
  await kind.selectOption('All Kinds');

  // The picked one in the list's place; the toolbar's Back and the browser's both return.
  await rowOf(page, OLD).click();
  await expect(picked(page, OLD)).toBeVisible();
  await expect(list(page)).toBeHidden();
  await page.getByRole('link', { name: 'All finished workspaces' }).click();
  await expect(rowOf(page, OLD)).toBeVisible();
  await expect(picked(page, OLD)).toHaveCount(0);
  await page.goBack();
  await expect(picked(page, OLD)).toBeVisible();

  // With room again, both.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(rowOf(page, OLD)).toHaveAttribute('aria-current', 'true');
  await expect(picked(page, OLD)).toBeVisible();
});

test('History with nothing finished says where workspaces come from', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}workspace-history`);
  await expect(page.locator('.history-none')).toContainText('No Finished Workspaces Yet');
  await expect(page.locator('.page-line')).toContainText('0 finished workspaces');
});
