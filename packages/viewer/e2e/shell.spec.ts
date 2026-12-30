import { basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  graphPage,
  serveFixture,
  serveWorkspaces,
  wholeFirst,
  type RunningWorkspaces,
} from './symbiote.js';
import { noStream } from './overview-data.js';

// The window (V29a, V119): a sidebar with the pages and, under them, the workspaces; the main area
// shows what is picked, and a notification says what was done.
let running: { stop(): void }[] = [];
const errors: string[] = [];
const serve = async (): Promise<RunningWorkspaces> => {
  const served = await serveWorkspaces();
  running.push(served);
  return served;
};

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  for (const served of running) served.stop();
  running = [];
  expect(errors).toEqual([]);
});

const POLL = { timeout: 12_000 };
const sidenav = (page: Page) => page.getByRole('complementary', { name: 'Pages and workspaces' });
const pages = (page: Page) => sidenav(page).getByRole('navigation', { name: 'Pages' });
/** Settings: at the sidebar's foot, under the workspaces. */
const settingsLink = (page: Page) =>
  sidenav(page).locator(':scope > :last-child').getByRole('link', { name: 'Settings' });
const card = (page: Page, branch: string) =>
  sidenav(page).locator(`.workspace-row[data-branch="${branch}"]`);
const group = (page: Page, name: string) => sidenav(page).getByRole('region', { name });
const workspace = (page: Page, branch: string) =>
  page.getByRole('region', { name: `Workspace ${branch}` });
const notice = (page: Page) => page.locator('.notices');
const startPage = (page: Page) => page.getByRole('region', { name: 'New Workspace' });
const start = async (page: Page, what: string) => {
  await sidenav(page).getByRole('link', { name: 'New Workspace' }).click();
  await startPage(page).getByRole('textbox', { name: 'Title' }).fill(what);
  await startPage(page).getByRole('textbox', { name: 'Goal' }).fill(what);
  await startPage(page).getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  await expect(startPage(page)).toBeHidden();
};
/** Settings' way back, over its list in the sidebar's place. */
const wayBack = (page: Page, to: string) =>
  page.locator('.page-sidebar').getByRole('button', { name: `Back to ${to}`, exact: true });
/** Marks the document: a navigation that keeps the mark did not load the page again. */
const mark = (page: Page) =>
  page.evaluate(() => ((window as { symbioteMark?: number }).symbioteMark = 1));
const marked = (page: Page) =>
  page.evaluate(() => (window as { symbioteMark?: number }).symbioteMark === 1);

test('symbiote view opens the Overview: the pages, then the workspaces; a start says so in a notification', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(symbiote.url);
  // The root alone is the Overview (V91, decision 848; Git before), shown at its own address.
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  // A title bar is Symbiote's window's only (N1c): none in a browser.
  await expect(page.locator('.titlebar')).toHaveCount(0);
  // The pages one works in; Settings is at the sidenav's bottom, after the workspaces.
  const links = pages(page).getByRole('link');
  await expect(links).toHaveCount(8);
  // The Overview first (V91), Live second in both modes (V117c), then Nucleus and Git (V93).
  await expect(links.nth(0)).toHaveAccessibleName('Overview');
  await expect(links.nth(1)).toHaveAccessibleName('Live');
  await expect(links.nth(2)).toHaveAccessibleName('Nucleus');
  await expect(links.nth(3)).toHaveAccessibleName('Git');
  await expect(links.nth(4)).toHaveAccessibleName('Skills');
  await expect(links.nth(5)).toHaveAccessibleName('Monitor');
  // Issues (IS1), then History (V77): the cleaned-up workspaces.
  await expect(links.nth(6)).toHaveAccessibleName('Issues');
  await expect(links.nth(7)).toHaveAccessibleName('History');
  await expect(settingsLink(page)).toBeVisible();
  await expect(pages(page).getByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('.overview')).toBeVisible();
  await expect(sidenav(page)).toContainText('No open workspaces');
  // No status bar (V119): nothing to say, nothing shown.
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('.notice')).toHaveCount(0);

  // Started from the sidenav: the new workspace opens in the main area, its card in its group.
  await mark(page);
  await start(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(workspace(page, branch)).toBeVisible();
  await expect(group(page, 'Working').locator(`[data-branch="${branch}"]`)).toBeVisible();
  await expect(card(page, branch)).toHaveClass(/picked/);
  await expect(notice(page).getByRole('status')).toContainText(
    /^Started feature\/add-a-half-function: Claude Code is working in /,
  );
  await expect(pages(page).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(await marked(page)).toBe(true);
});

test('a card opens its workspace from Git and Settings, in place; Back returns', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}settings`);
  // Settings has its own sections in the sidebar's place (V119): its way back, then the start.
  await wayBack(page, 'Overview').click();
  await start(page, 'Add a half function');
  await start(page, 'Add clamp');
  const half = 'feature/add-a-half-function';
  const clamp = 'feature/add-clamp';

  await settingsLink(page).click();
  await expect(page).toHaveURL(`${symbiote.url}settings`);
  await expect(page.getByRole('navigation', { name: 'Settings' })).toBeVisible();
  await expect(sidenav(page)).toBeHidden();
  await mark(page);
  await wayBack(page, 'Workspace').click();
  await card(page, half).getByRole('button', { name: 'Add a half function' }).click();
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fadd-a-half-function`);
  await expect(workspace(page, half)).toBeVisible();
  await pages(page).getByRole('link', { name: 'Git' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await card(page, clamp).getByRole('button', { name: 'Add clamp' }).click();
  await expect(workspace(page, clamp)).toBeVisible();
  // None of it loaded the page again.
  expect(await marked(page)).toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await page.goBack();
  await expect(workspace(page, half)).toBeVisible();
});

test("Settings' way back stands over its list and says where it goes; on the toolbar while the list is hidden", async ({
  page,
}) => {
  const symbiote = await serve();
  const toolbar = page.locator('.page-head');
  const onToolbar = toolbar.getByRole('button', { name: /^Back/ });
  const title = toolbar.getByRole('heading', { level: 1 });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await page.keyboard.press('s');
  await expect(title).toHaveText('Checks');
  await expect(wayBack(page, 'Git')).toBeVisible();
  await expect(wayBack(page, 'Git')).toHaveText('Back to Git');
  // The section's name stands alone on the toolbar: nothing there leaves Settings.
  await expect(onToolbar).toHaveCount(0);

  // It stands while the list scrolls, clear of the button that hides the sidebar.
  const [back, hide, find] = await Promise.all([
    wayBack(page, 'Git').boundingBox(),
    page.getByRole('button', { name: 'Hide the sidebar' }).boundingBox(),
    page.getByRole('searchbox', { name: 'Find a setting' }).boundingBox(),
  ]);
  expect(back!.x + back!.width).toBeLessThanOrEqual(hide!.x);
  expect(back!.y + back!.height).toBeLessThanOrEqual(find!.y);

  // The list hidden, the way back is on the toolbar, and again over the list as it is shown.
  await page.keyboard.press('[');
  await expect(wayBack(page, 'Git')).toBeHidden();
  await expect(onToolbar).toHaveAccessibleName('Back to Git');
  await page.keyboard.press('[');
  await expect(wayBack(page, 'Git')).toBeVisible();
  await expect(onToolbar).toHaveCount(0);

  // Whatever was seen in Settings, one click leaves it.
  const list = page.getByRole('navigation', { name: 'Settings' });
  await list.getByRole('button', { name: 'Merger' }).click();
  await expect(title).toHaveText('Merger');
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=merger`);
  await page.keyboard.press('s');
  await expect(page).toHaveURL(`${symbiote.url}settings`);
  await wayBack(page, 'Git').click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();

  // In a narrow window the list opens over the page; the way back closes it as it leaves.
  await page.setViewportSize({ width: 800, height: 760 });
  await page.keyboard.press('s');
  await expect(onToolbar).toHaveAccessibleName('Back to Git');
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await wayBack(page, 'Git').click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(page.locator('.shell.drawer-open')).toHaveCount(0);
});

test('keys: h and s go to the pages, w to the workspaces and the arrows between them, [ hides the sidebar', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page, 'Add a half function');
  await start(page, 'Add clamp');
  await page.locator('body').click({ position: { x: 1, y: 1 } });

  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await page.keyboard.press('s');
  await expect(page).toHaveURL(`${symbiote.url}settings`);
  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  // Both cards listed before the keys, as in the card-focus test below: ArrowDown on the only
  // card stays there (on 8 workers, 2 of 32 runs failed on main; 0 of 64 once it waits).
  const buttons = sidenav(page).locator('.workspace-row .workspace-about');
  await expect(buttons).toHaveCount(2, POLL);

  // w: the first workspace's card takes the focus; the arrows move it; Enter opens it.
  await page.keyboard.press('w');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?branch=feature%2F/);

  // [ hides the sidebar whole (V119), kept across a reload; the toolbar brings it back.
  await page.locator('body').click({ position: { x: 600, y: 1 } });
  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await page.keyboard.press('[');
  await expect(sidenav(page)).toBeHidden();
  expect((await page.locator('.shell-main').boundingBox())?.x).toBe(0);
  await page.reload();
  await expect(page.locator('.commit').first()).toBeVisible();
  await expect(sidenav(page)).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(sidenav(page)).toBeVisible();
  expect((await sidenav(page).boundingBox())?.width ?? 0).toBeGreaterThan(200);
});

test('Settings at the sidenav’s bottom, under the workspaces, when the list scrolls too', async ({
  page,
}) => {
  const symbiote = await serve();
  // A short window: the workspaces' list scrolls, and Settings stays in view under it.
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto(`${symbiote.url}git`);
  for (const what of ['Add a half function', 'Add clamp', 'Add a sum', 'Add a max'])
    await start(page, what);
  const list = sidenav(page).locator('.sidenav-list');
  await expect(list.locator('.workspace-row')).toHaveCount(4, POLL);
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

  /** Its bottom at the sidenav's (inside its padding), and under the list. */
  const atTheBottom = async () => {
    const side = await sidenav(page).boundingBox();
    const link = await settingsLink(page).boundingBox();
    const shown = await list.boundingBox();
    if (!side || !link || !shown) throw new Error('Not drawn');
    expect(side.y + side.height - (link.y + link.height)).toBeLessThanOrEqual(12);
    expect(link.y).toBeGreaterThanOrEqual(shown.y + shown.height);
  };
  await atTheBottom();
  await settingsLink(page).click();
  await expect(page).toHaveURL(`${symbiote.url}settings`);
});

// A row cut under the words over it read as one word on another (V119): the list starts below them,
// and a hairline is its edge while it is scrolled.
test('a scrolled list of the sidebar ends at a hairline, clear of the words over it', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.setViewportSize({ width: 1440, height: 560 });
  await page.goto(`${symbiote.url}git`);
  for (const what of ['Add a half function', 'Add clamp', 'Add a sum', 'Add a max'])
    await start(page, what);
  // Set at each look: the list brings the picked row into view by itself too.
  const edge = (list: Locator, top: number) =>
    list.evaluate(async (list, top) => {
      list.scrollTop = top;
      await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      return getComputedStyle(list, '::before').backgroundColor;
    }, top);
  const none = 'rgba(0, 0, 0, 0)';

  const workspaces = sidenav(page).locator('.sidenav-list');
  await expect(workspaces.locator('.workspace-row')).toHaveCount(4, POLL);
  const words = await sidenav(page)
    .getByRole('heading', { name: 'Workspaces' })
    .evaluate((heading) => {
      const range = document.createRange();
      range.selectNodeContents(heading);
      return range.getBoundingClientRect().bottom;
    });
  expect((await workspaces.boundingBox())!.y).toBeGreaterThanOrEqual(words);
  await expect.poll(() => edge(workspaces, 0)).toBe(none);
  await expect.poll(() => edge(workspaces, 17)).not.toBe(none);

  await page.setViewportSize({ width: 1440, height: 480 });
  await page.goto(`${symbiote.url}settings`);
  const sections = page.locator('.page-sidebar-list');
  await expect(sections.getByRole('button', { name: 'Appearance' })).toBeAttached();
  await expect.poll(() => edge(sections, 0)).toBe(none);
  await expect.poll(() => edge(sections, 17)).not.toBe(none);
});

test('a card keeps the focus when its workspace moves to another group', async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page, 'Add a half function');
  await start(page, 'Add clamp');
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  // Both cards listed before the keys: under load the sidenav lists the second workspace a moment
  // after its start page closes, and ArrowDown on the only card stays there (on 8 workers, 4 of 64
  // runs failed with 1 card listed at the key; 0 of 64 once it waits).
  const buttons = sidenav(page).locator('.workspace-row .workspace-about');
  await expect(buttons).toHaveCount(2, POLL);

  // The second card, by the arrows; then its agent reports, and it needs you.
  await page.keyboard.press('w');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(buttons.nth(1)).toBeFocused();
  const branch = await page.evaluate(
    () => document.activeElement?.closest<HTMLElement>('.workspace-row')?.dataset.branch,
  );
  expect(branch).toMatch(/^feature\//);
  symbiote.report(branch as string, 'The plan');
  await expect(group(page, 'Waiting for you').locator(`[data-branch="${branch}"]`)).toBeVisible(
    POLL,
  );

  // Drawn anew in its new group, it still has the focus: the arrows go on from it.
  await expect(card(page, branch as string).locator('.workspace-about')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(card(page, branch as string).locator('.workspace-about')).not.toBeFocused();
  await expect(buttons.nth(1)).toBeFocused();
});

test('a workspace whose agent is still starting is at work, never "No agent" (fix/e2e-flakes)', async ({
  page,
}) => {
  const symbiote = await serve();
  // Claude Code's --bg takes 1.5 s, as under load: its record is there before its session is.
  symbiote.slowStarts(1_500);
  await page.goto(`${symbiote.url}git`);
  await start(page, 'Add a half function');
  const buttons = sidenav(page).locator('.workspace-row .workspace-about');
  await expect(buttons).toHaveCount(1, POLL);
  // Every state the sidenav shows while the second one starts.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as { seen?: string[] }).seen = seen;
    new MutationObserver(() => {
      const side = document.querySelector('.sidenav');
      for (const row of side?.querySelectorAll<HTMLElement>('.workspace-row[data-branch]') ?? []) {
        const group = row.closest('.workspace-group')?.getAttribute('aria-label') ?? '';
        seen.push(`${group}: ${row.textContent ?? ''}`);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await start(page, 'Add clamp');
  await expect(group(page, 'Working').locator('.workspace-row')).toHaveCount(2, POLL);
  // The start answered: the cards in the order they were started, both at work.
  await expect(buttons.first()).toContainText('Add a half function');
  const seen = await page.evaluate(() => (window as { seen?: string[] }).seen ?? []);
  expect(seen.filter((s) => s.startsWith('Not running') || s.includes('No agent'))).toEqual([]);
});

// The sidebar's top is the project's name alone (V88), without the S since V119: its tip and the
// link's name keep Symbiote's.
test("the sidenav's top names the project alone", async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  const brand = sidenav(page).locator('.sidenav-brand');
  const project = basename(symbiote.repo);
  await expect(brand).toHaveText(project);
  await expect(brand).toHaveAccessibleName(`Symbiote, ${project}`);
  await expect(brand.locator('img, svg')).toHaveCount(0);
});

test("each group is a name and a count; each row its state's sign (V93, V119)", async ({
  page,
}) => {
  const symbiote = await serve();
  // Done today shown (V91 folds Done by default, decision 859): this is about the rows' icons.
  await page.addInitScript(() => localStorage.setItem('symbiote.viewer.done', 'open'));
  // A merge in the queue, for the Merging group.
  // The list as this spec answers it: no stream (V94), the page polls.
  await noStream(page);
  await page.route('**/api/merges', (route) =>
    route.fulfill({
      json: {
        merges: [
          {
            id: 'm1',
            branch: 'feature/tidy-the-readme',
            head: symbiote.shas[1],
            into: 'main',
            title: 'Merge feature/tidy-the-readme: Tidy the README',
            state: 'checking',
            queued: new Date().toISOString(),
            updated: new Date().toISOString(),
            check: { commands: ['pnpm check'], source: 'package.json' },
          },
        ],
      },
    }),
  );
  await page.goto(`${symbiote.url}git`);
  await start(page, 'Add a half function');
  await start(page, 'Add clamp');
  await start(page, 'Add a double function');
  await start(page, 'Add a triple function');
  await start(page, 'Add zero');
  const rows = sidenav(page).locator('.workspace-row[data-branch]');
  await expect(rows).toHaveCount(5, POLL);
  const branches = await rows.evaluateAll((all) =>
    all.map((row) => (row as HTMLElement).dataset.branch ?? ''),
  );
  const [waiting, merged, toReview, , stopped] = branches.sort();
  // One waits for the person; one is merged into main; one is to review and one stopped (V48);
  // the fifth works.
  symbiote.report(waiting!, 'The plan');
  symbiote.commit(merged!, 'double.ts', 'export const double = (a: number) => a * 2;\n', 'Double');
  execFileSync('git', ['-C', symbiote.repo, 'merge', '-q', '--no-ff', '-m', 'Merge', merged!]);
  symbiote.commit(
    toReview!,
    'triple.ts',
    'export const triple = (a: number) => a * 3;\n',
    'Triple',
  );
  symbiote.session(toReview!, { state: 'done' });
  symbiote.session(stopped!, { state: 'stopped' });

  // Its sign by shape and colour (V119, decision 1257): what works turns, what waits for the person
  // is a dot in the accent, one that does not run an empty ring, what is done green.
  const signs = [
    ['Merging', 'wheel'],
    ['Waiting for you', 'sign-wait'],
    ['To review', 'sign-wait'],
    ['Not running', 'sign-idle'],
    ['Working', 'wheel'],
    ['Done today', 'sign-ok'],
  ] as const;
  for (const [name, sign] of signs) {
    // No group icon (decision 877): its name and its count.
    await expect(group(page, name).locator('h3 svg.icon:not(.chevron)')).toHaveCount(0, POLL);
    await expect(group(page, name).locator('h3 .group-count')).toHaveText('1');
    await expect(group(page, name).locator(`.ws-row-icon > .icon.${sign}`)).toBeVisible(POLL);
  }
  // The merges first, above Waiting for you, whatever waits (fix/merging-status).
  await expect(sidenav(page).locator('.workspace-group h3 .sidenav-label')).toHaveText(
    signs.map(([name]) => name),
  );
  // At work, its wheel turns.
  await expect(group(page, 'Working').locator('.ws-row-icon .icon.spin')).toHaveCSS(
    'animation-name',
    'icon-spin',
  );
});

test('the terminal fills the main area, down to the window’s end', async ({ page }) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  const screen = workspace(page, branch).locator('.xterm-rows');
  // The fake agent prints its terminal's size: [<columns>x<rows>], again on each resize.
  await expect(screen).toContainText(/\[\d+x\d+\]/, POLL);
  const size = async () =>
    [...((await screen.textContent()) ?? '').matchAll(/\[(\d+)x(\d+)\]/g)]
      .at(-1)
      ?.slice(1)
      .map(Number) ?? [0, 0];
  // Without the inspector beside it (V29d, V119; changes.spec measures it with it).
  await workspace(page, branch).getByRole('button', { name: 'Hide the inspector' }).click();
  // 120 x 46 of 8.4 x 18 px, 64 % of the window (V119; 117 x 37 and 50.5 % with the cards, bars and
  // margins that stood around it).
  await expect.poll(async () => (await size())[0], POLL).toBeGreaterThanOrEqual(120);
  expect((await size())[1]).toBeGreaterThanOrEqual(45);
  const box = await workspace(page, branch).locator('.xterm-screen').boundingBox();
  expect(((box?.width ?? 0) * (box?.height ?? 0)) / (1440 * 900)).toBeGreaterThan(0.62);
  // Down to the window's end: no bar of the window's or of its own under it.
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(900 - 24);
});

test('narrow: the sidebar is a drawer, closed once a workspace is picked', async ({ page }) => {
  const symbiote = await serve();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${symbiote.url}git`);
  await expect(sidenav(page)).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(sidenav(page)).toBeVisible();
  await start(page, 'Add a half function');
  const branch = 'feature/add-a-half-function';
  await expect(workspace(page, branch)).toBeVisible();
  await expect(sidenav(page)).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await pages(page).getByRole('link', { name: 'Git' }).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(sidenav(page)).toBeHidden();
});

test('narrow: a review opens its list from the toolbar, and w the workspaces', async ({ page }) => {
  const diff = await serveFixture('callers');
  running.push(diff);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(graphPage(diff.url));
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
  // Its list stands in the sidebar's place (V119): away here, over the page once asked for.
  const list = page.getByRole('navigation', { name: 'Review' });
  await expect(list).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(list).toBeVisible();
  // A click beside the drawer closes it.
  await page.locator('.shell-scrim').click({ position: { x: 370, y: 400 } });
  await expect(list).toBeHidden();
  // The pages and the workspaces are one key away, and Esc gives the page back.
  await page.keyboard.press('w');
  await expect(sidenav(page)).toBeVisible();
  await expect(pages(page).getByRole('link', { name: 'Git' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sidenav(page)).toBeHidden();
  await expect(list).toBeHidden();
});

test('old addresses: a workspace to its address today, the rest to the Overview', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}workspaces?branch=feature%2Fx`);
  await expect(page).toHaveURL(`${symbiote.url}?branch=feature%2Fx`);
  // A workspace that is not there: said in the main area.
  await expect(page.getByRole('main')).toContainText('No workspace feature/x');
  // The rest: the Overview, which the root opens (V91; Git before).
  await page.goto(`${symbiote.url}features`);
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  await page.goto(`${symbiote.url}workspaces`);
  await expect(page).toHaveURL(`${symbiote.url}overview`);
  // History's address before V66: Git, its scope kept.
  await page.goto(`${symbiote.url}history?scope=current`);
  await expect(page).toHaveURL(`${symbiote.url}git?scope=current`);
  await expect(page.getByRole('combobox', { name: 'Commits of' })).toHaveValue('current');
});

test("a review: its list in the sidebar's place, [ hides it, w shows the workspaces", async ({
  page,
}) => {
  const diff = await serveFixture('callers');
  running.push(diff);
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  await page.goto(graphPage(diff.url));
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 20_000 });
  // One column at the left (V119): the pages' strip of icons and the review's own list until then.
  // At the right what the change is (376 px); without it the canvas has 1,040 px of 1,440, 994
  // before.
  const list = page.getByRole('navigation', { name: 'Review' });
  const canvas = async () =>
    Math.round((await page.locator('.react-flow').boundingBox())?.width ?? 0);
  await expect(list).toBeVisible();
  await expect(sidenav(page)).toHaveCount(0);
  expect(await canvas()).toBe(664);
  await page.keyboard.press(']');
  await expect.poll(canvas).toBe(1040);

  // Hidden, the canvas has the whole window.
  await page.keyboard.press('[');
  await expect(list).toBeHidden();
  await expect.poll(canvas).toBe(1440);
  await page.keyboard.press('[');
  await expect(list).toBeVisible();
  await expect.poll(canvas).toBe(1040);

  // The pages and the workspaces in its place while w asked for them: Esc gives it back.
  await page.keyboard.press('w');
  await expect(sidenav(page)).toBeVisible();
  await expect(list).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(list).toBeVisible();
  await expect(sidenav(page)).toHaveCount(0);

  // A page picked there loads the shell.
  await page.keyboard.press('w');
  await pages(page).getByRole('link', { name: 'Git' }).click();
  await expect(page).toHaveURL(new URL('/git', diff.url).href);
  await expect(page.locator('.commit').first()).toBeVisible();
});

// fix/look-pass: asked for by the first thread, it came 2 or 3 frames after its words, which stood
// there as they are written meanwhile, `**Done**` and all.
test('what a thread’s Markdown is drawn with is read as the shell opens, on any page', async ({
  page,
}) => {
  const served = await serve();
  const read = page.waitForResponse(/\/marked[^/]*\.js$/, { timeout: 5_000 });
  await page.goto(`${served.url}git`);
  expect((await read).ok()).toBe(true);
});
