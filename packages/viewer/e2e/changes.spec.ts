import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// A workspace's changes (V29d): its branch's commits and files, and what its worktree has not
// committed, in the inspector at the right of its terminal.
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
const BRANCH = 'feature/add-a-half-function';
const sidenav = (page: Page) => page.getByRole('complementary', { name: 'Pages and workspaces' });
const workspace = (page: Page) => page.getByRole('region', { name: `Workspace ${BRANCH}` });
const panel = (page: Page) => workspace(page).getByRole('complementary', { name: 'Inspector' });
const toggle = (page: Page) =>
  workspace(page).getByRole('button', { name: /^(Hide|Show) the inspector$/ });
const said = (page: Page) => page.locator('.notices .notice-text');
const start = async (page: Page) => {
  await sidenav(page).getByRole('link', { name: 'New Workspace' }).click();
  const dialog = page.getByRole('region', { name: 'New Workspace' });
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await dialog.getByRole('textbox', { name: 'Goal' }).fill('Add a half function');
  await dialog.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  await expect(dialog).toBeHidden();
};
/** The size the fake agent last printed: its terminal's columns and rows. */
const lastSize = async (page: Page) => {
  const text = (await workspace(page).locator('.xterm-rows').textContent()) ?? '';
  const [, columns = '0', rows = '0'] = [...text.matchAll(/\[(\d+)x(\d+)\]/g)].at(-1) ?? [];
  return { columns: Number(columns), rows: Number(rows) };
};

test("lists the branch's commits and files and what is not committed; a file opens as its diff", async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page);
  await expect(panel(page)).toBeVisible();
  const commits = panel(page).getByRole('region', { name: 'Commits' });
  const files = panel(page).getByRole('region', { name: 'Files' });
  const loose = panel(page).getByRole('region', { name: 'Not committed' });
  await expect(commits).toContainText('None yet');
  await expect(commits).toContainText('Since main');

  symbiote.commit(BRANCH, 'half.ts', 'export const half = (n: number) => n / 2;\n', 'Add half');
  symbiote.commit(
    BRANCH,
    'src/half.test.ts',
    'import { half } from "../half";\nhalf(2);\n',
    'Test half',
  );
  writeFileSync(join(symbiote.folder(BRANCH), 'notes.md'), 'To do\n');
  // Read again with the list, every 5 s while its agent works.
  await expect(commits.getByRole('listitem')).toHaveCount(2, POLL);
  await expect(commits.getByRole('listitem').nth(0)).toContainText('Test half');
  await expect(commits.getByRole('listitem').nth(1)).toContainText('Add half');
  await expect(files.getByRole('heading')).toContainText('2');
  await expect(files.getByRole('heading')).toContainText('+3');
  const half = files.getByRole('button', { name: 'Open the changes to half.ts in VS Code' });
  await expect(half).toContainText('+1');
  await expect(
    files.getByRole('button', { name: 'Open the changes to src/half.test.ts in VS Code' }),
  ).toContainText('+2');
  await expect(
    loose.getByRole('button', { name: 'Open the changes to notes.md in VS Code' }),
  ).toContainText('New');

  await half.click();
  await expect(said(page)).toHaveText('Opened the changes to half.ts in VS Code');
  // A new file: nothing to compare it with, so the worktree's file alone, as it is.
  const folder = symbiote.folder(BRANCH);
  expect(symbiote.opened()).toEqual([[folder, join(folder, 'half.ts')]]);

  // Beside it the terminal keeps 43 % of the window, 84 columns of 8.4 px (V119: a toolbar in place of
  // the head, the tabs and the bar under it; 34.7 % and 80 columns before). Decision 186 said half.
  await expect.poll(async () => (await lastSize(page)).columns, POLL).toBeGreaterThan(0);
  const box = await workspace(page).locator('.xterm-screen').boundingBox();
  expect(((box?.width ?? 0) * (box?.height ?? 0)) / (1440 * 900)).toBeGreaterThan(0.42);
  expect((await lastSize(page)).columns).toBeGreaterThanOrEqual(82);
});

test("] and the toolbar's button hide it, kept across a reload; over the page where there is no room", async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page);
  await expect(panel(page)).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await toggle(page).click();
  await expect(panel(page)).toBeHidden();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  // The terminal takes the room back.
  await expect.poll(async () => (await lastSize(page)).columns, POLL).toBeGreaterThanOrEqual(124);

  await page.reload();
  await expect(workspace(page)).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(panel(page)).toBeHidden();
  // The terminal takes the focus once it is attached: wait for it, or on a loaded machine it
  // lands between the click below and `]`, which then goes to the agent (a merge check, V59).
  await expect(workspace(page).locator('.xterm-helper-textarea')).toBeFocused(POLL);
  // ] outside the terminal (in it, the key is the agent's).
  await workspace(page).getByRole('heading', { name: 'Add a half function' }).click();
  await page.keyboard.press(']');
  await expect(panel(page)).toBeVisible();

  // Under 1,280 px it goes, and opens over the page when asked for: the terminal keeps its width.
  await page.setViewportSize({ width: 1200, height: 720 });
  await expect(panel(page)).toBeHidden();
  const width = async () => (await workspace(page).locator('.xterm-screen').boundingBox())?.width;
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  const before = await width();
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  expect(await width()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
});

test('a file opens as its diff: the fork point against the worktree, a deleted file too, what is not committed against HEAD (V43)', async ({
  page,
}) => {
  const symbiote = await serve();
  await page.goto(`${symbiote.url}git`);
  await start(page);
  const files = panel(page).getByRole('region', { name: 'Files' });
  const loose = panel(page).getByRole('region', { name: 'Not committed' });
  const folder = symbiote.folder(BRANCH);
  const inFolder = (...args: string[]) =>
    execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8' }).trim();
  const fork = inFolder('rev-parse', 'main');
  const before = inFolder('show', 'main:src/math.ts');
  /** The last thing VS Code was asked to open, and its left side's text. */
  const last = () => {
    const args = symbiote.opened().at(-1) ?? [];
    return { args, left: readFileSync(args[2] ?? '', 'utf8') };
  };
  const copy = (sha: string, path: string) =>
    new RegExp(`\\${sep}revisions\\${sep}${sha}\\${sep}${path.replaceAll('/', `\\${sep}`)}$`);

  symbiote.commit(BRANCH, 'src/math.ts', `${before}\nexport const two = 2;\n`, 'Two');
  inFolder('rm', '-q', 'src/app.ts');
  inFolder('commit', '-q', '-m', 'No app');
  const tip = inFolder('rev-parse', 'HEAD');
  const math = files.getByRole('button', { name: 'Open the changes to src/math.ts in VS Code' });
  const app = files.getByRole('button', { name: 'Open the changes to src/app.ts in VS Code' });
  await expect(app).toContainText('Deleted', POLL);

  // The fork point's file against the worktree's own.
  await math.click();
  await expect(said(page)).toHaveText('Opened the changes to src/math.ts in VS Code');
  expect(last().args.slice(0, 2)).toEqual([folder, '--diff']);
  expect(last().args[2]).toMatch(copy(fork, 'src/math.ts'));
  expect(last().left).toBe(`${before}\n`);
  expect(last().args[3]).toBe(join(folder, 'src', 'math.ts'));
  // Deleted: a button too, against an empty side.
  await app.click();
  await expect(said(page)).toHaveText('Opened the changes to src/app.ts in VS Code');
  expect(last().args[2]).toMatch(copy(fork, 'src/app.ts'));
  expect(last().args[3]).toMatch(copy('empty', 'src/app.ts'));
  expect(readFileSync(last().args[3] ?? '', 'utf8')).toBe('');

  // Changed again, not committed: its row from HEAD; the branch's row now ends at the tip's.
  writeFileSync(join(folder, 'src', 'math.ts'), `${before}\nexport const three = 3;\n`);
  // A file written in a worktree is no trigger: the page's stream reads it at its 60 s safety
  // read (V94), or with a read already under way, which could land before the write
  // (fix-ci-green). Opened again, the page reads it.
  await page.reload();
  const changed = loose.getByRole('button', {
    name: 'Open the changes to src/math.ts in VS Code',
  });
  await expect(changed).toContainText('+1 −1', POLL);
  await changed.click();
  await expect.poll(() => last().args[2]).toMatch(copy(tip, 'src/math.ts'));
  expect(last().left).toBe(`${before}\nexport const two = 2;\n`);
  expect(last().args[3]).toBe(join(folder, 'src', 'math.ts'));
  const count = symbiote.opened().length;
  await math.click();
  await expect.poll(() => symbiote.opened().length).toBe(count + 1);
  expect(last().args[2]).toMatch(copy(fork, 'src/math.ts'));
  expect(last().args[3]).toMatch(copy(tip, 'src/math.ts'));
});

test('reviews the workspace against a branch picked in its changes, or where it started (V65)', async ({
  page,
}) => {
  const symbiote = await serve();
  const [first = ''] = symbiote.shas;
  execFileSync('git', ['-C', symbiote.repo, 'branch', '-q', 'older', first]);
  await page.goto(`${symbiote.url}git`);
  await start(page);
  const commits = panel(page).getByRole('region', { name: 'Commits' });
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (n: number) => n / 2;\n', 'Add half');
  await expect(commits.getByRole('listitem')).toHaveCount(1, POLL);

  const against = commits.getByRole('combobox', { name: 'Review against' });
  await expect(against).toHaveValue('');
  await expect(against.getByRole('option')).toHaveText(['main, where it started', 'main', 'older']);
  // Against older: main's last commit is the change too.
  await against.selectOption('older');
  await expect(commits.getByRole('listitem')).toHaveCount(2);
  await expect(against).toHaveValue('older');
  await expect(commits.getByRole('heading')).toContainText('Commits2');

  // Review opens from older's fork point.
  await workspace(page).getByRole('button', { name: 'Review', exact: true }).click();
  await page.waitForURL(/\/review\//);
  await expect
    .poll(async () => {
      const answer = await page.request.get(new URL('api/graph', page.url()).href);
      return answer.status() === 200
        ? ((await answer.json()) as { revisions: { from: string } }).revisions.from
        : null;
    }, POLL)
    .toBe(first);

  // Where it started again: its own commit only.
  await page.goBack();
  await expect(against).toHaveValue('older');
  await against.selectOption('');
  await expect(commits.getByRole('listitem')).toHaveCount(1);
});
