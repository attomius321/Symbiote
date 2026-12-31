import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { keepPageKey } from './page-key.js';
import { graphPage, serveFixture, serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// New Workspace, a page (V30a), a form as a Mac's (V119): /start in the main area, right of the
// sidebar; the brief and how it runs side by side; back to where it was opened from; a start takes its
// place in the history.
let running: { stop(): void }[] = [];
const errors: string[] = [];
const serve = async (
  options: Parameters<typeof serveWorkspaces>[0] = {},
): Promise<RunningWorkspaces> => {
  const served = await serveWorkspaces(options);
  running.push(served);
  return served;
};

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  // A save the page sends as it goes (the Start page's draft) has the key, as Symbiote's pages do.
  await keepPageKey(page);
});

test.afterEach(() => {
  for (const served of running) served.stop();
  running = [];
  expect(errors).toEqual([]);
});

const sidenav = (page: Page) => page.getByRole('complementary', { name: 'Pages and workspaces' });
const startLink = (page: Page) => sidenav(page).getByRole('link', { name: 'New Workspace' });
const start = (page: Page) => page.getByRole('region', { name: 'New Workspace' });
const title = (page: Page) => start(page).getByRole('textbox', { name: 'Title' });
const goal = (page: Page) => start(page).getByRole('textbox', { name: 'Goal' });
// How it runs (V119): a group of rows for where it starts, one for its agent, each choice a pop-up.
const group = (page: Page, name: string) => start(page).getByRole('region', { name, exact: true });
const agentPicker = (page: Page) =>
  start(page).getByRole('combobox', { name: 'Agent', exact: true });
const effort = (page: Page) => start(page).getByLabel('Effort', { exact: true });
// Start from (V68): a pop-up button that opens a search over the branches.
const from = (page: Page) => start(page).getByRole('button', { name: /^Start from/ });
const branchSearch = (page: Page) => start(page).getByRole('combobox', { name: 'Search branches' });
const branchList = (page: Page) => start(page).getByRole('listbox', { name: 'Branches' });
const pickFrom = async (page: Page, name: string) => {
  await from(page).click();
  await branchList(page).getByRole('option', { name, exact: true }).click();
  await expect(branchList(page)).toHaveCount(0);
};
const short = (sha: string | undefined) => (sha ?? '').slice(0, 7);

test('New Workspace is a page right of the sidebar, at /start', async ({ page }) => {
  const symbiote = await serve();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await startLink(page).click();
  await expect(page).toHaveURL(`${symbiote.url}start`);
  await expect(start(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(title(page)).toBeFocused();
  await expect(startLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle(/^New Workspace · /);
  await expect(start(page)).toContainText(
    `Will be created from main at ${short(symbiote.shas.at(-1))}`,
  );
  // The whole main area: from the sidenav's edge to the window's.
  const nav = await sidenav(page).boundingBox();
  const box = await start(page).boundingBox();
  expect(Math.abs((box?.x ?? 0) - ((nav?.x ?? 0) + (nav?.width ?? 0)))).toBeLessThanOrEqual(1);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBe(1440);

  // Its address loads it.
  await page.reload();
  await expect(title(page)).toBeVisible();
  // The sidenav stays usable: History opens in place.
  await sidenav(page).getByRole('link', { name: 'Git' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(start(page)).toHaveCount(0);
});

test('n opens it from any page; on it, n goes back to the title', async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}settings`);
  await expect(page.getByRole('navigation', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('n');
  await expect(page).toHaveURL(`${symbiote.url}start`);
  await expect(title(page)).toBeFocused();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('n');
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveValue('');
});

test('Escape and Cancel go back to the page it was opened from; the draft stays', async ({
  page,
}) => {
  const symbiote = await serve();
  // In Settings its list stands where the link does (V119): by its key.
  await page.goto(`${symbiote.url}settings`);
  await expect(page.getByRole('navigation', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('n');
  await title(page).fill('Keep me');
  await title(page).press('Escape');
  await expect(page).toHaveURL(`${symbiote.url}settings`);
  await page.keyboard.press('n');
  await expect(title(page)).toHaveValue('Keep me');

  await sidenav(page).getByRole('link', { name: 'Git' }).click();
  await startLink(page).click();
  await start(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);

  // Opened by its address, with no page of Symbiote's before it: Cancel goes to the Overview,
  // the page the root opens (V91; Git before).
  const fresh = await page.context().newPage();
  await fresh.goto(`${symbiote.url}start`);
  await start(fresh).getByRole('button', { name: 'Cancel' }).click();
  await expect(fresh).toHaveURL(`${symbiote.url}overview`);
  await expect(title(fresh)).toHaveCount(0);
});

test('a start takes its place in the history: Back goes to the page before it', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await startLink(page).click();
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  await expect(page.getByRole('region', { name: 'Workspace feature/add-clamp' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`${symbiote.url}git`);
});

// fix/flaky-e2e-specs: a start saves the whole draft, then only its kind once started. Under load
// the first save reached `symbiote view` last and the next Start showed the started workspace's
// form (settings.spec's permission mode, 5 of 30): the page's saves go in the order it made them.
test("after a start the next form is new, however late the start's own draft save is answered", async ({
  page,
}) => {
  const symbiote = await serve();
  const drafts = '**/api/workspaces/draft';
  const posted = (request: Request) =>
    request.method() === 'POST' && request.url().endsWith('/api/workspaces/draft');
  // The save after the start: only the kind, answered.
  let kindSaved = false;
  page.on('response', (response) => {
    const request = response.request();
    if (posted(request) && !(request.postDataJSON() as { title?: string }).title) kindSaved = true;
  });
  let held: Promise<void> = Promise.resolve();
  await page.route(drafts, async (route) => {
    const request = route.request();
    if (!posted(request) || (request.postDataJSON() as { title?: string }).title !== 'Add clamp') {
      return route.continue();
    }
    // The start's own save, held until the save after it is answered, as under load; or 1.5 s,
    // as long as a page that waits for each save's answer sends nothing else meanwhile.
    held = (async () => {
      const until = Date.now() + 1_500;
      while (!kindSaved && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
      await route.continue();
    })();
  });
  await page.goto(`${symbiote.url}git`);
  await startLink(page).click();
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  await expect.poll(() => kindSaved).toBe(true);
  await held;
  await page.unroute(drafts);
  await page.goto(`${symbiote.url}start`);
  await expect(title(page)).toHaveValue('');
  await expect(goal(page)).toHaveValue('');
});

// V119 (decision 1254): the toolbar over both; the brief's pane fills the window, its goal as tall as
// what is left; how it runs beside it, in the inspector's material; under it on a phone.
test('as drawn: the toolbar, the brief as a form, how it runs as groups of rows', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${symbiote.url}start`);
  const head = start(page).locator('.page-head');
  await expect(head.getByRole('heading', { name: 'New Workspace' })).toBeVisible();
  await expect(head).toContainText('An agent works on a branch of its own');
  // One filled button, at the end; its keys in its tip only.
  await expect(head.getByRole('button')).toHaveText([
    'Suggest Settings',
    'Cancel',
    'Start Workspace',
  ]);
  const go = head.getByRole('button', { name: 'Start Workspace' });
  await expect(go).toHaveClass('button');
  await expect(go).toHaveAttribute('data-tip-keys', 'Ctrl+Enter');
  await expect(start(page).locator('kbd')).toHaveCount(0);

  // The kinds: a segmented control, still a radio group; what each is for in its tip.
  const kinds = start(page).getByRole('radiogroup', { name: 'Kind of work' }).getByRole('radio');
  await expect(kinds).toHaveText(['Feature', 'Fix', 'Refactor', 'Chore', 'Spike']);
  await expect(kinds.first()).toHaveAttribute('data-tip', /^Feature\n/);
  await expect(kinds.first()).toBeChecked();
  await kinds.first().press('ArrowRight');
  await expect(kinds.nth(1)).toBeChecked();
  await expect(kinds.nth(1)).toBeFocused();
  await expect(
    start(page).getByRole('textbox', { name: 'What happens', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('1');
  await expect(goal(page)).toBeVisible();
  // The parts a brief may have, folded under their names.
  const more = start(page).getByRole('button', { name: 'Where to look, out of scope, notes' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');

  // Where it starts, its agent, and plan first with what comes of it.
  await expect(group(page, 'Source')).toContainText('Start from');
  await expect(start(page)).toContainText(
    `Will be created from main at ${short(symbiote.shas.at(-1))} as feature/new`,
  );
  await expect(group(page, 'Agent').locator('.group-name')).toHaveText([
    'Agent',
    'Model',
    'Effort',
    'Permissions',
  ]);
  const run = start(page).getByRole('complementary', { name: 'How it runs' });
  await expect(run).toContainText(
    'The agent waits for your OK on its plan. You review its commits, and your Approve merges them into main.',
  );
  await start(page).getByRole('switch', { name: 'Plan first' }).uncheck();
  await expect(run).toContainText('The agent starts at once. You review its commits');
  await kinds.nth(4).click();
  await expect(run).toContainText('The agent answers with a report. Nothing merges.');
});

test('the brief fills its pane and the goal what is left of it; how it runs beside it, under it on a phone', async ({
  page,
}) => {
  const symbiote = await serve();
  const brief = start(page).getByRole('region', { name: 'The brief' });
  const run = start(page).getByRole('complementary', { name: 'How it runs' });
  const form = page.locator('.start-form');
  const go = start(page).getByRole('button', { name: 'Start Workspace' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${symbiote.url}start`);
  await expect(title(page)).toBeVisible();
  // At any size: the brief from the sidebar's edge to the run's, the run to the window's, both as tall
  // as the window, nothing to scroll.
  for (const [width, height, runs] of [
    [1440, 900, 372],
    [1920, 1080, 422],
    [2560, 1360, 480],
  ] as const) {
    await page.setViewportSize({ width, height });
    const nav = await sidenav(page).boundingBox();
    const b = await brief.boundingBox();
    const r = await run.boundingBox();
    if (!nav || !b || !r) throw new Error('no box');
    expect(Math.abs(b.x - (nav.x + nav.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(b.x + b.width - r.x)).toBeLessThanOrEqual(1);
    expect(r.x + r.width).toBe(width);
    expect(Math.round(r.width)).toBe(runs);
    expect([b.y + b.height, r.y + r.height]).toEqual([height, height]);
    expect(await form.evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);
  }
  // The goal takes the height there is; a long one scrolls in it.
  await page.setViewportSize({ width: 1440, height: 900 });
  const height = async () => (await goal(page).boundingBox())?.height ?? 0;
  const at900 = await height();
  await page.setViewportSize({ width: 1440, height: 1200 });
  expect(Math.round((await height()) - at900)).toBe(300);
  await goal(page).fill('A line of the goal.\n'.repeat(100));
  expect(Math.round((await height()) - at900)).toBe(300);
  expect(await goal(page).evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);

  // Every part open in a low window: the goal keeps seven lines, the form scrolls under the toolbar.
  await page.setViewportSize({ width: 1440, height: 700 });
  await start(page)
    .getByRole('button', { name: /^Where to look/ })
    .click();
  const notes = start(page).getByRole('textbox', { name: /^Notes/ });
  await expect(notes).toBeVisible();
  expect(Math.round(await height())).toBeGreaterThanOrEqual(7 * 21 + 16);
  await form.evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await expect(notes).toBeInViewport();
  await expect(go).toBeInViewport();

  // A narrow page: under each other on one ground, the page's. A ground of their own ended 10 px
  // before the window did, at the scroller's room for its bar. The kinds end where the fields do.
  await page.setViewportSize({ width: 1100, height: 900 });
  const paints = (e: Element) => getComputedStyle(e).backgroundColor;
  expect([await brief.evaluate(paints), await run.evaluate(paints)]).toEqual(
    Array(2).fill('rgba(0, 0, 0, 0)'),
  );
  const ends = async (at: Locator) => {
    const box = await at.boundingBox();
    return Math.round((box?.x ?? 0) + (box?.width ?? 0));
  };
  const named = start(page).getByRole('radiogroup', { name: 'Kind of work' });
  const fields = await ends(title(page));
  expect([await ends(named), await ends(run)]).toEqual([fields, fields]);

  // A phone: one scroller, how it runs under the brief, the toolbar whole.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sidenav(page)).toBeHidden();
  const b = await brief.boundingBox();
  const r = await run.boundingBox();
  expect(r?.y ?? 0).toBeGreaterThanOrEqual((b?.y ?? 0) + (b?.height ?? 0) - 1);
  await run.scrollIntoViewIfNeeded();
  await expect(go).toBeInViewport({ ratio: 1 });
  const kinds = start(page).getByRole('radiogroup', { name: 'Kind of work' }).getByRole('radio');
  const first = await kinds.first().boundingBox();
  const last = await kinds.last().boundingBox();
  expect(Math.abs((last?.y ?? 0) - (first?.y ?? 0))).toBeLessThanOrEqual(1);
});

test("the goal: its preview as Markdown; the brief's length once it nears its limit", async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  await goal(page).fill('Clamp a **value**.');
  const count = page.locator('.start-count');
  await expect(count).toHaveCount(0);

  // The preview: the goal as Markdown; again, back to writing it.
  const preview = start(page).getByRole('button', { name: 'Preview' });
  await preview.click();
  await expect(preview).toHaveAttribute('aria-pressed', 'true');
  await expect(goal(page)).toHaveCount(0);
  await expect(start(page).locator('.start-preview strong')).toHaveText('value');
  await preview.click();
  await expect(goal(page)).toHaveValue('Clamp a **value**.');

  // 20,000 characters at most: said from three quarters of them, in red over them.
  await title(page).fill('Clamp');
  await goal(page).fill('x'.repeat(16_000));
  await expect(count).toHaveText(/^16,\d{3} of 20,000 characters$/);
  await expect(start(page).getByRole('button', { name: 'Start Workspace' })).toBeEnabled();
  await goal(page).fill('x'.repeat(21_000));
  await expect(start(page)).toContainText(/The brief is 21,\d{3} characters; at most 20,000\./);
  await expect(start(page).getByRole('button', { name: 'Start Workspace' })).toBeDisabled();
});

test('Attach Files… picks files for the agent', async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  const chooser = page.waitForEvent('filechooser');
  await start(page).getByRole('button', { name: 'Attach Files…' }).click();
  await (
    await chooser
  ).setFiles([{ name: 'spec.md', mimeType: 'text/markdown', buffer: Buffer.from('# Spec\n') }]);
  const documents = start(page).getByRole('group', { name: 'Documents' });
  await expect(documents.getByRole('listitem')).toHaveCount(1);
  await expect(documents.getByRole('listitem')).toContainText('spec.md7 B');
});

test('Branch: named after the title until typed, and again when asked', async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  const branch = start(page).getByRole('textbox', { name: 'Branch name' });
  const again = start(page).getByRole('button', { name: 'Name it after the title' });
  await title(page).fill('Add clamp');
  await expect(branch).toHaveValue('feature/add-clamp');
  // Shown once the branch is edited.
  await expect(again).toHaveCount(0);
  await branch.fill('feature/clamp-it');
  await expect(start(page)).toContainText(
    `Will be created from main at ${short(symbiote.shas.at(-1))} as feature/clamp-it`,
  );
  await expect(again).toBeEnabled();
  await again.click();
  await expect(branch).toHaveValue('feature/add-clamp');
  await expect(again).toHaveCount(0);
  // It follows the title again.
  await title(page).fill('Add clamp twice');
  await expect(branch).toHaveValue('feature/add-clamp-twice');

  // One that cannot be made: why, under the group, and nothing starts.
  await goal(page).fill('Clamp a value.');
  await branch.fill('main');
  await expect(group(page, 'Source')).toContainText('A branch named main exists');
  await expect(branch).toHaveAttribute('aria-invalid', 'true');
  await expect(start(page).getByRole('button', { name: 'Start Workspace' })).toBeDisabled();
});

test('Plan first is a switch: on at first, Space turns it off, the draft keeps it', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  const plan = start(page).getByRole('switch', { name: 'Plan first' });
  await expect(plan).toBeChecked();
  await plan.focus();
  // The draft is saved once typing pauses.
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/workspaces/draft') && r.request().method() === 'POST',
  );
  await page.keyboard.press('Space');
  await expect(plan).not.toBeChecked();
  await saved;
  await page.reload();
  await expect(plan).not.toBeChecked();
});

test("from a review, the sidebar's New Workspace and n load /start", async ({ page }) => {
  const diff = await serveFixture('callers');
  running.push(diff);
  await page.goto(graphPage(diff.url));
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
  // Its own list stands in the sidebar's place: w shows the pages and the workspaces (V119).
  await page.keyboard.press('w');
  await startLink(page).click();
  await expect(page).toHaveURL(new URL('/start', diff.url).href);
  await expect(title(page)).toBeVisible();

  await page.goBack();
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('n');
  await expect(page).toHaveURL(new URL('/start', diff.url).href);
});

// The agent's effort (V30b): its own default, or a level it lists, for the session it starts; a pop-up
// since V119 (segments since V93).
test('Effort: the agent’s default or a level it lists; a level reaches Claude Code, and the Brief tab says it', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  await expect(effort(page).locator('option')).toHaveText([
    'Default',
    'Low',
    'Medium',
    'High',
    'xHigh',
    'Max',
  ]);
  await expect(effort(page)).toHaveValue('');
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await effort(page).selectOption('high');
  // Leaving keeps it, as the rest of the form.
  await title(page).press('Escape');
  await startLink(page).click();
  await expect(effort(page)).toHaveValue('high');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  const args = symbiote.calls().at(-1)?.args ?? [];
  expect(args.slice(args.indexOf('--effort'), args.indexOf('--effort') + 2)).toEqual([
    '--effort',
    'high',
  ]);
  const workspace = page.getByRole('region', { name: 'Workspace feature/add-clamp' });
  await workspace.getByRole('tab', { name: 'Brief' }).click();
  await expect(workspace.locator('.workspace-started')).toHaveText(
    'Started with Claude Code at high effort.',
  );

  // For that session only: the next workspace starts at the default, and passes no level.
  await startLink(page).click();
  await expect(effort(page)).toHaveValue('');
  await title(page).fill('Add round');
  await goal(page).fill('Round a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-round`);
  expect(symbiote.calls().at(-1)?.args).not.toContain('--effort');
});

test('Effort for Codex on its app server: its model’s levels and its default; the level on its first turn', async ({
  page,
}) => {
  const symbiote = await serve({ codex: true, appServer: true });
  await page.goto(`${symbiote.url}start`);
  await effort(page).selectOption('high');
  // Codex takes high too: kept when the agent changes; its default named with its level.
  await agentPicker(page).selectOption({ label: 'Codex' });
  await expect(effort(page)).toHaveValue('high');
  await expect(effort(page).locator('option')).toHaveText([
    'Default (medium)',
    'Low',
    'Medium',
    'High',
    'xHigh',
    'Max',
  ]);
  await effort(page).selectOption('low');
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  const turn = symbiote.codexServer?.calls.find((call) => call.method === 'turn/start');
  expect(turn?.params).toMatchObject({ effort: 'low' });
});

// The agent's model (V47): its default, or one from the agent's own list; the levels follow it.
const model = (page: Page) => start(page).getByLabel('Model', { exact: true });

test('Model: Claude Code’s own list after its default; the levels follow the model; a pick reaches it as --model', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  // Its list, not its "Default (recommended)": that is not the person's default (decision 337).
  await expect(model(page).locator('option')).toHaveText([
    'Default',
    'Opus 5.5',
    'Sonnet 5.5',
    'Haiku 4.5',
    'Opus 4.6',
  ]);
  await expect(model(page)).toHaveValue('');
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await effort(page).selectOption('xhigh');
  // Opus 4.6 takes no xhigh: its own levels, the level back to the default; its words under it.
  await model(page).selectOption({ label: 'Opus 4.6' });
  await expect(effort(page).locator('option')).toHaveText([
    'Default',
    'Low',
    'Medium',
    'High',
    'Max',
  ]);
  await expect(effort(page)).toHaveValue('');
  // The model's words in its tip (V93; under it before).
  await expect(model(page)).toHaveAttribute('data-tip', 'Best for everyday, complex tasks');
  // Haiku 4.5 takes none: no Effort.
  await model(page).selectOption({ label: 'Haiku 4.5' });
  await expect(effort(page)).toHaveCount(0);
  await model(page).selectOption({ label: 'Sonnet 5.5' });
  await effort(page).selectOption('high');
  // Leaving keeps both, as the rest of the form.
  await title(page).press('Escape');
  await startLink(page).click();
  await expect(model(page)).toHaveValue('sonnet');
  await expect(effort(page)).toHaveValue('high');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  const args = symbiote.calls().at(-1)?.args ?? [];
  expect(args.slice(args.indexOf('--model'), args.indexOf('--model') + 2)).toEqual([
    '--model',
    'sonnet',
  ]);
  const workspace = page.getByRole('region', { name: 'Workspace feature/add-clamp' });
  await workspace.getByRole('tab', { name: 'Brief' }).click();
  await expect(workspace.locator('.workspace-started')).toHaveText(
    'Started with Claude Code on sonnet at high effort.',
  );

  // For that session only: the next workspace starts on the default, and passes no model.
  await startLink(page).click();
  await expect(model(page)).toHaveValue('');
  await title(page).fill('Add round');
  await goal(page).fill('Round a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-round`);
  expect(symbiote.calls().at(-1)?.args).not.toContain('--model');
  // Its list was read once, and kept (decision 340).
  expect(symbiote.modelReads()).toBe(1);
});

test("Model for Codex on its app server: its list, its configured model named; a pick on the thread's start", async ({
  page,
}) => {
  const symbiote = await serve({ codex: true, appServer: true });
  await page.goto(`${symbiote.url}start`);
  await model(page).selectOption({ label: 'Haiku 4.5' });
  // A model is one agent's: the other starts on its default.
  await agentPicker(page).selectOption({ label: 'Codex' });
  await expect(model(page).locator('option')).toHaveText([
    'Default (GPT-6-Luna)',
    'GPT-6-Luna',
    'GPT-5.6-Terra',
    'GPT-5.6-Luna',
  ]);
  await expect(model(page)).toHaveValue('');
  await expect(model(page)).toHaveAttribute(
    'data-tip',
    'Fast and affordable model for easier tasks.',
  );
  // GPT-5.6-Terra has one more level.
  await model(page).selectOption({ label: 'GPT-5.6-Terra' });
  await expect(effort(page).locator('option').last()).toHaveText('Ultra');
  await effort(page).selectOption({ label: 'Ultra' });
  await title(page).fill('Add clamp');
  await goal(page).fill('Clamp a value.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-clamp`);
  const calls = symbiote.codexServer?.calls ?? [];
  expect(calls.find((call) => call.method === 'thread/start')?.params).toMatchObject({
    model: 'gpt-5.6-terra',
  });
  expect(calls.find((call) => call.method === 'turn/start')?.params).toMatchObject({
    effort: 'ultra',
  });
});

test('Model: none offered for an agent whose list Symbiote cannot read (Codex without its daemon)', async ({
  page,
}) => {
  const symbiote = await serve({ codex: true });
  await page.goto(`${symbiote.url}start`);
  await expect(model(page)).toBeVisible();
  await agentPicker(page).selectOption({ label: 'Codex' });
  await expect(model(page)).toHaveCount(0);
});

// Suggest Settings (V75): the toolbar's button runs the advisor, on a press only; its proposal, a group
// of its own while open, changes the choices only when the person accepts it (decisions 548, 549).
test('Suggest Settings: a proposal only on a press; the choices change only when it is accepted', async ({
  page,
}) => {
  const symbiote = await serve({ codex: true });
  await page.goto(`${symbiote.url}start`);
  const card = group(page, 'Suggested settings');
  const suggest = start(page).getByRole('button', { name: 'Suggest Settings' });
  const use = card.getByRole('button', { name: 'Use These Settings' });
  const plan = start(page).getByRole('switch', { name: 'Plan first' });
  await expect(suggest).toBeDisabled();
  await expect(card).toHaveCount(0);
  await title(page).fill('Move workspace records to SQLite');
  await goal(page).fill('Move the records to one SQLite database; migrate them on first start.');
  await expect(suggest).toBeEnabled();
  // Typing asks nothing.
  expect(symbiote.adviceCalls()).toEqual([]);

  symbiote.advise({
    model: 'opus',
    effort: 'high',
    planFirst: true,
    why: 'A storage migration: large, with a risk to data.',
  });
  await plan.click();
  await suggest.click();
  await expect(card).toContainText('Claude Code suggests Opus 5.5 at high effort, plan first');
  await expect(card).toContainText('A storage migration: large, with a risk to data.');
  // A proposal: the choices stay as they were until it is accepted.
  await expect(model(page)).toHaveValue('');
  await expect(plan).not.toBeChecked();
  const [call] = symbiote.adviceCalls();
  expect(call?.args).toContain('--json-schema');
  expect(call?.input).toContain('<task>\n# Feature: Move workspace records to SQLite');
  await use.click();
  await expect(model(page)).toHaveValue('opus');
  await expect(effort(page)).toHaveValue('high');
  await expect(plan).toBeChecked();
  await expect(card).toHaveCount(0);

  // Dismissed, the choices stay.
  symbiote.advise({ model: 'sonnet', effort: 'low', planFirst: false, why: 'One file.' });
  await suggest.click();
  await expect(card).toContainText('Claude Code suggests Sonnet 5.5 at low effort, no plan first');
  await card.getByRole('button', { name: 'Dismiss' }).click();
  await expect(card).toHaveCount(0);
  await expect(model(page)).toHaveValue('opus');
  await expect(plan).toBeChecked();

  // Another agent closes an open proposal: its models were Claude Code's.
  await suggest.click();
  await expect(use).toBeVisible();
  await agentPicker(page).selectOption({ label: 'Codex' });
  await expect(card).toHaveCount(0);
  // Codex without its daemon lists no models to suggest from.
  await expect(suggest).toBeDisabled();
  await agentPicker(page).selectOption({ label: 'Claude Code' });

  // A failure leaves them and says why.
  symbiote.advise({ exit: 1 });
  await suggest.click();
  await expect(card).toContainText(
    'No suggestion: Claude Code ended with exit code 1 and no answer',
  );
  await expect(plan).toBeChecked();
  expect(symbiote.adviceCalls()).toHaveLength(4);
});

// Start from a branch (V33): the default branch first, then the local ones, then remote-only.
test("Start from: the branches listed; one picked is where it starts and its name the record's", async ({
  page,
}) => {
  const symbiote = await serve();
  const [base, head] = symbiote.shas;
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();
  git('branch', 'topic', base ?? '');
  git('update-ref', 'refs/remotes/origin/shared', base ?? '');
  await page.goto(`${symbiote.url}start`);
  await expect(from(page)).toHaveText('main');
  await expect(from(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(start(page)).toContainText(`Will be created from main at ${short(head)}`);
  await from(page).click();
  await expect(from(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(branchSearch(page)).toBeFocused();
  await expect(branchList(page).getByRole('option')).toHaveText(['main', 'topic', 'shared']);
  // V68: the groups are the page's, the remote's under its heading.
  await expect(branchList(page).getByRole('group')).toHaveCount(2);
  await expect(
    branchList(page).getByRole('group', { name: 'Local 2' }).getByRole('option'),
  ).toHaveText(['main', 'topic']);
  await expect(
    branchList(page).getByRole('group', { name: 'Only on a remote 1' }).getByRole('option'),
  ).toHaveText(['shared']);
  await expect(branchList(page).getByRole('option', { selected: true })).toHaveText('main');

  await branchList(page).getByRole('option', { name: 'topic' }).click();
  await expect(branchList(page)).toHaveCount(0);
  await expect(from(page)).toBeFocused();
  await expect(from(page)).toHaveText('topic');
  await expect(start(page)).toContainText(`Will be created from topic at ${short(base)}`);
  await title(page).fill('Stack on topic');
  await goal(page).fill('Build on it.');
  // Leaving keeps it, as the rest of the form.
  await title(page).press('Escape');
  await startLink(page).click();
  await expect(from(page)).toHaveText('topic');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fstack-on-topic`);
  expect(git('rev-parse', 'feature/stack-on-topic')).toBe(base);
  expect(symbiote.calls().at(-1)?.args.at(-1)).toContain(`topic at ${short(base)}`);

  // A start ends it: the next workspace starts from the default branch.
  await startLink(page).click();
  await expect(from(page)).toHaveText('main');
  // A remote's branch is started from as well.
  await pickFrom(page, 'shared');
  await title(page).fill('From shared');
  await goal(page).fill('Build on it.');
  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Ffrom-shared`);
  expect(git('rev-parse', 'feature/from-shared')).toBe(base);
});

test("Start from a History row: the row's commit first, a branch instead when picked", async ({
  page,
}) => {
  const symbiote = await serve();
  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}git`);
  await page
    .locator('.commit', { has: page.locator('.commit-subject').getByText('base', { exact: true }) })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'New Workspace Here' }).click();
  await expect(from(page)).toHaveText(`The commit ${short(base)}`);
  await expect(start(page)).toContainText(`Will be created from the commit ${short(base)}`);
  await from(page).click();
  await expect(branchList(page).getByRole('option')).toHaveText([
    `The commit ${short(base)}`,
    'main',
  ]);
  await expect(branchList(page).getByRole('option', { selected: true })).toHaveText(
    `The commit ${short(base)}`,
  );
  await branchList(page).getByRole('option', { name: 'main' }).click();
  await expect(start(page)).toContainText(`Will be created from main at ${short(head)}`);
  await pickFrom(page, `The commit ${short(base)}`);
  await expect(start(page)).toContainText(`Will be created from the commit ${short(base)}`);
});

// V68: a search over the branches, and the keys.
test('Start from: typing narrows the branches to those holding every word; the keys pick', async ({
  page,
}) => {
  const symbiote = await serve();
  const [base] = symbiote.shas;
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();
  for (const name of ['topic', 'fix/title-bar', 'milestone/v65-review-against'])
    git('branch', name, base ?? '');
  git('update-ref', 'refs/remotes/origin/feature/old-start', base ?? '');
  await page.goto(`${symbiote.url}start`);
  const options = branchList(page).getByRole('option');

  // A letter on the closed field opens it with that letter (m is the shell's Monitor key, not
  // taken here), then the words narrow it.
  await from(page).focus();
  await page.keyboard.press('m');
  await expect(branchSearch(page)).toBeFocused();
  await expect(branchSearch(page)).toHaveValue('m');
  await expect(page).toHaveURL(`${symbiote.url}start`);
  await expect(options).toHaveText(['main', 'milestone/v65-review-against']);
  await page.keyboard.type('ilestone AGAINST v65');
  await expect(options).toHaveText(['milestone/v65-review-against']);
  // The words found are marked.
  await expect(options.locator('mark')).toHaveText(['milestone', 'v65', 'against']);
  await expect(branchList(page).getByRole('group')).toHaveAccessibleName('Local 1');
  await page.keyboard.press('Enter');
  await expect(branchList(page)).toHaveCount(0);
  await expect(from(page)).toBeFocused();
  await expect(from(page)).toHaveText('milestone/v65-review-against');
  await expect(start(page)).toContainText(
    `Will be created from milestone/v65-review-against at ${short(base)}`,
  );

  // Enter opens it with nothing typed, at the branch picked; ↑ and ↓ move, Enter picks.
  await page.keyboard.press('Enter');
  await expect(branchSearch(page)).toHaveValue('');
  await expect(options).toHaveText([
    'main',
    'fix/title-bar',
    'milestone/v65-review-against',
    'topic',
    'feature/old-start',
  ]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(from(page)).toHaveText('topic');

  // A search picks its first match; one on a remote too.
  await page.keyboard.press('ArrowDown');
  await branchSearch(page).fill('old start');
  await expect(
    branchList(page).getByRole('group', { name: 'Only on a remote 1' }).getByRole('option'),
  ).toHaveText(['feature/old-start']);
  await page.keyboard.press('Enter');
  await expect(from(page)).toHaveText('feature/old-start');

  // Nothing matches: it says so, and Enter picks nothing.
  await page.keyboard.press(' ');
  await branchSearch(page).fill('nothing like it');
  await expect(options).toHaveCount(0);
  await expect(start(page).getByText('No branch matches')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(branchSearch(page)).toBeFocused();

  // Escape closes the list, not the page.
  await page.keyboard.press('Escape');
  await expect(branchList(page)).toHaveCount(0);
  await expect(page).toHaveURL(`${symbiote.url}start`);
  await expect(from(page)).toBeFocused();
  await expect(from(page)).toHaveText('feature/old-start');

  // A click outside closes it, and Tab: nothing picked.
  await from(page).click();
  await branchSearch(page).fill('main');
  await title(page).click();
  await expect(branchList(page)).toHaveCount(0);
  await from(page).click();
  await expect(branchSearch(page)).toHaveValue('');
  await page.keyboard.press('Tab');
  await expect(branchList(page)).toHaveCount(0);
  await expect(start(page).getByRole('textbox', { name: 'Branch name' })).toBeFocused();
  await expect(from(page)).toHaveText('feature/old-start');
  await expect(start(page)).toContainText(
    `Will be created from feature/old-start at ${short(base)}`,
  );
});

/** Files as the page gets them from a clipboard or a drop: name, type and their text. */
type Given = { name: string; type: string; text: string };
const transfer = (page: Page, files: Given[], text = '') =>
  page.evaluateHandle(
    ({ files, text }) => {
      const data = new DataTransfer();
      for (const file of files)
        data.items.add(new File([file.text], file.name, { type: file.type }));
      if (text) data.setData('text/plain', text);
      return data;
    },
    { files, text },
  );

test('Documents: chosen, dropped and pasted files go beside the record, and the prompt names each (V40)', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}start`);
  const documents = start(page).getByRole('group', { name: 'Documents' });
  const rows = documents.getByRole('listitem');
  await title(page).fill('Read the spec');
  await goal(page).fill('Build what the spec says.');

  // Chosen with Attach Files….
  await documents.getByLabel('Attach files', { exact: true }).setInputFiles([
    { name: 'spec.md', mimeType: 'text/markdown', buffer: Buffer.from('# Spec\n') },
    { name: 'data.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}\n') },
  ]);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('spec.md7 B');
  await expect(rows.nth(1)).toContainText('data.json8 B');

  // Dropped anywhere on the page; while dragged over, the page says what a drop does.
  const dropped = await transfer(page, [{ name: 'notes.txt', type: 'text/plain', text: 'hi' }]);
  await goal(page).dispatchEvent('dragenter', { dataTransfer: dropped });
  await goal(page).dispatchEvent('dragover', { dataTransfer: dropped });
  await expect(start(page).getByText('Drop to attach the files')).toBeVisible();
  await goal(page).dispatchEvent('drop', { dataTransfer: dropped });
  await expect(start(page).getByText('Drop to attach the files')).toBeHidden();
  await expect(rows.nth(2)).toContainText('notes.txt2 B');

  // A screenshot pasted into the brief; text pastes as text, even beside an image.
  const paste = async (files: Given[], text = '') => {
    const clipboardData = await transfer(page, files, text);
    await goal(page).evaluate(
      (element, clipboardData) =>
        element.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
        ),
      clipboardData,
    );
  };
  await paste([{ name: 'image.png', type: 'image/png', text: 'png' }]);
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(3)).toContainText('image.png3 B');
  await paste([{ name: 'image.png', type: 'image/png', text: 'png' }], 'A1\tB1');
  await expect(rows).toHaveCount(4);

  // Too large: listed with why, Start waits until it is removed.
  const startButton = start(page).getByRole('button', { name: /^Start Workspace/ });
  await documents
    .getByLabel('Attach files', { exact: true })
    .setInputFiles([
      { name: 'movie.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc((20 << 20) + 1) },
    ]);
  await expect(rows.nth(4)).toContainText('movie.mp4Larger than 20 MB.');
  await expect(startButton).toBeDisabled();
  await expect(startButton).toHaveAttribute(
    'data-tip',
    'movie.mp4 was not added: remove it to start.',
  );
  await documents.getByRole('button', { name: 'Remove movie.mp4' }).click();
  // One taken off is not given.
  await documents.getByRole('button', { name: 'Remove data.json' }).click();
  await expect(rows).toHaveCount(3);
  await expect(startButton).toBeEnabled();

  // Leaving keeps them, as the rest of the form.
  await title(page).press('Escape');
  await startLink(page).click();
  await expect(rows).toHaveCount(3);

  await goal(page).press('Control+Enter');
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fread-the-spec`);
  const folder = `${symbiote.repo}/symbiote/documents/feature/read-the-spec`;
  const prompt = symbiote.calls().at(-1)?.args.at(-1) ?? '';
  expect(prompt).toContain(`in ${folder}:\n\n- spec.md\n- notes.txt\n- image.png\n`);
  expect(execFileSync('ls', [folder], { encoding: 'utf8' }).trim().split('\n').sort()).toEqual([
    'image.png',
    'notes.txt',
    'spec.md',
  ]);
  expect(execFileSync('cat', [`${folder}/spec.md`], { encoding: 'utf8' })).toBe('# Spec\n');

  // The workspace's Brief lists them, and where they are.
  const workspace = page.getByRole('region', { name: 'Workspace feature/read-the-spec' });
  await workspace.getByRole('tab', { name: 'Brief' }).click();
  const listed = workspace.getByRole('region', { name: 'Documents' });
  await expect(listed).toContainText(`In ${folder}`);
  await expect(listed.getByRole('listitem')).toHaveText(['spec.md', 'notes.txt', 'image.png']);

  // A start ends them: the next form has none.
  await startLink(page).click();
  await expect(rows).toHaveCount(0);
});
