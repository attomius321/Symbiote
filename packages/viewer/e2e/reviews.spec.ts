import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectProgress, finishPanel, finishReview, showFacts, showSide } from './review-page.js';
import { showGraph, serveAgentBranch, type RunningAgent } from './symbiote.js';

// Branch reviews (V15): review an agent's branch, then only what it changed since. Each test
// gets its own repository: reviews write into it.
let symbiote: RunningAgent;
const errors: string[] = [];
// `SYMBIOTE_CODE`: a stand-in for VS Code that writes what it was given.
const dir = mkdtempSync(join(tmpdir(), 'symbiote-e2e-code-'));
const log = join(dir, 'opened.jsonl');
const fake = join(dir, 'code');
writeFileSync(
  fake,
  '#!/usr/bin/env node\n' +
    `require('node:fs').appendFileSync(${JSON.stringify(log)}, ` +
    "JSON.stringify(process.argv.slice(2)) + '\\n');\n",
);
chmodSync(fake, 0o755);
const opened = (): string[][] =>
  existsSync(log)
    ? readFileSync(log, 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as string[])
    : [];

test.beforeEach(async ({ page }) => {
  rmSync(log, { force: true });
  symbiote = await serveAgentBranch({ SYMBIOTE_CODE: fake });
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

const short = (sha: string | undefined) => (sha ?? '').slice(0, 7);
const row = (page: Page, subject: string) =>
  page.locator('.commit', { has: page.locator('.commit-subject', { hasText: subject }) });
const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: symbiote.repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Agent',
      GIT_AUTHOR_EMAIL: 'agent@example.com',
      GIT_COMMITTER_NAME: 'Agent',
      GIT_COMMITTER_EMAIL: 'agent@example.com',
    },
  }).trim();
const originGit = (...args: string[]) => git('--git-dir', symbiote.origin, ...args);
/** Reviews `branch` from Git's branches panel: its menu's Review (a commit's menu has none). */
const review = async (page: Page, branch: string) => {
  await page
    .getByRole('complementary', { name: 'Branches' })
    .locator('.branches-branch', {
      has: page.locator('.branches-name', { hasText: new RegExp(`^${branch}$`) }),
    })
    // The local branch: Local is listed before Remotes (origin/main is a "main" there too).
    .first()
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Review', exact: true }).click();
};
const reviewFile = () =>
  join(symbiote.repo, 'symbiote', 'reviews', 'agent', 'reviewer@example.com.json');

test('reviews a branch, then only what the agent changed since', async ({ page }) => {
  const [base, , cube] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);

  await review(page, 'agent');

  // From where the branch left main to its tip.
  await expect(page).toHaveURL(/\/review\/agent\/$/);
  // The title and its line; what is compared is among the change's facts (V119).
  await expect(page.locator('.review-of')).toHaveText('Review of agent');
  await expect(page.locator('.diff-line')).toHaveText('agent into main, 2 commits');
  const facts = await showFacts(page);
  await expect(facts.locator('.review-after')).toHaveText('none yet');
  await expect(facts.locator('.revisions')).toHaveText(`${short(base)} → ${short(cube)}`);
  await showGraph(page);
  await showSide(page, 'Changes');
  await expectProgress(page, '0 of 1', '0 of 2');
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('j');
    await page.keyboard.press('r');
  }
  // Every symbol of its one file: the line says it is done (V108).
  await expect(page.locator('.review-progress')).toHaveText('1 file viewed, 2 changes reviewed');

  // In symbiote/reviews/, out of git, written mark by mark: read once both have landed.
  const read = () =>
    existsSync(reviewFile())
      ? (JSON.parse(readFileSync(reviewFile(), 'utf8')) as {
          base: string;
          head: string;
          marks: Record<string, string>;
        })
      : null;
  await expect
    .poll(() => Object.keys(read()?.marks ?? {}).sort())
    .toEqual(['src/math.ts#cube', 'src/math.ts#square']);
  expect(read()).toMatchObject({ base, head: cube });
  expect(git('status', '--porcelain', '--untracked-files=all')).toBe('');

  // Back on the commits page the branch is being reviewed (V16: "✓" is an approval).
  await page.getByRole('link', { name: 'Back to Git' }).click();
  await expect(row(page, 'Agent: add cube').locator('.ref-review')).toHaveText('…');

  // The agent changes square and adds half.
  git('checkout', '-q', 'agent');
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(
    math,
    readFileSync(math, 'utf8').replace('return a * a;', 'return a ** 2;') +
      '\nexport function half(a: number): number {\n  return a / 2;\n}\n',
  );
  git('commit', '-q', '-am', 'Agent: square with **, add half');
  const tip = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const added = row(page, 'Agent: square with **');
  await expect(added.locator('.ref-review')).toHaveText('+1');
  await expect(added.locator('.review-new')).toHaveCount(1);
  await expect(row(page, 'Agent: add cube').locator('.review-new')).toHaveCount(0);

  // Reviewing again: only square (changed) and half (new) are left.
  await review(page, 'agent');
  await expect(page.locator('.review-of')).toHaveText('Review of agent');
  await expect(page.locator('.diff-line')).toHaveText(
    'agent into main, 3 commits, 1 since your last review',
  );
  const after = await showFacts(page);
  await expect(after.locator('.review-after')).toHaveText('1 commit since');
  await expect(after.locator('.revisions')).toHaveText(`${short(base)} → ${short(tip)}`);
  await showGraph(page);
  await showSide(page, 'Changes');
  await expectProgress(page, '0 of 1', '1 of 3');
  await expect(page.locator('.stale-note')).toContainText('1 symbol changed since you reviewed it');

  // A new `symbiote view` (another port) finds the review in the repository.
  const url = await symbiote.restart();
  await page.goto(`${url}review/agent/`);
  await showGraph(page);
  await expectProgress(page, '0 of 1', '1 of 3');
});

test('keeps the verdict picked on the Graph page through g to Files, where it is sent (fix/hive-turn-end-flaky-tests-verdict)', async ({
  page,
}) => {
  const [, , cube] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await review(page, 'agent');
  await expect(page).toHaveURL(/\/review\/agent\/$/);
  await showGraph(page);
  const panel = await finishPanel(page);
  const summary = panel.getByRole('textbox', { name: 'Review summary' });
  const changes = panel.getByRole('radio', { name: 'Request changes' });
  await summary.fill('Return early for 0.');
  await changes.check();
  // `g` is a key of the page, not of the summary: Escape closes the panel first.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await page.keyboard.press('g');
  await expect(page.locator('.page-switch').getByRole('tab', { name: 'Files' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await finishPanel(page);
  await expect(summary).toHaveValue('Return early for 0.');
  await expect(changes).toBeChecked();
  // And back: still the verdict picked.
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await finishPanel(page);
  await expect(changes).toBeChecked();
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await finishPanel(page);
  await panel.getByRole('button', { name: 'Request Changes' }).click();
  await expect(panel.locator('.finished')).toContainText('Changes requested');
  const verdicts = (
    JSON.parse(readFileSync(reviewFile(), 'utf8')) as {
      verdicts: { event: string; head: string; summary: string }[];
    }
  ).verdicts;
  expect(verdicts.at(-1)).toMatchObject({
    event: 'request-changes',
    head: cube,
    summary: 'Return early for 0.',
  });
  // Finished: the next review starts at Comment again.
  await panel.getByRole('button', { name: 'Write another' }).click();
  await expect(panel.getByRole('radio', { name: 'Comment' })).toBeChecked();
  await expect(summary).toHaveValue('');
});

test('finishes a review: changes requested for the agent, then approved to merge (V16, V17)', async ({
  page,
}) => {
  const [, , cube] = symbiote.shas;
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${symbiote.url}git`);
  await review(page, 'agent');
  await expect(page).toHaveURL(/\/review\/agent\/$/);

  // A comment on square, then Request changes.
  await showGraph(page);
  await showSide(page, 'Changes');
  await page.locator('.list-link', { hasText: 'square' }).click();
  const panel = page.getByRole('complementary', { name: 'Symbol detail' });
  await expect(panel.locator('.row-add').first()).toBeVisible();
  await page.keyboard.press('c');
  await page.keyboard.type('Return early for 0.');
  await page.keyboard.press('Control+Enter');
  await expect(panel.locator('.draft-body')).toHaveText('Return early for 0.');
  // Among its file's rows (V119), and counted where the review is finished.
  await showSide(page, 'Files');
  await expect(page.getByRole('button', { name: 'Your comment on square' })).toHaveText(
    'Return early for 0.',
  );
  await expect((await finishPanel(page)).locator('.finish-drafted')).toHaveText(
    '1 comment drafted',
  );
  await finishReview(page, 'Request changes', 'One thing.');
  const finished = page.locator('.finished');
  await expect(finished.getByRole('heading')).toContainText('Changes requested');
  await expect(finished).toContainText('The agent finds your review in symbiote/reviews/agent/.');
  await expect(page.locator('.draft-row')).toHaveCount(0);

  // For a chat: the text on the clipboard.
  await page.getByRole('button', { name: 'Copy for the agent' }).click();
  await expect(finished).toContainText('Copied.');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(
    new RegExp(
      `^Address this review of the branch agent \\(reviewer@example\\.com, at ${short(cube)}\\): changes requested\\.`,
    ),
  );
  expect(text).toMatch(
    /\nsrc\/math\.ts:\d+ · square\n {4}export function square\(a: number\): number \{\nReturn early for 0\.\n/,
  );

  // In the review's JSON, for the agent; nothing pushed.
  const saved = JSON.parse(readFileSync(reviewFile(), 'utf8')) as {
    drafts: unknown[];
    verdicts: { event: string; head: string; summary: string; comments: unknown[] }[];
  };
  expect(saved.drafts).toEqual([]);
  expect(saved.verdicts).toEqual([
    expect.objectContaining({
      event: 'request-changes',
      head: cube,
      summary: 'One thing.',
      comments: [
        expect.objectContaining({
          symbol: 'src/math.ts#square',
          side: 'head',
          path: 'src/math.ts',
          body: 'Return early for 0.',
          code: 'export function square(a: number): number {',
        }),
      ],
    }),
  ]);
  expect(() => originGit('rev-parse', '--verify', '--quiet', 'agent')).toThrow();
  await page.getByRole('link', { name: 'Back to Git' }).click();
  await expect(row(page, 'Agent: add cube').locator('.ref-review')).toHaveText('✗');
  await expect(row(page, 'Agent: add cube').locator('.ref-review')).toHaveClass(
    /ref-review-changes/,
  );

  // The agent fixes it.
  git('checkout', '-q', 'agent');
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(
    math,
    readFileSync(math, 'utf8').replace(
      '  return a * a;\n',
      '  if (a === 0) return 0;\n  return a * a;\n',
    ),
  );
  git('commit', '-q', '-am', 'Agent: square returns early for 0');
  const fix = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(row(page, 'Agent: square returns early').locator('.ref-review')).toHaveText('+1');

  // Reviewed again and approved (V17): metadata for the agent, the merge into main; no push.
  await review(page, 'agent');
  await expect(page.locator('.review-of')).toHaveText('Review of agent');
  await expect(page.locator('.diff-line')).toContainText('1 since your last review');
  const finish = await finishPanel(page);
  await expect(finish.locator('.merge-check')).toHaveText('Merges cleanly into main.');
  await finish.getByRole('radio', { name: 'Approve' }).check();
  // Where the verdict goes, behind the help beside the panel's title (V37).
  await page.getByRole('button', { name: 'Where the verdict goes' }).hover();
  await expect(page.getByRole('tooltip')).toContainText(
    `Approve, then Merge: Symbiote merges ${short(fix)} into main (or a branch you pick), checks it and lands it.`,
  );
  await page.mouse.move(0, 0);
  // Not approved yet: nothing to merge.
  await expect(page.getByRole('button', { name: /^Merge into/ })).toHaveCount(0);
  // Where it can go is read a moment later: nothing moves from under the pointer as it arrives, and
  // what was done meanwhile still says so.
  await page.route('**/api/merges/targets?**', async (route) => {
    await new Promise((done) => setTimeout(done, 500));
    await route.continue();
  });
  await finish.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(finished.getByRole('heading')).toContainText(`Approved ${short(fix)}`);
  await expect(finished).toContainText('Symbiote merges it, checks it and lands it.');
  const copy = page.getByRole('button', { name: 'Copy for the agent' });
  await copy.click();
  const before = await copy.boundingBox();
  await expect(finished.getByLabel('Branch to merge into')).toBeVisible();
  expect(await copy.boundingBox()).toEqual(before);
  await expect(finished).toContainText('Copied.');
  await page.unroute('**/api/merges/targets?**');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `Approved the branch agent at ${short(fix)}: Symbiote merges ${short(fix)} into main; do not merge it yourself.\n\n` +
      'The review: symbiote/reviews/agent/reviewer@example.com.json; how to act on it: symbiote/AGENTS.md.\n',
  );
  expect(() => originGit('rev-parse', '--verify', '--quiet', 'agent')).toThrow();
  const verdicts = (JSON.parse(readFileSync(reviewFile(), 'utf8')) as { verdicts: unknown[] })
    .verdicts;
  expect(verdicts.at(-1)).toMatchObject({ event: 'approve', head: fix, into: 'main' });
  // What an agent opening it reads first, and the instructions beside it.
  expect(readFileSync(reviewFile(), 'utf8').split('\n')[1]).toContain('symbiote/AGENTS.md');
  const agents = readFileSync(join(symbiote.repo, 'symbiote', 'AGENTS.md'), 'utf8');
  expect(agents).not.toContain('git merge --no-ff');
  expect(agents).toContain('Do not merge it yourself');
  expect(git('status', '--porcelain', '--untracked-files=all')).toBe('');
  await page.getByRole('link', { name: 'Back to Git' }).click();
  const approved = row(page, 'Agent: square returns early').locator('.ref-review').first();
  await expect(approved).toHaveText('✓');
  await expect(approved).toHaveAttribute('data-tip', 'Approved');
  // In the verdict's own colour, not the badge's text colour.
  await expect(approved).toHaveClass(/ref-review-approved/);
  const look = await approved.evaluate((el) => {
    const badge = el.parentElement!;
    return {
      color: getComputedStyle(el).color,
      badgeColor: getComputedStyle(badge).color,
      height: el.getBoundingClientRect().height,
      badgeHeight: badge.getBoundingClientRect().height,
    };
  });
  expect(look.color).not.toBe(look.badgeColor);
  expect(look.height).toBeLessThanOrEqual(look.badgeHeight);

  // Symbiote merges the approved commit (V26a): what the panel holds from then on, main picked.
  await review(page, 'agent');
  await finishPanel(page);
  const target = page.getByLabel('Branch to merge into');
  await expect(target).toHaveValue('main');
  await expect(target.locator('option')).toHaveText(['main']);
  const main = git('rev-parse', 'main');
  await page.getByRole('button', { name: 'Merge into main', exact: true }).click();
  // No check in this repository: merged in Symbiote's worktree, waiting for Land; main unchanged.
  await expect(page.locator('p.merge-control')).toHaveText(
    /^Merged, not checked: no check to run: set merge.checks in symbiote\/config.json/,
  );
  expect(git('rev-parse', 'main')).toBe(main);

  // In the sidenav's Merging group; open, in the main area (V29a).
  await page.goto(`${symbiote.url}git`);
  await expect(
    page.getByRole('region', { name: 'Merging' }).locator('[data-merge="agent"]'),
  ).toBeVisible();
  await page.goto(`${symbiote.url}?merge=agent`);
  const entry = page.getByRole('region', { name: 'Merge of agent' });
  const state = entry.locator('.merge-capsule .capsule-says');
  await expect(state).toContainText('Ready to land');
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(state).toContainText('Landed');
  const merge = git('rev-parse', 'main');
  expect(git('log', '-1', '--format=%P%n%s', merge)).toBe(
    `${main} ${fix}\nMerge agent: Agent: square returns early for 0`,
  );
  // Fast-forwarded in this checkout, which has main: its files are the merge's.
  expect(git('status', '--porcelain', '--untracked-files=all')).toBe('');
  expect(readFileSync(math, 'utf8')).toContain('if (a === 0) return 0;');
  await expect(entry.getByRole('button', { name: 'Land', exact: true })).toHaveCount(0);

  // The review says so too, and asks for no second merge into main (V119).
  await page.goto(`${symbiote.url}review/agent/`);
  await finishPanel(page);
  await expect(page.locator('p.merge-control')).toHaveText(`Landed: main is at ${short(merge)}`);
  await expect(page.getByRole('button', { name: /^Merge into/ })).toHaveCount(0);

  await page.goto(`${symbiote.url}git`);
  await expect(
    row(page, 'Agent: square returns early').locator('.ref-review').first(),
  ).toHaveAttribute('data-tip', 'Approved, merged into main');
});

test('says a branch will conflict with main; resolved on the branch, only its commit is new (V17)', async ({
  page,
}) => {
  const [, , cube] = symbiote.shas;
  const math = join(symbiote.repo, 'src/math.ts');
  // main adds a function where the agent added its own: the merge conflicts.
  writeFileSync(
    math,
    `${readFileSync(math, 'utf8')}\nexport const double = (a: number) => a * 2;\n`,
  );
  git('commit', '-q', '-am', 'Main: add double');
  await page.goto(`${symbiote.url}git`);
  await review(page, 'agent');
  await finishPanel(page);
  // Each file on its line, its folder beside it: a button that opens it in VS Code.
  const check = page.locator('.merge-check');
  await expect(check.locator('.merge-check-head')).toHaveText(
    'Conflicts with main in 1 file. The merger agent gets them, and you review its resolution before it lands.',
  );
  await expect(check.locator('li')).toHaveText(['math.tssrc']);
  await check.getByRole('button', { name: 'Open src/math.ts in VS Code' }).click();
  await expect(check.getByRole('status')).toHaveText('Opened src/math.ts in VS Code');
  expect(opened()).toEqual([
    [symbiote.repo, '--goto', `${join(symbiote.repo, 'src', 'math.ts')}:1:1`],
  ]);
  await finishReview(page, 'Approve');
  await expect(page.locator('.finished')).toContainText(`Approved ${short(cube)}`);
  // Symbiote's merge stops at the conflict (V26a): nothing changes, the file is named.
  const main = git('rev-parse', 'main');
  await page.getByRole('button', { name: 'Merge into main', exact: true }).click();
  await expect(page.locator('p.merge-control')).toHaveText('Conflicts with main in 1 file');
  expect(git('rev-parse', 'main')).toBe(main);
  await page.goto(`${symbiote.url}?merge=agent`);
  const entry = page.getByRole('region', { name: 'Merge of agent' });
  await expect(entry).toContainText('merge main into agent, resolve it there, and review it again');
  // Its file in its Files list (V46c), not resolved: no merger agent here.
  await entry.getByRole('tab', { name: /^Conflicts/ }).click();
  await expect(entry.getByRole('list', { name: 'Its files' }).getByRole('button')).toHaveText([
    /^math\.ts ?src.*Not resolved$/,
  ]);
  await entry.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('region', { name: 'Merging' })).toHaveCount(0);
  await page.goto(`${symbiote.url}git`);

  // The agent merges main into its branch and resolves the conflict there.
  git('checkout', '-q', 'agent');
  expect(() => git('merge', '-q', '--no-edit', 'main')).toThrow();
  const theirs = readFileSync(math, 'utf8')
    .split('\n')
    .filter((line) => !/^(<<<<<<<|=======|>>>>>>>)/.test(line))
    .join('\n');
  writeFileSync(math, theirs);
  git('commit', '-q', '-am', 'Merge main into agent');
  git('checkout', '-q', 'main');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  // One commit since the approval, the merge; main's own commit is not the branch's.
  const merged = row(page, 'Merge main into agent');
  await expect(merged.locator('.ref-review')).toHaveText('+1');
  await expect(merged.locator('.review-new')).toHaveCount(1);
  await expect(row(page, 'Main: add double').locator('.review-new')).toHaveCount(0);

  // Reviewed again: the merge into main is clean now.
  await review(page, 'agent');
  await finishPanel(page);
  await expect(page.locator('.merge-check')).toHaveText('Merges cleanly into main.');
});

test("reviews the agent's commits on main itself; an approval says they may be pushed (V16, V17)", async ({
  page,
}) => {
  const math = join(symbiote.repo, 'src/math.ts');
  writeFileSync(math, `${readFileSync(math, 'utf8')}\nexport const half = (a: number) => a / 2;\n`);
  git('commit', '-q', '-am', 'Agent: add half on main');
  const tip = git('rev-parse', 'HEAD');
  await page.goto(`${symbiote.url}git`);
  await review(page, 'main');
  await expect(page).toHaveURL(/\/review\/main\/$/);
  await expect(page.locator('.review-of')).toHaveText('Review of main');
  await expect((await showFacts(page)).locator('.review-after')).toHaveText('none yet');
  // Nothing to merge into: no merge check.
  await expect((await finishPanel(page)).locator('.merge-check')).toHaveCount(0);
  await finishReview(page, 'Approve');
  const finished = page.locator('.finished');
  await expect(finished.getByRole('heading')).toContainText(`Approved ${short(tip)}`);
  await expect(finished).toContainText(
    'The agent may push these commits when you ask it to act on this review.',
  );
  expect(originGit('rev-parse', 'main')).not.toBe(tip);
});

test("Finish Review holds its merge, however long a branch's name is (V76, V119)", async ({
  page,
}) => {
  // A branch longer than the panel is wide: a select takes its longest option's width.
  git('branch', 'release/2026-10-long-lived-maintenance-for-customer-with-a-name-to-match');
  await page.goto(`${symbiote.url}review/agent/`);
  await finishReview(page, 'Approve');
  const panel = await finishPanel(page);
  await expect(panel.locator('.finished')).toContainText('Approved');

  // Where it goes and how it lands, a line each; then the button that names the branch.
  const target = panel.getByLabel('Branch to merge into');
  const how = panel.getByLabel('How it lands');
  await expect(target).toHaveValue('main');
  const button = panel.getByRole('button', { name: 'Merge into main', exact: true });
  const box = async (locator: Locator) => (await locator.boundingBox())!;
  const inside = async () => {
    const [area, title, t, h, b] = await Promise.all([
      box(panel),
      box(panel.getByRole('heading')),
      box(target),
      box(how),
      box(button),
    ]);
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    expect(h.x).toBeCloseTo(t.x, 0);
    expect(h.width).toBeCloseTo(t.width, 0);
    expect(h.y).toBeGreaterThanOrEqual(t.y + t.height);
    expect(b.y).toBeGreaterThanOrEqual(h.y + h.height);
    // They end where the title's line does, inside the panel; the panel inside the window.
    for (const control of [t, h, b])
      expect(control.x + control.width).toBeCloseTo(title.x + title.width, 0);
    expect(title.x + title.width).toBeLessThan(area.x + area.width);
    expect(area.x).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  };
  await inside();

  // A branch with the long name picked: its name is cut in the button, never the panel wider.
  await target.selectOption({ index: 1 });
  await expect(target).toHaveValue(/^release/);
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await target.selectOption('main');

  // A narrow window: the panel in it whole.
  await page.setViewportSize({ width: 720, height: 700 });
  await expect.poll(async () => (await page.locator('.page-head').boundingBox())?.width).toBe(720);
  await inside();
});
