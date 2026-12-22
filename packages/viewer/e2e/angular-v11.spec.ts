import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectProgress, showFacts, showSide } from './review-page.js';
import { graphPage, serveFixture, wholeFirst, type Running } from './symbiote.js';

// `symbiote view --plugin angular` on an Angular 11 app (NgModule, `templateUrl`, `*ngFor`,
// `*ngIf`): HeroService.getHeroes takes a limit, HeroesComponent.onSelect became select() but the
// template still calls onSelect, and a new button calls add(). What the analysis found is what
// the viewer draws: the change's facts, each symbol in its file's box in its status colour with
// its signature and findings, and the template's own diff, `@` in its text included (plain text
// before Angular 17's blocks).
let symbiote: Running;
const errors: string[] = [];

const SERVICE = 'src/app/hero.service.ts';
const HTML = 'src/app/heroes.component.html';
const HEROES = 'src/app/heroes.component.ts';

interface Changed {
  id: string;
  label: string;
  kind: string;
  tone: 'added' | 'removed' | 'modified';
  /** The card's second line (V119): its head signature after its name, or its base one's. */
  signature: string;
  /** What changed in a modified symbol. */
  delta: string[];
  /** Severity of its one finding. */
  finding?: 'error' | 'warning' | 'info';
  /** Its finding is a settled signature change: in the list's fold, no count on its card (1251). */
  settled?: true;
}

/** Every changed symbol, in the change list's reading order. */
const CHANGED: Changed[] = [
  {
    id: `${SERVICE}#HeroService.getHeroes`,
    label: 'HeroService.getHeroes',
    kind: 'method',
    tone: 'modified',
    signature: '(limit: number): Hero[]',
    delta: ['signature', 'body'],
    finding: 'info',
    settled: true,
  },
  {
    id: `${HTML}#(template)`,
    label: 'heroes.component.html',
    kind: 'template',
    tone: 'modified',
    signature: 'template of HeroesComponent',
    delta: ['body'],
  },
  {
    id: `${HEROES}#HeroesComponent`,
    label: 'HeroesComponent',
    kind: 'class',
    tone: 'modified',
    signature: 'class implements OnInit',
    delta: ['body'],
  },
  {
    id: `${HEROES}#HeroesComponent.ngOnInit`,
    label: 'HeroesComponent.ngOnInit',
    kind: 'method',
    tone: 'modified',
    signature: '(): void',
    delta: ['body'],
  },
  {
    id: `${HEROES}#HeroesComponent.onSelect`,
    label: 'HeroesComponent.onSelect',
    kind: 'method',
    tone: 'removed',
    signature: '(hero: Hero): void',
    delta: [],
    finding: 'error',
  },
  {
    id: `${HEROES}#HeroesComponent.select`,
    label: 'HeroesComponent.select',
    kind: 'method',
    tone: 'added',
    signature: '(hero: Hero): void',
    delta: [],
    finding: 'warning',
  },
  {
    id: `${HEROES}#HeroesComponent.add`,
    label: 'HeroesComponent.add',
    kind: 'method',
    tone: 'added',
    signature: '(name: string): void',
    delta: [],
  },
];

/** How each tone reads on a card and in the panel (V118, decision 1248). */
const WORDS = { added: 'Added', removed: 'Removed', modified: 'Edited' } as const;

const fileOf = (id: string) => id.slice(0, id.indexOf('#'));
const node = (page: Page, id: string) => page.locator(`.react-flow__node[data-id="${id}"]`);
const box = (page: Page, file: string) => node(page, `group:file:${file}`);
const panel = (page: Page) => page.getByRole('complementary', { name: 'Symbol detail' });
/** A group of the detail's neighbours by its heading (V90). */
const group = (page: Page, heading: RegExp) =>
  panel(page).locator('.neighbours-group', { has: page.getByRole('heading', { name: heading }) });
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Review' });

/** Opens a symbol from the change list; the canvas zooms to it. */
async function open(page: Page, label: string): Promise<void> {
  await showSide(page, 'Changes');
  await sidebar(page).getByRole('button', { name: label, exact: true }).click();
  await expect(panel(page).locator('.panel-title')).toHaveText(label);
}

/** The colour a status is drawn in: its tone class's `--tone` (the legend drew it until V118). */
const swatch = (page: Page, tone: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.className = `tone-${name}`;
    document.body.append(probe);
    probe.style.color = getComputedStyle(probe).getPropertyValue('--tone').trim();
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, tone);

/** A symbol's colour on the canvas: its tone, which its ground and edge are mixed from (V31). */
const colourOf = (symbol: Locator) =>
  symbol.locator('.symbol').evaluate((el) => {
    // Drawn by a probe, for the page's own `rgb(…)` of whatever the token says.
    const probe = document.createElement('span');
    probe.style.color = getComputedStyle(el).getPropertyValue('--tone').trim();
    el.append(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    return rgb;
  });

async function rect(locator: Locator) {
  const r = await locator.boundingBox();
  expect(r, 'drawn on the page').not.toBeNull();
  return r!;
}

test.beforeAll(async () => {
  symbiote = await serveFixture('packages/plugin-angular/test/fixtures/ng11', [
    '--plugin',
    'angular',
  ]);
});

test.afterAll(() => symbiote.stop());

test.beforeEach(async ({ page }) => {
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(graphPage(symbiote.url));
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
});

test.afterEach(() => expect(errors).toEqual([]));

test("the change's facts count its files, lines and findings", async ({ page }) => {
  // The commits compared are the head's title when no branch or request names the diff (V72).
  await expect(page.locator('.bar .revisions')).toHaveText(
    /^HEAD~1 \([0-9a-f]{7}\) → HEAD \([0-9a-f]{7}\)$/,
  );
  // git's files and lines (V90, decision 839).
  const facts = await showFacts(page);
  await expect(facts.locator('.summary-files')).toHaveText('3');
  await expect(facts.locator('.file-totals')).toHaveText(/^\+\d+ −\d+$/);
  await expect(facts.locator('.summary-symbols')).toHaveText('2 added, 4 edited, 1 removed');
  // The info, a signature change whose only user was updated, is folded in the list: not counted
  // (V100, decisions 968–969).
  await expect(facts.locator('.finding-pill')).toHaveText(['1 error', '1 warning']);
});

test('findings under their files, worst first, lead to their symbol', async ({ page }) => {
  // The files are first (V119); the settled signature change in a fold below (V100, decision 969).
  await expect(sidebar(page).getByRole('tab', { name: 'Files' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const rows = page.locator('.finding-row');
  // Each severity an icon, named for a reader (V90).
  for (const [i, severity] of ['error', 'warning'].entries()) {
    await expect(rows.nth(i).locator('.finding-icon')).toHaveAttribute('aria-label', severity);
  }
  // The rule that found it is its tip (V119).
  for (const [i, rule] of ['removed-still-referenced', 'orphan-added'].entries())
    await expect(rows.nth(i)).toHaveAttribute('data-tip', rule);
  await expect(rows.locator('.finding-row-message')).toHaveText([
    'HeroesComponent.onSelect was removed but is still used by 1 symbol: heroes.component.html',
    'HeroesComponent.select is new and nothing references it',
    '1 signature change, nothing left to update',
  ]);
  await page.locator('.finding-fold').click();
  await expect(rows.nth(3).locator('.finding-icon')).toHaveAttribute('aria-label', 'note');
  await expect(rows.nth(3).locator('.finding-row-message')).toHaveText(
    'HeroService.getHeroes changed its signature; its only user was updated',
  );

  // The error opens the removed method: the template that still calls it is its user.
  await rows.first().click();
  const detail = panel(page);
  await expect(detail.locator('.panel-title')).toHaveText('HeroesComponent.onSelect');
  await expect(detail.locator('.panel-kind')).toHaveText('Method');
  await expect(detail.locator('.panel-head .symbol-mark')).toHaveText('Removed');
  await expect(detail.locator('.panel-changed')).toHaveCount(0);
  await expect(detail.locator('.finding-message')).toHaveText(
    'It was removed but is still used by 1 symbol: heroes.component.html',
  );
  await expect(detail.locator('.finding-message')).toHaveAttribute(
    'data-tip',
    'Found by removed-still-referenced',
  );
  await expect(detail.locator('.sig')).toHaveText('onSelect(hero: Hero): void');
  // The template still calls it: by the finding, it still uses it (V90, decision 841).
  const still = group(page, /^Still calls it/);
  await expect(still.locator('.neighbour-name')).toHaveText(['heroes.component.html']);
  await expect(node(page, CHANGED[4]!.id).locator('.symbol')).toHaveClass(/selected/);
});

test('the change list holds every changed symbol, by file, in its colour', async ({ page }) => {
  await showSide(page, 'Changes');
  await expect(page.getByRole('tab', { name: /Changes/ })).toContainText(`${CHANGED.length}`);
  await expectProgress(page, '0 of 3', `0 of ${CHANGED.length}`);
  await expect(sidebar(page).locator('.list-file-name')).toHaveText([SERVICE, HTML, HEROES]);
  await expect(sidebar(page).locator('.list-link')).toHaveText(CHANGED.map((s) => s.label));
  const items = sidebar(page).locator('.list-item');
  for (const [i, symbol] of CHANGED.entries()) {
    await expect(items.nth(i)).toHaveClass(new RegExp(`\\btone-${symbol.tone}\\b`));
  }
});

test('the canvas draws each symbol in its file box, in its status colour', async ({ page }) => {
  const canvas = await rect(page.locator('.react-flow'));
  await test.info().attach('overview', { body: await page.screenshot(), contentType: 'image/png' });

  // A box per changed file, marked changed; the files around them as context.
  for (const file of [SERVICE, HTML, HEROES]) {
    await expect(box(page, file).locator('.file-box')).toHaveClass(/\bchanged\b/);
  }
  for (const file of ['src/app/hero-detail.component.ts', 'src/app/app.module.ts']) {
    await expect(box(page, file)).toBeAttached();
    await expect(box(page, file).locator('.file-box')).not.toHaveClass(/\bchanged\b/);
  }

  // The statuses' colours are distinct, and each symbol is drawn in its status's.
  const colours = {
    added: await swatch(page, 'added'),
    removed: await swatch(page, 'removed'),
    modified: await swatch(page, 'modified'),
  };
  expect(new Set(Object.values(colours)).size).toBe(3);

  for (const symbol of CHANGED) {
    const drawn = node(page, symbol.id);
    await expect(drawn.locator('.symbol')).toHaveClass(new RegExp(`\\btone-${symbol.tone}\\b`));
    expect(await colourOf(drawn), symbol.label).toBe(colours[symbol.tone]);

    // Inside its file's box, and on screen: the first view fits the whole change.
    const r = await rect(drawn);
    const outer = await rect(box(page, fileOf(symbol.id)));
    expect(r.x, `${symbol.label} in its box`).toBeGreaterThanOrEqual(outer.x - 1);
    expect(r.y, `${symbol.label} in its box`).toBeGreaterThanOrEqual(outer.y - 1);
    expect(r.x + r.width, `${symbol.label} in its box`).toBeLessThanOrEqual(
      outer.x + outer.width + 1,
    );
    expect(r.y + r.height, `${symbol.label} in its box`).toBeLessThanOrEqual(
      outer.y + outer.height + 1,
    );
    expect(r.x, `${symbol.label} on screen`).toBeGreaterThanOrEqual(canvas.x);
    expect(r.y, `${symbol.label} on screen`).toBeGreaterThanOrEqual(canvas.y);
    expect(r.x + r.width, `${symbol.label} on screen`).toBeLessThanOrEqual(canvas.x + canvas.width);
    expect(r.y + r.height, `${symbol.label} on screen`).toBeLessThanOrEqual(
      canvas.y + canvas.height,
    );
  }

  // No symbol covers another.
  const all = page.locator('.react-flow__node-symbol');
  const rects = await Promise.all((await all.all()).map(rect));
  for (const [i, a] of rects.entries()) {
    for (const b of rects.slice(i + 1)) {
      const overlap =
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
      expect(overlap, 'symbols overlap').toBe(false);
    }
  }
});

test('zoomed in, each symbol reads as what changed in it', async ({ page }) => {
  for (const symbol of CHANGED) {
    await open(page, symbol.label);
    const drawn = node(page, symbol.id);
    // Close enough to read: not the map.
    await expect(page.locator('.react-flow.map')).toHaveCount(0);
    await expect(drawn.locator('.symbol')).toHaveClass(/\bselected\b/);
    await expect(drawn.locator('.symbol-name')).toHaveText(symbol.label);
    await expect(drawn.locator('.symbol-name')).toBeVisible();
    await expect(drawn.locator('.symbol-signature')).toHaveText(symbol.signature);
    // How it changes in a word, its worst finding a sign (V119); its kind is in its tip, what
    // changed in it the panel's.
    await expect(drawn.locator('.symbol-mark')).toHaveText(WORDS[symbol.tone]);
    await expect(drawn.locator('.symbol')).toHaveAttribute(
      'data-tip',
      new RegExp(`\\n${symbol.kind}`),
    );
    const found = drawn.locator('.symbol-count');
    if (symbol.finding && !symbol.settled)
      await expect(found).toHaveAccessibleName(`1 ${symbol.finding}`);
    else await expect(found).toHaveCount(0);
    const decoration = await drawn
      .locator('.symbol-name')
      .evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(decoration, `${symbol.label} struck through`).toBe(
      symbol.tone === 'removed' ? 'line-through' : 'none',
    );

    const detail = panel(page);
    await expect(detail.locator('.panel-kind')).toHaveText(new RegExp(`^${symbol.kind}$`, 'i'));
    await expect(detail.locator('.panel-head .symbol-mark')).toHaveText(WORDS[symbol.tone]);
    await expect(detail.locator('.panel-changed')).toHaveText(
      symbol.delta.length > 0 ? [`Its ${symbol.delta.join(' and ')} changed.`] : [],
    );
    await expect(detail.locator('.panel-file')).toHaveText(fileOf(symbol.id));
  }
  await test
    .info()
    .attach('zoomed-in', { body: await page.screenshot(), contentType: 'image/png' });
});

test('a changed signature reads once, the added parameter marked, with the line diff', async ({
  page,
}) => {
  await open(page, 'HeroService.getHeroes');
  const detail = panel(page);
  // V103 (decision 976): one signature, its added words marked, nothing struck.
  await expect(detail.locator('.sig')).toHaveText('getHeroes(limit: number): Hero[]');
  await expect(detail.locator('.sig ins')).toHaveText(['limit: number']);
  await expect(detail.locator('.sig del')).toHaveCount(0);
  await expect(detail.locator('.row-del .text')).toHaveText([
    '  getHeroes(): Hero[] {',
    '    return this.heroes;',
  ]);
  await expect(detail.locator('.row-add .text')).toHaveText([
    '  getHeroes(limit: number): Hero[] {',
    '    return this.heroes.slice(0, limit);',
  ]);
  await expect(group(page, /^What calls it/).locator('.neighbour-name')).toHaveText([
    'HeroesComponent.ngOnInit',
  ]);
});

test('an Angular 11 template opens with its own diff and what it uses', async ({ page }) => {
  await open(page, 'heroes.component.html');
  const detail = panel(page);
  await expect(detail.locator('.panel-head .symbol-mark')).toHaveText('Edited');
  await expect(detail.locator('.panel-changed')).toHaveText('Its body changed.');
  await expect(detail.locator('.sig')).toHaveText('template of HeroesComponent');

  // Lines added and removed, in the file's own numbering; `@` in text is text in Angular 11.
  const row = (type: string, text: string) => detail.locator(`.row-${type}`, { hasText: text });
  await expect(detail.locator('.row-add .text')).toHaveText([
    '<input #heroName placeholder="New hero" />',
    '<button (click)="add(heroName.value)">Add</button>',
    '<p>Questions? Mail team@heroes.example</p>',
  ]);
  await expect(detail.locator('.row-del .text')).toHaveText([
    '<p>Questions? Mail heroes@example.com</p>',
  ]);
  await expect(row('add', 'add(heroName.value)').locator('.ln')).toHaveText(['', '3']);
  await expect(row('del', 'heroes@example.com').locator('.ln')).toHaveText(['8', '']);
  // Unchanged: the `*ngFor` row still calls onSelect.
  await expect(row('same', '(click)="onSelect(hero)"').locator('.ln')).toHaveText(['3', '5']);

  // The error on the method it still calls is mentioned here too.
  await expect(detail).toContainText(
    'HeroesComponent.onSelect was removed but is still used by 1 symbol: heroes.component.html',
  );

  // What the template places, binds and calls: onSelect is gone, so its call no longer resolves.
  // By side (V90): what it uses now, a new use said so; what it no longer does apart.
  await expect(group(page, /^What it calls or uses/).locator('.neighbour-name')).toHaveText([
    'HeroDetailComponent',
    'HeroDetailComponent.hero',
    'HeroesComponent.add',
    'HeroesComponent.heroes',
    'HeroesComponent.selectedHero',
  ]);
  // The call that no longer resolves is no card and no row: a line (V118, decision 1249).
  await expect(detail.locator('.outside-code')).toContainText('1 call Symbiote cannot trace');
  await expect(
    group(page, /^What it calls or uses/).locator('li', { hasText: 'HeroesComponent.add' }),
  ).toContainText('added here');
  await expect(group(page, /^No longer calls or uses/).locator('.neighbour-name')).toHaveText([
    'HeroesComponent.onSelect',
  ]);
  await test.info().attach('template', { body: await page.screenshot(), contentType: 'image/png' });
});
