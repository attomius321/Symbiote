import { expect, test, type Locator, type Page } from '@playwright/test';
import { showSide } from './review-page.js';
import { graphPage, serveFixture, wholeFirst, type Running } from './symbiote.js';

// V100 (decisions 968–970): findings where the reviewer looks. The facts count what the list says
// under its files, one line per severity, and a click on one goes to the first of them (V119; in
// the head and a tab of their own until then). Signature changes with nothing left to update fold
// into one row. On the map, a symbol keeps its findings count, scaled like the file names, and its
// file's name takes the worst severity's colour.
//
// `callers`: `legacy` removed and still used (error), `triple` added and unused (warning), `add`
// changed compatibly (info, settled), all in src/math.ts. `detectors`: an error, two warnings, an
// info that is not a signature change (`volume`) and a compatible one (`Shape`, settled).
let callers: Running;
let detectors: Running;
const errors: string[] = [];

test.beforeAll(async () => {
  [callers, detectors] = await Promise.all([serveFixture('callers'), serveFixture('detectors')]);
});

test.afterAll(() => {
  callers.stop();
  detectors.stop();
});

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

const facts = (page: Page) => page.getByRole('complementary', { name: 'This change' });
const counts = (page: Page) => facts(page).locator('.finding-count');
const counted = (page: Page) => facts(page).locator('.change-findings .count');
const rows = (page: Page, severity: string) => page.locator(`.finding-row.finding-${severity}`);

test('on callers, the facts and the list give the same numbers, by severity', async ({ page }) => {
  await wholeFirst(page);
  await page.goto(graphPage(callers.url));
  await expect(counts(page)).toHaveText(['1 error', '1 warning']);
  await expect(counted(page)).toHaveText('2');
  await expect(rows(page, 'error')).toHaveCount(1);
  await expect(rows(page, 'warning')).toHaveCount(1);
  await expect(rows(page, 'info')).toHaveCount(0);

  // `add`, changed compatibly, is in a fold below the rest; a click opens it.
  const fold = page.locator('.finding-fold');
  await expect(fold).toHaveCount(1);
  await expect(fold).toContainText('1 signature change, nothing left to update');
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(rows(page, 'info')).toHaveText([/add changed its signature compatibly/]);
  await rows(page, 'info').click();
  await expect(page.locator('.panel-title')).toHaveText('add');
  // Opened, its findings still count in the fold, not in the facts.
  await page.keyboard.press('Escape');
  await expect(counts(page)).toHaveText(['1 error', '1 warning']);
  await expect(counted(page)).toHaveText('2');
});

test('copies a path as it is, and code without what is said on its lines (V119)', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detectors.url);
  await expect(page.locator('.file-issue').first()).toBeVisible();
  const copied = async () => {
    await page.keyboard.press('Control+c');
    return page.evaluate(() => navigator.clipboard.readText());
  };
  await page.locator('.file-path').click({ clickCount: 3 });
  expect((await copied()).trim()).toBe('src/shapes.ts');

  const code = await page.evaluate(() => {
    const row = document.querySelector('.file-issue')!.closest('.row')!;
    const [from, to] = [row, row.nextElementSibling!].map((line) => line.querySelector('.text')!);
    getSelection()!.setBaseAndExtent(from!, 0, to!, to!.childNodes.length);
    return `${from!.textContent}\n${to!.textContent}`;
  });
  expect(await copied()).toBe(code);
});

test('says a finding on its line of the file too, in its severity, its sentence whole', async ({
  page,
}) => {
  await page.goto(detectors.url);
  const said = (severity: string) => page.locator(`.file-code .file-issue.issue-${severity}`);
  await expect(said('error')).toHaveText(['Removed but still used by render']);
  await expect(said('warning')).toHaveText([
    'New and nothing references it',
    'New and nothing references it',
  ]);
  await expect(said('info')).toHaveText(['New public API; nothing in the repo uses it yet']);
  // On the line of the symbol it is about, at its right end, the line's own words whole beside it.
  const line = page.locator('.file-code .row', { has: page.locator('.issue-error') });
  await expect(line).toContainText('clear(): void {}');
  const [row, label] = [await line.boundingBox(), await said('error').boundingBox()];
  expect(label!.x + label!.width).toBeCloseTo(row!.x + row!.width, 0);
});

test('a severity of the facts goes to the first of them, its row in focus, on Files too', async ({
  page,
}) => {
  await page.goto(detectors.url);
  await expect(page.locator('.file-view')).toBeVisible();
  // On Files the facts wait to be asked for (V119).
  await expect(facts(page)).toHaveCount(0);
  await page.keyboard.press(']');
  await expect(counts(page)).toHaveText(['1 error', '2 warnings', '1 note']);

  await counts(page).filter({ hasText: '1 note' }).click();
  const note = rows(page, 'info').first();
  await expect(note).toContainText('volume');
  await expect(note).toBeFocused();
  await expect(note).toBeInViewport();
  await expect(page.locator('.file-code .row.anchored')).toContainText('volume');

  // On Graph, from the list's other side, and out of a file folded.
  await page.keyboard.press('g');
  await expect(page).toHaveURL(/[?&]view=graph/);
  await expect(page.locator('.panel-title')).toHaveText('volume');
  await page.keyboard.press('Escape');
  const warning = rows(page, 'warning').first();
  const file = page.locator('.files-item').filter({ has: warning });
  await file.locator('.file-fold').click();
  await expect(warning).toHaveCount(0);
  await showSide(page, 'Changes');
  await counts(page).filter({ hasText: '2 warnings' }).click();
  await expect(warning).toBeFocused();
  await expect(warning).toHaveClass(/current/);
  // The settled one is folded, not counted.
  await page.keyboard.press('Escape');
  await expect(counted(page)).toHaveText('4');
  await expect(page.locator('.finding-fold')).toContainText('1 signature change');
});

for (const [name, fixture, listed] of [
  ['callers', () => callers, 2],
  ['detectors', () => detectors, 4],
] as const) {
  test(`on ${name}, the cards count what the list says (V118, decision 1251)`, async ({ page }) => {
    await wholeFirst(page);
    await page.goto(graphPage(fixture().url));
    await expect(page.locator('.files-list .finding-row')).toHaveCount(listed);
    // Every changed card is drawn in the whole change: the counts on them ("1 error") add up to
    // the list's, and the settled signature change carries none.
    await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
    const counts = await page
      .locator('.react-flow__node-symbol .symbol-count')
      .evaluateAll((signs) => signs.map((sign) => sign.getAttribute('aria-label') ?? ''));
    expect(
      counts
        .join(' ')
        .match(/\d+/g)
        ?.reduce((sum, n) => sum + Number(n), 0),
    ).toBe(listed);
    const settled = name === 'callers' ? 'src/math.ts#add' : undefined;
    if (settled) {
      await expect(
        page.locator(`.react-flow__node[data-id="${settled}"] .symbol-count`),
      ).toHaveCount(0);
    }
  });
}

/** React Flow's zoom as drawn. */
const zoomOf = (page: Page) =>
  page
    .locator('.react-flow__viewport')
    .evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);

/** Zooms with the wheel at the canvas's centre until the zoom is `zoom` (as pick.spec.ts). */
async function zoomTo(page: Page, zoom: number) {
  const pane = await page.locator('.react-flow__pane').boundingBox();
  if (!pane) throw new Error('no canvas');
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2);
  for (let step = 0; step < 6; step++) {
    await page.waitForTimeout(350);
    const now = await zoomOf(page);
    if (Math.abs(now - zoom) < 0.002) return;
    await page.mouse.wheel(0, -Math.log2(zoom / now) / 0.002);
  }
  await page.waitForTimeout(350);
  expect(await zoomOf(page)).toBeCloseTo(zoom, 2);
}

/** The colour a token draws text in, as the page computes it. */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

for (const theme of ['dark', 'light'] as const) {
  test(`the map keeps a finding's count, at a name's size, and colours its file (${theme})`, async ({
    page,
  }) => {
    // The whole change first (V109): this spec starts from it, not from the riskiest finding.
    await wholeFirst(page);
    await page.addInitScript((kept) => localStorage.setItem('symbiote.viewer.theme', kept), theme);
    await page.goto(graphPage(callers.url));
    const legacy = page.locator('.react-flow__node[data-id="src/math.ts#legacy"]');
    await expect(legacy).toBeVisible();
    // The count is drawn at its card's 16 px on screen, whatever the zoom (decision 37: by
    // transform, not a font size), centred on the card's top-right corner, by its file's box:
    // above the box's name, which the box draws above the cards.
    const count = page.locator('.map-count[data-symbol="src/math.ts#legacy"]');
    const fileName = page.locator('.file-name', { hasText: /^math\.ts$/ });
    const middle = async (of: Locator) => {
      const box = (await of.boundingBox())!;
      return { ...box, right: box.x + box.width, bottom: box.y + box.height };
    };
    await zoomTo(page, 0.44);
    await expect(page.locator('.react-flow.map')).toBeVisible();
    await expect(count).toBeVisible();
    const near = await middle(count);
    expect(near.x + near.width / 2).toBeCloseTo((await middle(legacy)).right, 0);
    expect(near.y + near.height / 2).toBeCloseTo((await middle(legacy)).y, 0);
    expect(near.x).toBeGreaterThan((await middle(fileName)).right);

    // Farther out the name, as large as before, reaches that corner: the count stands under it, at
    // the same card (V119; it hid the name's middle).
    await zoomTo(page, 0.2);
    await expect(count).toHaveText('1');
    await expect(count).toHaveClass(/count-error/);
    const box = await middle(count);
    expect(box.height).toBeCloseTo(16, 0);
    expect(box.width).toBeGreaterThanOrEqual(15.5);
    expect(box.x + box.width / 2).toBeCloseTo((await middle(legacy)).right, 0);
    expect(box.x).toBeLessThan((await middle(fileName)).right);
    expect(box.y).toBeGreaterThanOrEqual((await middle(fileName)).bottom);
    expect(box.y).toBeLessThan((await middle(fileName)).bottom + 3);
    // `add`'s settled change keeps its count on its card only; the cards' own are hidden here.
    await expect(page.locator('.map-count')).toHaveCount(2);
    await expect(page.locator('.map-count[data-symbol="src/math.ts#add"]')).toHaveCount(0);
    await expect(legacy.locator('.symbol-count')).toBeHidden();

    // math.ts holds the error: its name in the error's colour; app.ts, context, muted as before.
    const name = (file: string) =>
      page.locator('.react-flow__node-file', {
        has: page.locator('.file-name', { hasText: new RegExp(`^${file}$`) }),
      });
    await expect(name('math.ts').locator('.file-name')).toHaveCSS(
      'color',
      await tokenColour(page, '--error'),
    );
    await expect(name('app.ts').locator('.file-name')).toHaveCSS(
      'color',
      await tokenColour(page, '--muted'),
    );
  });
}
