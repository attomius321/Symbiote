import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Hive's running reviewer (HV3): once the check passes, the fake Claude Code as the reviewer
// proves a defect with a failing test in the workspace's own folder, through a layer that is thrown
// away; Symbiote reruns that test there and sends it to the writer; the fix passes the next review;
// the workspace's Run tab shows both rounds; and Hive lands it on its own (HV4): its approval, the
// merge queue, the pushes. A defect whose test cannot run is told too (fix/hive-review-in-place).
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

const BRANCH = 'feature/one';
const SMALL = 'one.txt has no newline at its end when it is written by hand.';
const TEST = 'grep -qx one one.txt || { echo "FAIL one says one"; exit 1; }\n';
// In Hive mode the start page is New Goal (V92, decision 871).
const startPage = (page: Page) => page.getByRole('region', { name: 'New Goal' });
const card = (page: Page) => page.locator(`.sidenav .workspace-row[data-branch="${BRANCH}"]`);
const hive = (page: Page, on: boolean) =>
  page.evaluate(async (on) => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ on }),
    });
    if (!response.ok) throw new Error(await response.text());
  }, on);
const sent = () =>
  symbiote
    .calls()
    .filter((call) => call.args[1] === '--resume')
    .map((call) => call.args.at(-1) ?? '');
const record = () =>
  JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'one.json'), 'utf8'),
  ) as {
    step: string;
    round: number;
    reviews: { verdict: string; log?: string }[];
    message?: { sent?: true };
  };
/** What the first review's log says. */
const reviewLog = () => {
  const log = `${record().reviews[0]?.log}.jsonl`;
  return readFileSync(
    join(symbiote.repo, 'symbiote', 'hive', 'feature', 'one', 'logs', log),
    'utf8',
  );
};

/** A repository whose check passes once `one.txt` is there. */
const serveChecked = async () => {
  const served = await serveWorkspaces();
  mkdirSync(join(served.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(served.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks: ['test -f one.txt'] } }),
  );
  return served;
};

/** Starts the goal in Hive mode; no plan first to wait for (HV4). */
const startGoal = async (page: Page) => {
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await page.goto(`${symbiote.url}start`);
  await startPage(page).getByRole('textbox', { name: 'Title' }).fill('One');
  await startPage(page).getByRole('textbox', { name: 'Goal' }).fill('one.txt says one.');
  await startPage(page).getByRole('textbox', { name: 'Branch name', exact: true }).fill(BRANCH);
  await expect(startPage(page).getByLabel('Plan first')).toHaveCount(0);
  await startPage(page).getByRole('button', { name: 'Start Goal' }).click();
  await expect(startPage(page)).toBeHidden();
};

// The reviewer and Symbiote's reruns are confined by bubblewrap, on Linux.
test.skip(
  process.platform !== 'linux' || !['/usr/bin/bwrap', '/bin/bwrap'].some(existsSync),
  'needs bubblewrap',
);

test('a defect proven by a failing test goes to the writer; its fix is approved; Hive lands it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveChecked();
  symbiote.reviewAnswers([
    {
      write: { 'one.test.sh': TEST },
      answer: {
        summary: 'one.txt says uno.',
        ran: 'sh one.test.sh',
        findings: [
          {
            defect: 'one.txt says uno, not one',
            test: 'one says one',
            command: 'sh one.test.sh',
            files: ['one.test.sh'],
          },
        ],
      },
    },
    {
      answer: {
        summary: 'Fixed: one.txt says one.',
        ran: 'sh one.test.sh passes.',
        findings: [],
        minor: [SMALL],
      },
    },
  ]);
  await startGoal(page);

  // The check passes; the reviewer proves the defect; its test reaches the writer.
  symbiote.commit(BRANCH, 'one.txt', 'uno\n', 'One');
  symbiote.report(BRANCH, 'Done: one.txt.');
  await expect.poll(sent, { timeout: 20_000 }).toHaveLength(1);
  expect(sent()[0]).toContain('proved 1 defect with failing tests');
  expect(sent()[0]).toContain('grep -qx one one.txt');
  expect(sent()[0]).toContain('FAIL one says one');
  const [review] = symbiote.reviewCalls();
  expect(review?.input).toContain('one.txt says one.');
  // In the workspace's own folder, where its test was never left. A machine that refuses a layer over
  // it, as GitHub's do, has the review in a copy, and its log says why.
  if (review?.cwd !== symbiote.folder(BRANCH))
    expect(reviewLog()).toContain('In a copy of the workspace’s folder: ');
  expect(existsSync(join(symbiote.folder(BRANCH), 'one.test.sh'))).toBe(false);
  await expect(card(page).locator('.ws-row-state')).toContainText('round 2');

  // The Run view (V92): round 2 with its steps, round 1 as what it came to; opened, its check passed
  // and its defect with its test.
  await card(page).click();
  await page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: 'Run' }).click();
  const round1 = page.getByRole('region', { name: 'Round 1' });
  await expect(round1).toContainText('Review found a defect');
  await round1.getByRole('button', { name: /^Round 1\b/ }).click();
  await expect(round1.getByRole('listitem', { name: 'Check', exact: true })).toHaveClass(/is-ok/);
  const defect = round1.getByRole('group', { name: 'Proven defect' });
  await expect(defect).toContainText('one.txt says uno, not one');
  await defect.getByText('one.test.sh', { exact: true }).click();
  await expect(defect.locator('pre').first()).toContainText('grep -qx one one.txt');
  // No branch review, no Land, no Merge into in Hive mode: Hive lands it (HV4).
  const head = page.getByRole('region', { name: `Workspace ${BRANCH}` }).locator('.page-head');
  await expect(head).toBeVisible();
  await expect(head.getByRole('button', { name: 'Review', exact: true })).toHaveCount(0);
  await expect(head.getByRole('button', { name: 'Land' })).toHaveCount(0);
  await expect(head.getByRole('button', { name: /^Merge/ })).toHaveCount(0);

  // The writer adds the test and fixes it, once Hive's message is recorded (the fake logs a resume
  // before its hooks run): the next review approves, and Hive lands it with no press.
  await expect.poll(() => record().message?.sent, { timeout: 10_000 }).toBe(true);
  symbiote.commit(BRANCH, 'one.test.sh', TEST, 'Its test');
  symbiote.commit(BRANCH, 'one.txt', 'one\n', 'Fix');
  symbiote.report(BRANCH, 'Fixed, with its test.');
  await expect.poll(() => record().step, { timeout: 40_000 }).toBe('landed');
  // Landed today (V92, decision 868), its time at the row's end.
  const today = page.locator('.sidenav').getByRole('region', { name: 'Landed today' });
  await expect(today.locator('.ws-row')).toHaveCount(1, { timeout: 20_000 });
  await expect(today.locator('.ws-row-when')).toHaveText(/^\d\d:\d\d$/);
  expect(record().reviews.map((r) => r.verdict)).toEqual(['changes', 'approved']);
  expect(symbiote.reviewCalls()[1]?.input).toContain('In round 1, a reviewer proved');
  const round2 = page.getByRole('region', { name: 'Round 2' });
  const review2 = round2.getByRole('listitem', { name: 'Review', exact: true });
  await expect(review2).toHaveClass(/is-ok/);
  // What it named and did not report (decision 1393): listed, and in Hive's approval.
  await expect(review2).toContainText('No defect proven, 1 small one left');
  await expect(
    review2.getByRole('list', { name: 'Small defects, left as they are' }).getByRole('listitem'),
  ).toHaveText([`${SMALL}Small, not sent to the agent`]);
  const land = round2.getByRole('listitem', { name: 'Land', exact: true });
  await expect(land).toHaveClass(/is-ok/);
  await expect(land).toContainText(/main.*pushed/i);
  // Nothing more reached the writer.
  expect(sent()).toHaveLength(1);
});

test('Settings: the running reviewer’s model and effort on the Hive mode page, Opus at high by default; its prompt on its page', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  await hive(page, true);
  await page.reload();
  const group = page
    .getByRole('navigation', { name: 'Settings' })
    .getByRole('region', { name: 'Agents' });
  // Among the agents (fix/settings-page; in the Hive group before).
  await group.getByRole('button', { name: 'Reviewer' }).click();
  const reviewer = page.getByRole('region', { name: 'Reviewer' });
  await expect(reviewer.getByRole('textbox', { name: 'Reviewer prompt' })).toHaveValue(
    /Report only a defect that a test of yours shows failing/,
  );
  // Its model and effort are set with Hive's limits (V92, decision 870).
  await expect(reviewer.getByRole('combobox', { name: 'Model' })).toHaveCount(0);
  await reviewer.getByRole('link', { name: 'Hive mode' }).click();
  const rows = page
    .getByRole('region', { name: 'Hive mode' })
    .getByRole('group', { name: 'Running reviewer' });
  await expect(rows.getByRole('combobox', { name: 'Model' })).toContainText('Opus 5.5 (default)');
  await expect(rows.getByRole('combobox', { name: 'Effort' })).toContainText('High (default)');
});

test('a defect whose test cannot run goes to the writer too, and nothing lands over it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveChecked();
  symbiote.reviewAnswers([
    {
      write: { 'one.test.sh': TEST },
      answer: {
        summary: 'one.txt says uno.',
        ran: 'no-such-runner one.test.sh',
        findings: [
          {
            defect: 'one.txt says uno, not one',
            test: 'one says one',
            command: 'no-such-runner one.test.sh',
            files: ['one.test.sh'],
          },
        ],
      },
    },
    { answer: { summary: 'uno is meant.', ran: 'The page.', findings: [] } },
  ]);
  await startGoal(page);
  symbiote.commit(BRANCH, 'one.txt', 'uno\n', 'One');
  symbiote.report(BRANCH, 'Done: one.txt.');

  // The writer is told what nothing proves and nothing clears, with why, and its test's text.
  await expect.poll(sent, { timeout: 20_000 }).toHaveLength(1);
  expect(sent()[0]).toContain('proved no defect with failing tests');
  expect(sent()[0]).toContain('The tests of these gave no answer');
  expect(sent()[0]).toContain('Not proven: its command could not run (exit 127)');
  expect(sent()[0]).toContain('grep -qx one one.txt');
  expect(record().step).toBe('writing');
  await expect(card(page).locator('.ws-row-state')).toContainText('round 2');

  // The Run view: no "0 defects proven", but what was reported, why it is not proven, and its test.
  await card(page).click();
  await page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: 'Run' }).click();
  const round1 = page.getByRole('region', { name: 'Round 1' });
  await expect(round1).toContainText('Review reported a defect');
  await expect(round1).toContainText('Not proven, its test gave no answer');
  await round1.getByRole('button', { name: /^Round 1\b/ }).click();
  const review = round1.getByRole('listitem', { name: 'Review', exact: true });
  await expect(review).toHaveClass(/is-warning/);
  await expect(review).toContainText('Reported a defect, its test gave no answer');
  const defect = round1.getByRole('group', { name: 'Defect not proven' });
  await expect(defect).toContainText('one.txt says uno, not one');
  await expect(defect).toContainText('Not proven: its command could not run (exit 127)');
  await defect.getByText('one.test.sh', { exact: true }).click();
  await expect(defect.locator('pre').first()).toContainText('grep -qx one one.txt');

  // The writer says why it is none, with nothing to commit: reviewed again, and landed.
  await expect.poll(() => record().message?.sent, { timeout: 10_000 }).toBe(true);
  symbiote.report(BRANCH, 'No defect: uno is what the page says.');
  await expect.poll(() => record().step, { timeout: 40_000 }).toBe('landed');
  expect(record().reviews.map((r) => r.verdict)).toEqual(['changes', 'approved']);
  const [, again] = symbiote.reviewCalls();
  expect(again?.input).toContain('whose tests gave no answer');
  expect(again?.input).toContain('No defect: uno is what the page says.');
});
