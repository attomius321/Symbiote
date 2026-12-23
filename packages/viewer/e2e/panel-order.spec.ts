import { expect, test, type Locator, type Page } from '@playwright/test';
import { showSide } from './review-page.js';
import { graphPage, serveFixture, wholeFirst, type Running } from './symbiote.js';

// V118 (decision 1252, superseding 841): the detail panel shows a picked symbol's code first,
// right under its head; then the comment box and Reviewed, what calls it and what it calls or uses,
// its signature and members. What the review lists of it is said in its head (V119; under its code
// until then, a line in the head going to it), so whatever the code's length it is in view. With no
// code to draw, its signature leads.
//
// The detectors fixture: `perimeter` added and unused (a warning), `Canvas.clear` removed and
// still called (an error), `Shape` changed compatibly (settled: under its code, not in the head).
let symbiote: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveFixture('detectors');
});

test.afterAll(() => symbiote.stop());

test.beforeEach(async ({ page }) => {
  await wholeFirst(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const panelOf = (page: Page) => page.getByRole('complementary', { name: 'Symbol detail' });

/** What each of the panel's blocks is, in its order under the head. */
const blocks = (panel: Locator): Promise<string[]> =>
  panel.locator('.inspector-section').evaluateAll((sections: Element[]) =>
    sections.map((section): string => {
      if (section.classList.contains('panel-about')) return 'head';
      if (section.querySelector('h3')?.textContent?.startsWith('Its code')) return 'code';
      if (section.querySelector('.finding')) return 'also found';
      if (section.querySelector('.mark-reviewed, .comment-input')) return 'actions';
      if (section.matches('.neighbours-group, .outside-code')) return 'links';
      const title = section.querySelector('h3')?.textContent ?? '';
      if (title.startsWith('Signature')) return 'signature';
      if (title.startsWith('Changed members')) return 'members';
      if (section.classList.contains('panel-no-code')) return 'no code';
      return section.className;
    }),
  );

/** Picks a changed symbol from the change list. */
async function pick(page: Page, name: string): Promise<Locator> {
  await showSide(page, 'Changes');
  await page
    .getByRole('navigation', { name: 'Review' })
    .getByRole('button', { name, exact: true })
    .click();
  const panel = panelOf(page);
  await expect(panel.locator('.panel-title')).toHaveText(name);
  return panel;
}

test('the head ends where what stands under it does, however the details scroll (V119)', async ({
  page,
}) => {
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  const right = (part: string) =>
    panel.locator(part).evaluate((el) => Math.round(el.getBoundingClientRect().right));
  expect(await right('.panel-head > :last-child')).toBe(await right('.symbol-code'));
});

test('a line stands under the head only once its details scroll, and nothing keeps running (V119)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 400 });
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  const line = () =>
    panel.locator('.panel-head').evaluate((head) => {
      const { content, height, backgroundColor } = getComputedStyle(head, '::after');
      return content === 'none' ? null : { height, drawn: backgroundColor !== 'rgba(0, 0, 0, 0)' };
    });
  expect(await line()).toBeNull();
  await panel.locator('.symbol-code').hover();
  await page.mouse.wheel(0, 120);
  await expect.poll(line).toEqual({ height: '1px', drawn: true });
  // An animation tied to the scroll is never over: whoever waits for the page to settle waits for good.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.mouse.wheel(0, -400);
  await expect.poll(line).toBeNull();
});

test('the code comes first under the head, then the review, links and signature', async ({
  page,
}) => {
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  // `Shape`, which it uses, changed: what was found in another symbol is under the code.
  expect(await blocks(panel)).toEqual([
    'head',
    'code',
    'also found',
    'actions',
    'links',
    'signature',
  ]);

  // A removed symbol still called: its error, its removed code, the review, who still calls it.
  const clear = await pick(page, 'Canvas.clear');
  await expect(clear.locator('.symbol-code')).toBeVisible();
  await expect(clear.locator('.panel-about .finding-error')).toHaveCount(1);
  expect(await blocks(clear)).toEqual(['head', 'code', 'actions', 'links', 'signature']);
  await expect(clear.locator('.neighbours-group h3').first()).toHaveText(/^Still calls it/);
});

test('what was found is in view with the head, however long the code', async ({ page }) => {
  // A short window: the code goes past the panel's view.
  await page.setViewportSize({ width: 1400, height: 400 });
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  const finding = panel.locator('.panel-about .finding-warning');
  await expect(finding).toBeInViewport({ ratio: 1 });
  // The panel's name is over it: the finding speaks of "it", the rule is in its tooltip.
  await expect(finding).toHaveText('It is new and nothing references it');
  await expect(finding.locator('.finding-message')).toHaveAttribute(
    'data-tip',
    'Found by orphan-added',
  );
  // Read on, the name stays over what scrolls.
  await panel.locator('.section-head', { hasText: 'Signature' }).scrollIntoViewIfNeeded();
  await expect(finding).not.toBeInViewport();
  await expect(panel.locator('.panel-title')).toBeInViewport({ ratio: 1 });

  // A settled change is not listed: it is said under the code.
  const shape = await pick(page, 'Shape');
  await expect(shape.locator('.panel-about .finding')).toHaveCount(0);
  expect(await blocks(shape)).toContain('also found');
});

test('with no code to draw, the signature leads and one line says why', async ({ page }) => {
  // A graph file opened by itself: no sources served.
  await page.goto(`${symbiote.url}?graph=api/graph&view=graph`);
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  const panel = await pick(page, 'perimeter');
  expect(await blocks(panel)).toEqual([
    'head',
    'signature',
    'no code',
    'also found',
    'actions',
    'links',
  ]);
  await expect(panel.locator('.panel-no-code')).toHaveText(
    'Its code shows when the graph is opened with symbiote view.',
  );
});
