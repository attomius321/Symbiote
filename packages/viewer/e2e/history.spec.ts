import { expect, test } from '@playwright/test';
import { serveLongHistory, type Running } from './symbiote.js';
import { gitMenu } from './git-page.js';
import { tones } from './tones.js';

// The commits page on a longer history (V10): rows drawn only near the view, their details
// asked for as they come near, and a line too long to draw cut into arrows.
const ROWS = 450;
// `ROW_HEIGHT` of history/GraphCell.tsx: a table's row on a Mac (V119; 24 px since V87).
const ROW_HEIGHT = 28;
let symbiote: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveLongHistory(ROWS);
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const subject = (text: string) =>
  `.commit:has(.commit-subject:text-is("${text.replace(/"/g, '\\"')}"))`;

test('spans the whole history, drawing only the rows near the view', async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  // "Old idea" is newest; HEAD (main, "commit 450") right under it, where the cursor starts.
  await expect(page.locator('.commit-subject').first()).toHaveText('Old idea');
  await expect(page.locator('.commit.cursor .commit-subject')).toHaveText(`commit ${ROWS}`);
  await expect(page.locator('.commit-list')).toHaveCSS('height', `${(ROWS + 1) * ROW_HEIGHT}px`);
  expect(await page.locator('.commit').count()).toBeLessThan(100);

  // The last rows' details come when they come near.
  await page.locator('.commits-scroll').evaluate((box) => (box.scrollTop = box.scrollHeight));
  await expect(page.locator(subject('commit 1'))).toBeInViewport();
  await expect(page.locator(subject('commit 1')).locator('.commit-dot')).toHaveClass(/lane-0/);
  // Back to HEAD from the far end.
  await gitMenu(page, 'Go to HEAD');
  await expect(page.locator(subject(`commit ${ROWS}`))).toBeInViewport();
  await expect(page.locator(subject(`commit ${ROWS}`))).toHaveClass(/head/);
});

test('cuts a line longer than 100 rows into arrows; a click goes to the other end', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}git`);
  const old = page.locator(subject('Old idea'));
  await expect(old.locator('.arrow')).toHaveCount(1);
  await expect(old.locator('.arrow')).toHaveAttribute(
    'data-tip',
    'Its parent is 441 rows below: click to go there',
  );
  await old.locator('.arrow').click();
  const parent = page.locator(subject('commit 10'));
  await expect(parent).toBeInViewport();
  await expect(parent).toHaveClass(/cursor/);
  // Clicking an arrow picks nothing.
  await expect(page.locator('.commit.picked')).toHaveCount(0);

  await parent.locator('.arrow').click();
  await expect(old).toBeInViewport();
  await expect(old).toHaveClass(/cursor/);
});

test("the table's head stays above the rows: only the rows scroll, their scrollbar under it (V66)", async ({
  page,
}) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit-subject').first()).toHaveText('Old idea');
  const header = page.locator('.commits-columns');
  const scroll = page.locator('.commits-scroll');
  const [head, box] = [await header.boundingBox(), await scroll.boundingBox()];
  // The box that scrolls starts where the header ends: its scrollbar never runs beside it.
  expect(box!.y).toBeGreaterThanOrEqual(head!.y + head!.height - 1);
  expect(
    await scroll.evaluate((el) => el.contains(document.querySelector('.commits-columns'))),
  ).toBe(false);
  await scroll.evaluate((el) => (el.scrollTop = 4000));
  expect(await header.boundingBox()).toEqual(head);
  // j/k still bring the cursor into view under the header.
  await gitMenu(page, 'Go to HEAD');
  await expect(page.locator(subject(`commit ${ROWS}`))).toBeInViewport();
  for (let i = 0; i < 30; i++) await page.keyboard.press('j');
  const cursor = await page.locator('.commit.cursor').boundingBox();
  const shown = await scroll.boundingBox();
  expect(cursor!.y).toBeGreaterThanOrEqual(shown!.y);
  expect(cursor!.y + cursor!.height).toBeLessThanOrEqual(shown!.y + shown!.height + 1);
});

test('the picked row is in the accent to the edge of its pane, under its scrollbar, as it scrolls', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit.on .commit-subject')).toHaveText(`commit ${ROWS}`);
  for (let i = 0; i < 5; i++) await page.keyboard.press('j');
  const scroll = page.locator('.commits-scroll');
  const pane = (await scroll.boundingBox())!;
  const end = pane.x + pane.width;
  /** The last 16 px of the row's middle, which hold no word: one colour. */
  const strip = async () => {
    const row = (await page.locator('.commit.on').boundingBox())!;
    const clip = { x: end - 16, y: row.y + row.height / 2 - 4, width: 16, height: 8 };
    return tones(page, await page.screenshot({ clip }));
  };
  const head = { x: end - 16, y: pane.y - 24, width: 16, height: 24 };
  const before = await page.screenshot({ clip: head });
  expect(await strip(), 'at rest').toBeLessThan(3);
  await scroll.evaluate((el) => (el.scrollTop = 100));
  await expect.poll(strip, { message: 'scrolled' }).toBeLessThan(3);
  // Half under the table's head: nothing of it over the head.
  await scroll.evaluate((el) => (el.scrollTop = 182));
  expect((await page.locator('.commit.on').boundingBox())!.y).toBeLessThan(pane.y);
  expect(await page.screenshot({ clip: head })).toEqual(before);
  // Out of view: nothing at the edge.
  await scroll.evaluate((el) => (el.scrollTop = 4000));
  await expect
    .poll(() =>
      page.locator('.commits-rows').evaluate((el) => getComputedStyle(el, '::before').height),
    )
    .toBe('0px');
});
