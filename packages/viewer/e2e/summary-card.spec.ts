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

// V118 (decision 1247): the Graph page's summary card says what the branch does (a workspace's
// brief, else a pull request's description, else its commits' subjects), what it touches, counted
// from the graph, and what to check first: the worst finding the Findings tab lists, or the notes.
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

test("a branch that is no workspace's says its commits, newest first", async ({ page }) => {
  await page.goto(graphPage(`${agent.url}review/agent/`));
  await expect(card(page).locator('.summary-card-from')).toHaveText('from its commits');
  await expect(card(page).locator('.summary-card-title')).toHaveText('Agent: add cube');
  await expect(card(page).locator('.summary-card-subjects li')).toHaveText(['Agent: add square']);
  await expect(card(page).locator('.summary-card-part').first()).toContainText(
    'It changes 2 functions in 1 file.',
  );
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
  await expect(card(page).locator('.summary-card-from')).toHaveText('from its brief');
  await expect(card(page).locator('.summary-card-title')).toHaveText('Square and cube');
  await expect(card(page).locator('.summary-card-about p')).toHaveText(
    'Math gains a square and a cube. Both take a number.',
  );
  await card(page).getByRole('button', { name: 'Show the brief' }).click();
  await expect(card(page).locator('.summary-card-whole')).toContainText('Keep it small.');
});

test("a pull request says its description; Check first picks the worst finding's symbol", async ({
  page,
}) => {
  await page.goto(graphPage(pull.url));
  await expect(card(page).locator('.summary-card-from')).toHaveText('from the pull request');
  await expect(card(page).locator('.summary-card-title')).toHaveText('Add perimeter and volume');
  // Its first sentences, their Markdown drawn.
  await expect(card(page).locator('.summary-card-about p')).toContainText(
    'Shapes measure their perimeter and their volume.',
  );
  await expect(card(page).locator('.summary-card-about p strong')).toHaveText('perimeter');

  // The error first, as the Findings tab lists it.
  const check = card(page).locator('.summary-card-check');
  await expect(check).toHaveAttribute('data-severity', 'error');
  await expect(check).toContainText('Canvas.clear');
  await check.click();
  await expect(
    page.getByRole('complementary', { name: 'Symbol detail' }).locator('.panel-title'),
  ).toHaveText('Canvas.clear');
});

test('folds to one line, and stays folded on the next visit', async ({ page }) => {
  await page.goto(graphPage(detectors.url));
  await expect(card(page).locator('.summary-card-title')).toHaveText('head');
  await card(page).getByRole('button', { name: 'Fold' }).click();
  await expect(card(page).locator('.summary-card-parts')).toHaveCount(0);
  await expect(card(page).locator('.summary-card-folded-title')).toHaveText('head');
  await page.reload();
  await expect(card(page).locator('.summary-card-folded-title')).toHaveText('head');
  await card(page).getByRole('button', { name: 'Show' }).click();
  await expect(card(page).locator('.summary-card-parts')).toBeVisible();
});
