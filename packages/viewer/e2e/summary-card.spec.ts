import { expect, test, type Page } from '@playwright/test';
import { noStream } from './overview-data.js';
import {
  graphPage,
  serveAgentBranch,
  serveFixture,
  servePullRequest,
  wholeFirst,
  type Running,
  type RunningAgent,
  type RunningPullRequest,
} from './symbiote.js';

// V118 (decision 1247): the band over the Graph page's canvas (V119) says what the branch does (a
// workspace's brief, else a pull request's description, else its commits' subjects), what it touches,
// counted from the graph, and what to check first: the worst finding listed, or the notes.
let agent: RunningAgent;
let detectors: Running;
let pull: RunningPullRequest;
const errors: string[] = [];

test.beforeAll(async () => {
  [agent, detectors, pull] = await Promise.all([
    serveAgentBranch(),
    serveFixture('detectors'),
    servePullRequest('detectors'),
  ]);
});

test.afterAll(() => {
  agent.stop();
  detectors.stop();
  pull.stop();
});

test.beforeEach(async ({ page }) => {
  await wholeFirst(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const card = (page: Page) => page.getByRole('region', { name: 'What this branch does' });
/** Its first line: what the branch does, and the link to the whole of it. */
const lead = (page: Page) => card(page).locator('.summary-lead p');

test("a branch that is no workspace's says its commits, newest first", async ({ page }) => {
  await page.goto(graphPage(`${agent.url}review/agent/`));
  await expect(lead(page)).toContainText('Agent: add cube');
  await expect(card(page).locator('.summary-facts')).toContainText(
    'It changes 2 functions in 1 file.',
  );
  await card(page).getByRole('button', { name: 'Show its 2 commits' }).click();
  await expect(card(page).locator('.summary-subjects li')).toHaveText(['Agent: add square']);
  await card(page).getByRole('button', { name: 'Show less' }).click();
  await expect(card(page).locator('.summary-subjects')).toHaveCount(0);
});

test("a workspace's branch says its brief: its title, its first sentences, the whole on a click", async ({
  page,
}) => {
  await noStream(page);
  await page.route('**/api/workspaces', (route) =>
    route.fulfill({
      json: {
        workspaces: [
          {
            branch: 'agent',
            title: 'Square and cube',
            base: agent.shas[0],
            created: '2026-11-03T10:00:00Z',
            planFirst: false,
            brief:
              '# Feature: Square and cube\n\n## Goal\nMath gains a square and a cube. Both take a number. Nothing else changes.\n\n## Notes\nKeep it small.',
            worktree: { path: '/tmp/nowhere', exists: false },
            tip: agent.shas[2],
            ahead: 2,
            merged: false,
            agent: { state: 'finished', kind: 'claude' },
          },
        ],
        place: 'repository',
      },
    }),
  );
  await page.goto(graphPage(`${agent.url}review/agent/`));
  // Its title is the page's (V119).
  await expect(page.locator('.review-workspace')).toHaveText('Square and cube');
  await expect(lead(page)).toHaveText(
    'Math gains a square and a cube. Both take a number. Show the brief',
  );
  await card(page).getByRole('button', { name: 'Show the brief' }).click();
  await expect(card(page).locator('.summary-whole')).toContainText('Keep it small.');
  // Its first sentences stand once: in the brief.
  await expect(lead(page)).toHaveText('The brief Show less');
});

test("a pull request says its description; Check first picks the worst finding's symbol", async ({
  page,
}) => {
  await page.goto(graphPage(pull.url));
  await expect(page.locator('.bar .request')).toContainText('Add perimeter and volume');
  // Its first sentences, their Markdown drawn.
  await expect(lead(page)).toContainText('Shapes measure their perimeter and their volume.');
  await expect(lead(page).locator('strong')).toHaveText('perimeter');
  await expect(card(page).getByRole('button', { name: 'Show the description' })).toBeVisible();

  // The error first, as the list has it.
  const check = card(page).locator('.summary-check');
  await expect(check.getByRole('img', { name: 'error' })).toBeVisible();
  await expect(check).toContainText('Canvas.clear');
  await check.click();
  await expect(
    page.getByRole('complementary', { name: 'Symbol detail' }).locator('.panel-title'),
  ).toHaveText('Canvas.clear');
});

test('folds to one line, and stays folded on the next visit', async ({ page }) => {
  await page.goto(graphPage(detectors.url));
  await expect(lead(page)).toHaveText('head');
  const facts = card(page).locator('.summary-facts');
  await expect(facts).toBeVisible();
  const open = (await card(page).boundingBox())!.height;
  await card(page).getByRole('button', { name: 'Fold what this branch does' }).click();
  await expect(facts).toHaveCount(0);
  await expect(lead(page)).toHaveText('head');
  expect((await card(page).boundingBox())!.height).toBeLessThan(open / 2);
  await page.reload();
  await expect(lead(page)).toHaveText('head');
  await expect(facts).toHaveCount(0);
  await card(page).getByRole('button', { name: 'Show what this branch does' }).click();
  await expect(facts).toBeVisible();
});
