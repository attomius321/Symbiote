import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ToCheckAnswer, Verdict } from '@symbiote/core';
import { keepPageKey } from './page-key.js';
import { finishPanel } from './review-page.js';
import { commitOn, serveCheckedBranch, type RunningChecked } from './symbiote.js';
import { CART, done, FILES, place, PLACES } from './to-check-data.js';

// To Check (V120): the first page of a branch's review once Symbiote broke its change's code and
// some of it went unnoticed.
let symbiote: RunningChecked;
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  symbiote = await serveCheckedBranch(FILES, done());
  await keepPageKey(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const review = (view = '') => `${symbiote.url}review/agent/${view}`;
const list = (page: Page) => page.getByRole('navigation', { name: 'To Check' });
const pages = (page: Page) => page.getByRole('tablist', { name: 'Page' });
const shown = (page: Page) => page.getByRole('region', { name: 'To check' });
const counts = (page: Page) => page.locator('.check-counts');

/** The review opened, its first place there: a key pressed sooner has nothing to answer. */
async function open(page: Page) {
  await page.goto(review());
  await expect(shown(page).getByRole('heading', { level: 2 })).toHaveText('total');
}

test('opens on the code no test holds, one place at a time', async ({ page }) => {
  await page.goto(review());
  await expect(pages(page).getByRole('tab')).toHaveText(['To Check4', 'Files', 'Graph']);
  await expect(pages(page).getByRole('tab', { selected: true })).toHaveText(/To Check/);
  await expect(counts(page)).toContainText('3 lines to check');
  await expect(counts(page)).toContainText('14 held by tests');
  await expect(counts(page)).toContainText('21 words, types and looks');

  // The list: file by file, a line a place, then the tests.
  await expect(list(page).locator('.list-group')).toHaveText(['cart.ts', 'label.ts']);
  await expect(list(page).getByRole('button')).toHaveText([
    'sum > 10012',
    'line.price * line.count11',
    'count === 15',
    'Older tests, changed1',
    'New tests2',
  ]);
  const place = shown(page);
  await expect(place.getByRole('heading', { level: 2 })).toHaveText('total');
  await expect(place.locator('.check-place')).toContainText('cart.ts, line 12');
  // Its code, what was broken marked in it.
  await expect(place.locator('.check-rows .row')).toHaveCount(7);
  await expect(place.locator('.check-rows mark')).toHaveText('sum > 100');
  await expect(place).toContainText('Symbiote broke the marked code on purpose. No test failed.');
  await expect(place.getByRole('row').filter({ hasText: 'with >= for >' })).toContainText('2');

  // What Symbiote saw itself stands beside it: what is wrong first.
  const checked = page.getByRole('complementary', { name: 'Symbiote checked' });
  await expect(checked.locator('.check-facts > li').first()).toContainText(
    '1 of 86 browser tests fails',
  );
  await expect(checked).toContainText('Types fit, at every caller');
});

test('says in words, not as code, that no test runs a file, and which tests had no say', async ({
  page,
}) => {
  const words = 'No passing unit test runs this file';
  const absent = ['test/shop/db.test.ts', 'test/cart/db.test.ts'];
  const away = { unit: true as const, silent: true as const, absent };
  const file = place('file', { ...away, file: true, gist: words, tries: [], marks: [] });
  const late = done({ places: [file, ...PLACES] })(symbiote.base, symbiote.head);
  const { result } = late;
  if (result)
    result.facts.browser = { tests: 86, failed: [], why: 'Symbiote stops after an hour.' };
  symbiote.keep(late);
  await page.goto(review());
  const face = (at: Locator) => at.evaluate((el) => getComputedStyle(el).fontFamily);
  const text = await face(page.locator('body'));
  const name = (label: string) => list(page).locator('.list-name', { hasText: label });
  await expect(shown(page)).toContainText('No passing unit test runs this file.');
  await expect(shown(page)).toContainText(
    'Tests that use this file did not pass in Symbiote’s copy: shop/db.test.ts, cart/db.test.ts.',
  );
  expect(await face(name(words))).toBe(text);
  expect(await face(name('count === 1'))).not.toBe(text);
  expect(await face(page.getByText('Symbiote stops after an hour.'))).toBe(text);
});

test('ends a long name with "…" in the list and beside it, and keeps its lines in view', async ({
  page,
}) => {
  const gist = "agent, typeof agent === 'object', set === undefined, Array.isArray(value)";
  const long = place('long', { gist, from: 10, to: 12, lines: 3 });
  const answer = done({ places: [long, ...PLACES] })(symbiote.base, symbiote.head);
  const name = 'marks a file viewed by its version, edits a comment, finishes from the summary';
  if (answer.result)
    answer.result.facts.browser = {
      tests: 86,
      failed: [{ path: 'e2e/files.spec.ts', line: 230, name }],
    };
  symbiote.keep(answer);
  await page.goto(review());
  const row = list(page).getByRole('button', { name: gist });
  await expect(row).toBeVisible();
  const right = async (at: Locator) => {
    const box = await at.boundingBox();
    return (box?.x ?? 0) + (box?.width ?? Infinity);
  };
  const inside = await right(list(page));
  expect(await right(row)).toBeLessThan(inside);
  expect(await right(row.locator('.list-end'))).toBeLessThan(inside);
  const checked = page.getByRole('complementary', { name: 'Symbiote checked' });
  expect(await right(checked.getByText(name))).toBeLessThan(await right(checked));
});

test('says how many older tests expect something else, and starts a long name at the left', async ({
  page,
}) => {
  const long =
    'Hive on: Alpha Ceph in the sidenav (open and folded), its page, the title and Settings; the Hive Mind its icon';
  const at = (name: string, line: number) => ({ name, path: 'test/cart.test.ts', line });
  const parts = [{ kind: 'new' as const, text: '80' }];
  const answer = done()(symbiote.base, symbiote.head);
  if (answer.result)
    answer.result.expectations = [
      { parts, tests: [at(`total › ${long}`, 5), at('b', 9), at('c', 9)] },
      { parts, tests: [at('total › adds up its lines', 5)] },
      { parts, tests: [at('d', 5), at('e', 9)], gone: true },
      { parts, tests: [at('f', 5)], gone: true },
    ];
  symbiote.keep(answer);
  await page.goto(review());
  await list(page)
    .getByRole('button', { name: /^Older tests/ })
    .click();
  await expect(shown(page).locator('.check-expects p')).toHaveText([
    `3 tests, such as ${long}`,
    'adds up its lines',
    'No longer expected in 2 tests, such as d',
    'No longer expected: f',
  ]);
  const link = shown(page).getByRole('button', { name: long });
  expect(await link.evaluate((el) => getComputedStyle(el).textAlign)).toBe('left');
});

test('keeps a line number of three digits on one line, also where it opens VS Code', async ({
  page,
}) => {
  const above = 120;
  const [first] = PLACES;
  const marks = (first?.marks ?? []).map((mark) => ({ ...mark, line: mark.line + above }));
  const far = place('far', { from: 132, to: 132, around: [128, 134], marks });
  symbiote.stop();
  symbiote = await serveCheckedBranch(
    { ...FILES, 'src/cart.ts': '// One more line.\n'.repeat(above) + CART },
    done({ places: [far] }),
  );
  await page.goto(review());
  const numbers = shown(page).locator('.check-rows .ln:not(:empty)');
  const inLines = () =>
    numbers.evaluateAll((all) =>
      all.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return `${el.textContent} in ${range.getClientRects().length}`;
      }),
    );
  const right = [
    '128 in 1',
    '129 in 1',
    '130 in 1',
    '131 in 1',
    '132 in 1',
    '133 in 1',
    '134 in 1',
  ];
  await expect(numbers).toHaveCount(7);
  expect(await inLines()).toEqual(right);
  // Once its graph is there, a number is a button.
  await expect(shown(page).locator('.check-rows .ln-open')).toHaveCount(7, { timeout: 30_000 });
  expect(await inLines()).toEqual(right);
});

test('takes an answer with one key and goes on to the next', async ({ page }) => {
  await open(page);
  const title = shown(page).getByRole('heading', { level: 2 });
  await page.keyboard.press('y');
  await expect(shown(page).locator('.check-place')).toContainText('line 11');
  await expect(counts(page)).toContainText('2 lines to check');
  await page.keyboard.press('t');
  await expect(title).toHaveText('label');
  await expect(shown(page)).toContainText('No passing test runs the marked code.');

  // A comment is written at the place, and goes on too: once the change is analyzed.
  await expect(shown(page).getByRole('button', { name: 'Comment…' })).toBeEnabled();
  await page.keyboard.press('c');
  const comment = page.getByRole('textbox', { name: 'Comment' });
  await expect(comment).toBeFocused();
  await comment.fill('Use the plural rules.');
  await page.keyboard.press('Control+Enter');
  await expect(title).toHaveText('Older tests expect something else now');
  await expect(shown(page).locator('ins')).toHaveText('80');
  await expect(shown(page).locator('del')).toHaveText('70');
  await shown(page).getByRole('button', { name: 'It’s Right' }).click();
  await expect(page.getByRole('heading', { name: 'Nothing Left to Check' })).toBeVisible();
  await expect(shown(page)).toContainText('2 right, 1 test asked for, 1 comment.');
  await expect(counts(page)).toContainText('0 lines to check');
  await expect(pages(page).getByRole('tab').first()).toHaveText('To Check');

  // Its signs say so in the list, and all of it is there after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Nothing Left to Check' })).toBeVisible();
  const row = (name: string) => list(page).getByRole('button', { name });
  await expect(row('total: sum > 100, line 12, right')).toBeVisible();
  await expect(row('total: line.price * line.count, line 11, a test asked for')).toBeVisible();
  await expect(row('label: count === 1, line 5, your comment on it')).toBeVisible();

  // The same key again takes an answer back, and stays.
  await row('total: sum > 100, line 12, right').click();
  await expect(shown(page).getByRole('button', { name: 'It’s Right' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('y');
  await expect(row('total: sum > 100, line 12, to check')).toHaveAttribute('aria-current', 'step');
  await expect(counts(page)).toContainText('1 line to check');
});

test('sends the tests asked for with the review, once', async ({ page }) => {
  await open(page);
  await page.keyboard.press('t');
  await expect(shown(page).locator('.check-place')).toContainText('line 11');
  const panel = await finishPanel(page);
  await expect(panel.locator('.finish-drafted')).toHaveText('1 test asked for');
  // An approval leaves it out, and says what was not looked at.
  await panel.getByRole('radio', { name: 'Approve' }).check();
  await expect(panel).toContainText('You asked for 1 test: Approve leaves it out.');
  await expect(panel).toContainText('2 places are not looked at.');
  await panel.getByRole('radio', { name: 'Request changes' }).check();
  await panel.getByRole('button', { name: 'Request Changes' }).click();
  await expect(panel).toContainText('Changes requested');

  const file = join(symbiote.repo, 'symbiote/reviews/agent/reviewer@example.com.json');
  const { verdicts } = JSON.parse(readFileSync(file, 'utf8')) as { verdicts: Verdict[] };
  expect(verdicts.at(-1)?.tests).toEqual([
    {
      id: 'discount',
      path: 'src/cart.ts',
      line: 12,
      name: 'total',
      breaks: ['`sum > 100` with >= for >', '`&& sum > 100` left out'],
    },
  ]);
  // It stays answered, and the next review does not ask for it again.
  await page.keyboard.press('Escape');
  await expect(list(page).getByRole('button').first()).toHaveAccessibleName(/a test asked for/);
  await page.reload();
  await expect((await finishPanel(page)).locator('.finish-drafted')).toHaveText('No comments yet');
});

test('asks for every test at one press', async ({ page }) => {
  await page.goto(review());
  await shown(page).getByRole('button', { name: 'Ask for All Tests' }).click();
  const panel = page.getByRole('dialog', { name: 'Finish the review' });
  await expect(panel.locator('.finish-drafted')).toHaveText('3 tests asked for');
  await expect(panel.getByRole('radio', { name: 'Request changes' })).toBeChecked();
  await expect(panel).toContainText('The agent adds each test you ask for, in new commits.');
  await expect(shown(page).getByRole('button', { name: 'Ask for All Tests' })).toHaveCount(0);
});

test('goes to a place in Files and back, by keys and by the address', async ({ page }) => {
  await open(page);
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(shown(page).getByRole('heading', { level: 2 })).toHaveText('label');
  await shown(page).getByRole('button', { name: 'Show in Files' }).click();
  await expect(pages(page).getByRole('tab', { selected: true })).toHaveText('Files');
  expect(new URL(page.url()).searchParams.get('view')).toBe('files');
  const file = page.locator('.file-code');
  await expect(file.locator('mark')).toHaveText('count === 1');
  await page.keyboard.press('1');
  await expect(shown(page).getByRole('heading', { level: 2 })).toHaveText('label');
  await page.keyboard.press('3');
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  await expect(page.locator('.panel-title')).toHaveText('label');
  await page.keyboard.press('2');
  await expect(file).toBeVisible();
  // The page named in the address opens, whatever the check says.
  await page.goto(review('?view=files'));
  await expect(pages(page).getByRole('tab', { selected: true })).toHaveText('Files');
});

test('keeps its toolbar whole in a narrow window', async ({ page }) => {
  await open(page);
  // The last command's distance from the window's right edge.
  const last = () =>
    page.locator('.page-head').evaluate((head) => {
      const shown = [...head.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
      return Math.round(innerWidth - Math.max(...shown.map((box) => box.right)));
    });
  for (const width of [1440, 1100, 940, 880, 861, 830, 800, 770, 745, 720]) {
    await page.setViewportSize({ width, height: 760 });
    await expect.poll(last, `at ${width}`).toBe(12);
  }
});

test('names files, not places, where they are many, and offers the agent first', async ({
  page,
}) => {
  const many = Array.from({ length: 16 }, (_, i) =>
    place(`p${i}`, { path: i < 12 ? 'src/cart.ts' : 'src/label.ts' }),
  );
  symbiote.keep(
    done({ places: many, lines: { check: 16, held: 1, quiet: 1 } })(symbiote.base, symbiote.head),
  );
  await page.goto(review());
  await expect(shown(page)).toContainText('16 places are a lot to read.');
  await expect(list(page).getByRole('button')).toHaveText([
    'cart.ts12',
    'label.ts4',
    'Older tests, changed1',
    'New tests2',
  ]);
  await expect(shown(page).locator('.check-place')).toContainText('line 12, 1 of 12');
  await page.keyboard.press('y');
  await expect(list(page).getByRole('button').first()).toHaveText('cart.ts11');
});

test('says where nothing is left to look at', async ({ page }) => {
  symbiote.keep(
    done({ places: [], expectations: [], lines: { check: 0, held: 17, quiet: 21 } })(
      symbiote.base,
      symbiote.head,
    ),
  );
  await page.goto(review());
  await expect(page.getByRole('heading', { name: 'Nothing to Check' })).toBeVisible();
  await expect(shown(page)).toContainText('Everything Symbiote broke in this change was noticed');
  await shown(page).getByRole('button', { name: 'Read the New Tests' }).click();
  await expect(shown(page)).toContainText('1 of 2 do.');
  await expect(shown(page).locator('.check-promises li').nth(1)).toContainText(
    'Passes on the old code too',
  );
});

test('says of a change of words alone that nothing in it can break', async ({ page }) => {
  const words = { places: [], expectations: [], tests: [], lines: { check: 0, held: 0, quiet: 4 } };
  symbiote.keep(done(words)(symbiote.base, symbiote.head));
  await page.goto(review());
  await expect(page.getByRole('heading', { name: 'Nothing to Check' })).toBeVisible();
  await expect(shown(page)).toContainText('Symbiote found nothing to break in this change.');
  await expect(shown(page)).not.toContainText('A test fails');
});

test('shows a check that goes on, one that failed, and starts one', async ({ page }) => {
  const now = new Date(Date.now() - 65_000).toISOString();
  let answer: object = { state: 'idle' };
  const count = { done: 24, of: 58 };
  const next = [
    { state: 'running', step: 'breaks', count, since: now },
    done()(symbiote.base, symbiote.head),
  ];
  const pressed: unknown[] = [];
  await page.route('**/api/capabilities', async (route) => {
    const response = await route.fetch();
    const answered = (await response.json()) as object;
    await route.fulfill({ response, json: { ...answered, toCheck: 'idle' } });
  });
  await page.route('**/review/agent/api/check', async (route) => {
    if (route.request().method() === 'POST') {
      pressed.push(route.request().postDataJSON());
      answer = next.shift() ?? answer;
    }
    await route.fulfill({ json: answer });
  });
  await page.goto(review());
  // Nothing was checked: the review opens on its files, To Check a press away.
  await expect(pages(page).getByRole('tab', { selected: true })).toHaveText('Files');
  await page.keyboard.press('1');
  await page.getByRole('button', { name: 'Check This Change' }).click();
  expect(pressed).toEqual([{ action: 'start' }]);
  const checking = page.getByRole('region', { name: 'Checking the change' });
  await expect(checking).toContainText(
    'Step 4 of 7: breaking its code under the unit tests, 24 of 58.',
  );
  await expect(checking.locator('.opening-clock')).toHaveText(/^1:0\d$/);
  await expect(pages(page).getByRole('tab').first().locator('.spin')).toBeVisible();
  // The review's own list stays beside it, and leads to the files.
  await expect(page.getByRole('navigation', { name: 'Review' })).toBeVisible();

  answer = { state: 'failed', why: 'The project does not build.' };
  await expect(page.getByText('The project does not build.')).toBeVisible();
  // Done, the page shows it: it was the one asked for.
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(shown(page).getByRole('heading', { level: 2 })).toHaveText(PLACES[0]?.name ?? '');
});

/** The check's answer, changed on its way to the page: what an agent said of the places, or is at. */
const answered = (page: Page, change: (answer: ToCheckAnswer) => void) =>
  page.route('**/review/agent/api/check', async (route) => {
    const response = await route.fetch();
    const answer = (await response.json()) as ToCheckAnswer;
    change(answer);
    return route.fulfill({ response, json: answer });
  });

test('says at a place what the agent said of it, or that it said nothing', async ({ page }) => {
  await answered(page, ({ result }) => {
    const [first, second] = result?.places ?? [];
    Object.assign(first ?? {}, { asked: true, reason: 'The limit is the bank’s, not ours.' });
    Object.assign(second ?? {}, { asked: true });
  });
  await open(page);
  const said = shown(page).locator('.check-reason');
  await expect(said).toHaveText('The agent: The limit is the bank’s, not ours.');
  await page.keyboard.press('j');
  await expect(said).toHaveText('The agent was asked for a test here, and did not say why not.');
  // Nobody asked it about this one.
  await page.keyboard.press('j');
  await expect(shown(page).getByRole('heading', { level: 2 })).toHaveText('label');
  await expect(said).toHaveCount(0);
});

test('says while the agent has the list, and opens what it did since', async ({ page }) => {
  let agent: ToCheckAnswer['agent'] = 'working';
  await answered(page, (answer) => {
    if (agent) answer.agent = agent;
  });
  await page.clock.install();
  await open(page);
  const line = shown(page).locator('.check-agent');
  await expect(line).toHaveText('The agent has this list now. What it leaves comes back to you.');
  // It ends its turn with a commit of its own; the page finds out by itself.
  commitOn(symbiote.repo, 'agent', { 'src/cart.ts': `${CART}// Tested now.\n` });
  agent = 'moved';
  await page.clock.fastForward(11_000);
  await expect(line).toHaveText('The agent has other commits since. Open Them');
  agent = undefined;
  await line.getByRole('button', { name: 'Open Them' }).click();
  // The branch as it is now, which nobody checked yet: its files.
  await expect(pages(page).getByRole('tab', { selected: true })).toHaveText('Files');
  await page.locator('.files-list .changes-file', { hasText: 'cart.ts' }).first().click();
  await expect(page.locator('.file-code')).toContainText('Tested now.');
});
