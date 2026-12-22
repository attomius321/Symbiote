import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// V89 (decisions 823–834), in a Mac's window since V119: a workspace's terminal view: its steps in the
// inspector, a tab for each terminal once there are two, what waits in the toolbar's middle, Focus,
// Split, and a plan that waits with Approve Plan. No toggle attaches the agent again.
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
const BRANCH = 'feature/cart';

const start = (page: Page, branch: string, title: string, planFirst = false) =>
  page.evaluate(
    async ({ branch, title, planFirst }) => {
      const response = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify({
          kind: 'feature',
          title,
          parts: { goal: `${title}.` },
          branch,
          planFirst,
        }),
      });
      if (!response.ok) throw new Error(await response.text());
    },
    { branch, title, planFirst },
  );

const panel = (page: Page, branch = BRANCH) =>
  page.getByRole('region', { name: `Workspace ${branch}` });
const views = (page: Page) => panel(page).getByRole('tablist', { name: 'Views' });
const terminals = (page: Page) => panel(page).getByRole('tablist', { name: 'Terminals' });
/** What waits or goes on, in the toolbar's middle; `says` opens it. */
const capsule = (page: Page) => panel(page).locator('.agent-capsule');
const says = async (page: Page) => {
  await capsule(page).locator('.capsule-says').click();
  return capsule(page).getByRole('dialog');
};
/** Its steps in the inspector: how far each is, and what it waits on. */
const steps = (page: Page) =>
  panel(page).getByRole('list', { name: 'Its steps' }).getByRole('listitem');
/** Something its ⋯ menu does or holds checked. */
const more = async (page: Page, name: string) => {
  await panel(page).getByRole('button', { name: 'More actions' }).click();
  return panel(page).getByRole(/^(Focus|Split)$/.test(name) ? 'menuitemcheckbox' : 'menuitem', {
    name,
    exact: true,
  });
};
const screen = (page: Page) => panel(page).locator('.agent-terminal .xterm-rows').first();

/** Opens a workspace started through the API, its agent's terminal drawn. */
async function opened(page: Page, planFirst = false) {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await start(page, BRANCH, 'Save a cart', planFirst);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(BRANCH)}`);
  await expect(screen(page)).toContainText('Fake Claude Code', POLL);
}

test('the inspector says the steps; a second terminal gives each a tab, named by what runs in it', async ({
  page,
}) => {
  await opened(page);
  // Normal mode, no plan first: Build, Review, Merge; building now, the agent's turn.
  await expect(steps(page)).toHaveCount(3);
  await expect(steps(page).nth(0)).toHaveAccessibleName('Build, now');
  await expect(steps(page).nth(1)).toHaveAccessibleName('Review, to come');
  await expect(steps(page).nth(2)).toHaveAccessibleName('Merge into main, to come');
  // One terminal: the views, and no tab for it.
  await expect(views(page).getByRole('tab')).toHaveText(['Terminal', 'Thread', 'Brief']);
  await expect(terminals(page)).toHaveCount(0);

  // A shell: a tab for each, the program named in the shell's while it runs.
  await (await more(page, 'New Terminal')).click();
  const agent = terminals(page).getByRole('tab', { name: 'Claude Code' });
  const shell = terminals(page).getByRole('tab', { name: /^Shell 1/ });
  await expect(shell).toHaveAttribute('aria-selected', 'true');
  await expect(agent).toHaveAttribute('aria-selected', 'false');
  await expect(screen(page)).toContainText('$', POLL);
  await page.keyboard.type('sleep 300');
  await page.keyboard.press('Enter');
  await expect(shell).toHaveText('sleep', POLL);

  // The agent waits: the toolbar's middle says so, whichever terminal is shown.
  symbiote.session(BRANCH, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(capsule(page).locator('.sign-wait')).toBeVisible(POLL);
  await expect(steps(page).nth(0)).toContainText('Asks you');
});

test("the toolbar's middle: what waits in the agent's words, the keys that answer it, never a button", async ({
  page,
}) => {
  await opened(page);
  // Working: what it does; opened, Symbiote's own keys.
  await expect(capsule(page).locator('.capsule-says > b')).toHaveText('Thinking', POLL);
  await expect(await says(page)).toContainText('opens a path');
  await expect(capsule(page).getByRole('dialog')).toContainText(
    '← in an empty prompt lists all your agents.',
  );
  await page.keyboard.press('Escape');
  await expect(capsule(page).getByRole('dialog')).toHaveCount(0);

  symbiote.hook(BRANCH, {
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'npm install pg' },
  });
  symbiote.hook(BRANCH, {
    hook_event_name: 'Notification',
    notification_type: 'permission_prompt',
    message: 'Claude needs your permission to use Bash',
  });
  symbiote.session(BRANCH, { state: 'blocked', waitingFor: 'permission prompt' });
  await expect(capsule(page).locator('.capsule-says > b')).toHaveText('Asks permission', POLL);
  await expect(capsule(page).locator('.capsule-detail')).toHaveText('npm install pg');
  const asked = await says(page);
  await expect(asked).toContainText('Claude Code asks permission');
  await expect(asked.locator('code, pre').first()).toHaveText('npm install pg');
  await expect(asked.locator('kbd')).toHaveText(['Enter', 'Esc']);
  await expect(asked).toContainText('allows it');
  await expect(asked).toContainText('says no and ends its turn');
  // Nothing in it answers for the person.
  await expect(asked.getByRole('button', { name: /yes|allow|no\b|approve/i })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // On the thread, it says it too, with the way to the terminal.
  await views(page).getByRole('tab', { name: 'Thread' }).click();
  await (await says(page)).getByRole('button', { name: 'Answer in Its Terminal' }).click();
  await expect(views(page).getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel(page).locator('.xterm-helper-textarea')).toBeFocused(POLL);
});

test('Focus: no sidebar and no inspector, kept across a reload, the agent not attached again', async ({
  page,
}) => {
  await opened(page);
  const attached = symbiote.attaches().length;
  const inspector = page.locator('.inspector');
  const sidebar = page.getByRole('complementary', { name: 'Pages and workspaces' });
  await expect(inspector).toBeVisible();
  await (await more(page, 'Focus')).click();
  await expect(sidebar).toBeHidden();
  await expect(inspector).toHaveCount(0);
  // Typing still reaches the agent.
  await panel(page).locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('hello');
  // Sent, the fake says the whole line: Focus's resize may redraw its prompt between two keys.
  await page.keyboard.press('Enter');
  await expect(screen(page)).toContainText('got: hello', POLL);
  expect(symbiote.attaches()).toHaveLength(attached);

  // Remembered in the browser, as the hidden sidebar is.
  await page.reload();
  await expect(screen(page)).toContainText('Fake Claude Code', POLL);
  await expect(sidebar).toBeHidden();
  await expect(inspector).toHaveCount(0);
  const focus = await more(page, 'Focus');
  await expect(focus).toHaveAttribute('aria-checked', 'true');
  await focus.click();
  // Off: the inspector and the sidebar back, as the person had them.
  await expect(inspector).toBeVisible();
  await expect(sidebar).toBeVisible();
});

test('Split: the agent and a shell side by side, in the address, the agent not attached again', async ({
  page,
}) => {
  await opened(page);
  const attached = symbiote.attaches().length;
  const split = panel(page).getByRole('button', { name: 'Split' });
  await split.click();
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  const halves = panel(page).locator('.term-half');
  await expect(halves).toHaveCount(2);
  await expect(page).toHaveURL(/[?&]split=1(&|$)/);
  // A new shell for its right half; both tabs marked.
  await expect(halves.nth(1).locator('.xterm-rows')).toContainText('$', POLL);
  for (const name of ['Claude Code', /^Shell 1/]) {
    await expect(terminals(page).getByRole('tab', { name })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  }
  // Each half takes its own keys.
  await halves.nth(1).locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('echo right-$((1+1))');
  await page.keyboard.press('Enter');
  await expect(halves.nth(1).locator('.xterm-rows')).toContainText('right-2', POLL);
  await halves.nth(0).locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('left');
  // Sent, the fake says the whole line: the split's resize redraws its prompt, and it came between
  // two keys on CI (`> l[49x37]> eft`, fix-ci-green).
  await page.keyboard.press('Enter');
  await expect(halves.nth(0).locator('.xterm-rows')).toContainText('got: left', POLL);
  expect(symbiote.attaches()).toHaveLength(attached);

  // Kept through a reload; off again, the agent alone, not attached again.
  await page.reload();
  await expect(halves).toHaveCount(2, POLL);
  await expect(halves.nth(1).locator('.xterm-rows')).toContainText('right-2', POLL);
  // A reload attaches the agent's terminal once, as any page load does: counted once its terminal is
  // drawn (the fake writes it after recording the attach), not when the shell's is. Under load the
  // shell drew first and the reload's attach was counted as Split's (5 of 24 runs).
  await expect(halves.nth(0).locator('.xterm-rows')).toContainText('Fake Claude Code', POLL);
  expect(symbiote.attaches()).toHaveLength(attached + 1);
  const reattached = symbiote.attaches().length;
  await split.click();
  await expect(halves).toHaveCount(1);
  await expect(page).not.toHaveURL(/split=/);
  expect(symbiote.attaches()).toHaveLength(reattached);
});

test('a plan that waits: typeset, and Approve Plan types the OK into its terminal and sends it', async ({
  page,
}) => {
  await opened(page, true);
  await expect(steps(page).nth(0)).toHaveAccessibleName('Plan, now');
  symbiote.report(
    BRANCH,
    '# Save a cart\n\n## Today\nA cart lives in memory.\n\n## What I would change\n1. `src/cart.ts`',
  );
  await expect(steps(page).nth(1)).toHaveAccessibleName('Your OK, waits for you', POLL);
  await expect(steps(page).nth(0)).toHaveAccessibleName('Plan, done');
  await expect(capsule(page).locator('.capsule-says > b')).toHaveText('Plan ready');
  await expect(await says(page)).toContainText('The plan waits for your OK');
  await page.keyboard.press('Escape');

  await views(page).getByRole('tab', { name: 'Thread' }).click();
  const plan = panel(page).locator('.spine-plan');
  await expect(plan).toBeVisible();
  await expect(plan.getByRole('heading', { name: 'Save a cart' })).toBeVisible();
  const reply = panel(page).locator('form.reply');
  await expect(reply.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
  await reply.getByRole('button', { name: 'Approve Plan' }).click();
  // Typed into its terminal and sent (decision 834): the agent's prompt, the terminal shown.
  await expect(views(page).getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(screen(page)).toContainText(
    'got: Your plan is approved. Build it as planned, and commit in small steps.',
    POLL,
  );
  // Its turn starts: Approve Plan is no longer offered.
  symbiote.session(BRANCH, { state: 'working' });
  await expect(steps(page).nth(2)).toHaveAccessibleName('Build, now', POLL);
  await views(page).getByRole('tab', { name: 'Thread' }).click();
  await expect(panel(page).getByRole('button', { name: 'Approve Plan' })).toHaveCount(0);
});

test('Send on a plan that waits types the reply into its terminal and sends it', async ({
  page,
}) => {
  await opened(page, true);
  symbiote.report(BRANCH, '# Save a cart\n\nOne saved cart an account.');
  await views(page).getByRole('tab', { name: 'Thread' }).click();
  const reply = panel(page).locator('form.reply');
  await expect(reply.getByRole('button', { name: 'Approve Plan' })).toBeVisible(POLL);
  await reply.getByRole('textbox', { name: 'Reply to the agent' }).fill('Keep two carts');
  await reply.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(screen(page)).toContainText('got: Keep two carts', POLL);
});

// fix/flaky-e2e-specs: the agent's terminal took the focus once it had opened, however late. A
// click elsewhere meanwhile lost to it, and the next key went to the agent, not the page
// (shell.spec's keys under load: `g` typed into the terminal, the page left on the workspace).
test("a click elsewhere while the agent's terminal opens keeps the focus: the page's keys work", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await start(page, BRANCH, 'Save a cart');
  // Its terminal opens late, as under load.
  let open = () => {};
  const held = new Promise<void>((resolve) => (open = resolve));
  await page.route('**/api/workspaces/terminal', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(BRANCH)}`);
  await expect(panel(page)).toBeVisible();
  await page.locator('body').click({ position: { x: 600, y: 1 } });
  open();
  await expect(screen(page)).toContainText('Fake Claude Code', POLL);
  await expect(panel(page).locator('.xterm-helper-textarea')).not.toBeFocused();
  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
});
