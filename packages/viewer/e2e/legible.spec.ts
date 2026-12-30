import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { approveBranch, queueMerge } from './approve.js';
import { illegible } from './legible.js';
import { manyRows, mockOverview, normalMocks } from './overview-data.js';
import { finishPanel, showMenu, showSide } from './review-page.js';
import {
  graphPage,
  serveAgentBranch,
  serveCheckedBranch,
  serveCommits,
  serveFixture,
  serveNewRepository,
  servePullRequest,
  serveWorkspaces,
  showGraph,
  wholeFirst,
  type Running,
} from './symbiote.js';
import { done, FILES } from './to-check-data.js';

// Every word can be read over every background (V119, decision 1260): 4.5:1, an icon 3:1, held
// against the pixels really behind it. At the clearest glass, over the worst picture the band allows
// (`BAND` in shell/background-picture.ts: what a white one becomes in the dark, a black one in the
// light) and Symbiote's brightest; with a white or a black screen under the toolbar; and solid.
// The tokens' own guard (test/tokens.test.ts) computes the same for the grounds it is told of.
let symbiote: Running;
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
const THEMES = ['dark', 'light'] as const;
type Theme = (typeof THEMES)[number];

/** The band's end in each theme, as a flat picture. */
const WORST: Record<Theme, number> = { dark: 170, light: 110 };

/** Opens the app in a theme; the person's own picture is the worst one. */
async function open(page: Page, theme: Theme): Promise<void> {
  await page.addInitScript((theme) => {
    localStorage.setItem('symbiote.viewer.theme', theme);
  }, theme);
  const end = WORST[theme];
  await page.route('**/backgrounds/own-*.webp*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="rgb(${end},${end},${end})"/></svg>`,
    }),
  );
}

/** Shows a background and a glass now, as Settings does, and waits for its picture. */
const show = (page: Page, background: string, glass: number) =>
  page.evaluate(
    async ([background, glass]) => {
      const look = window.symbioteLook!;
      look.show({ ...look.appearance, background, glass, own: 1 });
      const wall = /url\("(.*)"\)/.exec(document.documentElement.style.getPropertyValue('--wall'));
      if (!wall) return;
      const picture = new Image();
      picture.src = wall[1]!;
      await picture.decode();
    },
    [background, glass] as const,
  );

/** What is on the page now, over each ground: nothing under its contrast. */
async function expectLegible(page: Page, name: string, theme: Theme): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const hold = async (over: string, behind?: string) => {
    const { low, read } = await illegible(page, behind ? { behind } : {});
    expect.soft(low, `${name}, ${theme}, over ${over}: ${read} words and icons`).toEqual([]);
    return read;
  };
  for (const [background, glass] of [
    ['own', 0],
    ['canyon', 0],
    ['none', 30],
  ] as const) {
    await show(page, background, glass);
    expect(await hold(`${background} at ${glass}`), `${name}: words read`).toBeGreaterThan(20);
  }
  await show(page, 'hills', 0);
  const screen = theme === 'dark' ? '#ffffff' : '#000000';
  await hold(`a ${screen} screen under the toolbar`, screen);
}

for (const theme of THEMES) {
  test(`the pages, ${theme}`, async ({ page }) => {
    symbiote = await serveWorkspaces({ terminal: false });
    await open(page, theme);
    for (const [name, path, ready] of [
      ['New Workspace', 'start', '.start-form'],
      ['Nucleus', 'nucleus', '.page.nucleus'],
      ['Skills', 'skills', '.skills-list'],
      ['the Monitor', 'monitor', '.monitor-place'],
      ['Settings, Appearance', 'settings?prompt=appearance', '.wall-row'],
      ['Settings, Hive', 'settings?prompt=hive', '.pane .group'],
      ['Live', 'live', '.page.live'],
      ['History', 'workspace-history', '.history-none'],
    ] as const) {
      await page.goto(`${symbiote.url}${path}`);
      await expect(page.locator(ready).first()).toBeVisible(POLL);
      await expectLegible(page, name, theme);
    }
  });

  test(`a repository without a commit: Set Up and the pages that lead to it, ${theme}`, async ({
    page,
  }) => {
    symbiote = await serveNewRepository({
      files: { 'src/index.ts': 'export const one = 1;\n', '.env': 'TOKEN=1\n' },
    });
    await open(page, theme);
    for (const [name, path, ready] of [
      ['Set Up', 'setup', '.setup-page .inspector'],
      ['the Overview', 'overview', '.nothing a.button'],
      ['Issues', 'issues', '.nothing a.button'],
    ] as const) {
      await page.goto(`${symbiote.url}${path}`);
      await expect(page.locator(ready).first()).toBeVisible(POLL);
      await expectLegible(page, name, theme);
    }
  });

  test(`Git, a commit picked and the menu open, ${theme}`, async ({ page }) => {
    symbiote = await serveCommits();
    await open(page, theme);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`${symbiote.url}git`);
    await page.locator('.commit', { hasText: 'Add square' }).click();
    await expect(page.locator('.git-details .changes-added').first()).toBeVisible(POLL);
    await expectLegible(page, 'Git', theme);
    await page.getByRole('button', { name: 'More actions' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectLegible(page, "Git's menu", theme);
  });

  test(`a review, its files, its graph and what ends it, ${theme}`, async ({ page }) => {
    symbiote = await servePullRequest('detectors');
    await open(page, theme);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(symbiote.url);
    await expect(page.locator('.file-code .row').first()).toBeVisible(POLL);
    await expectLegible(page, "a review's files", theme);
    await finishPanel(page);
    await expectLegible(page, 'Finish Review', theme);
    await page.keyboard.press('Escape');
    await showGraph(page);
    await showSide(page, 'Changes');
    // Picked in the list and on the graph, its details beside it; reviewed, its card steps back.
    await page.locator('.list-link', { hasText: 'perimeter' }).click();
    await page.keyboard.press('r');
    await expect(page.locator('.symbol.selected.reviewed')).toBeVisible();
    // The canvas slides to the pick for a quarter of a second: a word read then is measured where
    // it no longer stands.
    const canvas = () =>
      page.locator('.react-flow__viewport').evaluate(async (el) => {
        const from = getComputedStyle(el).transform;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return getComputedStyle(el).transform === from;
      });
    await expect.poll(canvas).toBe(true);
    await expectLegible(page, 'a symbol reviewed', theme);
    await showMenu(page);
    await expectLegible(page, "the graph's Show menu", theme);
  });

  test(`To Check, its places, its tests and its end, ${theme}`, async ({ page }) => {
    symbiote = await serveCheckedBranch(FILES, done());
    await open(page, theme);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`${symbiote.url}review/agent/`);
    const row = (name: RegExp) =>
      page.getByRole('navigation', { name: 'To Check' }).getByRole('button', { name });
    // Its code is there: what it pushes down is read where it stays. And the change is analyzed:
    // Stop left the toolbar between the reading of its words and their picture.
    await expect(page.locator('.check-rows mark')).toBeVisible(POLL);
    await expect(page.locator('.page-actions').getByText('Stop', { exact: true })).toHaveCount(
      0,
      POLL,
    );
    await expectLegible(page, 'a place', theme);
    await row(/^Older tests/).click();
    await expectLegible(page, 'the older tests', theme);
    await row(/^New tests/).click();
    await expectLegible(page, 'the new tests', theme);
    await row(/^total: sum/).click();
    for (let i = 0; i < 4; i++) await page.keyboard.press('y');
    await expect(page.getByRole('heading', { name: 'Nothing Left to Check' })).toBeVisible();
    await expectLegible(page, 'its end', theme);
  });

  test(`a graph of projects, ${theme}`, async ({ page }) => {
    symbiote = await serveFixture('projects');
    await open(page, theme);
    await wholeFirst(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(graphPage(symbiote.url));
    await expect(page.locator('.project-band').first()).toBeVisible(POLL);
    await expectLegible(page, 'a graph of projects', theme);
    await showSide(page, 'Changes');
    await page.keyboard.press('j');
    await expect(page.locator('.symbol-code')).toBeVisible();
    await expectLegible(page, "a changed symbol's code", theme);
  });

  test(`a workspace, its thread, brief and terminal, and its menu, ${theme}`, async ({ page }) => {
    const served = await serveWorkspaces();
    symbiote = served;
    await open(page, theme);
    await page.goto(`${served.url}start`);
    const start = page.getByRole('region', { name: 'New Workspace' });
    await start.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
    await start.getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
    await start.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
    await expect(start).toBeHidden();
    // What Symbiote says of the start, held open by the focus: it goes after 6 seconds, and one that went
    // between its words' reading and the picture was read against the bare screen.
    const close = page.getByRole('button', { name: 'Close the notice' });
    await close.focus();
    const branch = 'feature/add-a-half-function';
    // What it did, one of it failed, a commit and its report: a thread with every kind of row.
    const tool = (event: string, id: string, input: object, rest: object = {}) =>
      served.hook(branch, {
        hook_event_name: event,
        tool_name: 'Bash',
        tool_input: input,
        tool_use_id: id,
        ...rest,
      });
    const row = page.locator(`.workspace-row[data-branch="${branch}"]`);
    await expect(row).toContainText('Thinking', POLL);
    tool('PreToolUse', 't1', { command: 'ls -la', description: 'List files' });
    tool('PostToolUse', 't1', { command: 'ls -la', description: 'List files' });
    tool('PreToolUse', 't2', { command: 'npm test' });
    tool('PostToolUseFailure', 't2', { command: 'npm test' }, { error: 'Exit code 1' });
    served.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
    served.report(branch, '**Done**: `half()` in src/half.ts.\n\n- One test\n- No new packages');
    await expect(row).toContainText('Ready for review', POLL);
    const here = page.getByRole('region', { name: `Workspace ${branch}` });
    await expect(here.locator('.inspector')).toContainText('half.ts', POLL);
    await expectLegible(page, 'a notice', theme);
    await close.click();
    await expect(close).toHaveCount(0);
    await here.getByRole('tab', { name: 'Thread' }).click();
    await expect(here.locator('.spine-message').last()).toContainText('One test', POLL);
    await expectLegible(page, 'a workspace’s thread', theme);
    await here.getByRole('button', { name: 'More actions' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectLegible(page, 'a workspace’s menu', theme);
    await page.keyboard.press('Escape');
    await here.getByRole('tab', { name: 'Brief' }).click();
    await expect(here.locator('.workspace-brief')).toBeVisible();
    await expectLegible(page, 'a workspace’s brief', theme);
    await here.getByRole('tab', { name: 'Terminal' }).click();
    await expect(here.locator('.xterm-rows')).toContainText('Fake Claude Code', POLL);
    await expectLegible(page, 'a workspace’s terminal', theme);
  });

  test(`a merge whose check failed, its steps, its log and its panel, ${theme}`, async ({
    page,
  }) => {
    const served = await serveAgentBranch();
    symbiote = served;
    mkdirSync(join(served.repo, 'symbiote'), { recursive: true });
    writeFileSync(
      join(served.repo, 'symbiote', 'config.json'),
      JSON.stringify({ merge: { checks: ['echo checked', 'test -f never-there.txt'] } }),
    );
    await open(page, theme);
    await approveBranch(page, served.url, 'agent');
    await queueMerge(page, served.url, 'agent');
    await page.goto(`${served.url}?merge=agent`);
    const entry = page.getByRole('region', { name: 'Merge of agent' });
    await expect(entry.locator('.merge-capsule .capsule-says > b')).toHaveText(
      'Check failed',
      POLL,
    );
    await expectLegible(page, 'a merge’s steps', theme);
    await entry.locator('.merge-capsule .capsule-says').click();
    await expect(entry.locator('.capsule-pop')).toBeVisible();
    await expectLegible(page, 'what a merge says', theme);
    await page.keyboard.press('Escape');
    await entry.getByRole('tab', { name: 'Log' }).click();
    await expect(entry.getByRole('log')).toContainText('checked', POLL);
    await expectLegible(page, 'a merge’s log', theme);
  });

  test(`the Overview, what asks opened, and Find, ${theme}`, async ({ page }) => {
    symbiote = await serveWorkspaces({ terminal: false });
    await open(page, theme);
    await mockOverview(page, manyRows(normalMocks()));
    // An agent's ask for several, one of them not to be done: it opens by itself.
    const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
    const items = [
      { id: 'i1', name: 'feature/discount-code', words: 'merged into main today' },
      { id: 'i2', name: 'fix/cart-total', words: 'merged into main', cant: 'It has new commits' },
    ];
    let asks: object[] = [];
    await page.route('**/api/mcp/asks', (route) => route.fulfill({ json: { asks } }));
    await page.goto(`${symbiote.url}overview`);
    await expect(page.locator('.inbox-item').first()).toBeVisible(POLL);
    await expectLegible(page, 'the Overview', theme);
    asks = [
      {
        id: 'a1',
        tool: 'clean_up',
        words: 'Clean up 2 workspaces',
        by: { via: 'nucleus' },
        at: minutes(-1),
        until: minutes(9),
        items,
      },
    ];
    await page.reload();
    await expect(page.locator('section.asks .ask-item').last()).toBeVisible(POLL);
    await expectLegible(page, 'an agent’s ask', theme);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Find' })).toBeVisible();
    await expectLegible(page, 'Find', theme);
  });
}
