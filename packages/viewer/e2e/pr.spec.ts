import { expect, test, type Locator } from '@playwright/test';
import { keepPageKey } from './page-key.js';
import { finishPanel, finishReview, showSide } from './review-page.js';
import { graphPage, servePullRequest, type RunningPullRequest } from './symbiote.js';

// `symbiote pr 7` on the detectors fixture, against a mock GitHub API: comments written in the
// viewer reach GitHub as one review.
let symbiote: RunningPullRequest;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await servePullRequest('detectors');
});

test.afterAll(() => symbiote.stop());

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  // The key in the page's storage, as Symbiote's pages hold it: a save sent as the page goes has it.
  await keepPageKey(page);
  await page.goto(graphPage(symbiote.url));
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
});

test.afterEach(() => expect(errors).toEqual([]));

test('comments on symbols and submits the review to GitHub', async ({ page }) => {
  await expect(page.locator('.bar .request')).toContainText('#7 Add perimeter and volume');
  const panel = page.getByRole('complementary', { name: 'Symbol detail' });

  // An added function: the comment goes on its first line.
  await showSide(page, 'Changes');
  await page.locator('.list-link', { hasText: 'perimeter' }).click();
  await expect(panel.locator('.row-add').first()).toBeVisible();
  await expect(panel.locator('.comment-on')).toHaveText('on line 11');
  await page.keyboard.press('c');
  await page.keyboard.type('Is a square the only shape?');
  await page.keyboard.press('Control+Enter');
  await expect(panel.locator('.draft-body')).toHaveText('Is a square the only shape?');

  // A removed method: its line is on the base side.
  await page.locator('.list-link', { hasText: 'Canvas.clear' }).click();
  await panel.locator('.row-del').first().click();
  await expect(panel.locator('.comment-on')).toHaveText('on removed line 15');
  await panel.getByLabel('Comment').fill('render() still calls this.');
  await panel.getByRole('button', { name: 'Add comment' }).click();

  // Drafts survive a reload.
  await page.reload();
  await expect(page.locator('.draft-row')).toHaveCount(2);
  const finish = await finishPanel(page);
  await expect(finish.locator('.finish-drafted')).toHaveText('2 comments drafted');
  // To the forge: nothing about an agent, no merge.
  await expect(finish.locator('.verdict-hint, .merge-check')).toHaveCount(0);
  await expect(finish.getByRole('button', { name: 'Submit to GitHub' })).toBeVisible();
  await finishReview(page, 'Request changes', 'Two questions.');
  await expect(finish.locator('.posted')).toContainText('Review posted');
  await expect(finish.getByRole('link', { name: 'Open on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/acme/widgets/pull/7#pullrequestreview-1',
  );
  await expect(page.locator('.draft-row')).toHaveCount(0);

  const posted = symbiote.requests.filter((r) => r.method === 'POST');
  expect(posted).toHaveLength(1);
  expect(posted[0]?.body).toMatchObject({
    event: 'REQUEST_CHANGES',
    body: 'Two questions.',
    comments: [
      { path: 'src/shapes.ts', line: 11, side: 'RIGHT', body: 'Is a square the only shape?' },
      { path: 'src/shapes.ts', line: 15, side: 'LEFT', body: 'render() still calls this.' },
    ],
  });
});

// fix/flaky-e2e-specs: what the page saves as it goes. A save not yet sent at a reload goes on
// `pagehide`, in a request that outlives the page; `symbiote pr` refused it when the page held no
// key of its own (pr.spec:24 under load, 19 of 30: one comment of 2). The summary saves once
// typing pauses for 300 ms, so a reload at once always takes that path.
test('a summary typed just before a reload is kept: its save goes as the page goes', async ({
  page,
}) => {
  await finishPanel(page);
  const summary = page.getByRole('textbox', { name: 'Review summary' });
  await summary.fill('Kept through a reload.');
  await page.reload();
  await finishPanel(page);
  await expect(summary).toHaveValue('Kept through a reload.');
  // Gone again, for the next test on this server.
  await summary.fill('');
  await expect
    .poll(() => page.evaluate(() => fetch('./api/state/drafts').then((r) => r.text())))
    .toContain('"body":""');
});

// GitHub answers 422 to any other verdict of a request's own author (decision 1338). An agent opens
// its requests with the person's account, so most of what they review here is their own.
test('takes only a comment on a request of one’s own, and says why', async ({ page }) => {
  const why = 'This pull request is yours: GitHub takes only comments from its author.';
  const verdicts = ['Comment', 'Approve', 'Request changes'];
  const enabled = async (panel: Locator) =>
    Promise.all(verdicts.map((name) => panel.getByRole('radio', { name }).isEnabled()));
  // Somebody else's, or not known whose: every verdict.
  const other = await finishPanel(page);
  expect(await enabled(other)).toEqual([true, true, true]);
  await expect(other).not.toContainText(why);

  const own = await servePullRequest('detectors', [], {}, 'Ada');
  try {
    await page.goto(graphPage(own.url));
    const panel = await finishPanel(page);
    expect(await enabled(panel)).toEqual([true, false, false]);
    await expect(panel.getByRole('radio', { name: 'Approve' })).toHaveAccessibleDescription(why);
    await finishReview(page, 'Comment', 'Two things to look at again.');
    await expect(panel.locator('.posted')).toContainText('Review posted');
    expect(own.requests.filter((r) => r.method === 'POST').map((r) => r.body)).toMatchObject([
      { event: 'COMMENT', body: 'Two things to look at again.' },
    ]);
  } finally {
    own.stop();
  }
});

// What opens unfolds from what was clicked (V119): the point it grows from is its button's middle.
test('Finish Review and Show unfold from their buttons, at every text size', async ({ page }) => {
  const panels = { 'Finish Review…': '.finish', Show: '.show-pop' };
  // In the toolbar's one line, and in its two (ui/page.css).
  for (const [width, size] of [1440, 700].flatMap((width) =>
    ['compact', 'default', 'large'].map((size) => [width, size] as const),
  ))
    for (const [name, panel] of Object.entries(panels)) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((s) => (document.documentElement.dataset.textSize = s), size);
      const button = page.getByRole('button', { name, exact: true });
      const from = await button.boundingBox();
      await button.click();
      const at = await page.locator(panel).evaluate(async (element) => {
        await Promise.all(element.getAnimations().map((animation) => animation.finished));
        const { left } = element.getBoundingClientRect();
        return left + parseFloat(getComputedStyle(element).transformOrigin);
      });
      const off = Math.abs(at - (from!.x + from!.width / 2));
      expect(off, `${name} in ${size} text at ${width} px`).toBeLessThan(1);
      await page.keyboard.press('Escape');
      await expect(page.locator(panel)).toHaveCount(0);
    }
});
