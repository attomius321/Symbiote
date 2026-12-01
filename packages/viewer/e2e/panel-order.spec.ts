import { expect, test, type Locator, type Page } from '@playwright/test';
import { graphPage, serveFixture, wholeFirst, type Running } from './symbiote.js';

// V118 (decision 1252, superseding 841): the detail panel shows a picked symbol's code first,
// right under its head; then its findings, the comment box and Mark reviewed, what calls it and
// what it calls or uses, its signature and members. A line in the head goes to its findings,
// whatever the code's length. With no code to draw, its signature leads.
//
// The detectors fixture: `perimeter` added and unused (a warning), `Canvas.clear` removed and
// still called (an error), `Shape` changed compatibly (settled: no line in the head).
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
const blocks = (panel: Locator) =>
  panel.locator(':scope > :not(header)').evaluateAll((sections) =>
    sections.map((section) => {
      if (
        section.querySelector('.symbol-code, .muted')?.closest('.panel-block') === section &&
        section.querySelector('h3')?.textContent?.startsWith('Its code')
      )
        return 'code';
      if (section.querySelector('.finding')) return 'findings';
      if (section.querySelector('.mark-reviewed, .comments')) return 'actions';
      if (section.querySelector('.neighbours-group, .outside-code')) return 'links';
      const title = section.querySelector('h3')?.textContent ?? '';
      if (title.startsWith('Signature')) return 'signature';
      if (title.startsWith('Changed members')) return 'members';
      if (section.classList.contains('panel-no-code')) return 'no code';
      return section.className;
    }),
  );

/** Picks a changed symbol from the change list. */
async function pick(page: Page, name: string): Promise<Locator> {
  await page.getByRole('tab', { name: /Changes/ }).click();
  await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
  const panel = panelOf(page);
  await expect(panel.locator('.panel-title')).toHaveText(name);
  return panel;
}

test('the code comes first under the head, then findings, the review, links and signature', async ({
  page,
}) => {
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  expect(await blocks(panel)).toEqual(['code', 'findings', 'actions', 'links', 'signature']);

  // A removed symbol still called: its removed code, its error, the review, who still calls it.
  const clear = await pick(page, 'Canvas.clear');
  await expect(clear.locator('.symbol-code')).toBeVisible();
  expect(await blocks(clear)).toEqual(['code', 'findings', 'actions', 'links', 'signature']);
  await expect(clear.locator('.neighbours-group h3').first()).toHaveText(/^Still calls it/);
});

test("the head's line goes to the findings in one click, however long the code", async ({
  page,
}) => {
  // A short window: the code pushes the findings out of the panel's view.
  await page.setViewportSize({ width: 1400, height: 400 });
  await page.goto(graphPage(symbiote.url));
  const panel = await pick(page, 'perimeter');
  await expect(panel.locator('.symbol-code')).toBeVisible();
  const jump = panel.locator('.panel-findings-jump');
  await expect(jump).toHaveText('1 warning');
  const finding = panel.locator('.finding').first();
  await expect(finding).not.toBeInViewport({ ratio: 1 });
  await jump.click();
  await expect(finding).toBeInViewport({ ratio: 1 });
  // The head stays, its line with it: the finding is under it, not behind it.
  const head = await panel.locator('.panel-head').boundingBox();
  const box = await finding.boundingBox();
  expect(box?.y ?? 0).toBeGreaterThanOrEqual((head?.y ?? 0) + (head?.height ?? 0) - 1);

  // A settled change has no line: the tab folds it, and so does the head.
  const shape = await pick(page, 'Shape');
  await expect(shape.locator('.panel-findings-jump')).toHaveCount(0);
});

test('with no code to draw, the signature leads and one line says why', async ({ page }) => {
  // A graph file opened by itself: no sources served.
  await page.goto(`${symbiote.url}?graph=api/graph&view=graph`);
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
  const panel = await pick(page, 'perimeter');
  expect(await blocks(panel)).toEqual(['signature', 'no code', 'findings', 'actions', 'links']);
  await expect(panel.locator('.panel-no-code')).toHaveText(
    'Its code shows when the graph is opened with symbiote view.',
  );
});
