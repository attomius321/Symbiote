import { expect, test, type Page } from '@playwright/test';
import type { FinishedWorkspace, IssueListAnswer } from '@symbiote/core';
import { mockOverview, normalMocks } from './overview-data.js';
import { unevenRows } from './rows.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// ⌘K (V119, decision 1265): Ctrl+K here. What waits for the person before a word is typed; then
// workspaces, issues, pages, commands, settings and finished workspaces by their names. Its rows are
// `test/find-rows.test.ts`'s; here, the panel: its keys, its focus, what Return does, the looks it lets
// the person try.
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
const find = (page: Page) => page.getByRole('dialog', { name: 'Find', exact: true });
const field = (page: Page) => find(page).getByRole('combobox', { name: 'Find' });
const option = (page: Page, name: string | RegExp) => find(page).getByRole('option', { name });
const picked = (page: Page) => find(page).getByRole('option', { selected: true });
const groups = (page: Page) => find(page).getByRole('group');
/** The picture behind the window. */
const wall = (page: Page) =>
  page.evaluate(
    () =>
      /([^/]+)"\)$/.exec(document.documentElement.style.getPropertyValue('--wall'))?.[1] ?? null,
  );

const ISSUES = [
  [48, 'Cart total is off by one cent with three items'],
  [47, 'Guests lose their cart when the tab closes'],
  [12, 'Search finds nothing for “mugs”'],
] as const;
const FINISHED = [
  ['fix/cart-badge', 'Show the cart badge on every page'],
  ['feature/receipts', 'Receipts by e-mail'],
] as const;

/** The Overview's records, the forge's open issues and two finished workspaces. */
async function mocked(page: Page, at = 'overview') {
  symbiote = await serveWorkspaces({ terminal: false });
  await mockOverview(page, normalMocks());
  const time = new Date().toISOString();
  const asked: string[] = [];
  await page.route(/\/api\/issues(\?|$)/, (route) => {
    asked.push(new URL(route.request().url()).search);
    const answer: IssueListAnswer = {
      forge: { kind: 'github', host: 'github.com', project: 'acme/storefront' },
      token: true,
      issues: ISSUES.map(([number, title]) => ({
        forge: 'github',
        number,
        title,
        url: `https://github.com/acme/storefront/issues/${number}`,
        state: 'open',
        labels: [],
        author: { login: 'kim' },
        comments: 0,
        created: time,
        updated: time,
      })),
    };
    return route.fulfill({ json: answer });
  });
  const workspaces: FinishedWorkspace[] = FINISHED.map(([branch, title]) => ({
    branch,
    title,
    brief: `# ${title}`,
    created: time,
    finished: time,
    planFirst: false,
    outcome: 'merged',
    into: 'main',
  }));
  await page.route(/\/api\/workspaces\/history$/, (route) =>
    route.fulfill({ json: { workspaces } }),
  );
  await page.goto(`${symbiote.url}${at}`);
  await expect(page.locator('.shell-main .page-head')).toBeVisible(POLL);
  return asked;
}

/** A real workspace with a fake agent, on its page. */
async function started(page: Page) {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.evaluate(async () => {
    const response = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({
        kind: 'feature',
        title: 'Save a cart',
        parts: { goal: 'Save a cart.' },
        branch: 'feature/cart',
        planFirst: false,
      }),
    });
    if (!response.ok) throw new Error(await response.text());
  });
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent('feature/cart')}`);
}

test('Ctrl+K lists what waits, then the commands; Return opens the first; Escape gives the keys back', async ({
  page,
}) => {
  const asked = await mocked(page);
  await expect(page.locator('.sidenav [data-group=waiting]').first()).toBeVisible(POLL);

  const git = page.getByRole('link', { name: 'Git', exact: true });
  await git.focus();
  await page.keyboard.press('Control+k');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveAttribute('placeholder', /workspace, issue, page or command/);
  await expect(groups(page).first()).toHaveAccessibleName('Waiting for you');
  await expect(groups(page).nth(1)).toHaveAccessibleName('Commands');
  await expect(picked(page)).toHaveCount(1);
  await expect(field(page)).toHaveAttribute(
    'aria-activedescendant',
    (await picked(page).getAttribute('id'))!,
  );
  // Nothing typed: the forge is not asked.
  expect(asked).toEqual([]);
  // The three looks one can try, each by a sign of its own.
  const signs = ['Background…', 'Theme…', 'Accent Colour…'].map((name) =>
    option(page, name).locator('svg').first().innerHTML(),
  );
  expect(new Set(await Promise.all(signs)).size).toBe(3);
  expect(await unevenRows(page)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(find(page)).toHaveCount(0);
  await expect(git).toBeFocused();

  // The key again closes it too, and a press beside it.
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Control+k');
  await expect(find(page)).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.mouse.click(700, 880);
  await expect(find(page)).toHaveCount(0);

  // Return: what waits longest, as the sidebar lists it.
  await page.keyboard.press('Control+k');
  const first = await picked(page).locator('.finder-name').innerText();
  await page.keyboard.press('Enter');
  await expect(find(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?branch=/);
  await expect(page.locator('.sidenav .ws-row.picked .workspace-about')).toHaveText(first);
});

test('typed words find workspaces, issues, pages, commands and what is finished; the arrows go round', async ({
  page,
}) => {
  const asked = await mocked(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('cart');
  await expect(groups(page)).toHaveCount(4);
  const titles = await groups(page).evaluateAll((all) =>
    all.map((group) => group.querySelector('h3')?.textContent),
  );
  expect(titles).toEqual(['Workspaces', 'Issues', 'Finished', 'Search']);
  await expect(option(page, /Cart total is off/)).toContainText('#48');
  // Asked once, for the open ones, whatever is typed.
  expect(asked).toEqual(['?state=open']);

  // Up from the first is the last; down from the last is the first.
  const all = find(page).getByRole('option');
  const last = (await all.count()) - 1;
  await page.keyboard.press('ArrowUp');
  await expect(all.nth(last)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(all.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(all.nth(1)).toHaveAttribute('aria-selected', 'true');
  // Another word picks the first again.
  await page.keyboard.type(' badge');
  await expect(all).toHaveCount(2);
  await expect(all.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/workspace-history\?branch=fix%2Fcart-badge/);

  // An issue by its number, with the pointer.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('#47');
  await option(page, /Guests lose/).click();
  await expect(page).toHaveURL(/\/issues\?number=47/);

  // A page by its name; the letters typed are the field's, not the pages' keys.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('git');
  await expect(picked(page)).toContainText('Git');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/git$/);

  await page.keyboard.press('Control+k');
  await page.keyboard.type('nothing at all');
  await expect(option(page, /Issues for “nothing at all”/)).toBeVisible();
  await expect(find(page).getByRole('option')).toHaveCount(1);
});

test('the words nothing here has are handed to the issues’ own search', async ({ page }) => {
  const asked = await mocked(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('refund line');
  await expect(picked(page)).toContainText('Issues for “refund line”');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/issues\?q=refund\+line$/);
  await expect(page.getByRole('searchbox')).toHaveValue('refund line');
  await expect.poll(() => asked.at(-1)).toBe('?state=all&q=refund+line');
  // Again, on the page: the field takes the new words.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('tax rate');
  await expect(picked(page)).toContainText('Issues for “tax rate”');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox')).toHaveValue('tax rate');
});

test('its Background shows each picture as the arrows pass it: Escape puts the old one back, Return keeps it', async ({
  page,
  context,
}) => {
  await mocked(page);
  expect(await wall(page)).toBe('hills-dark.webp');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('back');
  await expect(picked(page)).toContainText('Background…');
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveValue('');
  await expect(find(page).getByRole('option')).toHaveCount(9);
  await expect(picked(page)).toContainText('Hills');
  await expect(picked(page)).toContainText('Now');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => wall(page)).toBe('sea-dark.webp');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => wall(page)).toBe('forest-dark.webp');
  // What is kept is still said of the kept one, and how the other is kept of that.
  await expect(option(page, /^Hills/)).toContainText('Now');
  await expect(picked(page)).toHaveText('ForestEnter keeps it');

  await page.keyboard.press('Escape');
  await expect.poll(() => wall(page)).toBe('hills-dark.webp');
  // Back in the list it came from, on its own row.
  await expect(picked(page)).toContainText('Background…');
  await page.keyboard.press('Enter');
  await page.keyboard.type('dun');
  await expect(picked(page)).toContainText('Dunes');
  await expect.poll(() => wall(page)).toBe('dunes-dark.webp');
  await page.keyboard.press('Enter');
  await expect(find(page)).toHaveCount(0);
  expect(await wall(page)).toBe('dunes-dark.webp');
  // Kept for this machine: a window opened now has it.
  const other = await context.newPage();
  await expect(async () => {
    await other.goto(`${symbiote.url}git`);
    expect(await wall(other)).toBe('dunes-dark.webp');
  }).toPass(POLL);

  // None is the solid window, tried the same way; a press beside the panel puts the picture back.
  await page.keyboard.press('Control+k');
  await page.keyboard.type('back');
  await page.keyboard.press('Enter');
  await page.keyboard.type('none');
  await expect(page.locator('html')).not.toHaveAttribute('data-glass', /.*/);
  await page.mouse.click(700, 880);
  await expect(page.locator('html')).toHaveAttribute('data-glass', /.*/);
  expect(await wall(page)).toBe('dunes-dark.webp');
});

test('its Theme and Accent Colour are tried the same way', async ({ page }) => {
  await mocked(page);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('theme');
  await page.keyboard.press('Enter');
  await expect(picked(page)).toContainText('Dark');
  await page.keyboard.press('ArrowUp');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.keyboard.press('Escape');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+k');
  await page.keyboard.type('accent');
  await page.keyboard.press('Enter');
  await page.keyboard.type('green');
  await expect(html).toHaveAttribute('data-accent', 'green');
  await page.keyboard.press('Enter');
  await expect(html).toHaveAttribute('data-accent', 'green');
  await expect(find(page)).toHaveCount(0);
});

test('the page’s own commands: what its ⋯ menu does, and the sidebar’s and the inspector’s keys', async ({
  page,
}) => {
  await started(page);
  // Ctrl+Shift+K: the terminal takes the keys as it opens, and Ctrl+K there is the shell's.
  const head = page.locator('.shell-main .page-head');
  await expect(head.getByRole('button', { name: 'More actions' })).toBeVisible(POLL);
  await page.keyboard.press('Control+Shift+K');
  await page.keyboard.type('raw events');
  await expect(picked(page)).toContainText('Show Raw Events');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+Shift+K');
  await page.keyboard.type('sidebar');
  await expect(picked(page)).toContainText('Hide the Sidebar');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sidenav').first()).toBeHidden();
  await page.keyboard.press('Control+Shift+K');
  await page.keyboard.type('sidebar');
  await expect(picked(page)).toContainText('Show the Sidebar');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sidenav').first()).toBeVisible();

  await expect(page.locator('.inspector')).toBeVisible();
  await page.keyboard.press('Control+Shift+K');
  await page.keyboard.type('hide inspector');
  await page.keyboard.press('Enter');
  await expect(page.locator('.inspector')).toBeHidden();

  // The sidebar's own button opens it, for a hand on the mouse.
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(field(page)).toBeFocused();
});

test('a settings page by what is on it, from Settings too', async ({ page }) => {
  await mocked(page, 'settings?prompt=checks');
  await expect(page.getByRole('heading', { name: 'Checks' }).first()).toBeVisible(POLL);
  const twice = async () => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('text size');
    await expect(picked(page)).toContainText('Appearance');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('group', { name: 'Background', exact: true })).toBeVisible();
  };
  await twice();
  // Elsewhere in Settings by its own list, then the same place again.
  await page.getByRole('button', { name: /^Checks/ }).click();
  await expect(page.getByRole('group', { name: 'Background', exact: true })).toHaveCount(0);
  await twice();
});

test('in a terminal Ctrl+K stays the shell’s; Ctrl+Shift+K finds, and Escape gives the terminal its keys', async ({
  page,
}) => {
  await started(page);
  const screen = page.locator('.agent-terminal .xterm-rows').first();
  await expect(screen).toContainText('Fake Claude Code', POLL);
  await page.locator('.agent-terminal .xterm').first().click();
  const keys = page.locator('.agent-terminal .xterm-helper-textarea').first();
  await expect(keys).toBeFocused();

  await page.keyboard.press('Control+k');
  await expect(find(page)).toHaveCount(0);
  await page.keyboard.press('Control+Shift+K');
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('monitor');
  await expect(picked(page)).toContainText('Monitor');
  await page.keyboard.press('Escape');
  await expect(find(page)).toHaveCount(0);
  await expect(keys).toBeFocused();
});

test('a question open keeps the keys; the panel fits a narrow window', async ({ page }) => {
  await mocked(page, 'settings?prompt=workspaces.start');
  await page.setViewportSize({ width: 720, height: 520 });
  await page.keyboard.press('Control+k');
  await expect(field(page)).toBeFocused();
  const box = await find(page).evaluate(async (panel) => {
    await Promise.all(panel.getAnimations({ subtree: true }).map((a) => a.finished));
    const { left, right, top, bottom } = panel.getBoundingClientRect();
    return { left, right: window.innerWidth - right, top, bottom: window.innerHeight - bottom };
  });
  expect(box.left).toBe(box.right);
  expect(Math.min(box.left, box.top, box.bottom)).toBeGreaterThanOrEqual(16);
  await page.keyboard.press('Escape');
});
