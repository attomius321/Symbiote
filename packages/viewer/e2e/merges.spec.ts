import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { approveBranch, queueMerge } from './approve.js';
import { unevenRows } from './rows.js';
import { serveAgentBranch, type RunningAgent } from './symbiote.js';

// Symbiote's merger agent (V26c): a conflict answered region by region by a fake Claude Code,
// written by Symbiote, reviewed in the merge the sidenav opens, asked again, then approved and
// landed.
let symbiote: RunningAgent;
const errors: string[] = [];

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const DOUBLE = 'export const double = (a: number) => a * 2;';
const SQUARE = 'export function square(a: number): number {\n  return a * a;\n}';
const CUBE = 'export function cube(a: number): number {\n  return a * a * a;\n}';

const POLL = { timeout: 15_000 };
/** What the toolbar's middle says of a merge: its word, and what about. */
const word = (entry: Locator) => entry.locator('.merge-capsule .capsule-says > b');
const detail = (entry: Locator) => entry.locator('.merge-capsule .capsule-detail');
/** Its words in full, in the panel it opens; closed again. */
async function said(entry: Locator): Promise<string> {
  await entry.locator('.capsule-says').click();
  const text = await entry.locator('.capsule-pop').innerText();
  await entry.page().keyboard.press('Escape');
  await expect(entry.locator('.capsule-pop')).toHaveCount(0);
  return text;
}
const steps = (entry: Locator) => entry.getByRole('list', { name: 'Its steps' });
const step = (entry: Locator, name: string) =>
  steps(entry).getByRole('listitem', { name, exact: true });
const commands = (entry: Locator) =>
  entry.getByRole('list', { name: 'Its commands' }).getByRole('listitem');
const log = (entry: Locator) => entry.getByRole('log', { name: 'What it wrote' });
const tab = (entry: Locator, name: string) => entry.getByRole('tab', { name, exact: true });
/** The regions the merger agent answered, whatever their file. */
const regions = (entry: Locator) =>
  entry.getByRole('list', { name: 'Its resolution' }).locator('> li');
/** The lines written in a region's place. */
const written = (region: Locator) => region.locator('[aria-label="Written in its place"]');
const files = (entry: Locator) =>
  entry.getByRole('list', { name: 'Its files' }).getByRole('button');

const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: symbiote.repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Main',
      GIT_AUTHOR_EMAIL: 'main@example.com',
      GIT_COMMITTER_NAME: 'Main',
      GIT_COMMITTER_EMAIL: 'main@example.com',
    },
  }).trim();

/** Approves `agent` and queues it into main; its merge's page, opened from the sidebar. */
async function merge(page: Page): Promise<Locator> {
  await approveBranch(page, symbiote.url, 'agent');
  await queueMerge(page, symbiote.url, 'agent');
  await page.goto(`${symbiote.url}git`);
  // In the sidebar's Merging group; opened in the main area (V29a).
  await page.locator('.sidenav [data-merge="agent"]').getByRole('link').click();
  await expect(page).toHaveURL(`${symbiote.url}?merge=agent`);
  return page.getByRole('region', { name: 'Merge of agent' });
}

test('a conflict: the merger agent answers, you ask again, then approve, and it lands', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveAgentBranch(
    {},
    {
      merger: [
        JSON.stringify({ regions: { '1': DOUBLE }, notes: { '1': "kept main's" } }),
        JSON.stringify({
          regions: { '1': `${DOUBLE}\n\n${SQUARE}\n\n${CUBE}` },
          notes: { '1': 'kept both: main first' },
        }),
      ],
    },
  );
  // main adds a function where the agent added its own: the merge conflicts.
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(math, `${readFileSync(math, 'utf8')}\n${DOUBLE}\n`);
  git('commit', '-q', '-am', 'Main: add double');
  const main = git('rev-parse', 'main');
  const entry = await merge(page);

  // Resolved by the agent, written by Symbiote, waiting for review: main has not moved.
  await expect(word(entry)).toHaveText('Review the resolution');
  await expect(detail(entry)).toHaveText('1 region');
  expect(await said(entry)).toMatch(/Resolved 1 region \(sonnet, [\d.K]+ tokens\)/);
  const region = regions(entry);
  await expect(entry.getByRole('region', { name: 'src/math.ts' })).toBeVisible();
  await expect(region.locator('.run-line')).toContainText('Region 1');
  await expect(region.locator('.run-says')).toHaveText("“kept main's”");
  // The resolution first, each line marked by its side; what it lost said in words, then shown.
  // Between the lines around it, dim (fix/merge-viewer-on-conflict).
  const resolved = written(region).locator('.conflict-line:not(.from-around)');
  await expect(resolved.locator('code')).toHaveText([DOUBLE]);
  await expect(resolved.locator('.conflict-from')).toHaveText(['main']);
  await expect(written(region).locator('.from-around .conflict-from')).toHaveText([
    'above',
    'above',
    'above',
  ]);
  await expect(region.locator('.conflict-flags > li')).toHaveText(['Drops all 6 lines from agent']);
  await expect(region.locator('.conflict-dropped code')).toHaveText([
    ...SQUARE.split('\n'),
    ...CUBE.split('\n'),
  ]);
  // The raw conflict is folded: both sides added here, nothing before.
  await expect(region.locator('.conflict-sides')).toBeHidden();
  await region.getByText('The conflict', { exact: true }).click();
  await expect(region.getByText('Both sides added here, nothing before')).toBeVisible();
  await expect(region.locator('.conflict-sides figcaption')).toHaveText(['main', 'agent']);
  await region.getByText('The conflict', { exact: true }).click();
  await expect(region.locator('.conflict-sides')).toBeHidden();
  // Try Again and Remove wait in the ⋯ menu; its row has no button to remove it (V55).
  await expect(entry.getByRole('button', { name: 'Remove' })).toHaveCount(0);
  await page.locator('.sidenav [data-merge="agent"]').hover();
  await expect(page.locator('.sidenav [data-merge="agent"]').getByRole('button')).toHaveCount(0);
  await entry.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Open Review', 'Try Again', 'Remove']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  expect(git('rev-parse', 'main')).toBe(main);
  // Its prompt: the region, numbered, and the sides' titles; not the other files.
  const [first] = symbiote.mergerPrompts();
  expect(first).toContain('main (ours): Main: add double');
  expect(first).toContain('agent (theirs): Agent: add cube');
  expect(first).toContain('Region 1 (lines');
  expect(first).not.toContain('callers');

  // Asked again with your words: its earlier answer goes with them.
  const again = entry.getByRole('button', { name: 'Request Changes' });
  await expect(again).toBeDisabled();
  await entry.getByLabel('What to change in the resolution').fill("Keep the agent's functions.");
  await again.click();
  await expect(resolved.locator('code')).toHaveText(
    `${DOUBLE}\n\n${SQUARE}\n\n${CUBE}`.split('\n'),
  );
  await expect(region.locator('.conflict-flags > li')).toHaveText([
    'Keeps every line of both sides, nothing new',
  ]);
  await expect(region.locator('.conflict-dropped')).toHaveCount(0);
  expect(symbiote.mergerPrompts()[1]).toContain(
    "Your earlier answer was reviewed: Keep the agent's functions.",
  );

  await entry.getByRole('button', { name: 'Approve' }).click();
  await expect(word(entry)).toHaveText('Landed');
  await expect(step(entry, 'Land')).toContainText(/main is at [0-9a-f]{7}/);
  const merged = readFileSync(math, 'utf8');
  for (const text of [DOUBLE, SQUARE, CUBE]) expect(merged).toContain(text);
  expect(merged).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m);
  expect(git('log', '-1', '--format=%s', 'main')).toBe('Merge agent: Agent: add cube');
  expect(git('status', '--porcelain', '--untracked-files=no')).toBe('');

  // Landed (V55): Remove, in the toolbar, takes it from the queue; the Overview shows (V91).
  await entry.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  await expect(page.locator('.sidenav [data-merge="agent"]')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Removed the merge of agent from the queue');
  expect(git('log', '-1', '--format=%s', 'main')).toBe('Merge agent: Agent: add cube');
});

/**
 * fix/fix-merger: main adds a function where the agent added its own, the merger agent keeps
 * both, and the project's check is `checks`. Approved and merged; the merge's page opened.
 */
async function resolvedConflict(
  page: Page,
  checks: string[],
  env: Record<string, string> = {},
  more: Record<string, unknown> = {},
) {
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveAgentBranch(env, {
    merger: [
      JSON.stringify({
        regions: { '1': `${DOUBLE}\n\n${SQUARE}\n\n${CUBE}` },
        notes: { '1': 'kept both: main first' },
      }),
    ],
  });
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(math, `${readFileSync(math, 'utf8')}\n${DOUBLE}\n`);
  git('commit', '-q', '-am', 'Main: add double');
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks, ...more } }),
  );
  const main = git('rev-parse', 'main');
  const entry = await merge(page);
  return { main, math, card: page.locator('.sidenav [data-merge="agent"]'), entry };
}

test('the steps and the log: each command with its time, what it writes, while it runs (V46a, V93)', async ({
  page,
}) => {
  // The second command writes, then waits for a file the test makes, then writes again.
  const flag = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-flag-')), 'go');
  // Its output is not its command's text, which heads its step: `$((40 + 2))` prints 42.
  const slow =
    'echo "first $((40 + 2))"; while [ ! -f "$E2E_FLAG" ]; do sleep 0.1; done; echo "then $((40 + 3))"';
  const { entry } = await resolvedConflict(page, ['test -f src/math.ts', slow], {
    E2E_FLAG: flag,
  });
  // It runs: its command running, with what it writes under it; the one before it passed, with its
  // time (decision 881).
  await expect(word(entry)).toHaveText('Checking the merge');
  await expect(step(entry, 'Merger agent')).toContainText('wrote 1 region');
  await expect(commands(entry)).toHaveCount(2);
  await expect(commands(entry).nth(0)).toHaveClass(/is-passed/);
  await expect(commands(entry).nth(0).locator('.run-time')).toHaveText(/^\d+:\d\d$/);
  await expect(commands(entry).nth(1)).toHaveClass(/is-running/);
  await expect(commands(entry).nth(1).locator('code')).toHaveText(slow);
  await expect(commands(entry).nth(1).locator('.run-wrote')).toHaveText('first 42');
  // A press on it shows its log: what each step did, under its heading.
  await commands(entry).nth(1).getByRole('button').click();
  await expect(tab(entry, 'Log')).toHaveAttribute('aria-selected', 'true');
  const rows = log(entry).locator('.xterm-rows');
  await expect(rows).toContainText('first 42');
  await expect(rows).not.toContainText('then 43');
  await expect(rows).toContainText('── Merge agent into main');
  await expect(rows).toContainText('1 file conflicts: src/math.ts');
  await expect(rows).toContainText('Wrote 1 region in 1 file; committed the merge');

  // The log stays where the person put it, whatever the merge comes to.
  writeFileSync(flag, '');
  await expect(rows).toContainText('then 43', POLL);
  await expect(word(entry)).toHaveText('Review the resolution', POLL);
  await expect(tab(entry, 'Log')).toHaveAttribute('aria-selected', 'true');
  expect(await said(entry)).toMatch(/checked in \d+\.\d s/);
  await tab(entry, 'Steps').click();
  await expect(commands(entry).nth(1)).toHaveClass(/is-passed/);
});

test('a merge held by a stopped one says which, and goes on once that one lands (fix/merge-says-what-holds-it)', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveAgentBranch();
  // Another branch, in a worktree of its own: the checkout stays on main.
  const folder = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-held-')), 'notes');
  git('worktree', 'add', '-q', '-b', 'notes', folder, 'main');
  writeFileSync(join(folder, 'notes.ts'), 'export const note = 1;\n');
  git('-C', folder, 'add', 'notes.ts');
  git('-C', folder, 'commit', '-q', '-m', 'Add a note');
  await approveBranch(page, symbiote.url, 'agent');
  await approveBranch(page, symbiote.url, 'notes');

  // The project has no check: agent's merge waits for Land, and holds main.
  await queueMerge(page, symbiote.url, 'agent');
  await page.goto(`${symbiote.url}?merge=agent`);
  const first = page.getByRole('region', { name: 'Merge of agent' });
  await expect(word(first)).toHaveText('Ready to land');
  await queueMerge(page, symbiote.url, 'notes');
  await page.goto(`${symbiote.url}?merge=notes`);
  const second = page.getByRole('region', { name: 'Merge of notes' });
  const held =
    'Held by agent: it waits to be landed. Nothing else merges into main until that merge lands or is removed.';
  await expect(word(second)).toHaveText('Queued');
  await expect(second.getByRole('region', { name: 'Queue', exact: true })).toContainText(held);
  expect(await said(second)).toContain(held);

  // Landed, it holds nothing: the next merge runs, and its page no longer says so.
  await page.goto(`${symbiote.url}?merge=agent`);
  await first.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(word(first)).toHaveText('Landed');
  await page.goto(`${symbiote.url}?merge=notes`);
  await expect(word(second)).toHaveText('Ready to land', POLL);
  await expect(second.getByText('Held by agent')).toHaveCount(0);
});

test('a merge at work spins on its row, and is a dot once it is your turn (fix/merging-status, V119)', async ({
  page,
}) => {
  // The check waits for a file the test makes: until then the merge is at work.
  const flag = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-flag-')), 'go');
  const { card } = await resolvedConflict(
    page,
    ['while [ ! -f "$E2E_FLAG" ]; do sleep 0.1; done'],
    { E2E_FLAG: flag },
  );
  await expect(card.locator('.ws-row-state')).toHaveText('Checking');
  await expect(card).toHaveAttribute('data-tone', 'run');
  await expect(card.locator('.ws-row-icon .wheel.spin')).toBeVisible();

  writeFileSync(flag, '');
  // Checked: the resolution is the person's to review.
  await expect(card).toHaveAttribute('data-tone', 'you', POLL);
  await expect(card.locator('.ws-row-icon .sign-wait')).toBeVisible();
});

test("the merger agent's thinking and the files it reads, while it works (V46b)", async ({
  page,
}) => {
  // The fake agent thinks and reads, then answers once the test makes a file.
  const flag = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-flag-')), 'answer');
  // At the merger's effort (V46d), a level its agent lists.
  const { entry } = await resolvedConflict(
    page,
    ['test -f src/math.ts'],
    { E2E_AGENT_FLAG: flag },
    { effort: 'high' },
  );
  // The merger agent's step at work, with the last lines of its work under it.
  await expect(word(entry)).toHaveText('Resolving conflicts');
  await expect(step(entry, 'Merger agent')).toHaveClass(/is-run/);
  await expect(step(entry, 'Merger agent').locator('.run-wrote')).toContainText('src/math.ts');
  await tab(entry, 'Log').click();
  const rows = log(entry).locator('.xterm-rows');
  await expect(rows).toContainText('Effort: high (merge.effort)');
  await expect(rows).toContainText('Claude Code 9.9.9 · claude-fake');
  await expect(rows).toContainText('∴ Both sides add a function here.');
  await expect(rows).toContainText('● Read src/math.ts');
  await expect(rows).toContainText(/⎿ \d+ lines/);
  await expect(rows).not.toContainText('Answered in');

  writeFileSync(flag, '');
  await expect(word(entry)).toHaveText('Review the resolution', POLL);
  await expect(rows).toContainText('Answered in');
  // Its JSON answer counted on one line: its regions are in Conflicts.
  await expect(rows).toContainText(/Writing its answer: [\d,]+ characters/);
  await expect(rows).not.toContainText('"regions"');
  await tab(entry, 'Steps').click();
  await expect(step(entry, 'Merger agent')).toHaveClass(/is-ok/);
  expect(symbiote.mergerArgs()[0]).toEqual(expect.arrayContaining(['--effort', 'high']));
});

// A resolution whose check failed (a flaky e2e, in the real case) is the person's to judge: the
// row says what passed and what failed, and Approve lands it.
test('a resolution whose check failed: what ran is said, and Approve lands it', async ({
  page,
}) => {
  // The project's check: its first command passes, its second fails.
  const { main, math, card, entry } = await resolvedConflict(page, [
    'test -f src/math.ts',
    'ls e2e.passed',
  ]);
  // The person's turn, not a failure.
  await expect(word(entry)).toHaveText('Review the resolution');
  await expect(entry.locator('.merge-capsule .sign-wait')).toBeVisible();
  await expect(card).toHaveAttribute('data-tone', 'you');
  expect(await said(entry)).toMatch(/its check failed \(ls e2e\.passed\)/);
  // The second command failed, with its time and its last lines; the whole of it in the log.
  await tab(entry, 'Steps').click();
  await expect(step(entry, 'Check')).toContainText('ls e2e.passed failed');
  await expect(commands(entry).nth(0)).toHaveClass(/is-passed/);
  await expect(commands(entry).nth(1)).toHaveClass(/is-failed/);
  await expect(commands(entry).nth(1).locator('code')).toHaveText('ls e2e.passed');
  await expect(commands(entry).nth(1).locator('.run-wrote')).toContainText('e2e.passed');
  await commands(entry).nth(1).getByRole('button').click();
  await expect(log(entry).locator('.xterm-rows')).toContainText('e2e.passed');
  expect(git('rev-parse', 'main')).toBe(main);

  const approveIt = entry.getByRole('button', { name: 'Approve' });
  await expect(approveIt).toHaveAttribute(
    'data-tip',
    'Land the merge, though its check failed (ls e2e.passed)',
  );
  await approveIt.click();
  await expect(word(entry)).toHaveText('Landed');
  expect(await said(entry)).toMatch(/its check failed \(ls e2e\.passed\)/);
  expect(git('log', '-1', '--format=%s', 'main')).toBe('Merge agent: Agent: add cube');
  for (const text of [DOUBLE, SQUARE, CUBE]) expect(readFileSync(math, 'utf8')).toContain(text);
});

test('Check Again: only the check runs again on the same resolution, then Approve lands it', async ({
  page,
}) => {
  // A flaky check: it passes once a file outside the merge's worktree is there.
  const flag = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-flag-')), 'passed');
  const { main, entry } = await resolvedConflict(page, ['test -f $E2E_FLAG'], { E2E_FLAG: flag });
  await expect(word(entry)).toHaveText('Review the resolution');
  await tab(entry, 'Steps').click();
  await expect(step(entry, 'Check')).toContainText('test -f $E2E_FLAG failed');

  writeFileSync(flag, '');
  await entry.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Check Again' }).click();
  await expect(step(entry, 'Check')).toHaveClass(/is-ok/, POLL);
  expect(await said(entry)).toMatch(/checked in \d+\.\d s/);
  await entry.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Check Again' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // The agent was not asked again, and its resolution is still there to review.
  expect(symbiote.mergerPrompts()).toHaveLength(1);
  await tab(entry, 'Conflicts').click();
  await expect(regions(entry)).toHaveCount(1);
  expect(git('rev-parse', 'main')).toBe(main);

  const approveIt = entry.getByRole('button', { name: 'Approve' });
  expect(await approveIt.getAttribute('data-tip')).toBeNull();
  await approveIt.click();
  await expect(word(entry)).toHaveText('Landed');
});

test('the merger agent asks you: its regions numbered, their conflict shown, and you answer it there', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveAgentBranch(
    {},
    {
      merger: [
        JSON.stringify({ needsYou: 'Region 1: double or square first?' }),
        JSON.stringify({ regions: { '1': `${DOUBLE}\n\n${SQUARE}\n\n${CUBE}` } }),
      ],
    },
  );
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(math, `${readFileSync(math, 'utf8')}\n${DOUBLE}\n`);
  git('commit', '-q', '-am', 'Main: add double');
  const main = git('rev-parse', 'main');
  const entry = await merge(page);
  await expect(word(entry)).toHaveText('Asks you');
  await expect(detail(entry)).toHaveText('Region 1: double or square first?');
  await expect(entry.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  expect(git('rev-parse', 'main')).toBe(main);
  // Conflicts first: the question in full, its file, the region the question names, numbered, with
  // the lines around it and its sides (fix/merge-viewer-on-conflict).
  await expect(tab(entry, 'Conflicts')).toHaveAttribute('aria-selected', 'true');
  await expect(entry.getByRole('listitem', { name: 'Merger agent' })).toContainText(
    'Region 1: double or square first?',
  );
  await expect(files(entry)).toHaveText([/^math\.tssrc1 regionWaiting for your answer$/]);
  const region = entry.getByRole('list', { name: 'What it asks about' }).locator('> li');
  await expect(region.locator('.run-line')).toContainText('Region 1');
  await expect(region.locator('.conflict-asked')).toHaveText('It asks about this one');
  await expect(region.locator('.conflict-sides figcaption')).toHaveText(['main', 'agent']);
  await expect(region.locator('.conflict-sides figure').nth(1)).toContainText(
    'export function square',
  );
  await expect(region.locator('.from-around .conflict-from').first()).toHaveText('above');

  // Answered on the page: it runs again with the question and the answer.
  await entry.getByLabel('Your answer to the merger agent').fill('Double first, then both.');
  await entry.getByRole('button', { name: 'Answer', exact: true }).click();
  await expect(word(entry)).toHaveText('Review the resolution');
  expect(symbiote.mergerPrompts()[1]).toContain(
    'You asked: Region 1: double or square first?\nThe person answered: Double first, then both.',
  );
  await expect(regions(entry).locator('.conflict-flags > li')).toHaveText([
    'Keeps every line of both sides, nothing new',
  ]);
  expect(git('rev-parse', 'main')).toBe(main);
});

test('asked again: the files stay listed, and the log goes to the new run (fix/merge-viewer-on-conflict)', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  const flag = join(mkdtempSync(join(tmpdir(), 'symbiote-e2e-flag-')), 'answer');
  writeFileSync(flag, '');
  const { entry } = await resolvedConflict(
    page,
    // A check of 120 lines and the merge it ran on: each run's end is its own.
    [
      'for i in $(seq 1 120); do echo "line $i"; done; echo "checked $(git rev-parse --short HEAD)"',
    ],
    { E2E_AGENT_FLAG: flag },
  );
  await expect(word(entry)).toHaveText('Review the resolution');
  const rows = log(entry).locator('.xterm-rows');
  // Scrolled up in run 1's log.
  await tab(entry, 'Log').click();
  await expect(rows).toContainText('checked');
  await log(entry).hover();
  await page.mouse.wheel(0, -2000);
  await expect(rows).not.toContainText('checked');
  await tab(entry, 'Conflicts').click();

  rmSync(flag);
  await entry.getByLabel('What to change in the resolution').fill('Keep them.');
  await entry.getByRole('button', { name: 'Request Changes' }).click();
  // Its file stays listed while the merge runs again: looked at until the agent works.
  const seen: string[] = [];
  for (
    const until = Date.now() + 15_000;
    Date.now() < until && seen.at(-1) !== 'Resolving conflicts: Conflicts';
  ) {
    const now = `${(await word(entry).textContent()) ?? ''}: ${(await tab(entry, 'Conflicts').count()) > 0 ? 'Conflicts' : 'no Conflicts'}`;
    if (seen.at(-1) !== now) seen.push(now);
  }
  expect(seen.filter((s) => s.endsWith('no Conflicts'))).toEqual([]);
  expect(seen.at(-1)).toBe('Resolving conflicts: Conflicts');
  await expect(files(entry)).toHaveText([/^math\.tssrc.*Resolving…$/]);
  writeFileSync(flag, '');
  await expect(word(entry)).toHaveText('Review the resolution');
  // The log is at run 2's end, not on run 1's lines it was scrolled to.
  await tab(entry, 'Log').click();
  await expect(rows).toContainText('line 120checked');
  await expect(rows).not.toContainText('line 80');
});

// fix/scribe-terminal-problem: the fit add-on counted the rows from the height of the box xterm
// opened in, its padding included (border-box), and the box cut the last line off.
test("the log's last line whole at every height (fix/scribe-terminal-problem)", async ({
  page,
}) => {
  const { entry } = await resolvedConflict(page, [
    'for i in $(seq 1 120); do echo "line $i"; done',
  ]);
  await expect(word(entry)).toHaveText('Review the resolution');
  await tab(entry, 'Log').click();
  const screen = log(entry);
  await expect(screen.locator('.xterm-rows')).toContainText('line 120');
  // The log takes what is left of the page (V69), as the window: one cycle of a 19 px row.
  for (let height = 881; height < 900; height++) {
    await page.setViewportSize({ width: 1440, height });
    const past = await screen.evaluate(async (box) => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      const rows = box.querySelector('.xterm-screen')?.getBoundingClientRect();
      const outer = box.getBoundingClientRect();
      if (!rows) throw new Error('no log');
      return rows.bottom - (outer.bottom - parseFloat(getComputedStyle(box).paddingBottom));
    });
    expect.soft(past, `at 1440×${height}: its rows inside the padding`).toBeLessThanOrEqual(0.5);
  }
});

test("a merge like the person's: the line copied from above it marked and shown first, a rewrite said, closing lines kept (fix/merge-viewer-on-conflict)", async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  const test1 = (name: string, value: string) =>
    `  it('${name}', () => {\n    expect(${value}).toBe(true);\n  });\n`;
  const tests = (more: string) => `describe('total', () => {\n${test1('adds', 'true')}${more}});\n`;
  const readme = (paragraph: string) => `# Shop\n\n${paragraph}\n\n## Install\n\nnpm i\n`;
  const changelog = (entries: string) =>
    `# Changelog\n\n## Unreleased\n${entries}\n## 1.0.0\n- First release.\n`;
  const MAIN_TESTS = test1('rounds', 'round()') + test1('rounds halves', 'half()');
  const AGENT_TESTS = test1('applies a code', 'code()') + test1('ignores a code', 'none()');
  symbiote = await serveAgentBranch(
    {},
    {
      merger: [
        JSON.stringify({
          regions: {
            // CHANGELOG.md, README.md, src/total.test.ts: git's order.
            '1': '## Unreleased\n- Totals are rounded to cents.\n- Discount codes at checkout.',
            '2': 'Totals are the sum of the prices, less any\ndiscount code, rounded to cents.',
            '3': `${MAIN_TESTS}${AGENT_TESTS}`.trimEnd(),
          },
        }),
      ],
    },
  );
  const write = (files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files))
      writeFileSync(join(symbiote.repo, path), text);
  };
  write({
    'CHANGELOG.md': changelog(''),
    'README.md': readme('Totals are the sum of the prices.'),
    'src/total.test.ts': tests(''),
  });
  git('add', '.');
  git('commit', '-q', '-m', 'Main: docs and tests');
  git('checkout', '-q', 'agent');
  git('merge', '-q', '--no-edit', 'main');
  write({
    'CHANGELOG.md': changelog('- Discount codes at checkout.\n'),
    'README.md': readme('Totals are the sum of the prices, less any\ndiscount code.'),
    'src/total.test.ts': tests(AGENT_TESTS),
  });
  git('commit', '-q', '-am', 'Agent: discount codes');
  git('checkout', '-q', 'main');
  write({
    'CHANGELOG.md': changelog('- Totals are rounded to cents.\n'),
    'README.md': readme('Totals are the sum of the prices, rounded\nto cents.'),
    'src/total.test.ts': tests(MAIN_TESTS),
  });
  git('commit', '-q', '-am', 'Main: rounding');
  const entry = await merge(page);
  await expect(word(entry)).toHaveText('Review the resolution');

  await expect(files(entry)).toHaveText([
    /^CHANGELOG\.md1 regionRepeats “## Unreleased” from just above it$/,
    /^README\.md1 region1 line written by the agent, with the changes of the 3 it replaces$/,
    /^total\.test\.tssrc1 regionKeeps every line of both sides, nothing new$/,
  ]);
  await expect(files(entry).nth(0)).toHaveClass(/is-bad/);
  await expect(files(entry).nth(1)).toHaveClass(/is-new/);
  await expect(files(entry).nth(2)).toHaveClass(/is-ok/);
  // The copy's file comes first, between the lines around it.
  const file = (path: string) => entry.getByRole('region', { name: path });
  await expect(entry.locator('.conflict-file').first()).toContainText('CHANGELOG.md');
  const changelogRegion = file('CHANGELOG.md').locator('.conflict-regions > li');
  await expect(changelogRegion.locator('.run-line')).toContainText('Region 1');
  const resolved = written(changelogRegion).locator('.conflict-line');
  // A blank line around it carries no name.
  await expect(resolved.locator('.conflict-from')).toHaveText([
    'above',
    '',
    'above',
    'new',
    'main',
    'agent',
    '',
    'below',
    'below',
  ]);
  await expect(resolved.nth(3)).toContainText('also just above');
  // README: both sides' lines rewritten, their changes kept: listed, not struck out.
  await files(entry).nth(1).click();
  const readmeRegion = file('README.md').locator('.conflict-regions > li');
  await expect(file('README.md').locator('.conflict-file')).toBeInViewport();
  await expect(readmeRegion.locator('.run-line')).toContainText('Region 2');
  await expect(readmeRegion.locator('.conflict-rewritten > .conflict-sub')).toHaveText([
    'Rewritten from main, its changes kept',
    'Rewritten from agent, its changes kept',
  ]);
  await expect(readmeRegion.locator('.conflict-rewritten code')).toHaveText([
    'Totals are the sum of the prices, rounded',
    'to cents.',
    'discount code.',
  ]);
});

test('a resolution of two files: each listed with what it did, the one that loses lines first (V46c)', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  const APP_MAIN = 'export const mainNote = 1;';
  const APP_AGENT = 'export const agentNote = 2;';
  symbiote = await serveAgentBranch(
    {},
    {
      merger: [
        JSON.stringify({
          // Region 1 in src/app.ts keeps both; region 2 in src/math.ts drops the agent's.
          regions: { '1': `${APP_MAIN}\n${APP_AGENT}`, '2': DOUBLE },
          notes: { '1': 'kept both', '2': "kept main's" },
        }),
      ],
    },
  );
  const app = join(symbiote.repo, 'src/app.ts');
  const math = join(symbiote.repo, 'src/math.ts');
  git('checkout', '-q', 'agent');
  writeFileSync(app, `${readFileSync(app, 'utf8')}\n${APP_AGENT}\n`);
  git('commit', '-q', '-am', 'Agent: note in app');
  git('checkout', '-q', 'main');
  writeFileSync(app, `${readFileSync(app, 'utf8')}\n${APP_MAIN}\n`);
  writeFileSync(math, `${readFileSync(math, 'utf8')}\n${DOUBLE}\n`);
  git('commit', '-q', '-am', 'Main: add double and a note');
  const entry = await merge(page);
  await expect(word(entry)).toHaveText('Review the resolution');

  // Conflicts first, once resolved: each file, its regions and what they did, the one that loses lines
  // before the others.
  await expect(tab(entry, 'Conflicts')).toHaveAttribute('aria-selected', 'true');
  await expect(files(entry)).toHaveText([
    /^math\.tssrc1 regionDrops all 6 lines from agent$/,
    /^app\.tssrc1 regionKeeps every line of both sides, nothing new$/,
  ]);
  await expect(entry.locator('.conflict-file')).toHaveText([
    /^math\.tssrc1 region$/,
    /^app\.tssrc1 region$/,
  ]);
  await files(entry).nth(1).click();
  const other = entry.getByRole('region', { name: 'src/app.ts' });
  await expect(other.locator('.conflict-file')).toBeInViewport();
  await expect(written(other).locator('.conflict-line:not(.from-around) code')).toHaveText([
    APP_MAIN,
    APP_AGENT,
  ]);

  // The log a tab away, the files hidden meanwhile.
  await tab(entry, 'Log').click();
  await expect(log(entry).locator('.xterm-rows')).toContainText(
    '2 files conflict: src/app.ts, src/math.ts',
  );
  await expect(other).toHaveCount(0);
  await tab(entry, 'Conflicts').click();
  await expect(log(entry)).toHaveCount(0);
  await expect(other).toBeVisible();
});

test('a merge that landed: its steps, where it landed, its commits, and its log down to the page’s end (V93, V119)', async ({
  page,
}) => {
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveAgentBranch();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks: ['echo checked'] } }),
  );
  const entry = await merge(page);
  await expect(word(entry)).toHaveText('Landed');
  await expect(entry.locator('.merge-capsule .sign-ok')).toBeVisible();

  // Its title and where it went: the subject's words, without a workspace.
  await expect(entry.locator('h1')).toHaveText('Agent: add cube');
  await expect(entry.locator('.page-line')).toHaveText('agent into main');
  // Its steps, each done: the approval, the merge, the check's command with its time, the landing.
  await expect(steps(entry).getByRole('heading')).toHaveText([
    'Approved',
    'Merge',
    'Check',
    'Land',
  ]);
  await expect(steps(entry).locator('.run-item.is-ok')).toHaveCount(4);
  await expect(step(entry, 'Approved')).toContainText('By you');
  await expect(step(entry, 'Merge')).toContainText(/Into main at [0-9a-f]{7}, no conflicts/);
  await expect(commands(entry).locator('code')).toHaveText(['echo checked']);
  await expect(commands(entry).locator('.run-time')).toHaveText(/^\d+:\d\d$/);
  await expect(step(entry, 'Land')).toContainText(/main is at [0-9a-f]{7}/);
  // It never conflicted: two views.
  await expect(entry.getByRole('tab')).toHaveText(['Steps', 'Log']);
  // Beside it, when it landed and as what.
  const facts = entry.getByRole('region', { name: 'Landed' });
  await expect(facts.locator('dt')).toHaveText(['At', 'Took', 'Commit']);
  expect(await unevenRows(page)).toEqual([]);

  // Its log fills the page to its end, at any height.
  await tab(entry, 'Log').click();
  for (const height of [900, 700]) {
    await page.setViewportSize({ width: 1440, height });
    await expect
      .poll(() => log(entry).evaluate((box) => Math.round(box.getBoundingClientRect().bottom)))
      .toBe(height);
  }
});
