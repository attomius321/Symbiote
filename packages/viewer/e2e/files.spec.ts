import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { keepPageKey } from './page-key.js';
import { finishPanel, finishReview, showSide } from './review-page.js';
import { serveAgentBranch, servePullRequest, wholeFirst, type RunningAgent } from './symbiote.js';

// The Files page (V60): a review opens on the changed files; a click shows a file's diff, and a
// click on one of its lines writes a comment there, one of the review's. Each test gets its own
// repository: reviews write into it.
let symbiote: RunningAgent;
const errors: string[] = [];

/** The agent's branch with a note beside its two functions: a file no symbol holds. */
const NOTES = ['# Notes', '', 'Square and cube, for the totals.', 'Half comes later.', ''].join(
  '\n',
);

test.beforeEach(async ({ page }) => {
  symbiote = await serveAgentBranch();
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: symbiote.repo,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: 'Agent',
        GIT_AUTHOR_EMAIL: 'agent@example.com',
        GIT_COMMITTER_NAME: 'Agent',
        GIT_COMMITTER_EMAIL: 'agent@example.com',
      },
    });
  git('checkout', '-q', 'agent');
  mkdirSync(join(symbiote.repo, 'docs'));
  writeFileSync(join(symbiote.repo, 'docs/notes.md'), NOTES);
  git('add', 'docs/notes.md');
  git('commit', '-q', '-m', 'Agent: notes');
  git('checkout', '-q', 'main');
  // An edit made just before a reload is sent as the page goes, with the key its storage holds.
  await keepPageKey(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const reviewFile = () =>
  join(symbiote.repo, 'symbiote', 'reviews', 'agent', 'reviewer@example.com.json');
const fileRow = (page: Page, path: string) =>
  page.getByRole('button', { name: `Show the changes to ${path}` });
/** A file in the list, with what is under it: its findings and its comments (V119). */
const fileItem = (page: Page, path: string) =>
  page.locator('.files-item', { has: fileRow(page, path) });
const diff = (page: Page) => page.getByRole('table', { name: /^Diff of / });
const line = (page: Page, text: string) => diff(page).getByRole('row').filter({ hasText: text });

test('opens a review on its files; a comment on a line of a note is recorded with its place', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}review/agent/`);
  // The review's list, on its files (V119): the changes are its other side.
  const files = page.getByRole('navigation', { name: 'Review' });
  await expect(files.getByRole('tab', { selected: true })).toHaveText('Files');
  await expect(page.locator('.page-switch .scope.active')).toHaveText('Files');
  await expect(page.locator('.react-flow')).toHaveCount(0);

  // Every changed file, as a workspace lists them: the note has no symbol.
  await expect(page.locator('.files-list .changes-file')).toHaveCount(2);
  await expect(fileRow(page, 'docs/notes.md')).toContainText('notes.mddocs+4 −0');
  await expect(fileRow(page, 'src/math.ts')).toContainText('math.tssrc+8 −0');
  // Code first, the note last (V102, decision 973); the first is open.
  await expect(fileRow(page, 'src/math.ts')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.file-path')).toHaveText('src/math.ts');
  await fileRow(page, 'docs/notes.md').click();
  await expect(fileRow(page, 'docs/notes.md')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.file-path')).toHaveText('docs/notes.md');
  await expect(page.locator('.file-words')).toHaveText('Added');
  await expect(diff(page).getByRole('row')).toHaveCount(4);

  // A click on a line opens a comment box under it.
  await line(page, 'Half comes later.').click();
  const box = page.getByRole('textbox', { name: 'Comment' });
  await expect(box).toBeFocused();
  await expect(page.locator('.file-comment-form .comment-on')).toHaveText(
    'on line 4 of docs/notes.md',
  );
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await line(page, 'Half comes later.').click();
  await page.keyboard.type('When?');
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.file-comments .draft-body')).toHaveText('When?');
  await expect(page.locator('.file-comments .draft-where')).toContainText('You on this line');
  // The text beam over what is read and copied, where the window's pointer is the arrow (V119).
  await expect(page.locator('.file-comments .draft-body')).toHaveCSS('cursor', 'auto');
  await expect(diff(page).locator('.text').first()).toHaveCSS('cursor', 'auto');

  // The list has it under its file, by its place (V119); Finish Review counts it and records it.
  const row = fileItem(page, 'docs/notes.md').locator('.draft-row');
  await expect(row).toHaveText('When?');
  await expect(row.getByRole('button', { name: 'Your comment on docs/notes.md:4' })).toBeVisible();
  // Its words end before the button that deletes it, there while the row is under the pointer (V119).
  const words = (await row.locator('.draft-body').boundingBox())!;
  const remove = (await row.getByRole('button', { name: /^Delete comment/ }).boundingBox())!;
  expect(words.x + words.width).toBeLessThanOrEqual(remove.x);
  await expect((await finishPanel(page)).locator('.finish-foot')).toContainText(
    '1 comment drafted',
  );
  await finishReview(page, 'Comment');
  await expect(page.locator('.finished')).toContainText('Comments recorded');
  const verdicts = () =>
    existsSync(reviewFile())
      ? (JSON.parse(readFileSync(reviewFile(), 'utf8')) as { verdicts: unknown[] }).verdicts
      : [];
  await expect.poll(() => verdicts().length).toBe(1);
  expect(verdicts()[0]).toMatchObject({
    event: 'comment',
    comments: [
      { body: 'When?', side: 'head', path: 'docs/notes.md', line: 4, code: 'Half comes later.' },
    ],
  });
  expect(verdicts()[0]).not.toHaveProperty('comments.0.symbol');
});

test('a comment on the last line in view opens whole, with its buttons (V119)', async ({
  page,
}) => {
  // Seven of its 11 lines have room: the form of the seventh would open under the window's edge.
  await page.setViewportSize({ width: 1440, height: 260 });
  await page.goto(`${symbiote.url}review/agent/`);
  await expect(diff(page).getByRole('row')).toHaveCount(11);
  await diff(page).getByRole('row').nth(6).click();
  await expect(page.getByRole('textbox', { name: 'Comment' })).toBeFocused();
  for (const name of ['Cancel', 'Add Comment'])
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
});

test("a comment in a function names it, and the Graph page shows it in the symbol's panel", async ({
  page,
}) => {
  await page.goto(`${symbiote.url}review/agent/`);
  // It opens on the code (V102); j shows the note after it, k the code again.
  await expect(page.locator('.file-path')).toHaveText('src/math.ts');
  await page.keyboard.press('j');
  await expect(page.locator('.file-path')).toHaveText('docs/notes.md');
  await page.keyboard.press('k');
  await expect(page.locator('.file-path')).toHaveText('src/math.ts');
  await expect(fileRow(page, 'src/math.ts')).toHaveAttribute('aria-current', 'true');

  // The function before the change is folded but its last three lines; a click opens the rest.
  const fold = diff(page).getByRole('button', { name: '4 unchanged lines' });
  // A button of its own among the lines: 24 px at least to press (decision 766).
  expect((await fold.boundingBox())?.height).toBeGreaterThanOrEqual(24);
  await expect(fold).toBeVisible();
  await expect(diff(page).getByRole('row')).toHaveCount(11);
  await fold.click();
  await expect(diff(page).getByRole('row')).toHaveCount(15);

  // An unchanged line takes a comment on a branch review, on its head side.
  await line(page, 'return a + b;').click();
  await expect(page.locator('.file-comment-form .comment-on')).toHaveText(
    'on line 2 of src/math.ts',
  );
  // A line in square: the comment is about square.
  await line(page, 'return a * a;').first().click();
  await page.keyboard.type('Why not a ** 2?');
  await page.getByRole('button', { name: 'Add comment' }).click();
  await expect(page.locator('.file-comments .draft-where')).toContainText('You on square');

  // g: the Graph page, kept on reload; the comment is in square's panel.
  await page.keyboard.press('g');
  await expect(page).toHaveURL(/\/review\/agent\/\?view=graph$/);
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.page-switch .scope.active')).toHaveText('Graph');
  await showSide(page, 'Files');
  await page.getByRole('button', { name: 'Your comment on square' }).click();
  const panel = page.getByRole('complementary', { name: 'Symbol detail' });
  await expect(panel.locator('.draft-body')).toHaveText('Why not a ** 2?');

  // The switch: back to Files, the address without the page.
  await page.locator('.page-switch').getByRole('tab', { name: 'Files' }).click();
  await expect(page).toHaveURL(/\/review\/agent\/$/);
  await expect(page.locator('.file-path')).toBeVisible();
});

test('in a review, Esc closes the box a clicked line opened, and g shows its symbol', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}review/agent/`);
  await line(page, 'return a * a;').first().click();
  await expect(page.locator('.file-comment-form textarea')).toBeFocused();
  // The box takes the keys: a g is a letter there.
  await page.keyboard.press('g');
  await expect(page.locator('.file-comment-form textarea')).toHaveValue('g');
  await page.keyboard.press('Escape');
  await expect(page.locator('.file-comment-form')).toHaveCount(0);
  await page.keyboard.press('g');
  await expect(page.locator('.page-switch .scope.active')).toHaveText('Graph');
  await expect(page.locator('.panel-title')).toHaveText('square');
});

test('under symbiote pr, only changed lines take a comment, posted on the forge', async ({
  page,
}) => {
  const pr = await servePullRequest('callers');
  try {
    await page.goto(pr.url);
    await expect(page.locator('.files-list .changes-file')).toHaveCount(1);
    await expect(page.locator('.file-path')).toHaveText('src/math.ts');
    // Unchanged lines are not offered: the forge takes only lines of its own hunks.
    await expect(diff(page).locator('.row-same.pickable')).toHaveCount(0);
    await expect(diff(page).locator('.row-add.pickable').first()).toBeVisible();
    await diff(page).locator('.row-add').first().click();
    await page.keyboard.type('Named well.');
    await page.keyboard.press('Control+Enter');
    await expect(page.getByRole('button', { name: 'Finish Review…' })).toBeVisible();
    const finish = await finishPanel(page);
    await finish.getByRole('button', { name: 'Submit to GitHub' }).click();
    await expect(page.locator('.posted')).toContainText('Review posted');
    const posted = pr.requests.filter((r) => r.method === 'POST');
    expect(posted).toHaveLength(1);
    expect(posted[0]?.body).toMatchObject({
      comments: [{ path: 'src/math.ts', side: 'RIGHT', body: 'Named well.' }],
    });
  } finally {
    pr.stop();
  }
});

test('the Files and Graph switch stays put between the two pages (V76c)', async ({ page }) => {
  const pageSwitch = page.locator('.page-switch');
  const at = async () => {
    const own = (await pageSwitch.boundingBox())!;
    return { x: Math.round(own.x), y: Math.round(own.y) };
  };
  // The whole change first (V109): this spec starts from it, not from the riskiest finding. With a pick, the panel narrows
  // the head at 820 and moves the switch 100 px, on main too.
  await wholeFirst(page);
  await page.goto(`${symbiote.url}review/agent/`);
  // The switch is there while the change is analyzed too (V90): measured once it is.
  await expect(page.locator('.file-path')).toBeVisible();
  await expect(page.locator('.analysis-state')).toHaveCount(0);
  for (const width of [1440, 820, 700]) {
    await page.setViewportSize({ width, height: 900 });
    await pageSwitch.getByRole('tab', { name: 'Files' }).click();
    await expect(pageSwitch.locator('.scope.active')).toHaveText('Files');
    const files = await at();
    // The toolbar has the same tracks on both (V119): what the graph shows is on its canvas.
    await pageSwitch.getByRole('tab', { name: 'Graph' }).click();
    await expect(pageSwitch.locator('.scope.active')).toHaveText('Graph');
    await expect(page.getByRole('button', { name: 'Show', exact: true })).toBeVisible();
    expect({ width, ...(await at()) }).toEqual({ width, ...files });
  }
});

// V90 (decisions 842-844): a file viewed is a mark by its blob, in the review; a comment under its
// line is written again with Edit; Ctrl+Enter in the summary finishes the review.
test('marks a file viewed by its version, edits a comment, finishes from the summary', async ({
  page,
}) => {
  const marks = () =>
    existsSync(reviewFile())
      ? (JSON.parse(readFileSync(reviewFile(), 'utf8')) as { marks: Record<string, string> }).marks
      : {};
  await page.goto(`${symbiote.url}review/agent/`);
  await expect(page.locator('.file-position')).toHaveText('1 of 2');
  await expect(page.getByRole('button', { name: 'The file before' })).toBeDisabled();
  await page.getByRole('button', { name: 'The file after' }).click();
  await expect(page.locator('.file-path')).toHaveText('docs/notes.md');
  await expect(page.locator('.file-position')).toHaveText('2 of 2');
  await expect(page.getByRole('button', { name: 'The file after' })).toBeDisabled();
  await page.getByRole('button', { name: 'The file before' }).click();
  await expect(page.locator('.file-path')).toHaveText('src/math.ts');
  await expect(page.locator('.file-position')).toHaveText('1 of 2');
  // The file shown is the picked row; none is viewed yet.
  await expect(fileRow(page, 'src/math.ts')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.files-state.viewed')).toHaveCount(0);

  const viewed = page.getByRole('checkbox', { name: 'Viewed' });
  await expect(viewed).not.toBeChecked();
  await viewed.check();
  await expect(fileItem(page, 'src/math.ts').locator('.files-state')).toHaveClass(/viewed/);
  const blob = execFileSync('git', ['rev-parse', 'agent:src/math.ts'], {
    cwd: symbiote.repo,
    encoding: 'utf8',
  }).trim();
  await expect.poll(() => marks()['file:src/math.ts']).toBe(blob);
  // `v` unmarks it, and marks it again.
  await page.keyboard.press('v');
  await expect(viewed).not.toBeChecked();
  await expect.poll(() => marks()['file:src/math.ts']).toBeUndefined();
  await page.keyboard.press('v');
  await expect(viewed).toBeChecked();

  // A comment, written again with Edit.
  await line(page, 'export function cube').click();
  await page.keyboard.type('Firts');
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.file-comments .draft-body')).toHaveText('Firts');
  await page.getByRole('button', { name: /^Edit comment/ }).click();
  const box = page.getByRole('textbox', { name: 'Comment' });
  await expect(box).toHaveValue('Firts');
  await box.fill('First');
  await page.getByRole('button', { name: 'Save Comment' }).click();
  await expect(page.locator('.file-comments .draft-body')).toHaveText(['First']);

  // Viewed is kept: a reload shows it.
  await page.reload();
  await fileRow(page, 'src/math.ts').click();
  await expect(viewed).toBeChecked();

  // Ctrl+Enter in the summary finishes the review.
  const finish = await finishPanel(page);
  await finish.getByRole('radio', { name: 'Request changes' }).check();
  await finish.getByRole('textbox', { name: 'Review summary' }).fill('One typo.');
  await finish.getByRole('textbox', { name: 'Review summary' }).press('Control+Enter');
  await expect(page.locator('.finished')).toBeVisible();
  const verdicts = () =>
    existsSync(reviewFile())
      ? (JSON.parse(readFileSync(reviewFile(), 'utf8')) as { verdicts: unknown[] }).verdicts
      : [];
  await expect.poll(() => verdicts().length).toBe(1);
  expect(verdicts()[0]).toMatchObject({
    event: 'request-changes',
    summary: 'One typo.',
    comments: [{ body: 'First', path: 'src/math.ts' }],
  });
});
