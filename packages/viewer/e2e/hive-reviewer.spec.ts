import { expect, test, type Page } from '@playwright/test';
import { hiveMocks, mockOverview } from './overview-data.js';
import { LANDED, LIVE, STOPPED } from './hive-pages-data.js';
import { LOGS, mockReviewerPages } from './hive-reviewer-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Hive's running reviewer's words, thinking and calls (V114, decisions 1203–1210), on HV4's real
// review logs: in the Thread in time order with the writer's, drawn as the writer's are; in the
// Run tab under each round's review, streaming while it runs, folded under it once it ended; each
// ended log read once.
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

/** Hive on, over the proofs' records with real review logs. */
const hiveOver = async (page: Page) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.evaluate(async () => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ on: true }),
    });
    if (!response.ok) throw new Error(await response.text());
  });
  await mockOverview(page, hiveMocks());
  return mockReviewerPages(page);
};
const open = (page: Page, branch: string, tab: 'run' | 'thread') =>
  page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}&${tab}`);
const timeline = (page: Page) => page.getByRole('list', { name: 'Thread' });
const run = (page: Page) => page.locator('.run-tab');

test("the Thread: the reviewer's messages, its work folded apart, its end, in order with the writer's", async ({
  page,
}) => {
  const reads = await hiveOver(page);
  await open(page, LANDED, 'thread');
  const list = timeline(page);
  // Retried until the whole list is drawn: the writer's rows come first, the reviewer's after
  // three more reads (the Hive detail, then each review's log). Read once as the first row showed,
  // they were missing in 2 of 24 runs under load.
  await expect(list.locator('.spine-sender')).toHaveText([
    "Symbiote's prompt",
    'Claude Code',
    'Running review · round 1',
    'Running review · round 1',
    'Running review · round 1',
    'Hive',
    'Claude Code',
    'Running review · round 2',
    'Running review · round 2',
    'Running review · round 2',
  ]);
  // Its messages open as Markdown, with the review's mark on the rail.
  const said = list.locator('.spine-message.side-reviewer');
  await expect(said).toHaveCount(6);
  await expect(said.first()).toContainText("Reading the runner's landing code next");
  // Its start and end stand on the spine; its end in its verdict's words.
  await expect(list.getByText('Running review of round 1 started')).toBeVisible();
  await expect(list.getByText('Running review of round 1: 1 defect proven')).toBeVisible();
  await expect(list.getByText('Running review of round 2: Approved')).toBeVisible();
  // Its work folded between its messages, opening to its phases and each call, its thinking
  // dimmed above the call it led to.
  const folds = list.locator('.spine-fold');
  const roundTwo = said.nth(3);
  const fold = roundTwo.locator('xpath=following-sibling::li[contains(@class,"spine-fold")][1]');
  await fold.locator('summary, button').first().click();
  const phases = list.locator('.activity-group.in-fold');
  await expect(phases.first()).toBeVisible();
  for (const phase of await phases.all()) await phase.locator('summary').first().click();
  await expect(list.locator('.activity-thought').first()).toContainText(
    "I've spotted a possible regression",
  );
  await expect.poll(() => folds.count()).toBeGreaterThan(4);
  // Each ended log read once.
  expect(reads.said.sort()).toEqual([LOGS[0], LOGS[1]].sort());
});

/** A round's review, among its steps. */
const review = (page: Page, round: number) =>
  run(page)
    .getByRole('region', { name: `Round ${round}` })
    .getByRole('listitem', { name: 'Review', exact: true });
/** Opens an older round. */
const openRound = (page: Page, round: number) =>
  run(page)
    .getByRole('button', { name: new RegExp(`^Round ${round}\\b`) })
    .click();

test('the Run view: what an ended review did, folded under it, read once; its log', async ({
  page,
}) => {
  const reads = await hiveOver(page);
  await open(page, LANDED, 'run');
  // The landed workspace's rounds: the first as what it came to; opened, its steps.
  await openRound(page, 1);
  const ended = review(page, 1);
  await expect(ended.getByRole('button', { name: 'Its log' })).toBeVisible();
  const more = ended.locator('details', { hasText: 'What it did' });
  await expect(more).not.toHaveAttribute('open');
  expect(reads.said).toEqual([]);
  await more.locator('summary').first().click();
  const rows = more.getByRole('list', { name: 'The running review of round 1' });
  await expect(rows.locator('.spine-message')).toHaveCount(3);
  await expect(rows.locator('.spine-message').first()).toContainText(
    "Reading the runner's landing code next",
  );
  // In its own step its round goes without saying.
  await expect(rows.locator('.spine-sender').first()).toHaveText('Reviewer');
  // Its start and end are its step's words, not rows again.
  await expect(rows.getByText(/Running review of round 1/)).toHaveCount(0);
  expect(reads.said).toEqual([LOGS[0]]);
  // Read once: the Thread draws it from the page's read.
  await page.getByRole('tab', { name: 'Thread' }).click();
  await expect(timeline(page).getByText('Running review of round 2: Approved')).toBeVisible();
  expect(reads.said.sort()).toEqual([LOGS[0], LOGS[1]].sort());
});

test('a running review: its activity as it streams, and its log', async ({ page }) => {
  await hiveOver(page);
  await open(page, LIVE, 'run');
  const running = review(page, 2);
  await expect(running).toHaveClass(/is-run/);
  await expect(running.getByRole('button', { name: 'Its log' })).toBeVisible();
  const rows = running.getByRole('list', { name: 'The running review of round 2, now' });
  await expect(rows.locator('.spine-message')).toHaveCount(2);
  await expect(rows.locator('.spine-message').last()).toContainText('Both forges fail');
  // Its newest call runs: its fold says so.
  await expect(rows.locator('.spine-fold').last()).toHaveClass(/running/);
});

test('a review with no answer: its words, and what it did before', async ({ page }) => {
  await hiveOver(page);
  await open(page, STOPPED, 'run');
  await openRound(page, 2);
  const none = review(page, 2);
  await expect(none).toHaveClass(/is-warning/);
  await expect(none).toContainText('Gave no answer');
  await expect(none).toContainText('Claude Code gave no answer');
  await none.locator('details', { hasText: 'What it did' }).locator('summary').first().click();
  await expect(none.locator('.run-review .spine-message')).toHaveCount(3);
});
