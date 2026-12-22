import { expect, test, type Page } from '@playwright/test';
import { serveBranches, type Running } from './symbiote.js';
import { scopeOf } from './git-page.js';

// V10b: the branches panel left of the commits; a click goes to a branch's tip row, wherever it
// is in the history.
let symbiote: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveBranches();
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const panel = (page: Page) => page.getByRole('complementary', { name: 'Branches' });
const entry = (page: Page, label: string) =>
  panel(page).locator('.branches-branch', {
    has: page.locator('.branches-name', { hasText: new RegExp(`^${label}$`) }),
  });
const folder = (page: Page, label: string) =>
  panel(page).locator('.branches-folder', {
    has: page.locator('.branches-name', { hasText: new RegExp(`^${label}$`) }),
  });
const cursorSubject = (page: Page) => page.locator('.commit.cursor .commit-subject');

async function open(page: Page, url = `${symbiote.url}git`) {
  await page.goto(url);
  await expect(panel(page).locator('.branches-branch').first()).toBeVisible();
}

test('lists local branches and each remote’s by folder, folders closed', async ({ page }) => {
  await open(page);
  // A group each (V119), its count at its end; the branch checked out says so.
  await expect(panel(page).locator('.branches-section')).toHaveText(['Local4', 'origin6']);
  await expect(panel(page).locator('.branches-folder, .branches-branch')).toHaveText([
    'mainChecked out',
    'a-branch-whose-name-runs-on-long-enough-to-crowd-its-row',
    'oldGone',
    'wip↑2 ↓1',
    'feature1',
    'fix2',
    'a-branch-whose-name-runs-on-long-enough-to-crowd-its-row',
    'topic',
    'wip',
  ]);
  await expect(panel(page).locator('.branches-folder[aria-expanded="true"]')).toHaveCount(0);
  // A group folds from its name, and its rows with it.
  const local = panel(page).getByRole('button', { name: 'Local', exact: true });
  await expect(local).toHaveAttribute('aria-expanded', 'true');
  await local.click();
  await expect(local).toHaveAttribute('aria-expanded', 'false');
  await expect(entry(page, 'main')).toHaveCount(0);
  await expect(entry(page, 'topic')).toBeVisible();
  await local.click();
  await expect(entry(page, 'main')).toBeVisible();
  await expect(entry(page, 'wip').first().locator('.branches-track')).toHaveAttribute(
    'data-tip',
    '2 commits not pushed to origin/wip, 1 not pulled',
  );
  await expect(entry(page, 'old').locator('.branches-track')).toHaveAttribute(
    'data-tip',
    'origin/old was deleted',
  );
  await expect(entry(page, 'topic')).toHaveAttribute('data-tip', 'origin/topic');
  // The rows keep their width's end in view: no sideways scroll.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect(page.locator('.commit .commit-date').first()).toBeInViewport();
});

test('opens folders, and filters on the whole name', async ({ page }) => {
  await open(page);
  await folder(page, 'fix').click();
  await expect(folder(page, 'fix')).toHaveAttribute('aria-expanded', 'true');
  await expect(entry(page, 'one')).toBeVisible();
  await expect(entry(page, 'two')).toBeVisible();

  const filter = panel(page).getByRole('textbox', { name: 'Filter branches' });
  await filter.fill('DEEP');
  await expect(panel(page).locator('.branches-section')).toHaveText(['origin1']);
  await expect(panel(page).locator('.branches-folder, .branches-branch')).toHaveText([
    'feature1',
    'deep',
  ]);
  await expect(folder(page, 'feature')).toHaveAttribute('aria-expanded', 'true');
  await filter.fill('zzz');
  await expect(panel(page)).toContainText('No branch or tag has “zzz” in its name');
  // Escape leaves the field and keeps the filter, as the change list's search does.
  await filter.press('Escape');
  await expect(filter).not.toBeFocused();
  await expect(filter).toHaveValue('zzz');
  // Cleared, the folder opened before is still open.
  await filter.fill('');
  await expect(entry(page, 'one')).toBeVisible();
});

test("goes to a branch's tip anywhere in the history, and flashes it", async ({ page }) => {
  await open(page);
  await folder(page, 'feature').click();
  await entry(page, 'deep').click();
  await expect(cursorSubject(page)).toHaveText('Deep feature');
  await expect(page.locator('.commit.cursor')).toBeInViewport();
  await expect(page.locator('.commit.cursor')).toHaveClass(/flash/);
  // Its row is far below the first block of rows the page had (rows 28 px since V119).
  const top = await page.locator('.commit.cursor').evaluate((row) => parseInt(row.style.top));
  expect(top / 28).toBeGreaterThan(200);
  // c and r work on it as on any row.
  await page.keyboard.press('c');
  await expect(page.getByRole('menuitem', { name: /origin\/feature\/deep/ })).toBeVisible();
});

test('from "This Branch", a branch it does not list: every branch, then its tip', async ({
  page,
}) => {
  await open(page);
  await scopeOf(page).selectOption({ label: 'This Branch (main)' });
  await expect(page).toHaveURL(`${symbiote.url}git?scope=current`);
  await entry(page, 'topic').click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await expect(cursorSubject(page)).toHaveText('Topic work');
  await expect(scopeOf(page)).toHaveValue('all');
});

test('/ finds a branch', async ({ page }) => {
  await open(page);
  await page.keyboard.press('/');
  const filter = panel(page).getByRole('textbox', { name: 'Filter branches' });
  await expect(filter).toBeFocused();
  await page.keyboard.type('topic');
  await expect(panel(page).locator('.branches-branch')).toHaveText(['topic']);
  // Enter goes to the first branch listed.
  await page.keyboard.press('Enter');
  await expect(cursorSubject(page)).toHaveText('Topic work');
});

test('rows keep their date in view beside the panel: long badges shrink first', async ({
  page,
}) => {
  // 1,140: the panel beside the rows at their narrowest, 408 px (the sidenav 400 since
  // fix/small-fixes); 1,000 and 820: the panel over them, from a button.
  for (const width of [1140, 1000, 820]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(`${symbiote.url}git`);
    await expect(page.locator('.commit:not(.loading)').first()).toBeVisible();
    const clipped = await page.evaluate(() => {
      const list = document.querySelector('.commit-list')?.getBoundingClientRect();
      return [...document.querySelectorAll('.commit:not(.loading) .commit-date')].filter(
        (date) => !list || date.getBoundingClientRect().right > list.right + 0.5,
      ).length;
    });
    expect(clipped, `at ${width} px`).toBe(0);
    // The long badge is cut, and named in full on hover.
    const badge = page.locator('.ref', { hasText: 'origin/a-branch-whose' });
    await expect(badge).toHaveAttribute(
      'data-tip',
      'origin/a-branch-whose-name-runs-on-long-enough-to-crowd-its-row',
    );
  }
});

test("long badges leave a row's subject readable at 1,440 px with the details pane open (fix/hive-turn-end-flaky-tests-verdict)", async ({
  page,
}) => {
  // The main area it was measured in: 1,440 px beside V79's 300 px sidenav (260 since V93). Since
  // fix/small-fixes the details are beside the rows from 1,121 px of body: 1,600 beside the
  // sidenav's 400, the rows 460 px between the branches' 300 and the details' 400.
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  await entry(page, 'a-branch-whose-name-runs-on-long-enough-to-crowd-its-row').first().click();
  await expect(cursorSubject(page)).toHaveText('commit 298');
  await expect(page.locator('.git-details')).toBeVisible();
  // The chips take at most half of the line, however many and however long (V119: they come before
  // the subject), so a cut subject has the other half. At their whole width they left "commit 298"
  // none of the row.
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('.commit:not(.loading)')]
      .filter((row) => row.querySelector('.ref'))
      .map((row) => {
        const subject = row.querySelector('.commit-subject')!;
        const about = row.querySelector('.commit-about')!;
        const { paddingLeft, paddingRight } = getComputedStyle(about);
        const width = (el: Element) => el.getBoundingClientRect().width;
        return {
          text: subject.textContent,
          shown: width(subject),
          whole: subject.scrollWidth,
          chips: width(row.querySelector('.commit-refs')!),
          line: width(about) - parseFloat(paddingLeft) - parseFloat(paddingRight),
        };
      }),
  );
  const crowded = rows.find((r) => r.text === 'commit 298');
  expect(crowded!.chips, 'its chips are cut').toBeCloseTo(crowded!.line / 2, 0);
  for (const row of rows) {
    expect(row.chips, row.text ?? '').toBeLessThanOrEqual(row.line / 2 + 1);
    // Its whole text (scrollWidth is rounded up): nothing cut.
    if (row.shown + 1 >= row.whole) continue;
    expect(row.shown, `${row.text} beside chips of ${row.chips} px`).toBeGreaterThanOrEqual(
      row.line / 2 - 12,
    );
  }
});

test('where the page has no room for it beside the rows, a button opens the panel over them', async ({
  page,
}) => {
  // The page's own width decides (V119): beside from 708 px of it, which leaves the rows 408.
  await page.setViewportSize({ width: 760, height: 720 });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await expect(panel(page)).toBeVisible();
  await page.setViewportSize({ width: 700, height: 720 });
  await expect(panel(page)).toBeHidden();
  const toggle = page.getByRole('button', { name: 'Branches', exact: true });
  await toggle.click();
  await expect(panel(page)).toBeVisible();
  await entry(page, 'topic').click();
  await expect(panel(page)).toBeHidden();
  await expect(cursorSubject(page)).toHaveText('Topic work');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
