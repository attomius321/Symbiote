import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { approveBranch } from './approve.js';
import { noStream } from './overview-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';
import { textAt } from './terminal.js';
import { finishReview } from './review-page.js';

// Starting a workspace from the commits page (V18a): a branch, its worktree beside the repository,
// the record, and the agent started there — a fake Claude Code, never a real one.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  // Normal mode's Done group folds by default (V91, decision 859): these specs are about its cards.
  void page.addInitScript(() => {
    try {
      localStorage.setItem('symbiote.viewer.done', 'open');
    } catch {
      // A page with no storage keeps it folded.
    }
  });
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();
const short = (sha: string | undefined) => (sha ?? '').slice(0, 7);
const startPage = (page: Page) => page.getByRole('region', { name: 'New Workspace' });
const title = (page: Page) => startPage(page).getByRole('textbox', { name: 'Title' });
const goal = (page: Page) => startPage(page).getByRole('textbox', { name: 'Goal' });
/** A Feature's title, and its goal (V24c). */
const fillWork = async (page: Page, what: string, why = what) => {
  await title(page).fill(what);
  await goal(page).fill(why);
};
const branch = (page: Page) =>
  startPage(page).getByRole('textbox', { name: 'Branch name', exact: true });
const row = (page: Page, subject: string) =>
  page.locator('.commit', {
    has: page.locator('.commit-subject').getByText(subject, { exact: true }),
  });

test('starts a workspace from the header: its branch, its worktree, the agent there', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const main = symbiote.shas.at(-1);
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(startPage(page)).toBeVisible();
  await expect(title(page)).toBeFocused();
  await fillWork(page, 'Add a half function', 'Return a / 2, and test it.');
  // Named after the title; where it starts and where its worktree goes.
  await expect(branch(page)).toHaveValue('feature/add-a-half-function');
  const folder = `${symbiote.repo}.worktrees/feature-add-a-half-function`;
  await expect(startPage(page)).toContainText(`Will be created from main at ${short(main)}`);
  // The worktree's path is in the branch's tip (V93; Branch's help since V37, decision 248).
  expect(await branch(page).getAttribute('data-tip')).toContain(folder);
  // The agent, the only one installed, and whose account it runs on.
  await expect(startPage(page).locator('.start-value')).toHaveText('Claude Code');
  await expect(startPage(page)).toContainText('your Pro subscription');
  await expect(startPage(page).getByLabel('Plan first')).toBeChecked();
  // Permissions: Ask, the project's default, and what it does in its tip.
  const permissions = startPage(page).getByLabel('Permissions');
  await expect(permissions.locator('option:checked')).toHaveText('Ask');
  expect(await permissions.getAttribute('data-tip')).toContain('Claude Code’s Manual mode');
  await startPage(page).getByRole('button', { name: 'Start Workspace' }).click();

  // The new workspace opens (V29a), and the status bar says where the agent works.
  await expect(startPage(page)).toBeHidden();
  await expect(page.getByRole('status')).toHaveText(
    `Started feature/add-a-half-function: Claude Code is working in ${folder}.`,
  );
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(panel(page, 'feature/add-a-half-function')).toBeVisible();

  // git: the branch at main's tip, checked out in its worktree; the checkout untouched.
  expect(git('rev-parse', 'feature/add-a-half-function')).toBe(main);
  expect(git('branch', '--show-current')).toBe('main');
  expect(git('status', '--porcelain')).toBe('');
  expect(
    execFileSync('git', ['branch', '--show-current'], { cwd: folder, encoding: 'utf8' }).trim(),
  ).toBe('feature/add-a-half-function');
  // The agent: started in the background, in the worktree, with the brief and plan first.
  const [call, ...more] = symbiote.calls();
  expect(more).toEqual([]);
  expect(call?.cwd).toBe(folder);
  expect(call?.args.slice(0, 5)).toEqual([
    '--bg',
    '--name',
    'feature/add-a-half-function',
    '--add-dir',
    join(symbiote.repo, 'symbiote'),
  ]);
  expect(call?.args.at(-1)).toContain(
    '# Feature: Add a half function\n\n## Goal\nReturn a / 2, and test it.\n',
  );
  expect(call?.args.at(-1)).toContain("then stop and wait for the person's OK");
  // Ask, by the name its help lists: given no mode, Claude Code 2.1.323 started in auto
  // (fix/default-permission-mode).
  expect(call?.args).toEqual(expect.arrayContaining(['--permission-mode', 'manual']));
  // The record, beside the reviews.
  const record = JSON.parse(
    readFileSync(
      join(symbiote.repo, 'symbiote/workspaces/feature/add-a-half-function.json'),
      'utf8',
    ),
  ) as { base: string; planFirst: boolean; worktree: string; by: string };
  expect(record).toMatchObject({
    kind: 'feature',
    title: 'Add a half function',
    parts: { goal: 'Return a / 2, and test it.' },
    base: main,
    planFirst: true,
    worktree: folder,
    by: 'reviewer@example.com',
  });
});

test('n starts one too; a name in use is refused before Start; Escape cancels', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await page.keyboard.press('n');
  await expect(startPage(page)).toBeVisible();
  await fillWork(page, 'Something');
  await branch(page).fill('main');
  await expect(startPage(page)).toContainText('A branch named main exists');
  await expect(startPage(page).getByRole('button', { name: 'Start Workspace' })).toBeDisabled();
  await branch(page).fill('feature/a..b');
  await expect(startPage(page)).toContainText('Not a branch name: feature/a..b');
  // A permission mode other than Claude Code's default goes to the agent.
  await branch(page).fill('feature/something');
  await startPage(page).getByLabel('permission').selectOption({ label: 'Auto' });
  await title(page).press('Escape');
  await expect(startPage(page)).toBeHidden();
  expect(symbiote.calls()).toEqual([]);

  // Escape keeps the draft (V24c), the branch typed included. No Clear since V93 (proof 06): the
  // fields written over, ⤨ names the branch after the title again.
  await page.keyboard.press('n');
  await expect(title(page)).toHaveValue('Something');
  await expect(branch(page)).toHaveValue('feature/something');
  await fillWork(page, 'Something else');
  await startPage(page).getByRole('button', { name: 'Name it after the title' }).click();
  await startPage(page).getByLabel('permission').selectOption({ label: 'Auto' });
  await title(page).press('Control+Enter');
  await expect(page.getByRole('status')).toContainText('Started feature/something-else');
  expect(symbiote.calls()[0]?.args).toEqual(expect.arrayContaining(['--permission-mode', 'auto']));
});

test("New Workspace Here: the row's commit is where it starts", async ({ page }) => {
  symbiote = await serveWorkspaces();
  const [base] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await row(page, 'base').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'New Workspace Here' }).click();
  await expect(startPage(page)).toContainText(`Will be created from the commit ${short(base)}`);
  await fillWork(page, 'Fix from the base');
  await startPage(page).getByRole('button', { name: 'Start Workspace' }).click();
  await expect(page.getByRole('status')).toContainText('Started feature/fix-from-the-base');
  expect(git('rev-parse', 'feature/fix-from-the-base')).toBe(base);
  await expect(panel(page, 'feature/fix-from-the-base')).toBeVisible();
});

test("an agent that does not start: the workspace stays, with Claude Code's words and the prompt", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  symbiote.distrust();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await fillWork(page, 'Add a half function');
  await startPage(page).getByRole('button', { name: 'Start Workspace' }).click();
  const folder = `${symbiote.repo}.worktrees/feature-add-a-half-function`;
  const status = page.getByRole('status');
  await expect(status).toContainText(
    `Made feature/add-a-half-function in ${folder}, but Claude Code did not start.`,
  );
  await expect(status).toContainText(
    `Workspace not trusted. Run \`claude\` in ${folder} once and accept the trust prompt`,
  );
  expect(existsSync(folder)).toBe(true);
  await status.getByRole('button', { name: 'Copy the prompt' }).click();
  await expect(status.getByRole('button', { name: 'Copied' })).toBeVisible();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain('Add a half function');
  expect(prompt).toContain('feature/add-a-half-function');
});

test('without an agent: the branch and worktree are made, and the prompt is given', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ agent: false });
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(startPage(page)).toContainText('No agent found');
  await fillWork(page, 'Add a half function');
  await startPage(page).getByRole('button', { name: 'Make the Branch' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Made feature/add-a-half-function in ' +
      `${symbiote.repo}.worktrees/feature-add-a-half-function. No agent was found to start`,
  );
  await expect(
    page.getByRole('status').getByRole('button', { name: 'Copy the prompt' }),
  ).toBeVisible();
  expect(git('rev-parse', 'feature/add-a-half-function')).toBe(symbiote.shas.at(-1));
});

// The workspaces view (V18b): what each workspace needs, and each workspace and its branch leading
// to the other.
const POLL = { timeout: 12_000 };

/**
 * Waits until `locator` is still: no animation in it, and the same box two frames apart (AR2). A
 * card that moves to another group slides there (`useCardMoves`); measured mid-slide, it read
 * 1.33 px off under the merge check's load.
 */
async function still(locator: Locator) {
  await expect
    .poll(
      () =>
        locator.evaluate(
          (el) =>
            new Promise<boolean>((resolve) => {
              const a = el.getBoundingClientRect();
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  const b = el.getBoundingClientRect();
                  const moving = el.getAnimations({ subtree: true }).length > 0;
                  resolve(!moving && a.x === b.x && a.y === b.y && a.height === b.height);
                }),
              );
            }),
        ),
      POLL,
    )
    .toBe(true);
}
const workspaceRow = (page: Page, branch: string) =>
  page.locator(`.workspace-row[data-branch="${branch}"]`);
const group = (page: Page, name: string) => page.getByRole('region', { name });
/** How many wait for the person, by the sidebar's group of them (V119; the status bar until then). */
const expectWaiting = (page: Page, count: number) =>
  expect(
    group(page, 'Waiting for you').getByRole('heading', { name: `Waiting for you ${count}` }),
  ).toBeVisible(POLL);
/** The picked workspace's panel, beside the list (V18c). */
const panel = (page: Page, branch: string) =>
  page.getByRole('region', { name: `Workspace ${branch}` });
/** A fact beside its terminal: "Model", "Effort" (V119, decision 1254). */
const fact = (page: Page, branch: string, name: string) =>
  panel(page, branch)
    .getByRole('region', { name: 'Agent', exact: true })
    .locator(`dt:text-is("${name}") + dd`);
/** What its agent does or waits for, in the middle of the toolbar (V119, decision 1263). */
const capsule = (page: Page, branch: string) => panel(page, branch).locator('.agent-capsule');
/** What Symbiote says after an action: a notification (V119, decision 1264). */
const said = (page: Page) => page.locator('.notices .notice-text');
/** One of a workspace's less frequent actions, in its ⋯ menu (V29a). */
const more = async (page: Page, branch: string, name: string) => {
  await panel(page, branch).getByRole('button', { name: 'More actions' }).click();
  await panel(page, branch).getByRole('menuitem', { name, exact: true }).click();
};
const startFrom = async (page: Page, what: string) => {
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await fillWork(page, what);
  await goal(page).press('Control+Enter');
  await expect(startPage(page)).toBeHidden();
};
/**
 * Waits until `branch`'s agent has its prompt (fix-ci-green): a report sent before it ends no
 * turn, and the card stays "Thinking" (on a slow runner).
 */
const prompted = (page: Page, branch: string) =>
  expect(workspaceRow(page, branch)).toContainText('Thinking', POLL);

test('the workspaces view: what each workspace needs, as its agent goes on', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await expect(page.getByText('No open workspaces.')).toBeVisible();
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = workspaceRow(page, branch);
  // Working: its tools recorded (V48f), none running yet.
  await expect(group(page, 'Working').locator(row)).toContainText('Thinking');

  // The agent asks for a permission: it needs you, and the sidenav counts it.
  symbiote.session(branch, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(group(page, 'Waiting for you').locator(row)).toContainText(
    'Waiting: permission prompt',
    POLL,
  );
  await expectWaiting(page, 1);

  // Esc in its session: no hook fires and Claude Code still says `working`, but it waits.
  symbiote.interrupt(branch);
  await expect(group(page, 'Waiting for you').locator(row)).toContainText(
    'Interrupted: waiting for you',
    POLL,
  );

  // It commits, leaves a file uncommitted and finishes: ready for review.
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  writeFileSync(join(symbiote.folder(branch), 'notes.md'), 'todo\n');
  // Claude Code's sessions are read at most every 2 s: the page's next look sees it.
  symbiote.session(branch, { state: 'done' });
  await expect(row).toContainText('Ready for review', POLL);
  // Its commits the words of its second line; its facts in words in its tip and for screen readers
  // (V93, decision 876; a row of icons and numbers since V79).
  await expect(row.locator('.ws-row-state')).toHaveText('1 commit');
  await expect(row).toHaveAttribute(
    'data-tip',
    /1 commit, 1 file not committed yet, Merges cleanly into main/,
    POLL,
  );
});

test('the agents that wait for you: first, what each asks, Respond, the count in the title, the next one (V48)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  await startFrom(page, 'Pick a store');
  const tests = 'feature/add-a-half-function';
  const store = 'feature/pick-a-store';
  const waiting = group(page, 'Waiting for you');
  await expect(waiting).toHaveCount(0);

  // It asks to run a command: in Waiting for you, saying what it asks, counted.
  symbiote.hook(tests, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'pnpm test -- --run src/half' },
  });
  symbiote.session(tests, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(waiting.locator(workspaceRow(page, tests))).toContainText(
    'Permission to run pnpm test -- --run src/half',
    POLL,
  );
  await expectWaiting(page, 1);
  await expect(page).toHaveTitle(/^\(1\) /);
  // Its row (V93): the dot of the person's turn, "Asks permission" and how long it has waited; the
  // ask in its tip.
  const card = waiting.locator(workspaceRow(page, tests));
  await expect(card.locator('.ws-row-icon .sign-wait')).toBeVisible();
  await expect(card.locator('.ws-row-state')).toHaveText('Asks permission');
  await expect(card).toHaveAttribute('data-tip', /Permission to run pnpm test -- --run src\/half/);

  // A click on a waiting row is V48's Respond: its workspace, on its terminal, focused.
  await page.goto(`${symbiote.url}git`);
  await waiting
    .locator(workspaceRow(page, tests))
    .getByRole('button', { name: 'Add a half function' })
    .click();
  await expect(panel(page, tests)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(terminal(page, tests).locator('.xterm-helper-textarea')).toBeFocused(POLL);
  // The toolbar's middle says it too (V119, decision 1263; a bar under the terminal from V89).
  await expect(capsule(page, tests).locator('.capsule-says > b')).toHaveText('Asks permission');
  await expect(capsule(page, tests).locator('.capsule-detail')).toHaveText(
    'pnpm test -- --run src/half',
  );

  // A second asks a question: two, the next one a click away.
  symbiote.hook(store, {
    hook_event_name: 'PreToolUse',
    tool_name: 'AskUserQuestion',
    tool_input: {
      questions: [{ question: 'Which store?', options: [{ label: 'Redis' }, { label: 'SQLite' }] }],
    },
  });
  symbiote.session(store, { state: 'blocked', waitingFor: 'question' });
  await expectWaiting(page, 2);
  await expect(page).toHaveTitle(/^\(2\) /);
  await capsule(page, tests).locator('.capsule-says').click();
  const opened = capsule(page, tests).getByRole('dialog');
  await expect(opened).toContainText('1 other waits');
  await opened.getByRole('button', { name: 'Next Waiting' }).click();
  await expect(panel(page, store)).toBeVisible();
  await expect(capsule(page, store).locator('.capsule-says > b')).toHaveText('Asks a question');
  await capsule(page, store).locator('.capsule-says').click();
  const asks = capsule(page, store).getByRole('dialog');
  await expect(asks).toContainText('Which store?');
  await expect(asks.getByRole('listitem')).toHaveText(['Redis', 'SQLite']);

  // Answered: it leaves the section by itself, no reload.
  symbiote.session(tests, { state: 'working' });
  await expect(waiting.locator(workspaceRow(page, tests))).toHaveCount(0, POLL);
  await expect(group(page, 'Working').locator(workspaceRow(page, tests))).toBeVisible();
  await expectWaiting(page, 1);
  await expect(page).toHaveTitle(/^\(1\) /);
});

// N2: in the app, the page says what waits; the app puts a dot on the window's icon. Here a
// stand-in app records what the page says.
test('what waits is said to the app: from a diff too, and while the window is hidden (N2)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const said: number[] = [];
    Object.assign(window, {
      said,
      symbioteApp: {
        platform: 'linux',
        titleBar: () => undefined,
        waiting: (n: number) => said.push(n),
      },
    });
  });
  const said = () => page.evaluate(() => (window as unknown as { said: number[] }).said);
  const last = async () => (await said()).at(-1);
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}history`);
  await startFrom(page, 'Add a half function');
  const tests = 'feature/add-a-half-function';
  // Nothing waits: said once, after the first read, and not again while it stays so.
  await expect.poll(said).toEqual([0]);

  symbiote.session(tests, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect.poll(last, POLL).toBe(1);
  await expect(page).toHaveTitle(/^\(1\) /);

  // A diff's page is a document of its own: it says it too, once it has read.
  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/`);
  await expect.poll(said, POLL).toEqual([1]);

  // Hidden, as a minimized window: the app's page still reads, and says it was answered.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  symbiote.session(tests, { state: 'working' });
  await expect.poll(last, POLL).toBe(0);
});

test('a working agent says what it runs, from its tools, and since when; thinking between them (V48f)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = workspaceRow(page, branch);
  const tool = (event: string, id: string) =>
    symbiote.hook(branch, {
      hook_event_name: event,
      tool_name: 'Bash',
      tool_input: { command: 'pnpm test -- --run src/half' },
      tool_use_id: id,
    });
  tool('PreToolUse', 't1');
  // The tool's verb, then what it runs (V93's row).
  await expect(row.locator('.ws-row-state')).toHaveText(
    'Running pnpm test -- --run src/half',
    POLL,
  );
  // Since its prompt: on its row, and in the toolbar's middle.
  await expect(row.locator('.ws-row-when')).toHaveText(/^\d+:\d\d$/);
  await expect(capsule(page, branch).locator('.capsule-at')).toHaveText(/^\d+:\d\d$/);
  tool('PostToolUse', 't1');
  await expect(row.locator('.ws-row-state')).toHaveText('Thinking', POLL);
});

test("a working agent's sign is the wheel, turning a spoke at a time; without motion it holds still (V53, V119)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const row = workspaceRow(page, 'feature/add-a-half-function');
  await expect(row).toHaveAttribute('data-tone', 'run');
  const wheel = row.locator('.ws-row-icon .icon.wheel');
  await expect(wheel).toHaveCSS('animation-name', 'icon-spin');
  await expect(wheel).toHaveCSS('animation-timing-function', 'steps(8)');
  // Without motion: the wheel, still.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(wheel).toHaveCSS('animation-name', 'none');
});

test("a working row says what its agent does; once it finished, what is next is Symbiote's (V93)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = workspaceRow(page, branch);
  await expect(row.locator('.ws-row-state')).toHaveText('Thinking');
  // Its page names its agent beside its terminal (V119, decision 1254; on the terminal's tab until
  // then).
  await expect(fact(page, branch, 'Agent')).toHaveText('Claude Code');
  // Finished with a commit: its commits are the word, the dot of the person's turn its sign.
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(branch, { state: 'done' });
  await expect(row.locator('.ws-row-state')).toHaveText('1 commit', POLL);
  await expect(row).toHaveAttribute('data-tone', 'you');
  await expect(row.locator('.ws-row-icon .sign-wait')).toBeVisible();
  await expect(row).toContainText('Ready for review');
});

test("a row's kind and what its agent runs on are in its tip; they are facts beside its terminal (V93, V119)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = workspaceRow(page, branch);
  await expect(row).toHaveAttribute('data-tip', /feature, feature\/add-a-half-function/);
  await expect(row).toHaveAttribute('data-tip', /Default model, default effort/);
  // Its branch is on its second line (V116).
  await expect(row.locator('.ws-row-branch')).toHaveText(branch);
  await expect(fact(page, branch, 'Model')).toHaveText('Default model');
  await expect(fact(page, branch, 'Effort')).toHaveText('Default');
  // Its session names its transcript to Symbiote's hooks, and answers on Sonnet 5.5 at low.
  const transcript = join(symbiote.cache, 'session-1.jsonl');
  const answer = (model: string, effort: string) =>
    `${JSON.stringify({
      type: 'assistant',
      isSidechain: false,
      timestamp: new Date().toISOString(),
      requestedModel: model,
      effort,
      message: { model, role: 'assistant', content: [] },
    })}\n`;
  writeFileSync(transcript, answer('claude-sonnet-5-5', 'low'));
  symbiote.hook(branch, {
    hook_event_name: 'UserPromptSubmit',
    prompt: 'Go on',
    transcript_path: transcript,
  });
  await expect(fact(page, branch, 'Model')).toHaveText('Sonnet 5.5', POLL);
  await expect(fact(page, branch, 'Effort')).toHaveText('Low');
  await expect(row).toHaveAttribute('data-tip', /Sonnet 5\.5, low effort/);
  // `/model opus` and `/effort xhigh` typed in its terminal: from its next answer, which comes
  // with its hooks (V94: what the page hears), a tool's end here.
  appendFileSync(transcript, answer('claude-opus-5-5', 'xhigh'));
  symbiote.hook(branch, {
    hook_event_name: 'PostToolUse',
    tool_name: 'Read',
    tool_input: { file_path: 'src/half.ts' },
    tool_use_id: 'read-1',
    transcript_path: transcript,
  });
  await expect(fact(page, branch, 'Model')).toHaveText('Opus 5.5', POLL);
  await expect(fact(page, branch, 'Effort')).toHaveText('Xhigh');
  await expect(row).toHaveAttribute('data-tip', /Opus 5\.5, xhigh effort/, POLL);
});

test("a row's state is one line, all of it in its tip: the row keeps its height as its agent acts (V83, V93)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = workspaceRow(page, branch);
  const state = row.locator('.ws-row-state');
  await expect(state).toHaveText('Thinking');
  const before = (await row.boundingBox())!.height;
  const command =
    'pnpm vitest run packages/cli/test/workspaces.test.ts -t "says what a Claude Code agent runs on"';
  symbiote.hook(branch, {
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command },
    tool_use_id: 't1',
  });
  await expect(state).toContainText('Running pnpm vitest', POLL);
  // One line, cut at its end; the row as tall as it was.
  expect((await state.boundingBox())!.height).toBeLessThan(24);
  expect(
    await state.evaluate((p) => [p.scrollWidth > p.clientWidth, getComputedStyle(p).textOverflow]),
  ).toEqual([true, 'ellipsis']);
  expect((await row.boundingBox())!.height).toBe(before);
  await expect(row).toHaveAttribute('data-tip', new RegExp(`Running ${command.slice(0, 30)}`));
});

test('an agent that starts waiting while you are elsewhere: a notification, and Open (V48, V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await page.getByRole('link', { name: 'Git' }).first().click();
  const notice = page.locator('.notices .notice');
  symbiote.hook(branch, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'pnpm test' },
  });
  symbiote.session(branch, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(notice.getByRole('status')).toContainText(
    'Add a half function waits for you: Permission to run pnpm test',
    POLL,
  );
  await notice.getByRole('link', { name: 'Open' }).click();
  await expect(panel(page, branch)).toBeVisible();
});

test('a permission to run a long heredoc: the notification says its first line (fix/bottom-bar-fix)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await page.getByRole('link', { name: 'Git' }).first().click();
  const notice = page.locator('.notices .notice');
  // The screenshot's: a whole script written by `cat <<'EOF'`, 2 KB over 60 lines.
  const command = `cat > /tmp/gen.mjs <<'EOF'\n${"import { readFileSync } from 'node:fs';\n".repeat(60)}EOF`;
  symbiote.hook(branch, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command },
  });
  symbiote.session(branch, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(notice).toContainText(
    "Add a half function waits for you: Permission to run cat > /tmp/gen.mjs <<'EOF'…",
    POLL,
  );
  await expect(notice).not.toContainText('readFileSync');
  // Three lines of words at most, whatever the command.
  expect((await notice.boundingBox())!.height).toBeLessThan(90);
});

test('Symbiote not answering: what was read stays, said to be old, and comes back by itself (V48)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // Polling, as a page of a `symbiote view` before V94 reads (`?poll`); pushed: events.spec.
  await page.goto(`${symbiote.url}?poll`);
  await startFrom(page, 'Add a half function');
  const row = workspaceRow(page, 'feature/add-a-half-function');
  await expect(row).toBeVisible();
  await page.route('**/api/workspaces', (route) => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const stale = page.locator('.sidenav .sidenav-note.stale');
  await expect(stale).toContainText(/^Not updated since .+: Symbiote does not answer/, POLL);
  await expect(row).toBeVisible();
  await page.unroute('**/api/workspaces');
  await expect(stale).toHaveCount(0, POLL);
});

test('while a workspace is made, its card says it starts; its own card takes its place (V48)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // The list's first read held: its cards' outlines show meanwhile.
  let held = true;
  await page.route('**/api/workspaces', async (route) => {
    if (held && route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.goto(`${symbiote.url}`);
  await expect(page.locator('.sidenav .workspace-skeleton')).toBeVisible();
  await expect(page.getByText('No open workspaces.')).toBeVisible(POLL);
  held = false;
  // The start held: its card, starting.
  await page.route('**/api/workspaces', async (route) => {
    if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 1_500));
    await route.continue();
  });
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await fillWork(page, 'Add a half function');
  await goal(page).press('Control+Enter');
  const starting = page.locator('.sidenav .workspace-row[aria-busy="true"]');
  await expect(starting.locator('.ws-row-state')).toHaveText('Starting Claude Code');
  // The working agent's wheel (V53): busy is busy, its words say which.
  await expect(starting).toHaveAttribute('data-tone', 'run');
  await expect(starting.locator('.ws-row-icon .icon.spin')).toHaveCSS(
    'animation-name',
    'icon-spin',
  );
  // Its kind and branch in its tip, as every row's (V93), and what is made.
  await expect(starting).toHaveAttribute(
    'data-tip',
    /feature, feature\/add-a-half-function\nIts branch and worktree, then Claude Code/,
  );
  await expect(starting).toHaveCount(0, POLL);
  await expect(workspaceRow(page, 'feature/add-a-half-function')).toBeVisible();
});

test('Stop the agent says it stops until Symbiote answers (V48)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const here = panel(page, 'feature/add-a-half-function');
  await page.route('**/api/workspaces/stop', async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  // Its step at work: its wheel turns (fix/static-loadings; it stood still).
  const now = here
    .getByRole('list', { name: 'Its steps' })
    .getByRole('listitem', { name: /, now$/ });
  await expect(now).toHaveText(/^Plan/);
  await expect(now.locator('.icon.wheel')).toHaveCSS('animation-name', 'icon-spin');
  await here.getByRole('button', { name: 'More actions' }).click();
  await here.getByRole('menuitem', { name: 'Stop the Agent' }).click();
  // The toolbar's middle says it stops meanwhile, its wheel turning.
  const middle = here.locator('.page-head .capsule-says');
  await expect(middle).toHaveText('Stoppingits agent');
  await expect(middle.locator('.icon.wheel')).toHaveCSS('animation-name', 'icon-spin');
  // Stopped: there, and in its steps.
  await expect(middle.locator('b')).toHaveText('Stopped', POLL);
  await expect(here.getByRole('list', { name: 'Its steps' })).toContainText('Stopped');
});

test('a workspace and its branch lead to each other', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(branch, { state: 'done' });
  await page.goto(`${symbiote.url}git`);

  // The branch's mark in Git's list of branches goes to its workspace, its card in view. It is a
  // sign, said in words to a screen reader; on a commit's chip only where the list has no room
  // (V119).
  const mark = page.locator('.branches li.has-workspace .workspace-mark');
  // Claude Code's sessions are read at most every 2 s: the page's next look sees it.
  await expect(mark).toHaveAttribute(
    'data-tip',
    /Workspace: Add a half function.+Ready for review/s,
    POLL,
  );
  await expect(mark).toHaveAccessibleName(/Ready for review/);
  await expect(mark.locator('svg')).toBeVisible();
  const onChip = page.locator('.commit .ref', { hasText: branch }).locator('.workspace-mark');
  await expect(onChip).toBeHidden();
  await page.setViewportSize({ width: 700, height: 720 });
  await expect(onChip).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await mark.click();
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(workspaceRow(page, branch)).toBeInViewport();

  // The branch in the workspace's head goes to its tip on the commits page (the row's link until
  // V93).
  await panel(page, branch).locator('.page-head').getByRole('link', { name: branch }).click();
  await expect(page).toHaveURL(`${symbiote.url}git?branch=feature%2Fadd-a-half-function`);
  await expect(page.locator('.commit.cursor')).toContainText('Add half');

  // The tip's menu: "Open Its Workspace".
  await page.locator('.commit.cursor').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open Its Workspace' }).click();
  await expect(page).toHaveURL(/\/\?branch=/);

  // Its review names the workspace, which leads back.
  await panel(page, branch).getByRole('button', { name: 'Review', exact: true }).click();
  const link = page.getByRole('link', { name: 'Workspace: Add a half function' });
  await expect(link).toBeVisible();
  // Opened from the workspace, its way back is there (V25).
  await expect(page.getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute(
    'href',
    '/?branch=feature%2Fadd-a-half-function',
  );
  await link.click();
  await expect(workspaceRow(page, branch)).toBeVisible();
});

test("an agent's commit shows on the commits page as it comes, the cursor where it was", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await page.goto(`${symbiote.url}git`);
  // The cursor on the older commit, while the agent works.
  await row(page, 'base').click();
  await expect(row(page, 'base')).toHaveClass(/cursor/);
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  await expect(row(page, 'Add half')).toBeVisible(POLL);
  await expect(row(page, 'base')).toHaveClass(/cursor/);
});

test("the branches panel: workspaces that need you first, their agent's last action on top (V23)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await startFrom(page, 'Add a half function');
  await startFrom(page, 'Export the totals');
  await page.goto(`${symbiote.url}git`);
  const half = 'feature/add-a-half-function';
  const totals = 'feature/export-the-totals';
  const branches = page.locator('.branches');
  // Local first, then the remote's `main`.
  const names = branches.locator('.branches-branch .branches-name');
  const entry = (branch: string) =>
    branches.locator('li.has-workspace', { has: page.locator(`[data-tip^="${branch}"]`) });

  // Both agents work: the one started last on top, then the checked-out branch.
  await expect(names).toHaveText([totals, half, 'main', 'main']);
  // Its row's tip says when its agent last acted (V119; an age at the row's end since V23).
  await expect(entry(half).locator('.branches-branch')).toHaveAttribute(
    'data-tip',
    /\nLast agent action (just now|1 minute ago), /,
  );

  // The first one's plan is ready: it needs you, so it goes above the one at work.
  symbiote.report(half, 'The plan');
  await expect(names).toHaveText([half, totals, 'main', 'main'], POLL);

  // The other asks for a permission: the newer action on top.
  symbiote.session(totals, { state: 'blocked', waitingFor: 'permission prompt' });
  symbiote.hook(totals, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'npm test' },
  });
  await expect(names).toHaveText([totals, half, 'main', 'main'], POLL);

  // Answered, it works again: below the one that needs you, newer as its action is.
  symbiote.session(totals, { state: 'working' });
  await expect(names).toHaveText([half, totals, 'main', 'main'], POLL);
  const marks = branches.locator('li.has-workspace .workspace-mark');
  await expect(marks).toHaveCount(2);
  await expect(marks.nth(0)).toHaveClass(/workspace-mark-waiting/);
  await expect(marks.nth(1)).toHaveClass(/workspace-mark-working/);
  // Only the workspaces' branches say it: not `main`, not the remote branch.
  await expect(branches.locator('[data-tip*="Last agent action"]')).toHaveCount(2);
});

test('stop the agent, start it again, copy its prompt, open its worktree', async ({ page }) => {
  // Without terminals (V21), Talk copies the command for one.
  symbiote = await serveWorkspaces({ terminal: false });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const row = panel(page, branch);

  await more(page, branch, 'Stop the Agent');
  await expect(row).toContainText('Stopped');
  expect(symbiote.stops()).toEqual(['fake0']);
  await row.getByRole('button', { name: 'Start the Agent' }).click();
  // Working again, its tools recorded (V48f): none running yet.
  await expect(row).toContainText('Thinking');
  expect(symbiote.calls()).toHaveLength(2);

  await more(page, branch, 'Copy the Prompt');
  await expect(said(page)).toHaveText('Copied the prompt');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Add a half function',
  );

  await more(page, branch, 'Talk to the Agent');
  await expect(said(page)).toHaveText(/^Copied “claude attach fake1”/);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('claude attach fake1');

  await row.getByRole('button', { name: 'Open in VS Code' }).click();
  await expect(said(page)).toHaveText('Opened in VS Code');
  expect(symbiote.opened()).toEqual([[symbiote.folder(branch)]]);
});

test("a workspace's branch: checked out in its worktree, so not here; gone, it says so", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await page.goto(`${symbiote.url}git?branch=${encodeURIComponent(branch)}`);
  await page.locator('.commit.cursor').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Check Out', exact: true }).hover();
  await expect(page.getByRole('menuitem', { name: `Check out branch ${branch}` })).toBeDisabled();
  await expect(page.getByRole('menu', { name: 'Check Out' })).toContainText(
    `checked out in ${symbiote.folder(branch)}`,
  );
  await page.keyboard.press('Escape');

  // Deleted in a terminal: the workspace says so; no mark anywhere.
  git('worktree', 'remove', '--force', symbiote.folder(branch));
  git('branch', '-D', branch);
  await page.goto(`${symbiote.url}`);
  await expect(workspaceRow(page, branch)).toContainText('Its branch is gone');
  await expect(workspaceRow(page, branch).getByRole('link', { name: branch })).toHaveCount(0);
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  // On History's rows and branches; the sidenav's card keeps its own.
  await expect(page.locator('.commits .workspace-mark')).toHaveCount(0);
});

// Talking to the agent (V18c): the workspaces view as a list and a panel, the thread Symbiote's
// hooks record, one box whose message continues the agent's session.
const box = (page: Page, branch: string) =>
  panel(page, branch).getByRole('textbox', { name: 'Reply to the agent' });
const resumes = () => symbiote.calls().filter((call) => call.args[1] === '--resume');

test("the panel: the agent's plan, a reply that continues its session, its next report", async ({
  page,
}) => {
  // The box is where no terminal runs (V21).
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const here = panel(page, branch);
  // Started with Symbiote's hooks: the prompt it got is the thread's first entry.
  expect(symbiote.calls()[0]?.args).toEqual(
    expect.arrayContaining(['--settings', join(symbiote.repo, 'symbiote/claude-settings.json')]),
  );
  await expect(here.getByText('Symbiote’s prompt')).toBeVisible(POLL);

  // It plans and stops: Claude Code says blocked; the thread has its report.
  // A plan longer than the thread's box (as real plans are).
  const steps = Array.from({ length: 40 }, (_, i) => `${i + 2}. Another step`).join('\n');
  symbiote.report(branch, `Plan\n1. Add half(a) to src/half.ts\n${steps}\nCheck: a unit test`);
  // Drawn as Markdown: the plan's steps are a numbered list.
  await expect(here.locator('.spine-message.side-agent ol li').first()).toHaveText(
    'Add half(a) to src/half.ts',
    POLL,
  );
  await expect(workspaceRow(page, branch)).toContainText('Plan ready: read it and answer', POLL);

  // The reply: the live session stopped, then continued with the text and no other flag.
  await box(page, branch).fill('OK, name it half.');
  await box(page, branch).press('Control+Enter');
  await expect(here.locator('.spine-message.side-person')).toContainText('OK, name it half.', POLL);
  expect(symbiote.stops()).toEqual(['fake0']);
  expect(resumes()).toEqual([
    {
      args: ['--bg', '--resume', 'session-0', '--', 'OK, name it half.'],
      cwd: symbiote.folder(branch),
    },
  ]);
  await expect(here.locator('.activity-title', { hasText: 'Continued' })).toHaveText('Continued');
  // The newest is in view: the thread opens at its end, and follows it.
  await expect(here.locator('.spine-message.side-person').last()).toBeInViewport();
  await expect(box(page, branch)).toHaveValue('');
  await expect(workspaceRow(page, branch)).toHaveAttribute('data-tone', 'run', POLL);

  // What it waits on shows in the thread; Talk answers it.
  symbiote.hook(branch, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'npm test' },
  });
  symbiote.session(branch, { state: 'blocked', waitingFor: 'permission prompt' });
  const asks = here.locator('.spine-message.kind-asks.waiting');
  await expect(asks).toContainText('Permission to run', POLL);
  await expect(asks.locator('pre')).toHaveText('npm test');
  await expect(asks.locator('.spine-status')).toHaveText('Waiting for you');
});

test('a working agent: Stop and send asks first, then ends its turn to send', async ({ page }) => {
  // The box is where no terminal runs (V21).
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const here = panel(page, branch);
  await box(page, branch).fill('Use a / 2, not a * 0.5.');
  await here.getByRole('button', { name: 'Stop and Send' }).click();
  const asked = here.getByRole('alertdialog', { name: 'Stop its turn and send this?' });
  await expect(asked).toContainText('It is at work. Sending ends its turn.');
  expect(symbiote.stops()).toEqual([]);
  await asked.getByRole('button', { name: 'Stop and Send' }).click();
  await expect(here.locator('.spine-message.side-person')).toContainText(
    'Use a / 2, not a * 0.5.',
    POLL,
  );
  expect(symbiote.stops()).toEqual(['fake0']);
  expect(resumes()).toHaveLength(1);
});

test('Send the verdict: a review fills the box, from the panel and from Finish Review', async ({
  page,
}) => {
  // The box is where no terminal runs (V21).
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await prompted(page, branch);
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.report(branch, 'Done: half() in src/half.ts.');
  await expect(workspaceRow(page, branch)).toContainText('Ready for review', POLL);

  // Changes requested in its review; what follows it sends them to the agent's box.
  await panel(page, branch).getByRole('button', { name: 'Review', exact: true }).click();
  await finishReview(page, 'Request changes', 'Name it halve.');
  await page.locator('.finished').getByRole('link', { name: 'Send to the agent' }).click();
  await expect(page).toHaveURL(/\/\?branch=feature%2Fadd-a-half-function&send=verdict$/);
  await expect(box(page, branch)).toHaveValue(/Address this review of the branch/, POLL);
  await expect(box(page, branch)).toHaveValue(/Name it halve\./);
  await panel(page, branch).getByRole('button', { name: 'Send', exact: true }).click();
  await expect(panel(page, branch).locator('.spine-message.side-person')).toContainText(
    'Name it halve.',
    POLL,
  );
  // Sent as it was filled in, it is the person's verdict in Symbiote's words (AR2, decision 741).
  await expect(
    panel(page, branch).locator('.spine-message.side-person .spine-sender'),
  ).toContainText('Your verdict');
  expect(resumes()[0]?.args.at(-1)).toContain('Address this review of the branch');
  // Sent: the panel no longer offers it.
  await expect(panel(page, branch).getByRole('button', { name: 'Send the verdict' })).toHaveCount(
    0,
  );

  // A newer verdict, read again: the panel offers it.
  const review = join(
    symbiote.repo,
    'symbiote/reviews/feature/add-a-half-function/reviewer@example.com.json',
  );
  const file = JSON.parse(readFileSync(review, 'utf8')) as { verdicts: { at: string }[] };
  file.verdicts.push({ ...file.verdicts[0], at: new Date(Date.now() + 60_000).toISOString() });
  writeFileSync(review, JSON.stringify(file));
  await page.reload();
  await panel(page, branch).getByRole('button', { name: 'Send the verdict' }).click();
  await expect(box(page, branch)).toHaveValue(/Name it halve\./);
});

test('a workspace started before its messages were kept: a note, and the box still sends', async ({
  page,
}) => {
  // The box is where no terminal runs (V21).
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const record = join(symbiote.repo, 'symbiote/workspaces/feature/add-a-half-function.json');
  const saved = JSON.parse(readFileSync(record, 'utf8')) as { agent: { hooks?: boolean } };
  delete saved.agent.hooks;
  writeFileSync(record, JSON.stringify(saved));
  symbiote.session(branch, { state: 'done' });
  await page.reload();
  await expect(panel(page, branch)).toContainText(
    'Symbiote did not record this agent’s messages: its terminal shows them.',
  );
  // Claude Code's sessions are read at most every 2 s: wait for the page's next look.
  await expect(workspaceRow(page, branch)).toContainText('Plan ready', POLL);
  await box(page, branch).fill('Go on.');
  await box(page, branch).press('Control+Enter');
  await expect(said(page)).toContainText('Sent', POLL);
  expect(resumes()).toHaveLength(1);
});

test('at 900 px the sidenav and the workspace share the window; its card picks it (V29a)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto(`${symbiote.url}git`);
  await startFrom(page, 'Add a half function');
  await startFrom(page, 'Add clamp');
  const half = 'feature/add-a-half-function';
  await expect(panel(page, 'feature/add-clamp')).toBeVisible();
  await expect(workspaceRow(page, half)).toBeVisible();
  // The name picks it (the branch name is a link to its commits).
  await workspaceRow(page, half).getByRole('button', { name: 'Add a half function' }).click();
  await expect(panel(page, half)).toBeVisible();
  await page.reload();
  await expect(panel(page, half)).toBeVisible();
});

test('Clean up: once merged, its sessions, worktree and branch go, and so does the workspace', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(branch, { state: 'done' });
  git('merge', '--quiet', '--ff-only', branch);
  await page.reload();
  await expect(workspaceRow(page, branch)).toContainText('Merged', POLL);
  // V55: in the head, no longer under ⋯. V88 (decision 819): a destructive action, a secondary with
  // red words, not the primary. V119: alone there; Review is under ⋯ then.
  const head = panel(page, branch).locator('.page-head');
  const cleanUp = head.getByRole('button', { name: 'Clean Up', exact: true });
  await expect(cleanUp).toHaveClass(/\bdanger\b/);
  await expect(head.getByRole('button', { name: 'Review', exact: true })).toHaveCount(0);
  await panel(page, branch).getByRole('button', { name: 'More actions' }).click();
  await expect(panel(page, branch).getByRole('menuitem', { name: 'Review' })).toBeVisible();
  await expect(panel(page, branch).getByRole('menuitem', { name: /^Clean Up/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await cleanUp.click();
  await expect(workspaceRow(page, branch)).toHaveCount(0, POLL);
  expect(symbiote.removed()).toEqual(['fake0']);
  expect(existsSync(symbiote.folder(branch))).toBe(false);
  expect(git('branch', '--list', branch)).toBe('');
  await expect(page.getByText('No open workspaces.')).toBeVisible();
  // Its page gone, the Overview (V91; Git before).
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  await expect(said(page)).toContainText(`Cleaned up ${branch}: its worktree is removed.`);
});

// It gave way to 150 px, and beside a long name "Merged into main" ended in "into …" (V119).
test("a long name leaves the toolbar's middle its few words, whole", async ({ page }) => {
  symbiote = await serveWorkspaces();
  const at = 'feature/saved-carts';
  const started = await page.request.post(`${symbiote.url}api/workspaces`, {
    headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
    data: {
      kind: 'feature',
      title:
        'Save a cart on every device, and say what became of it when the catalog changed since',
      parts: { goal: 'Return a / 2.' },
      branch: at,
      planFirst: false,
    },
  });
  expect(started.ok()).toBe(true);
  await noStream(page);
  await page.route(/\/api\/workspaces(\?|$)/, async (route) => {
    const body = (await (await route.fetch()).json()) as { workspaces: { agent: object }[] };
    const workspaces = body.workspaces.map((it) => ({
      ...it,
      merged: true,
      agent: { ...it.agent, state: 'stopped' },
    }));
    await route.fulfill({ json: { ...body, workspaces } });
  });
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(at)}&thread`);
  const words = page.locator('.agent-capsule .capsule-says');
  await expect(words).toHaveText('Mergedinto main');
  for (const width of [1120, 1200, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const cut = await words
      .locator('.capsule-detail')
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect.soft(cut, `at ${width} px`).toBe(0);
  }
  // The page still polls: an answer in flight as the test ends would be an error of the next one.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test("a done row's bin cleans it up from the sidebar: on hover or focus, without opening it (V55)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(branch, { state: 'done' });
  await startFrom(page, 'Add a double function');
  const other = 'feature/add-a-double-function';
  symbiote.commit(other, 'src/double.ts', 'export const double = (a: number) => a * 2;\n', 'Add');
  symbiote.session(other, { state: 'done' });
  git('merge', '--quiet', '--ff-only', branch);
  const card = workspaceRow(page, branch);
  await expect(card).toContainText('Merged', POLL);
  await expect(workspaceRow(page, other)).toContainText('Ready for review', POLL);
  const icon = card.getByRole('button', { name: 'Clean up Add a half function' });
  await expect(icon).toHaveAttribute(
    'data-tip',
    /Remove its sessions, its worktree and its merged/,
  );
  // Only a done card has it.
  await expect(workspaceRow(page, other).getByRole('button', { name: /^Clean up/ })).toHaveCount(0);

  // At rest it is transparent (named all the same); on hover it shows where the time was, at the
  // row's end (V93's Done today row), and nothing moves.
  await page.mouse.move(800, 600);
  await expect(icon).toHaveCSS('opacity', '0');
  const time = card.locator('.ws-row-when');
  await expect(time).toBeVisible();
  await still(card);
  await card.hover();
  await expect(icon).toHaveCSS('opacity', '1');
  await expect(time).toBeHidden();
  const [row, box] = [await card.boundingBox(), await icon.boundingBox()];
  expect(Math.round(row!.x + row!.width - (box!.x + box!.width))).toBeLessThanOrEqual(8);
  expect(Math.abs(box!.y + box!.height / 2 - (row!.y + row!.height / 2))).toBeLessThanOrEqual(1);
  // From the keyboard: Tab from the card's name reaches it, and it shows.
  await page.mouse.move(800, 600);
  await card.locator('.workspace-about').focus();
  await page.keyboard.press('Tab');
  await expect(icon).toBeFocused();
  await expect(icon).toHaveCSS('opacity', '1');

  // A file not committed: refused, a notification says why, the card kept.
  writeFileSync(join(symbiote.folder(branch), 'notes.md'), 'todo\n');
  await icon.click();
  await expect(page.getByRole('alert')).toContainText('1 file not committed');
  await expect(card).toBeVisible();
  rmSync(join(symbiote.folder(branch), 'notes.md'));

  // A click cleans it up and opens nothing: the workspace shown stays.
  await expect(panel(page, other)).toBeVisible();
  await card.hover();
  await icon.click();
  await expect(card).toHaveCount(0, POLL);
  await expect(panel(page, other)).toBeVisible();
  await expect(said(page)).toContainText(`Cleaned up ${branch}: its worktree is removed.`);
  expect(existsSync(symbiote.folder(branch))).toBe(false);
  expect(git('branch', '--list', branch)).toBe('');

  // The one shown, cleaned up from its card: the Overview takes its place (V91; Git before).
  git('merge', '--quiet', '--no-ff', '-m', `Merge ${other}`, other);
  await expect(workspaceRow(page, other)).toContainText('Merged', POLL);
  await workspaceRow(page, other).hover();
  await workspaceRow(page, other)
    .getByRole('button', { name: 'Clean up Add a double function' })
    .click();
  await expect(workspaceRow(page, other)).toHaveCount(0, POLL);
  // The one shown gives way to the Overview (V91; Git before).
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  await expect(page.getByText('No open workspaces.')).toBeVisible();
});

/** Holds the requests to `path` until `release()`: what the page shows while the server works. */
const hold = async (page: Page, path: string) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${path}`, async (route) => {
    await held;
    await route.continue();
  });
  return () => release();
};
test('a card being cleaned up is disabled until it goes: it says so, opens nothing, the arrows skip it (V57)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  const half = 'feature/add-a-half-function';
  const double = 'feature/add-a-double-function';
  const triple = 'feature/add-a-triple-function';
  for (const [what, branch] of [
    ['Add a half function', half],
    ['Add a double function', double],
    ['Add a triple function', triple],
  ] as const) {
    await startFrom(page, what);
    symbiote.commit(branch, `src/${branch.slice(14, -9)}.ts`, 'export {};\n', what);
    symbiote.session(branch, { state: 'done' });
  }
  git('merge', '--quiet', '--no-ff', '-m', `Merge ${half}`, half);
  git('merge', '--quiet', '--no-ff', '-m', `Merge ${double}`, double);
  // To review, then Done: the one cleaned up is between two others.
  const card = workspaceRow(page, half);
  await expect(card).toContainText('Merged', POLL);
  await expect(workspaceRow(page, double)).toContainText('Merged', POLL);
  await expect(workspaceRow(page, triple)).toContainText('Ready for review', POLL);
  await expect(panel(page, triple)).toBeVisible();
  const before = page.url();

  const release = await hold(page, '/api/workspaces/clean');
  await card.hover();
  await card.getByRole('button', { name: 'Clean up Add a half function' }).click();
  // Disabled, saying what happens (for screen readers and in its tip), its sign the wheel; its title
  // dimmed. V93's Done today row.
  await expect(card).toHaveAttribute('aria-busy', 'true');
  await expect(card).toHaveAttribute('aria-disabled', 'true');
  await expect(card).toContainText('Cleaning up, its worktree and its branch');
  await expect(card).toHaveAttribute(
    'data-tip',
    'Add a half function\nCleaning up, its worktree and its branch',
  );
  await expect(card.locator('.ws-row-when')).toHaveCount(1);
  await expect(card.locator('.ws-row-icon .icon.wheel')).toBeVisible();
  await expect(card.locator('.ws-row-title')).toHaveCSS('opacity', '0.5');
  // Nothing to use: no bin, no hover, its name a disabled button; a click opens nothing.
  await expect(card.locator('.workspace-about')).toBeDisabled();
  await expect(card.getByRole('button', { name: /^Clean up/ })).toHaveCount(0);
  await page.mouse.move(800, 600);
  await page.waitForTimeout(200);
  const rest = await card.evaluate((e) => getComputedStyle(e).backgroundColor);
  await card.hover();
  await page.waitForTimeout(200);
  await expect(card).toHaveCSS('background-color', rest);
  await expect(card).toHaveCSS('cursor', 'default');
  const box = (await card.boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + box.height / 2);
  await expect(panel(page, triple)).toBeVisible();
  expect(page.url()).toBe(before);
  // The arrows go from the card before it to the one after it, and back.
  await workspaceRow(page, triple).locator('.workspace-about').focus();
  await page.keyboard.press('ArrowDown');
  await expect(workspaceRow(page, double).locator('.workspace-about')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(workspaceRow(page, triple).locator('.workspace-about')).toBeFocused();

  // Done: the card goes, a notification says so.
  release();
  await expect(card).toHaveCount(0, POLL);
  await expect(said(page)).toContainText(`Cleaned up ${half}: its worktree is removed.`);

  // Refused (a file not committed): disabled while it is asked, then as it was.
  writeFileSync(join(symbiote.folder(double), 'notes.md'), 'todo\n');
  await page.unrouteAll();
  const refuse = await hold(page, '/api/workspaces/clean');
  const next = workspaceRow(page, double);
  await next.hover();
  await next.getByRole('button', { name: 'Clean up Add a double function' }).click();
  await expect(next).toHaveAttribute('aria-busy', 'true');
  refuse();
  await expect(page.getByRole('alert')).toContainText('1 file not committed');
  await expect(next).not.toHaveAttribute('aria-busy');
  await expect(next).not.toHaveAttribute('aria-disabled');
  await expect(next.locator('.workspace-about')).toBeEnabled();
  await expect(next).toContainText('Merged');
  await next.hover();
  await expect(next.getByRole('button', { name: 'Clean up Add a double function' })).toBeVisible();
});

test("Clean Up from a workspace's head: Cleaning Up…, and its card disabled until it goes; one not merged is asked about, and its branch stays (V57)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  const half = 'feature/add-a-half-function';
  const double = 'feature/add-a-double-function';
  await startFrom(page, 'Add a half function');
  symbiote.commit(half, 'src/half.ts', 'export {};\n', 'Add half');
  symbiote.session(half, { state: 'done' });
  await startFrom(page, 'Add a double function');
  symbiote.commit(double, 'src/double.ts', 'export {};\n', 'Add double');
  symbiote.session(double, { state: 'done' });
  git('merge', '--quiet', '--no-ff', '-m', `Merge ${half}`, half);
  await expect(workspaceRow(page, half)).toContainText('Merged', POLL);
  await expect(workspaceRow(page, double)).toContainText('Ready for review', POLL);

  // Not merged: asked first, from ⋯; its card says the branch stays.
  const release = await hold(page, '/api/workspaces/clean');
  await more(page, double, 'Clean Up…');
  const asked = page.getByRole('alertdialog', { name: 'Clean up “Add a double function”?' });
  await expect(asked).toContainText('It is not merged. Its worktree is removed; its branch');
  await asked.getByRole('button', { name: 'Clean Up', exact: true }).click();
  const unmerged = workspaceRow(page, double);
  await expect(unmerged).toHaveAttribute('aria-disabled', 'true');
  await expect(unmerged).toContainText('Cleaning up, its worktree; the branch stays');
  // `w` focuses the first card's name: the first one there is, past the one going.
  await page.keyboard.press('w');
  await expect(workspaceRow(page, half).locator('.workspace-about')).toBeFocused();
  release();
  await expect(unmerged).toHaveCount(0, POLL);
  expect(git('branch', '--list', double)).not.toBe('');

  // Merged: the head's Clean up says it runs, its actions wait; its card is disabled.
  await page.unrouteAll();
  const go = await hold(page, '/api/workspaces/clean');
  await workspaceRow(page, half)
    .getByRole('button', { name: 'Add a half function', exact: true })
    .click();
  const head = panel(page, half).locator('.page-head');
  await head.getByRole('button', { name: 'Clean Up', exact: true }).click();
  await expect(head.getByRole('button', { name: 'Cleaning Up…' })).toBeDisabled();
  await expect(head.getByRole('button', { name: 'Open in VS Code' })).toBeDisabled();
  const card = workspaceRow(page, half);
  await expect(card).toHaveAttribute('aria-disabled', 'true');
  await expect(card).toContainText('Cleaning up, its worktree and its branch');
  go();
  // Its page gone, the Overview (V91; Git before).
  await expect(page).toHaveURL(`${symbiote.url}overview`, POLL);
  await expect(card).toHaveCount(0, POLL);
  await expect(page.getByText('No open workspaces.')).toBeVisible();
});

// The agent's terminal (V21): Claude Code's own interface, `claude attach` on the server, in the
// workspace's panel.
const terminal = (page: Page, branch: string) => panel(page, branch).locator('.agent-terminal');
const screen = (page: Page, branch: string) => terminal(page, branch).locator('.xterm-rows');
/** Requests changes in the branch's review (V16), from its panel. */
const requestChanges = async (page: Page, branch: string) => {
  await panel(page, branch).getByRole('button', { name: 'Review', exact: true }).click();
  await finishReview(page, 'Request changes', 'Name it halve.');
  await expect(page.locator('.finished')).toBeVisible();
};

test("the agent's session in a terminal in its panel: keys, the thread, hang-up, reopen", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const here = panel(page, branch);
  // The page opens on its terminal: how to talk to it now, with no box.
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(here.getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(box(page, branch)).toBeHidden();

  await page.keyboard.type('hello');
  await page.keyboard.press('Enter');
  await expect(screen(page, branch)).toContainText('got: hello');

  // What was typed reached the agent as the person's message: the thread, its history, has it.
  await here.getByRole('tab', { name: 'Thread' }).click();
  await expect(here.locator('.spine-message.side-person').last()).toContainText('hello', POLL);
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function&thread`);
  // Read only: answering is the terminal's.
  await expect(box(page, branch)).toBeHidden();
  // Leaving the terminal hangs it up; the session goes on.
  await expect.poll(() => symbiote.hangups()).toEqual(['fake0']);
  // The address keeps the thread; the thread leads back to the terminal.
  await page.reload();
  await expect(here.locator('.spine-message.side-person').last()).toContainText('hello', POLL);
  await here.getByRole('tab', { name: 'Terminal' }).click();
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  expect(symbiote.attaches()).toEqual(['fake0', 'fake0']);

  // It follows the panel's size.
  const sizes = async () =>
    ((await screen(page, branch).textContent()) ?? '').match(/\[\d+x\d+\]/g) ?? [];
  const before = await sizes();
  await page.setViewportSize({ width: 1500, height: 900 });
  await expect.poll(async () => (await sizes()).length).toBeGreaterThan(before.length);
  expect((await sizes()).at(-1)).not.toBe(before.at(-1));

  // Stopped from the head: the terminal ends, and opens again.
  await more(page, branch, 'Stop the Agent');
  await expect(screen(page, branch)).toContainText('Session fake0 has exited', POLL);
  await expect(here.locator('.term-foot')).toContainText('The terminal ended.');
  // Opening it continues the stopped session: said first.
  await here.getByRole('button', { name: 'Open Again' }).click();
  await expect(here.getByRole('heading', { name: 'The session is stopped' })).toBeVisible();
  await expect(here).toContainText('Opening its terminal continues it where it stopped.');
  await here.getByRole('button', { name: 'Open the Terminal' }).click();
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
});

test('Send the verdict types one line into the terminal, without Enter', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  symbiote.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  symbiote.session(branch, { state: 'done' });
  // A review with a verdict: request changes.
  await page.goto(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(workspaceRow(page, branch)).toContainText('Ready for review', POLL);
  await requestChanges(page, branch);
  // From Finish Review: the panel's terminal, the line typed into it.
  await page.locator('.finished').getByRole('link', { name: 'Send to the agent' }).click();
  await expect(screen(page, branch)).toContainText(
    'Address this review of the branch feature/add-a-half-function',
    POLL,
  );
  await expect(screen(page, branch)).not.toContainText('got:');
  // From the panel, in a terminal opened anew.
  await page.goto(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(screen(page, branch)).toContainText('Fake Claude Code', POLL);
  await expect(screen(page, branch)).not.toContainText('Address this review');
  await capsule(page, branch).locator('.capsule-says').click();
  await capsule(page, branch).getByRole('button', { name: 'Send the Verdict' }).click();
  await expect(screen(page, branch)).toContainText(
    'Address this review of the branch feature/add-a-half-function',
  );
  // Typed, not sent: the person presses Enter.
  await expect(screen(page, branch)).not.toContainText('got:');
  await page.keyboard.press('Enter');
  await expect(screen(page, branch)).toContainText('got: Address this review');
});

/** A 1×1 PNG and GIF, as base64 (V36). */
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const GIF = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** Files as the page gets them from a clipboard or a drop: name, type and base64 bytes. */
type Given = { name: string; type: string; data: string };
const transfer = (page: Page, files: Given[], text = '') =>
  page.evaluateHandle(
    ({ files, text }) => {
      const data = new DataTransfer();
      for (const file of files) {
        const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
        data.items.add(new File([bytes], file.name, { type: file.type }));
      }
      if (text) data.setData('text/plain', text);
      return data;
    },
    { files, text },
  );

test('images pasted, dropped or Ctrl+V-ed into the terminal attach to the message (V36)', async ({
  page,
  context,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  const input = terminal(page, branch).locator('.xterm-helper-textarea');
  const box = terminal(page, branch).locator('.agent-terminal-screen');
  const paste = async (files: Given[], text = '') => {
    const clipboardData = await transfer(page, files, text);
    await input.evaluate(
      (element, clipboardData) =>
        element.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
        ),
      clipboardData,
    );
  };

  // A screenshot pasted: Symbiote saves it, and pastes its path for the agent to attach.
  await paste([{ name: 'image.png', type: 'image/png', data: PNG }]);
  await expect(screen(page, branch)).toContainText('[Image #1]');
  const [first] = symbiote.images();
  expect(first?.data).toBe(PNG);
  expect(first?.path).toMatch(/[\\/]images[\\/][0-9a-f]{32}\.png$/);
  // Kept out of the worktree, where git would see it.
  expect(first?.path.startsWith(symbiote.folder(branch))).toBe(false);

  // Two dropped: both, in order; while dragged over, the terminal says where they go.
  const dropped = await transfer(page, [
    { name: 'a.gif', type: 'image/gif', data: GIF },
    { name: 'b.png', type: 'image/png', data: PNG },
  ]);
  await box.dispatchEvent('dragenter', { dataTransfer: dropped });
  await box.dispatchEvent('dragover', { dataTransfer: dropped });
  await expect(terminal(page, branch).getByText('Drop to attach')).toBeVisible();
  await box.dispatchEvent('drop', { dataTransfer: dropped });
  await expect(terminal(page, branch).getByText('Drop to attach')).toBeHidden();
  await expect(screen(page, branch)).toContainText('[Image #3]');
  expect(symbiote.images().map((image) => image.data)).toEqual([PNG, GIF, PNG]);

  // A file that is not an image: said, nothing pasted.
  const notes = await transfer(page, [{ name: 'notes.txt', type: 'text/plain', data: btoa('hi') }]);
  await box.dispatchEvent('drop', { dataTransfer: notes });
  await expect(terminal(page, branch).getByRole('alert')).toHaveText(
    'Only images can be attached: PNG, JPEG, GIF or WebP.',
  );
  // Text pastes as it did, even beside an image.
  await paste([{ name: 'image.png', type: 'image/png', data: PNG }], 'half');
  await expect(screen(page, branch)).toContainText('[Image #3] half');
  expect(symbiote.images()).toHaveLength(3);

  // Ctrl+V: the browser's paste, from the clipboard the page sees, not ^V to the agent.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/png' });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }, PNG);
  await input.focus();
  await page.keyboard.press('Control+V');
  await expect(screen(page, branch)).toContainText('[Image #4]');
  // The error went with the next image attached.
  await expect(terminal(page, branch).getByRole('alert')).toBeHidden();

  // Nothing is sent until Enter: then the message carries them all.
  await expect(screen(page, branch)).not.toContainText('got:');
  await page.keyboard.press('Enter');
  await expect(screen(page, branch)).toContainText(
    'got: [Image #1] [Image #2] [Image #3] half[Image #4]',
  );
});

// Symbiote's window on WSL gets no drop from Windows (WSLg has no drag and drop): a picker instead.
test('images chosen with Insert Image… attach to the message, as dropped ones do', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  const choose = async (files: Given[]) => {
    const chosen = page.waitForEvent('filechooser');
    await more(page, branch, 'Insert Image…');
    const chooser = await chosen;
    expect(chooser.isMultiple()).toBe(true);
    expect(await chooser.element().getAttribute('accept')).toBe(
      'image/png,image/jpeg,image/gif,image/webp',
    );
    await chooser.setFiles(
      files.map((file) => ({
        name: file.name,
        mimeType: file.type,
        buffer: Buffer.from(file.data, 'base64'),
      })),
    );
  };

  // Two chosen: both, in order, and the keys are the terminal's again.
  await choose([
    { name: 'a.gif', type: 'image/gif', data: GIF },
    { name: 'b.png', type: 'image/png', data: PNG },
  ]);
  await expect(screen(page, branch)).toContainText('[Image #1] [Image #2]');
  expect(symbiote.images().map((image) => image.data)).toEqual([GIF, PNG]);
  await page.keyboard.press('Enter');
  await expect(screen(page, branch)).toContainText('got: [Image #1] [Image #2]');

  // A file that is not an image, if the system's picker lets one through: said, nothing pasted.
  await choose([{ name: 'notes.txt', type: 'text/plain', data: btoa('hi') }]);
  await expect(terminal(page, branch).getByRole('alert')).toHaveText(
    'Only images can be attached: PNG, JPEG, GIF or WebP.',
  );
  expect(symbiote.images()).toHaveLength(2);

  // Only where the agent's terminal is shown.
  await panel(page, branch).getByRole('tab', { name: 'Thread' }).click();
  await panel(page, branch).getByRole('button', { name: 'More actions' }).click();
  await expect(panel(page, branch).getByRole('menuitem', { name: 'New Terminal' })).toBeVisible();
  await expect(panel(page, branch).getByRole('menuitem', { name: 'Insert Image…' })).toHaveCount(0);
});

test('paths and web addresses the agent prints open with Ctrl+click: files of its worktree only (V38)', async ({
  page,
  context,
}) => {
  symbiote = await serveWorkspaces();
  await context.route('https://example.com/**', (route) => route.fulfill({ body: 'the PR' }));
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const rows = screen(page, branch);
  await expect(rows).toContainText('Fake Claude Code · fake0', POLL);
  const worktree = symbiote.folder(branch);
  // The main checkout's file: outside the worktree.
  const outside = join(symbiote.repo, 'src', 'math.ts');
  // The agent's own link (OSC 8) to a file, as Claude Code makes one.
  const link = `\u001b]8;;file://${worktree}/src/app.ts\u0007the app\u001b]8;;\u0007`;
  symbiote.setSession('fake0', {
    state: 'done',
    status: 'idle',
    answer: [
      'Halved in src/math.ts:3',
      'not missing.ts',
      `nor ${outside}`,
      `see ${link}`,
      'and https://example.com/pr/1.',
    ].join('\r\n'),
  });
  await expect(rows).toContainText('and https://example.com/pr/1.', POLL);
  const hint = terminal(page, branch).getByRole('tooltip');
  const opens: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/open')) opens.push(request.postData() ?? '');
  });
  const hover = async (text: string) => {
    const at = await textAt(rows, text);
    // Each row's paths are asked about once, as the pointer reaches it.
    const asked = page.waitForResponse((response) => response.url().endsWith('/paths'));
    await page.mouse.move(at.x, at.y);
    return { at, asked };
  };
  const ctrlClick = async ({ x, y }: { x: number; y: number }) => {
    await page.keyboard.down('ControlOrMeta');
    await page.mouse.click(x, y);
    await page.keyboard.up('ControlOrMeta');
  };

  // A file of its worktree: underlined, with a hint; a plain click is the terminal's.
  const math = await hover('src/math.ts:3');
  await expect(hint).toHaveText(/^Open in VS Code\s*Ctrl\s*click$/);
  await page.mouse.click(math.at.x, math.at.y);
  await ctrlClick(math.at);
  await expect
    .poll(() => symbiote.opened())
    .toEqual([[worktree, '--goto', `${join(worktree, 'src', 'math.ts')}:3:1`]]);
  expect(opens).toEqual([JSON.stringify({ path: 'src/math.ts', line: 3 })]);

  // A file that is not there, and one outside the worktree: no link.
  for (const text of ['missing.ts', outside]) {
    const { at, asked } = await hover(text);
    await asked;
    await expect(hint).toBeHidden();
    await ctrlClick(at);
  }

  // The agent's own link opens the file it names.
  const app = await textAt(rows, 'the app');
  await page.mouse.move(app.x, app.y);
  await expect(hint).toHaveText(/^Open in VS Code/);
  await ctrlClick(app);
  await expect
    .poll(() => symbiote.opened().at(-1))
    .toEqual([worktree, '--goto', `${join(worktree, 'src', 'app.ts')}:1:1`]);
  expect(opens).toHaveLength(2);

  // A web address, in a new tab, without the sentence's full stop.
  const web = await textAt(rows, 'example.com/pr/1');
  await page.mouse.move(web.x, web.y);
  await expect(hint).toHaveText(/^Open https:\/\/example\.com\/pr\/1\s*Ctrl\s*click$/);
  const tab = context.waitForEvent('page');
  await ctrlClick(web);
  expect((await tab).url()).toBe('https://example.com/pr/1');

  // A file gone since it was linked: the server's words in the error line.
  rmSync(join(worktree, 'src', 'math.ts'));
  await page.mouse.move(math.at.x, math.at.y);
  await ctrlClick(math.at);
  await expect(terminal(page, branch).getByRole('alert')).toHaveText('src/math.ts is not a file');
  expect(symbiote.opened()).toHaveLength(2);
});

// A workspace's shells (V45): the person's shell in its worktree, in tabs after the agent's, kept
// by the server until closed.
const shellTab = (page: Page, branch: string, n: number) =>
  panel(page, branch).getByRole('tab', { name: `Shell ${n}`, exact: true });
/** The terminals' own tabs: there once a second terminal is (V119, decision 1254). */
const strip = (page: Page, branch: string) =>
  panel(page, branch).getByRole('tablist', { name: 'Terminals' });
const newTerminal = (page: Page, branch: string) =>
  strip(page, branch).getByRole('button', { name: 'New terminal' });
/** A sleep this worker's shells run: its length is the worker's, as workers run side by side. */
const NAP = `sleep ${10_000 + (process.pid % 50_000)}`;
/** The NAPs running: one started in a shell. */
const sleeps = () => {
  try {
    return execFileSync('pgrep', ['-f', `^${NAP}$`], { encoding: 'utf8' })
      .trim()
      .split('\n').length;
  } catch {
    return 0; // pgrep exits 1 when none matches
  }
};
/** Types a line into the terminal shown and presses Enter. */
const typeLine = async (page: Page, line: string) => {
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
};

test("a workspace's shells: each its own, kept across tabs and a reload, closed by × or exit", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const here = panel(page, branch);
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  // One terminal: its views alone, no strip of tabs. A second, from ⋯: both have a tab.
  await expect(here.getByRole('tab')).toHaveText(['Terminal', 'Thread', 'Brief']);
  await expect(strip(page, branch)).toHaveCount(0);
  await more(page, branch, 'New Terminal');
  await expect(shellTab(page, branch, 1)).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function&shell=1`);
  await expect(screen(page, branch)).toContainText('shell$', POLL);
  // In the worktree.
  await typeLine(page, 'pwd');
  await expect(screen(page, branch)).toContainText(symbiote.folder(branch));
  await typeLine(page, 'echo one-$((1+1))');
  await expect(screen(page, branch)).toContainText('one-2');

  await newTerminal(page, branch).click();
  await expect(shellTab(page, branch, 2)).toHaveAttribute('aria-selected', 'true');
  await expect(screen(page, branch)).toContainText('shell$', POLL);
  await expect(screen(page, branch)).not.toContainText('one-2');
  await typeLine(page, 'echo two-$((2+2))');
  await expect(screen(page, branch)).toContainText('two-4');
  // Each tab says what runs in it, once its shell is read again: named by its number.
  await expect(strip(page, branch).getByRole('tab')).toHaveCount(3);
  await expect(strip(page, branch).getByRole('tab').first()).toHaveText('Claude Code');

  // Shell 1 kept its own; what it runs goes on while another tab is shown, and through a reload.
  await shellTab(page, branch, 1).click();
  await expect(screen(page, branch)).toContainText('one-2', POLL);
  await expect(screen(page, branch)).not.toContainText('two-4');
  await typeLine(page, NAP);
  await expect.poll(sleeps).toBe(1);
  // The inspector names what it runs, as a terminal writes it.
  const runs = here.locator('.inspector .fact-list dd', { hasText: 'sleep' });
  await expect(runs).toHaveText('sleep', POLL);
  await expect(runs).toHaveCSS('font-family', /Geist Mono/);
  await here.getByRole('tab', { name: 'Thread' }).click();
  // Its Terminal view comes back to the terminal it showed.
  await here.getByRole('tab', { name: 'Terminal' }).click();
  await expect(screen(page, branch)).toContainText('one-2', POLL);
  await strip(page, branch).getByRole('tab', { name: 'Claude Code' }).click();
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  await shellTab(page, branch, 1).click();
  await page.reload();
  await expect(shellTab(page, branch, 1)).toHaveAttribute('aria-selected', 'true', POLL);
  await expect(screen(page, branch)).toContainText('one-2', POLL);
  expect(sleeps()).toBe(1);

  // × asks first while a program runs in it, naming it.
  await here.getByRole('button', { name: 'Close Shell 1' }).click();
  const asked = page.getByRole('alertdialog', { name: 'Close Shell 1?' });
  await expect(asked).toContainText('sleep runs in it: closing the shell ends it.');
  await asked.getByRole('button', { name: 'Cancel' }).click();
  await expect(shellTab(page, branch, 1)).toBeVisible();
  expect(sleeps()).toBe(1);
  await here.getByRole('button', { name: 'Close Shell 1' }).click();
  await asked.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(shellTab(page, branch, 1)).toHaveCount(0);
  await expect.poll(sleeps).toBe(0);
  // Its neighbour shows.
  await expect(shellTab(page, branch, 2)).toHaveAttribute('aria-selected', 'true');
  await expect(screen(page, branch)).toContainText('two-4', POLL);

  // `exit` closes its tab; with no shell left, the agent's terminal shows, and the strip goes.
  await typeLine(page, 'exit');
  await expect(shellTab(page, branch, 2)).toHaveCount(0, POLL);
  await expect(strip(page, branch)).toHaveCount(0);
  await expect(screen(page, branch)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);

  // Numbered from 1 again, and at most 8.
  await more(page, branch, 'New Terminal');
  await expect(shellTab(page, branch, 1)).toHaveAttribute('aria-selected', 'true');
  for (let n = 2; n <= 8; n += 1) {
    await newTerminal(page, branch).click();
    await expect(shellTab(page, branch, n)).toHaveAttribute('aria-selected', 'true');
  }
  await expect(newTerminal(page, branch)).toBeDisabled();
  await expect(newTerminal(page, branch)).toHaveAttribute(
    'data-tip',
    '8 shells are open\nClose one first',
  );
  // Narrower, the strip scrolls: the picked tab and + stay in sight.
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(shellTab(page, branch, 8)).toBeInViewport({ ratio: 1 });
  await expect(newTerminal(page, branch)).toBeInViewport({ ratio: 1 });
  await shellTab(page, branch, 1).click();
  await expect(shellTab(page, branch, 1)).toBeInViewport({ ratio: 1 });
});

test('without terminals, its ⋯ menu has Talk to the Agent, and there is no Terminal view', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const here = panel(page, 'feature/add-a-half-function');
  await expect(here.getByRole('tab')).toHaveText(['Thread', 'Brief']);
  // No shells either (V45).
  await here.getByRole('button', { name: 'More actions' }).click();
  await expect(here.getByRole('menuitem', { name: 'New Terminal' })).toHaveCount(0);
  await expect(here.getByRole('menuitem', { name: 'Talk to the Agent' })).toHaveAttribute(
    'data-tip',
    /SYMBIOTE_TERMINAL=off/,
  );
});

test("an agent's report and your message are drawn as Markdown; HTML in them stays as written (V111, decision 1133)", async ({
  page,
}) => {
  // Your message goes through the box: where no terminal runs (V21).
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const here = panel(page, branch);
  symbiote.report(
    branch,
    '## Done\n\n**What changed**\n- **half** (`src/half.ts`): added.\n  - tested\n\n<b>raw</b> [docs](https://example.com)',
  );
  const report = here.locator('.spine-message.side-agent').last();
  await expect(report.locator('h4')).toHaveText('Done', POLL);
  await expect(report.locator('strong').first()).toHaveText('What changed');
  await expect(report.locator('ul > li > strong')).toHaveText('half');
  await expect(report.locator('code')).toHaveText('src/half.ts');
  await expect(report.locator('ul ul li')).toHaveText('tested');
  await expect(report).toContainText('<b>raw</b>');
  await expect(report.locator('a')).toHaveAttribute('href', 'https://example.com');
  await expect(report).not.toContainText('**');
  // Your messages too (decision 1133). Sent once the list says the turn ended: before that,
  // sending would stop a working agent, and asks first.
  // The toolbar's middle says it (V119); the reply box answers.
  await expect(capsule(page, branch).locator('.capsule-says > b')).toHaveText('Plan ready', POLL);
  await box(page, branch).fill('Draw **this**, and <b>this</b> as typed.');
  await box(page, branch).press('Control+Enter');
  const yours = here.locator('.spine-message.side-person').last();
  await expect(yours.locator('strong')).toHaveText('this', POLL);
  await expect(yours).toContainText('Draw this, and <b>this</b> as typed.');
});

test("the records' folder before V25 left beside today's: Workspaces says so (V25)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // Both hold something (an empty symbiote/workspaces/ is replaced by the move).
  for (const folder of ['workspaces', 'features']) {
    mkdirSync(join(symbiote.repo, 'symbiote', folder), { recursive: true });
    writeFileSync(join(symbiote.repo, 'symbiote', folder, 'notes.txt'), folder);
  }
  await page.goto(symbiote.url);
  await expect(page.getByText('No open workspaces.')).toBeVisible();
  await expect(page.locator('.sidenav-note').first()).toHaveText(
    'symbiote/features/, where workspaces were kept before, is still here: Symbiote reads symbiote/workspaces/.',
  );
});

// The structured brief (V24c): a kind of work, its title and parts, which the server makes the
// agent's brief of; Done when with the check command guessed at the start commit; a draft.
const kind = (page: Page, name: string) => startPage(page).getByRole('radio', { name });
const part = (page: Page, name: string) => startPage(page).getByRole('textbox', { name });
const doneWhen = (page: Page) => part(page, 'Done when');
const startButton = (page: Page) =>
  startPage(page).getByRole('button', { name: /^Start Workspace/ });

test('each kind starts a workspace: its brief, its line, its branch, its tag (V24c)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  const kinds = [
    ['Fix', 'What happens', 'fix/', 'Reproduce it first, with a failing test'],
    ['Refactor', 'What to restructure', 'refactor/', 'Change structure, not behaviour'],
    ['Chore', 'What to change', 'chore/', 'Keep to what is asked'],
    ['Spike', 'Question', 'spike/', 'The answer is what is asked for, not a change to merge'],
  ] as const;
  let last = 'Feature';
  for (const [name, heading, prefix, line] of kinds) {
    await page.getByRole('link', { name: 'New Workspace' }).click();
    // The kind picked last is picked again.
    await expect(kind(page, last)).toHaveAttribute('aria-checked', 'true');
    await kind(page, name).click();
    await title(page).fill(`${name} the totals`);
    await part(page, heading).fill(`Why ${name}.`);
    const slug = `${prefix}${name.toLowerCase()}-the-totals`;
    await expect(branch(page)).toHaveValue(slug);
    await startButton(page).click();
    await expect(page.getByRole('status')).toContainText(`Started ${slug}`);
    const prompt = symbiote.calls().at(-1)?.args.at(-1) ?? '';
    expect(prompt).toContain(`# ${name}: ${name} the totals\n\n## ${heading}\nWhy ${name}.\n`);
    expect(prompt).toContain(line);
    expect(prompt).toContain(`You are starting a new ${name.toLowerCase()} in this repository`);
    last = name;
  }
  // No check command here (no package.json): Done when says it in words.
  expect(symbiote.calls()[0]?.args.at(-1)).toContain(
    "## Done when\nA test that fails today passes, and the project's checks pass.\n",
  );

  // The list names each by its title, its kind in its tip (V93; a chip since V53).
  await page.goto(`${symbiote.url}`);
  const fix = workspaceRow(page, 'fix/fix-the-totals');
  await expect(fix.locator('.workspace-about')).toHaveText('Fix the totals');
  await expect(fix).toHaveAttribute('data-tip', /fix, fix\/fix-the-totals/);
});

test('Done when names the check guessed at the start commit; switching kinds keeps every text (V24c)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  writeFileSync(
    join(symbiote.repo, 'package.json'),
    JSON.stringify({ scripts: { check: 'eslint . && vitest run' } }),
  );
  git('add', 'package.json');
  git('commit', '-q', '-m', 'Add a check');
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  // A Feature has no Done when of its own; the merge's check is under it (V93, V119).
  await expect(doneWhen(page)).toHaveValue('');
  await expect(startPage(page)).toContainText(
    'The merge also runs npm install and npm run check, from package.json.',
  );

  await kind(page, 'Fix').click();
  await expect(doneWhen(page)).toHaveValue(
    'A test that fails today passes, and `npm run check` passes.',
  );
  await expect(startButton(page)).toBeDisabled();
  await title(page).fill('Dates sort as text');
  await expect(startButton(page)).toBeDisabled();
  await part(page, 'What happens').fill('They sort 1, 10, 2.');
  await expect(startButton(page)).toBeEnabled();

  // More: closed until asked for, or until a field in it has text.
  const more = startPage(page).getByRole('button', { name: /^How to reproduce/ });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await part(page, 'Where to look').fill('src/table.ts');

  // Another kind: the same text under its own label; an untouched Done when becomes its own.
  await kind(page, 'Chore').click();
  await expect(part(page, 'What to change')).toHaveValue('They sort 1, 10, 2.');
  await expect(doneWhen(page)).toHaveValue('Nothing else changes, and `npm run check` passes.');
  await expect(part(page, 'Where to look')).toHaveValue('src/table.ts');
  await expect(branch(page)).toHaveValue('chore/dates-sort-as-text');
  // Edited, Done when stays.
  await doneWhen(page).fill('The table test passes.');
  await kind(page, 'Fix').click();
  await expect(doneWhen(page)).toHaveValue('The table test passes.');
  await expect(part(page, 'What happens')).toHaveValue('They sort 1, 10, 2.');

  await startButton(page).click();
  await expect(page.getByRole('status')).toContainText('Started fix/dates-sort-as-text');
  expect(symbiote.calls().at(-1)?.args.at(-1)).toContain(
    [
      '# Fix: Dates sort as text',
      '',
      '## What happens',
      'They sort 1, 10, 2.',
      '',
      '## Where to look',
      'src/table.ts',
      '',
      '## Done when',
      'The table test passes.',
    ].join('\n'),
  );

  // The checks set in Settings are what a merge runs, whatever package.json has (V119).
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote/config.json'),
    JSON.stringify({ merge: { checks: ['npm ci', 'npm run lint', 'npm test'] } }),
  );
  await page.goto(`${symbiote.url}start`);
  await expect(startPage(page)).toContainText(
    'The merge also runs npm ci, npm run lint and npm test, from symbiote/config.json.',
  );
});

test('the draft outlives Escape and a reload; after a start only the kind is kept (V24c)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const draft = async () =>
    (await (await page.request.get(`${symbiote.url}api/workspaces/draft`)).json()) as {
      title?: string;
    };
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await kind(page, 'Fix').click();
  await title(page).fill('Dates sort as text');
  await part(page, 'What happens').fill('They sort 1, 10, 2.');
  await expect.poll(async () => (await draft()).title).toBe('Dates sort as text');
  await page.reload();
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(kind(page, 'Fix')).toHaveAttribute('aria-checked', 'true');
  await expect(title(page)).toHaveValue('Dates sort as text');
  await expect(part(page, 'What happens')).toHaveValue('They sort 1, 10, 2.');
  await title(page).press('Control+Enter');
  await expect(page.getByRole('status')).toContainText('Started fix/dates-sort-as-text');
  await expect.poll(draft).toEqual({ kind: 'fix' });
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(kind(page, 'Fix')).toHaveAttribute('aria-checked', 'true');
  await expect(title(page)).toHaveValue('');
  await expect(part(page, 'What happens')).toHaveValue('');
});

test('the keyboard: digits and arrows pick a kind; Tab goes kind, title, part and its preview, Done when, the folded parts, files, start from, branch, model, effort, permissions, plan first (V24c, V30, V33, V40, V47, V93, V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await page.keyboard.press('n');
  await expect(title(page)).toBeFocused();
  // The kinds are right before the title.
  await page.keyboard.press('Shift+Tab');
  await expect(kind(page, 'Feature')).toBeFocused();
  await page.keyboard.press('2');
  await expect(kind(page, 'Fix')).toBeFocused();
  await expect(kind(page, 'Fix')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(kind(page, 'Refactor')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('5');
  await expect(kind(page, 'Spike')).toHaveAttribute('aria-checked', 'true');
  for (const next of [
    title(page),
    part(page, 'Question'),
    startPage(page).getByRole('button', { name: 'Preview' }),
    doneWhen(page),
    startPage(page).getByRole('button', { name: /where to look/i }),
    startPage(page).getByRole('button', { name: 'Attach Files…' }),
    startPage(page).getByRole('button', { name: /^Start from/ }),
    branch(page),
    startPage(page).getByLabel('Model', { exact: true }),
    startPage(page).getByLabel('Effort', { exact: true }),
    startPage(page).getByLabel('Permissions'),
    startPage(page).getByLabel('Plan first'),
  ]) {
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
  }
});

test('a workspace started before V24 is named by its brief, with no kind', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  // What a page from before V24 posts: one brief.
  const status = await page.evaluate(async () => {
    const response = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({
        brief: 'Export the totals\n\nAs CSV.',
        branch: 'feature/old',
        planFirst: false,
      }),
    });
    return response.status;
  });
  expect(status).toBe(200);
  expect(symbiote.calls()[0]?.args.at(-1)).toContain(
    "The person's brief:\n\nExport the totals\n\nAs CSV.",
  );
  await page.goto(`${symbiote.url}`);
  const row = workspaceRow(page, 'feature/old');
  await expect(row.locator('.workspace-about')).toHaveText('Export the totals');
  await expect(row.locator('.kind-tag')).toHaveCount(0);

  // Its Brief tab: the text as paragraphs, no heading of Symbiote's.
  await row.locator('.workspace-about').click();
  await panel(page, 'feature/old').getByRole('tab', { name: 'Brief' }).click();
  const brief = panel(page, 'feature/old').locator('.workspace-brief');
  await expect(brief.locator('.markdown p')).toHaveText(['Export the totals', 'As CSV.']);
  await expect(brief.getByRole('heading')).toHaveCount(0);
});

test('the Brief tab draws the brief as Markdown: its headings, lists and code', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await title(page).fill('Add clamp');
  await goal(page).fill(
    'Clamp a value:\n\n- below `min` to `min`\n- above `max` to `max`\n\n<b>no</b>',
  );
  await doneWhen(page).fill('`npm test` passes');
  await goal(page).press('Control+Enter');
  await expect(startPage(page)).toBeHidden();

  const here = panel(page, 'feature/add-clamp');
  await here.getByRole('tab', { name: 'Brief' }).click();
  const brief = here.locator('.workspace-brief');
  // The brief's `#` and `##` lines are headings, below the page's own.
  await expect(brief.getByRole('heading')).toHaveText(['Feature: Add clamp', 'Goal', 'Done when']);
  await expect(brief.getByRole('listitem')).toHaveText(['below min to min', 'above max to max']);
  await expect(brief.locator('code')).toHaveText(['min', 'min', 'max', 'max', 'npm test']);
  await expect(brief).not.toContainText('## Goal');
  // HTML in a brief is text, as in an agent's report.
  await expect(brief).toContainText('<b>no</b>');
  await expect(brief.locator('b')).toHaveCount(0);
});

test("the kinds explained: each tab's tip says what it is for, on hover or focus (V24c, V93)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  // The proof's line tabs: what each kind is for is its tab's tip (a "?" after them until V93).
  await expect(kind(page, 'Fix')).toHaveAttribute('data-tip', /^Fix\nSomething that goes wrong/);
  await expect(kind(page, 'Spike')).toHaveAttribute('data-tip', /^Spike\nA question to answer/);
  await kind(page, 'Fix').hover();
  await expect(page.getByRole('tooltip')).toContainText('Something that goes wrong');
});

test('Merge on an approved workspace: Symbiote merges it in its own worktree, Land moves main (V26a)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await prompted(page, branch);
  const tip = symbiote.commit(
    branch,
    'src/half.ts',
    'export const half = (a: number) => a / 2;\n',
    'Add half',
  );
  symbiote.report(branch, 'Done: half() in src/half.ts.');
  await expect(workspaceRow(page, branch)).toContainText('Ready for review', POLL);
  // Not approved: no Merge, Review the filled button.
  const here = panel(page, branch);
  const review = here.getByRole('button', { name: 'Review', exact: true });
  await expect(review).not.toHaveClass(/\bsecondary\b/);
  await expect(here.getByRole('button', { name: /^Merge into/ })).toHaveCount(0);

  await approveBranch(page, symbiote.url, branch);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}`);

  // Merge is next, and says where: main, where the workspace started from.
  const button = here.getByRole('button', { name: 'Merge into main', exact: true });
  await expect(button).not.toHaveClass(/\bsecondary\b/);
  await expect(review).toHaveClass(/\bsecondary\b/);
  const main = git('rev-parse', 'main');
  await button.click();

  // The sidenav's Merging group, above the workspaces: no check here, so it waits for Land.
  const merging = page.getByRole('region', { name: 'Merging' });
  await expect(page.locator('.sidenav .workspace-group').first()).toHaveAttribute(
    'aria-label',
    'Merging',
  );
  const card = merging.locator(`[data-merge="${branch}"]`);
  await expect(card).toContainText('Merged, not checked', POLL);
  // In the queue: the workspace's toolbar offers no merge; its middle says how it goes.
  await expect(button).toHaveCount(0);
  await expect(capsule(page, branch).locator('.capsule-says > b')).toHaveText('Ready to land');
  expect(git('rev-parse', 'main')).toBe(main);
  // The agent's worktree and the main checkout were not used to merge.
  expect(git('status', '--porcelain', '--untracked-files=no')).toBe('');
  expect(git('-C', symbiote.folder(branch), 'rev-parse', 'HEAD')).toBe(tip);

  // Its card opens it in the main area. Its reads are slow here: Land, clicked while the one the
  // merge opened with is under way, still shows what it did (V29b).
  await page.route('**/api/merges', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.continue();
  });
  await card.getByRole('link').click();
  const entry = page.getByRole('region', { name: `Merge of ${branch}` });
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(mergeWord(entry)).toHaveText('Landed', POLL);
  expect(git('log', '-1', '--format=%P%n%s', 'main')).toBe(
    `${main} ${tip}\nMerge ${branch}: Add a half function`,
  );
  expect(existsSync(join(symbiote.repo, 'src', 'half.ts'))).toBe(true);
  // Landed (V55): Remove is its button, on the toolbar.
  await expect(entry.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
  // Merged: the workspace offers Clean Up in its head (V55), destructive since V88 (decision
  // 819), and no Merge.
  await expect(workspaceRow(page, branch)).toContainText('Merged', POLL);
  await workspaceRow(page, branch)
    .getByRole('button', { name: 'Add a half function', exact: true })
    .click();
  await expect(here.getByRole('button', { name: 'Clean Up', exact: true })).toHaveClass(
    /\bdanger\b/,
  );
  await expect(here.getByRole('button', { name: /^Merge into/ })).toHaveCount(0);
  // The landed merge's card has the icon (V55): it removes the merge from the queue, and the
  // workspace shown stays.
  await card.hover();
  const icon = card.getByRole('button', { name: `Remove the merge of ${branch}` });
  await expect(icon).toHaveAttribute('data-tip', /Remove it from the queue/);
  // Held (V57): its card disabled and saying so, its link no longer one, until it goes.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/merges/remove', async (route) => {
    await held;
    await route.continue();
  });
  await icon.click();
  await expect(card).toHaveAttribute('aria-busy', 'true');
  await expect(card).toHaveAttribute('aria-disabled', 'true');
  await expect(card.locator('.ws-row-state')).toHaveText('Leaving the queue');
  await expect(card.locator('.workspace-about')).not.toHaveAttribute('href');
  await expect(icon).toHaveCount(0);
  release();
  await expect(merging).toHaveCount(0, POLL);
  await expect(here).toBeVisible();
  await expect(said(page)).toContainText(`Removed the merge of ${branch} from the queue.`);
  expect(git('log', '-1', '--format=%s', 'main')).toBe(`Merge ${branch}: Add a half function`);
});

/** Its merge's state in words, in the middle of its page's toolbar; opened, in full. */
const mergeWord = (entry: Locator) => entry.locator('.merge-capsule .capsule-says > b');
const mergeSays = async (entry: Locator) => {
  await entry.locator('.capsule-says').click();
  const words = await entry.locator('.capsule-pop').innerText();
  await entry.locator('.capsule-says').click();
  await expect(entry.locator('.capsule-pop')).toHaveCount(0);
  return words;
};
/** What a workspace's Merge button merges into, and how: under its arrow (V119). */
const howItMerges = async (page: Page, branch: string) => {
  await panel(page, branch).getByRole('button', { name: 'How it merges' }).click();
  return panel(page, branch).getByRole('dialog', { name: 'How it merges' });
};

test('Merge merges into the branch picked under its arrow, not main', async ({ page }) => {
  const { branch, tip } = await approvedWorkspace(page);
  const main = git('rev-parse', 'main');
  git('branch', 'release', main);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}`);

  // The button names the branch: main, until another is picked under its arrow.
  const here = panel(page, branch);
  await expect(here.getByRole('button', { name: 'Merge into main', exact: true })).toBeVisible();
  const target = (await howItMerges(page, branch)).getByLabel('Branch to merge into');
  await expect(target).toHaveValue('main');
  await target.selectOption('release');
  await here.getByRole('button', { name: 'Merge into release', exact: true }).click();

  const entry = page.getByRole('region', { name: 'Merging' }).locator(`[data-merge="${branch}"]`);
  await expect(entry).toContainText('Merged, not checked', POLL);
  await entry.getByRole('link').click();
  const merge = page.getByRole('region', { name: `Merge of ${branch}` });
  await merge.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(mergeWord(merge)).toHaveText('Landed', POLL);
  expect(await mergeSays(merge)).toContain('release is at');
  expect(git('log', '-1', '--format=%P', 'release')).toBe(`${main} ${tip}`);
  expect(git('rev-parse', 'main')).toBe(main);
});

/** A workspace with one commit, reviewed and approved. */
async function approvedWorkspace(page: Page) {
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}`);
  await startFrom(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await prompted(page, branch);
  const tip = symbiote.commit(
    branch,
    'src/half.ts',
    'export const half = (a: number) => a / 2;\n',
    'Add half',
  );
  symbiote.report(branch, 'Done: half() in src/half.ts.');
  await expect(workspaceRow(page, branch)).toContainText('Ready for review', POLL);
  await approveBranch(page, symbiote.url, branch);
  return { branch, tip };
}

test('Merge by fast-forward: main moves to the approved commit, no merge commit; a target that cannot take it says why (V67)', async ({
  page,
}) => {
  const { branch, tip } = await approvedWorkspace(page);
  const main = git('rev-parse', 'main');
  // release has a commit the workspace does not: it cannot fast-forward.
  git('branch', 'release', git('commit-tree', '-p', main, '-m', 'Release', `${main}^{tree}`));
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}`);

  const here = panel(page, branch);
  const choices = await howItMerges(page, branch);
  await expect(choices.getByLabel('How it lands')).toHaveValue('merge');
  await choices.getByLabel('How it lands').selectOption('fast-forward');
  await choices.getByLabel('Branch to merge into').selectOption('release');
  await expect(here.getByRole('button', { name: 'Merge into release' })).toBeDisabled();
  await expect(choices).toContainText(
    `release has commits ${branch} does not: it cannot fast-forward. Make a merge commit, or bring release into the branch and review it again.`,
  );
  await choices.getByLabel('Branch to merge into').selectOption('main');
  await expect(choices).not.toContainText('cannot fast-forward');
  await here.getByRole('button', { name: 'Merge into main', exact: true }).click();

  // No check here: it waits for Land, nothing merged.
  const card = page.getByRole('region', { name: 'Merging' }).locator(`[data-merge="${branch}"]`);
  await expect(card).toContainText('Not checked', POLL);
  await card.getByRole('link').click();
  const entry = page.getByRole('region', { name: `Merge of ${branch}` });
  await expect(entry.locator('.page-head')).toContainText('into main, by fast-forward');
  expect(git('rev-parse', 'main')).toBe(main);
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(mergeWord(entry)).toHaveText('Landed', POLL);
  expect(await mergeSays(entry)).toContain(`main fast-forwarded to ${short(tip)}`);
  expect(git('rev-parse', 'main')).toBe(tip);
  expect(git('rev-list', '--count', `${main}..main`)).toBe('1');
  expect(existsSync(join(symbiote.repo, 'src', 'half.ts'))).toBe(true);
  // Merged: the workspace offers Clean Up, as after a merge commit.
  await expect(workspaceRow(page, branch)).toContainText('Merged', POLL);
});

test('a fast-forward main can no longer take waits for you; Merge Commit Instead lands it with one (V67)', async ({
  page,
}) => {
  const { branch, tip } = await approvedWorkspace(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}`);
  const here = panel(page, branch);
  await (await howItMerges(page, branch)).getByLabel('How it lands').selectOption('fast-forward');
  await here.getByRole('button', { name: 'Merge into main', exact: true }).click();
  const card = page.getByRole('region', { name: 'Merging' }).locator(`[data-merge="${branch}"]`);
  await expect(card).toContainText('Not checked', POLL);

  // main moves while it waits to land: at Land it is fast-forwarded again, and cannot be.
  git('commit', '--allow-empty', '-qm', 'Main: moved');
  const moved = git('rev-parse', 'main');
  await card.getByRole('link').click();
  const entry = page.getByRole('region', { name: `Merge of ${branch}` });
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(mergeWord(entry)).toHaveText('Cannot fast-forward', POLL);
  await expect(entry.locator('.merge-capsule .sign-wait')).toBeVisible();
  expect(await mergeSays(entry)).toContain(`main has 1 commit ${branch} does not.`);
  expect(git('rev-parse', 'main')).toBe(moved);

  const instead = entry.getByRole('button', { name: 'Merge Commit Instead', exact: true });
  await expect(instead).not.toHaveClass(/\bsecondary\b/);
  await instead.click();
  await expect(mergeWord(entry)).toHaveText('Ready to land', POLL);
  expect(await mergeSays(entry)).toContain('Merged, not checked');
  await expect(entry.locator('.page-head')).not.toContainText('by fast-forward');
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(mergeWord(entry)).toHaveText('Landed', POLL);
  expect(git('log', '-1', '--format=%P', 'main')).toBe(`${moved} ${tip}`);
});

test("a page's own read after Land never puts back what the stream already moved on from (fix/e2e-flakes)", async ({
  page,
}) => {
  const { branch } = await approvedWorkspace(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(branch)}`);
  const here = panel(page, branch);
  await (await howItMerges(page, branch)).getByLabel('How it lands').selectOption('fast-forward');
  await here.getByRole('button', { name: 'Merge into main', exact: true }).click();
  const card = page.getByRole('region', { name: 'Merging' }).locator(`[data-merge="${branch}"]`);
  await expect(card).toContainText('Not checked', POLL);
  git('commit', '--allow-empty', '-qm', 'Main: moved');
  await card.getByRole('link').click();
  const entry = page.getByRole('region', { name: `Merge of ${branch}` });
  const state = mergeWord(entry);
  const cannot = 'Cannot fast-forward';

  // The page's own read after Land: answered while the merge is queued again, it arrives after
  // the stream said it cannot fast-forward (under load, its read of the workspaces was slow).
  let read: { states: string[]; given: Promise<void> } | undefined;
  await page.route('**/api/merges', async (route) => {
    if (read || route.request().method() !== 'GET') return route.continue();
    let give = () => {};
    read = { states: [], given: new Promise((resolve) => (give = resolve)) };
    const response = await route.fetch();
    const body = (await response.json()) as { merges: { branch: string; state: string }[] };
    read.states = body.merges.filter((m) => m.branch === branch).map((m) => m.state);
    await expect(state).toHaveText(cannot, POLL);
    await route.fulfill({ response, json: body });
    give();
  });
  await entry.getByRole('button', { name: 'Land', exact: true }).click();
  await expect.poll(() => read !== undefined, POLL).toBe(true);
  await read?.given;
  expect(read?.states).toEqual(['queued']);
  // What the page did with it is done; the state the stream sent stays.
  await page.waitForTimeout(500);
  await expect(state).toHaveText(cannot, { timeout: 1_000 });
  await expect(entry.locator('.merge-capsule .sign-wait')).toBeVisible();
});
