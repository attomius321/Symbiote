import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveCommits, type RunningCommits } from './symbiote.js';

// The Monitor (RM1): where the checkout's code is. The commits page's repository with a few more
// files committed: `app` holds most of the source, `lib` a little, tests and docs beside them;
// `notes` two long docs for the heat (RM2). `SYMBIOTE_CODE` is a stand-in for VS Code that
// writes what it was given.
let symbiote: RunningCommits;
const dir = mkdtempSync(join(tmpdir(), 'symbiote-e2e-monitor-'));
const log = join(dir, 'opened.jsonl');
const fake = join(dir, 'code');
const errors: string[] = [];

/** `n` lines of code, each a statement. */
const code = (n: number) =>
  Array.from({ length: n }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
/** `n` lines of Markdown, each an item. */
const items = (n: number) => Array.from({ length: n }, (_, i) => `- item ${i}`).join('\n') + '\n';

test.beforeAll(async () => {
  writeFileSync(
    fake,
    '#!/usr/bin/env node\n' +
      `require('node:fs').appendFileSync(${JSON.stringify(log)}, ` +
      "JSON.stringify(process.argv.slice(2)) + '\\n');\n",
  );
  chmodSync(fake, 0o755);
  symbiote = await serveCommits({ SYMBIOTE_CODE: fake });
  const files: Record<string, string> = {
    'app/big.ts': code(300),
    'app/mid.ts': code(120),
    'app/ui/view.ts': code(90),
    'app/ui/panel.ts': code(60),
    'lib/util.ts': code(40),
    'app/big.test.ts': code(200),
    'README.md': '# Notes\n\nText.\n',
    'notes/long.md': items(520),
    'notes/huge.md': items(1000),
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(symbiote.repo, path)), { recursive: true });
    writeFileSync(join(symbiote.repo, path), text);
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: symbiote.repo,
      stdio: 'pipe',
    });
  git('add', '--all');
  git('commit', '-q', '-m', 'More code');
});

test.afterAll(() => {
  symbiote.stop();
  rmSync(dir, { recursive: true, force: true });
});

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  rmSync(log, { force: true });
});

test.afterEach(() => expect(errors).toEqual([]));

const tile = (page: Page, id: string) => page.locator(`.monitor-tile[data-id="${id}"]`);
/** A folder's name, over its tiles: what its frame has of its own to click. */
const openFolder = (page: Page, id: string) => tile(page, id).click({ position: { x: 12, y: 10 } });
const row = (page: Page, name: string) =>
  page
    .locator('.monitor-row')
    .filter({ has: page.locator('.monitor-row-name', { hasText: name }) });
/** The toolbar's second line: how much is counted in the folder in view (V119). */
const counted = (page: Page) => page.locator('.monitor .page-line');
const details = (page: Page) => page.getByRole('region', { name: 'Details' });
/** A fact of the inspector's, by its name. */
const fact = (page: Page, name: string) =>
  details(page)
    .locator('dt')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .locator('+ dd');
const kinds = (page: Page) => page.getByRole('button', { name: /^What counts/ });
const kind = (page: Page, name: string) => page.getByRole('menuitemcheckbox', { name });
const ranked = (page: Page) => page.getByRole('combobox', { name: 'What to rank' });

test('m opens the Monitor: how much there is, the treemap and the ranked files', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit-subject').first()).toBeVisible();
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/\/monitor$/);
  await expect(page.getByRole('link', { name: /^Monitor/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page).toHaveTitle(/^Monitor · /);

  // Source only: app 570 lines, lib 40, and the commits page's own src/.
  await expect(counted(page)).toHaveText(/^\d{3} lines of source in \d+ files$/);
  await expect(tile(page, 'app')).toHaveClass(/type-frame/);
  await expect(tile(page, 'app/big.ts')).toContainText('300');
  await expect(tile(page, 'app/big.test.ts')).toHaveCount(0);
  await expect(page.locator('.monitor-row').first().locator('span span')).toHaveText([
    'big.ts',
    'app',
  ]);
  await expect(page.locator('.monitor-half')).toHaveCount(1);

  // Nothing pointed at: the folder in view, where most of its code is, and the commit counted.
  await expect(details(page).getByRole('heading')).toHaveText('All files');
  await expect(fact(page, 'Half of it')).toHaveText(/^in \d+ files, \d+\s%\sof them$/);
  await expect(fact(page, 'Most in')).toHaveText(/^app, \d+\s%$/);
  await expect(fact(page, 'Commit')).toHaveText(/^main, [0-9a-f]{7}$/);

  // Hovering a tile gives its numbers and lights its row, and the other way round.
  await tile(page, 'app/big.ts').hover();
  await expect(details(page).getByRole('heading')).toHaveText('big.ts');
  await expect(fact(page, 'Folder')).toHaveText('app');
  await expect(fact(page, 'Lines')).toHaveText('300');
  await expect(row(page, 'big.ts')).toHaveClass(/hovered/);
  await ranked(page).selectOption('In this folder');
  await row(page, 'lib').hover();
  await expect(tile(page, 'lib')).toHaveClass(/hovered/);
  await expect(details(page).getByRole('heading')).toHaveText('lib');
});

test('goes into a folder and back: a click, the path, Backspace and the browser', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}monitor`);
  await openFolder(page, 'app');
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  const title = page.locator('.monitor').getByRole('heading', { level: 1 });
  await expect(title).toHaveText('app');
  const crumbs = page.getByRole('navigation', { name: 'Folder in view' });
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText('app');
  await expect(counted(page)).toHaveText('570 lines of source in 4 files');
  await expect(tile(page, 'app/ui')).toBeVisible();

  await openFolder(page, 'app/ui');
  await expect(page).toHaveURL(/\/monitor\?path=app%2Fui$/);
  await expect(title).toHaveText('ui');
  await expect(counted(page)).toHaveText('150 lines of source in 2 files');

  await page.keyboard.press('Backspace');
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  await crumbs.getByRole('button', { name: 'All files' }).click();
  await expect(page).toHaveURL(/\/monitor$/);
  await expect(title).toHaveText('Monitor');
  await page.goBack();
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText('app');
});

// V119: several kinds count at once, in a menu under a button that says which.
test('counts the kinds turned on: Tests added, Source taken off', async ({ page }) => {
  await page.goto(`${symbiote.url}monitor?path=app`);
  await expect(kinds(page)).toHaveText('Source');
  await kinds(page).click();
  await expect(kind(page, 'Source')).toHaveAttribute('aria-checked', 'true');
  await expect(kind(page, 'Tests')).toHaveAttribute('aria-checked', 'false');
  // The menu stays while its checks change: three kinds are three clicks.
  await kind(page, 'Tests').click();
  await expect(kind(page, 'Tests')).toHaveAttribute('aria-checked', 'true');
  await expect(kinds(page)).toHaveText('Source and Tests');
  await expect(tile(page, 'app/big.test.ts')).toHaveClass(/kind-test/);
  await expect(counted(page)).toHaveText('770 lines of source and tests in 5 files');
  await kind(page, 'Source').click();
  await expect(counted(page)).toHaveText('200 lines of tests in 1 file');
  await kind(page, 'Tests').click();
  await expect(kinds(page)).toHaveText('No Kinds');
  // Escape closes the menu and stays in the folder.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  const map = page.getByRole('region', { name: 'The map' });
  await expect(map.getByRole('heading')).toHaveText('No kind of file is on');
  await expect(map).toContainText('Pick the kinds of file to count in the toolbar.');
});

test('a file picked keeps its numbers, ranks by keyboard, and opens in VS Code', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}monitor?path=app`);
  await tile(page, 'app/mid.ts').click();
  await expect(tile(page, 'app/mid.ts')).toHaveClass(/selected/);
  await expect(row(page, 'mid.ts')).toHaveAttribute('aria-current', 'true');
  await page.mouse.move(0, 0);
  await expect(details(page).getByRole('heading')).toContainText('mid.ts');
  await expect(fact(page, 'Language')).toHaveText('TypeScript');
  await details(page).getByRole('button', { name: 'Open in VS Code' }).click();
  await expect(details(page).getByRole('status')).toHaveText('Opened.');
  const opened = readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as string[]);
  expect(opened.at(-1)).toContain(`${join(symbiote.repo, 'app/mid.ts')}:1:1`);

  // The list: the arrows move between rows (big.ts 300, ui 150, mid.ts 120), Enter on a folder
  // goes in.
  await expect(page.locator('.monitor-row-name')).toHaveText([
    'big.ts',
    'mid.ts',
    'view.ts',
    'panel.ts',
  ]);
  await ranked(page).selectOption('In this folder');
  await row(page, 'big.ts').focus();
  await page.keyboard.press('ArrowDown');
  await expect(row(page, 'ui')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(row(page, 'mid.ts')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/monitor\?path=app%2Fui$/);
  await page.keyboard.press('Escape');
});

// RM2 (decision 332): a file's colour by its own lines of code, the same steps at every folder; one
// hue in three steps (V119, decision 1256).
test('colours a file by its lines: from 250, from 500 and from 1,000', async ({ page }) => {
  await page.goto(`${symbiote.url}monitor?path=app`);
  const legend = page.getByRole('group', { name: 'Lines in a file' });
  await expect(legend).toHaveText(/Under 250.*250.*500.*1,000 or more/);
  await expect(tile(page, 'app/big.ts')).toHaveClass(/\bheat-1\b/);
  await expect(tile(page, 'app/mid.ts')).not.toHaveClass(/\bheat-/);
  await expect(tile(page, 'app/mid.ts')).toHaveClass(/kind-source/);

  // Docs on: the long notes are the two stronger steps.
  await page.goto(`${symbiote.url}monitor?path=notes`);
  await kinds(page).click();
  await kind(page, 'Docs').click();
  await page.keyboard.press('Escape');
  await expect(tile(page, 'notes/long.md')).toHaveClass(/\bheat-2\b/);
  await expect(tile(page, 'notes/huge.md')).toHaveClass(/\bheat-3\b/);

  // Kind gives RM1's picture back: the kinds' fills and their legend, no heat.
  const colour = page.getByRole('group', { name: 'Colour' });
  await expect(colour.getByRole('button', { name: 'Lines' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await colour.getByRole('button', { name: 'Kind' }).click();
  await expect(tile(page, 'notes/huge.md')).toHaveClass(/kind-docs/);
  await expect(tile(page, 'notes/huge.md')).not.toHaveClass(/\bheat-/);
  await expect(legend).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Kind of file' })).toHaveText(/Source.*Docs/);
});

// RM2 (decisions 334, 335): the folder in view is the heading, with Back before it; a section
// lights up under the pointer.
test('goes back up: the Back button, Escape once nothing is picked, and Backspace', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}monitor`);
  await tile(page, 'app/big.ts').hover();
  await expect(tile(page, 'app')).toHaveClass(/\blit\b/);
  await expect(tile(page, 'lib')).not.toHaveClass(/\blit\b/);
  // Nothing is above all files: no Back (V119).
  await expect(page.locator('.monitor').getByRole('button', { name: /^Back/ })).toHaveCount(0);

  await page.goto(`${symbiote.url}monitor?path=app%2Fui`);
  const back = page.getByRole('button', { name: 'Back to app' });
  await expect(back).toHaveAttribute('data-tip', 'Back to app');
  await expect(back).toHaveAttribute('data-tip-keys', 'Backspace');
  await back.click();
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  await expect(page.getByRole('button', { name: 'Back to All files' })).toBeEnabled();

  // Escape lets go of the file picked first, then goes up.
  await tile(page, 'app/mid.ts').click();
  await expect(tile(page, 'app/mid.ts')).toHaveClass(/selected/);
  await page.keyboard.press('Escape');
  await expect(tile(page, 'app/mid.ts')).not.toHaveClass(/selected/);
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/monitor$/);

  // Backspace, with the list's pop-up still in focus after a pick in it.
  await page.goto(`${symbiote.url}monitor?path=app%2Fui`);
  await expect(page.locator('.monitor-crumbs [aria-current="page"]')).toHaveText('ui');
  await ranked(page).focus();
  await ranked(page).selectOption('In this folder');
  await page.keyboard.press('Backspace');
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
});

// V119: the numbers are the page's inspector. Hidden, the map has its room and each tile says its own.
test('] hides the numbers, for the next visit too, and a tile then says its own', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}monitor?path=app`);
  const numbers = page.getByRole('complementary', { name: 'Numbers' });
  const map = page.locator('.monitor-map');
  await expect(numbers).toBeVisible();
  await expect(tile(page, 'app/big.ts')).not.toHaveAttribute('data-tip', /./);
  const beside = (await map.boundingBox())!.width;
  await page.keyboard.press(']');
  await expect(numbers).toHaveCount(0);
  await expect.poll(async () => (await map.boundingBox())!.width).toBe(beside + 400);
  await expect(tile(page, 'app/big.ts')).toHaveAttribute('data-tip', 'big.ts\n300 lines');
  await page.reload();
  await expect(tile(page, 'app/big.ts')).toBeVisible();
  await expect(numbers).toHaveCount(0);
  await page.getByRole('button', { name: 'Show the inspector' }).click();
  await expect(numbers).toBeVisible();
});

test('in a narrow window a pick opens the numbers over the map, and Escape closes them first', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto(`${symbiote.url}monitor?path=app`);
  const numbers = page.getByRole('complementary', { name: 'Numbers' });
  await expect(tile(page, 'app/big.ts')).toBeVisible();
  await expect(numbers).toHaveCount(0);
  await tile(page, 'app/big.ts').click();
  await expect(numbers).toBeVisible();
  await expect(fact(page, 'Lines')).toHaveText('300');
  await page.keyboard.press('Escape');
  await expect(numbers).toHaveCount(0);
  await expect(tile(page, 'app/big.ts')).toHaveClass(/selected/);
  await page.keyboard.press('Escape');
  await expect(tile(page, 'app/big.ts')).not.toHaveClass(/selected/);
  await expect(page).toHaveURL(/\/monitor\?path=app$/);
});

// V56, V72 (decision 509), V119: the page frame's toolbar, its title 16 px in with what is counted
// under it, what counts and the colour its actions, the inspector's button last; while the files are
// read and when they cannot be, the toolbar stands.
test('the toolbar: the title, what is counted under it, the views at the right', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}monitor`);
  await expect(counted(page)).toContainText('lines of source in');
  const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;
  const main = await box(page.locator('.shell-main'));
  const title = await box(page.getByRole('heading', { name: 'Monitor', exact: true }));
  // Its words: the line has 2 px around them for a focus ring.
  const line = await counted(page).evaluate((el) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    const { x, y } = words.getBoundingClientRect();
    return { x, y };
  });
  const toggle = await box(page.getByRole('button', { name: 'Hide the inspector' }));
  const colour = await box(page.getByRole('group', { name: 'Colour' }));
  expect(Math.round(title.x - main.x)).toBe(16);
  expect(Math.round(line.x - main.x)).toBe(16);
  expect(line.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(Math.round(main.x + main.width - (toggle.x + toggle.width))).toBe(12);
  expect(colour.x + colour.width).toBeLessThan(toggle.x);
});

test('keeps its toolbar while the files are read and when they cannot be', async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/monitor', async (route) => {
    await asked;
    await route.fulfill({ status: 500, contentType: 'text/plain', body: 'HEAD is no commit yet' });
  });
  await page.goto(`${symbiote.url}monitor`);
  const title = page.getByRole('heading', { name: 'Monitor', exact: true, level: 1 });
  await expect(page.getByText('Reading the commit’s files…')).toBeVisible();
  await expect(title).toBeVisible();
  answer();
  const failed = page.getByRole('alert');
  await expect(failed.getByRole('heading')).toHaveText('The files cannot be read');
  await expect(failed).toContainText('HEAD is no commit yet');
  await expect(title).toBeVisible();
});
