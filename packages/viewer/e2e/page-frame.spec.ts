import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { approveBranch, queueMerge } from './approve.js';
import { squareCorners } from './corners.js';
import { hiveMocks, manyRows, mockOverview, normalMocks } from './overview-data.js';
import { oddSizes, unevenLines, unevenRows } from './rows.js';
import {
  serveAgentBranch,
  serveCheckedBranch,
  serveLongHistory,
  serveNewRepository,
  serveWorkspaces,
  type Running,
} from './symbiote.js';
import { done, FILES } from './to-check-data.js';

// One frame for every page (V72, decision 507; V119, decisions 1254, 1255): the whole main area; one
// toolbar, 52 px, its title at one x; under it panes that meet at a hairline and end at the window's
// edges, at any window size. Before V119 the pages were cards, 12 px from the edges and 8 apart.
let symbiote: Running;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const POLL = { timeout: 15_000 };
const TOOLBAR = 52;
/** The title from the main area's left, or from the way back, where a page's toolbar has one. */
const TITLE_AT = 16;
const TITLE_AFTER_BACK = 10;
/** What a scrollbar takes, in the room a pane keeps for it (`--scrollbar`). */
const BAR = 10;
const SIZES = [
  [1440, 900],
  [2560, 1360],
] as const;

type Box = { x: number; y: number; width: number; height: number };
interface Frame {
  main: Box;
  page: Box;
  bar: Box;
  title: Box;
  /** Where the way back ends, on the toolbar; null with none there. */
  back: number | null;
  /** Its panes pass under the toolbar. */
  under: boolean;
  /** From the left to the right: its panes, its inspector. */
  panes: (Box & { name: string })[];
  /** Each part that can scroll down: the room its scrollbar has, and its insets, that room in them. */
  scrolls: { name: string; room: number; left: number; right: number; layer: string }[];
  /** Each strip over a pane and each section of an inspector: where its first word is. */
  heads: { name: string; height: number; inset: number }[];
  /** From the toolbar's last command to its right edge; null with none there. */
  end: number | null;
  /** In a list of rows with lines under their names: each group's name from its first row's. */
  groups: { name: string; from: number }[];
}

function frame(page: Page): Promise<Frame> {
  return page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const shown = (el: Element) => el.getBoundingClientRect().width > 0;
    const name = (el: Element) => `.${[...el.classList].join('.')}`;
    const main = document.querySelector('.shell-main') ?? document.body;
    const own = [...main.querySelectorAll('.page')].find(shown)!;
    const bar = own.querySelector('.page-head')!;
    const panes = own.querySelector('.panes')!;
    const firstWord = (el: Element) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.textContent?.trim() ? 1 : 3),
      });
      const range = document.createRange();
      const text = walker.nextNode();
      if (!text) return null;
      range.selectNodeContents(text);
      return range.getBoundingClientRect().x;
    };
    const controls = [
      ...bar.querySelectorAll(':is(.page-actions, .page-end) :is(button, a, input)'),
    ]
      .filter(shown)
      .map((el) => (el.closest('.find-field, .segmented, .tools') ?? el).getBoundingClientRect())
      .map(({ right }) => right);
    const scrolls = [...panes.querySelectorAll<HTMLElement>('*')].filter((el) => {
      const { overflowY } = getComputedStyle(el);
      const { width, height } = el.getBoundingClientRect();
      // A field, a quote or a command scrolls in itself; a terminal has a scrollbar of its own.
      return (
        /auto|scroll/.test(overflowY) &&
        width > 200 &&
        height > 300 &&
        !el.closest('.xterm') &&
        !/^(TEXTAREA|PRE)$/.test(el.tagName)
      );
    });
    return {
      main: box(main),
      page: box(own),
      bar: box(bar),
      title: box(bar.querySelector('h1')!),
      back: bar.querySelector('.back-button')?.getBoundingClientRect().right ?? null,
      under: own.classList.contains('under'),
      panes: [...panes.children]
        .filter((el) => shown(el) && !el.classList.contains('resizer'))
        .map((el) => ({ name: name(el), ...box(el) })),
      scrolls: scrolls.map((el) => {
        const style = getComputedStyle(el);
        const borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
        const room = el.offsetWidth - el.clientWidth - borders;
        // An inspector's insets are its sections'.
        const inset = getComputedStyle(el.querySelector(':scope > .inspector-section') ?? el);
        const [left, right] = [parseFloat(inset.paddingLeft), parseFloat(inset.paddingRight)];
        return { name: name(el), room, left, right: right + room, layer: style.willChange };
      }),
      heads: [...own.querySelectorAll('.card-head, .inspector-section')].filter(shown).map((el) => {
        const { x, height } = el.getBoundingClientRect();
        const border = parseFloat(getComputedStyle(el).borderLeftWidth);
        return { name: name(el), height, inset: (firstWord(el) ?? x) - x - border };
      }),
      end: controls.length > 0 ? bar.getBoundingClientRect().right - Math.max(...controls) : null,
      groups: [...own.querySelectorAll('.list-group')]
        .map((el) => ({ el, row: el.parentElement!.querySelector('.list-row.tall') }))
        .filter(({ el, row }) => row && shown(el) && shown(row))
        .map(({ el, row }) => ({
          name: el.textContent ?? '',
          from: (firstWord(el) ?? 0) - (firstWord(row!) ?? 0),
        })),
    };
  });
}

/** The frame's rules, each failure named by its page and its measure, all of them in one run. */
function expectFrame(f: Frame, page: string, panes: readonly string[]) {
  const near = (what: string, value: number, expected: number) =>
    expect
      .soft(Math.abs(value - expected), `${page}: ${what} is ${Math.round(value * 10) / 10}`)
      .toBeLessThanOrEqual(0.6);
  expect.soft(f.page, `${page}: it has the whole main area`).toEqual(f.main);
  near("the toolbar's height", f.bar.height, TOOLBAR);
  near("the toolbar's width", f.bar.width, f.main.width);
  near("the toolbar's top", f.bar.y - f.main.y, 0);
  if (f.back === null) near('the title', f.title.x - f.main.x, TITLE_AT);
  else near('the title after the way back', f.title.x - f.back, TITLE_AFTER_BACK);
  const names = f.panes.map((pane) => pane.name).join(' ');
  for (const pane of panes) expect(names, `${page}: ${pane} shown`).toContain(pane);
  // From edge to edge, each beginning where the one before it ends.
  let at = f.main.x;
  for (const pane of f.panes) {
    near(`${pane.name}'s left`, pane.x - at, 0);
    near(`${pane.name}'s top`, pane.y - f.main.y, f.under ? 0 : TOOLBAR);
    near(`${pane.name}'s bottom`, f.main.y + f.main.height - (pane.y + pane.height), 0);
    at = pane.x + pane.width;
  }
  near("the last pane's right", f.main.x + f.main.width - at, 0);
  // What scrolls moves as one layer (V119): over the glass a pane has no ground of its own, and was
  // drawn anew at every frame, 72 % of a core where it now takes 53.
  for (const part of f.scrolls) {
    expect.soft(part.layer, `${page}: ${part.name} scrolls as a layer`).toBe('scroll-position');
  }
  // A pane keeps its scrollbar's room: what is in it does not move as it begins to scroll, and
  // stands as far from the right as from the left. A table's rows go from edge to edge.
  for (const part of f.scrolls.filter((it) => it.left > 0)) {
    near(`${part.name}: its scrollbar's room`, part.room, BAR);
    near(`${part.name}: its right inset`, part.right, part.left);
  }
  for (const head of f.heads) {
    if (head.name.startsWith('.card-head')) near(`${head.name}'s height`, head.height, 36);
    near(`${head.name}: its first word`, head.inset, 16);
  }
  if (f.end !== null) near("the toolbar's last command from the edge", f.end, 12);
  for (const group of f.groups) near(`${group.name} over its rows' names`, group.from, 0);
}

/** Symbiote's window floating: its corners are round, whatever stands in them. */
async function expectCorners(page: Page, name: string) {
  expect.soft(await squareCorners(page), `${name}: its corners`).toEqual([]);
  await page.getByRole('button', { name: 'Hide the sidebar' }).click();
  const inspector = page.getByRole('button', { name: 'Hide the inspector' });
  // Read at once: an Overview with nothing on it takes its inspector away when its list is read.
  const hides = await inspector.evaluateAll((all) =>
    all.some((button) => !(button as HTMLButtonElement).disabled),
  );
  if (hides) await inspector.click();
  expect.soft(await squareCorners(page), `${name}, its panes alone: its corners`).toEqual([]);
  if (hides) await page.getByRole('button', { name: 'Show the inspector' }).click();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
}

/** Its texts, at the text size it opens with and at Large (Settings, Appearance): those of a row on one
    line, each in a size of the scale, the lines of one text all as tall. */
async function expectText(page: Page, name: string) {
  const { textSize = '' } = await page.locator('html').evaluate((root) => ({ ...root.dataset }));
  for (const size of new Set([textSize, 'large'])) {
    await page.locator('html').evaluate((root, to) => (root.dataset.textSize = to), size);
    const at = `${name}${size && `, ${size} text`}`;
    expect.soft(await unevenRows(page), `${at}: each row on one line`).toEqual([]);
    expect.soft(await oddSizes(page), `${at}: each text in a size of the scale`).toEqual([]);
    expect.soft(await unevenLines(page), `${at}: each line of a text as tall`).toEqual([]);
  }
  await page.locator('html').evaluate((root, to) => {
    if (to) root.dataset.textSize = to;
    else delete root.dataset.textSize;
  }, textSize);
}

/** A page of the shell, at each size: its frame; its corners at the first. */
async function expectPage(page: Page, name: string, path: string, panes: readonly string[]) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto(`${symbiote.url}${path}`);
    await expect(page.locator(panes[0]!).first()).toBeVisible(POLL);
    await expect(page.locator('.nothing.reading')).toHaveCount(0, POLL);
    await page.evaluate(() => document.fonts.ready);
    expectFrame(await frame(page), `${name} at ${width}`, panes);
    await expectText(page, `${name} at ${width}`);
    if (width === SIZES[0][0]) await expectCorners(page, name);
  }
  await expectNarrowCorners(page, name);
  const [width, height] = SIZES[1];
  await page.setViewportSize({ width, height });
}

/** With no room for them, the sidebar and the inspector open over the page: both, and what is under. */
async function expectNarrowCorners(page: Page, name: string) {
  await page.setViewportSize({ width: 860, height: 760 });
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(page.locator('.shell.drawer-open > .sidenav:not([hidden])')).toBeVisible();
  expect.soft(await squareCorners(page), `${name}, the sidebar over it: its corners`).toEqual([]);
  await page.keyboard.press('Escape');
  const inspector = page.getByRole('button', { name: 'Show the inspector' });
  if ((await inspector.count()) === 0 || !(await inspector.isEnabled())) return;
  await inspector.click();
  await expect(page.getByRole('button', { name: 'Hide the inspector' })).toBeVisible();
  expect.soft(await squareCorners(page), `${name}, its inspector over it: its corners`).toEqual([]);
  await page.keyboard.press(']');
}

const HEADERS = { 'content-type': 'application/json', 'x-symbiote': '1' };
const turnHiveOn = (page: Page) =>
  page.request.post(`${symbiote.url}api/hive`, { headers: HEADERS, data: { on: true } });

test('the pages: the whole main area, one toolbar, panes from edge to edge', async ({ page }) => {
  const own = await serveWorkspaces();
  symbiote = own;
  await expectPage(page, 'Git', 'git', ['.branches']);
  await expectPage(page, 'Live', 'live', ['.pane']);
  await expectPage(page, 'New Workspace', 'start', ['.start-brief', '.inspector']);
  await expectPage(page, 'Nucleus', 'nucleus', ['.pane']);
  await expectPage(page, 'Skills', 'skills', ['.skills-list', '.skills-pane']);
  await expectPage(page, 'the Monitor', 'monitor', ['.monitor-place', '.inspector']);
  // Issues (IS1): origin here is a bare repository, on neither forge: the pane says so.
  await expectPage(page, 'Issues', 'issues', ['.issues-problem']);
  // History (V77): empty, one pane; with a finished workspace, the list and the picked one.
  await expectPage(page, 'History, empty', 'workspace-history', ['.history-none']);
  const record = join(own.repo, 'symbiote', 'workspaces', 'fix', 'old.json');
  mkdirSync(dirname(record), { recursive: true });
  writeFileSync(
    record,
    JSON.stringify({
      agent: null,
      base: own.shas[0],
      branch: 'fix/old',
      brief: '# Fix: old\n',
      created: '2026-10-20T09:00:00.000Z',
      finished: '2026-10-20T10:00:00.000Z',
      planFirst: false,
      worktree: `${own.repo}.worktrees/fix-old`,
    }),
  );
  await expectPage(page, 'History', 'workspace-history', ['.history-list', '.history-workspace']);
});

test('a repository without a commit: Set Up, and the pages that lead to it (NU11)', async ({
  page,
}) => {
  symbiote = await serveNewRepository();
  await expectPage(page, 'Set Up', 'setup', ['.pane', '.inspector']);
  await expectPage(page, 'the Overview, no commit', 'overview', ['.pane']);
  await expectPage(page, 'New Workspace, no commit', 'start', ['.pane']);
  await expectPage(page, 'Git, no commit', 'git', ['.branches']);
  await expectPage(page, 'the Monitor, no commit', 'monitor', ['.pane']);
  await expectPage(page, 'Issues, no origin', 'issues', ['.issues-problem']);
});

test("Settings' sections: the same frame, the way back over the list", async ({ page }) => {
  symbiote = await serveWorkspaces({ terminal: false });
  for (const section of ['', '?prompt=appearance', '?prompt=library', '?prompt=hive']) {
    await expectPage(page, `Settings${section}`, `settings${section}`, ['.pane']);
    // Beside the list, the title stands where every page's does (fix/settings-back). Looked at again:
    // the page was narrow, its way back on the toolbar, until just now.
    await expect.poll(async () => (await frame(page)).back).toBeNull();
  }
});

test('the Overview in both modes, empty and full: the same frame', async ({ page }) => {
  symbiote = await serveWorkspaces();
  // With no workspace and nothing today, it has no inspector.
  await expectPage(page, 'the Overview, empty', 'overview', ['.pane']);
  await mockOverview(page, manyRows(normalMocks()));
  await expectPage(page, 'the Overview, full', 'overview', ['.pane', '.inspector']);
  await turnHiveOn(page);
  await page.unrouteAll();
  await mockOverview(page, manyRows(hiveMocks()));
  await expectPage(page, "Hive's Overview", 'overview', ['.pane', '.inspector']);
  await expectPage(page, "Hive's Live", 'live', ['.pane']);
});

test('a workspace, its views and its merge: the same frame', async ({ page }) => {
  const own = await serveWorkspaces();
  symbiote = own;
  const branch = 'feature/add-half';
  const started = await page.request.post(`${symbiote.url}api/workspaces`, {
    headers: HEADERS,
    data: {
      kind: 'feature',
      title: 'Add a half function',
      parts: { goal: 'Return a / 2.' },
      branch,
      planFirst: false,
    },
  });
  if (!started.ok()) throw new Error(await started.text());
  const at = `?branch=${encodeURIComponent(branch)}`;
  await expectPage(page, 'the terminal', at, ['.workspace-main', '.inspector']);
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(page.locator('.term-half')).toHaveCount(2, POLL);
  expectFrame(await frame(page), 'Split', ['.workspace-main', '.inspector']);
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(page.locator('.term-half')).toHaveCount(1);

  own.commit(branch, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');
  own.report(branch, 'Done: half() in src/half.ts.');
  await expect(page.locator(`.ws-row[data-branch="${branch}"]`)).toContainText('1 commit', POLL);
  await expectPage(page, 'the thread', `${at}&thread`, ['.workspace-main', '.inspector']);
  await expectPage(page, 'the brief', `${at}&brief`, ['.workspace-main', '.inspector']);

  await approveBranch(page, symbiote.url, branch);
  await queueMerge(page, symbiote.url, branch);
  const merge = `?merge=${encodeURIComponent(branch)}`;
  await expectPage(page, 'its merge', merge, ['.merge-main', '.inspector']);
  await expectPage(page, "its merge's log", `${merge}&log`, ['.merge-main', '.inspector']);
});

test('a review, its files and its graph: the same frame, the way back before the title', async ({
  page,
}) => {
  symbiote = await serveAgentBranch();
  await expectPage(page, "a review's files", 'review/agent/', ['.file-view']);
  // A finding's symbol is picked as it opens: its details beside the canvas.
  await expectPage(page, "a review's graph", 'review/agent/?view=graph', [
    '.canvas-pane',
    '.panel',
  ]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary', { name: 'This change' })).toBeVisible(POLL);
  expectFrame(await frame(page), "a review's facts", ['.canvas-pane', '.review-facts']);
});

test('To Check, its places, its tests and its end: the same frame', async ({ page }) => {
  symbiote = await serveCheckedBranch(FILES, done());
  const panes = ['.check-page', '.inspector'];
  await expectPage(page, 'To Check', 'review/agent/', panes);
  const item = (name: RegExp) =>
    page.getByRole('navigation', { name: 'To Check' }).getByRole('button', { name }).click();
  for (const [name, row] of [
    ['its older tests', /^Older tests/],
    ['its new tests', /^New tests/],
  ] as const) {
    await item(row);
    expectFrame(await frame(page), name, panes);
    expect.soft(await unevenRows(page), `${name}: each row on one line`).toEqual([]);
  }
  await item(/^total: sum/);
  for (let i = 0; i < 4; i++) await page.keyboard.press('y');
  await expect(page.getByRole('heading', { name: 'Nothing Left to Check' })).toBeVisible();
  expectFrame(await frame(page), 'its end', panes);
});

// A table's head stands over the rows that scroll under it, and its columns are theirs.
test("Git's columns stand under their names, however long the history", async ({ page }) => {
  symbiote = await serveLongHistory(200);
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').nth(5)).toBeVisible(POLL);
  const [names, cells] = await page.evaluate(() => {
    /** Where the words of a row's cells begin. */
    const lefts = (row: Element) =>
      [...row.children]
        .filter((cell) => cell.tagName !== 'BUTTON' && cell.getBoundingClientRect().width > 0)
        .map((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return Math.round(range.getBoundingClientRect().x);
        });
    const head = document.querySelector('.commits-columns')!;
    const row = [...document.querySelectorAll('.commit')][5]!;
    return [lefts(head).slice(-3), lefts(row).slice(-3)];
  });
  expect(cells).toEqual(names);
});

/** Each field's label over it, and the field to the next label: `--field-label-gap`, `--field-gap`. */
function rhythm(page: Page, fields: string) {
  return page.evaluate((selector) => {
    const all = [...document.querySelectorAll(selector)].filter(
      (f) => f.getBoundingClientRect().height > 0,
    );
    return all.map((field, i) => {
      // A label and its "?" on a line, or a label alone.
      const name =
        field.querySelector('.field-label, .start-label') ?? field.querySelector(':scope > label');
      const label = name?.getBoundingClientRect();
      const control = name?.nextElementSibling?.getBoundingClientRect();
      const next = all[i + 1]?.getBoundingClientRect();
      const { y, height } = field.getBoundingClientRect();
      return {
        over: label && control ? control.y - (label.y + label.height) : null,
        next: next ? next.y - (y + height) : null,
      };
    });
  }, fields);
}

// One form rhythm (V72e, decision 508): before it a label stood 5, 9 or 13 px over its field, and
// 13 or 21 px from the one before.
test('forms: a label 6 px over its field, 16 to the next, in a page and in a dialog', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  const check = async (name: string, fields: string, gap = 16) => {
    await expect(page.locator(fields).first()).toBeVisible(POLL);
    const gaps = await rhythm(page, fields);
    expect(gaps.length, name).toBeGreaterThan(0);
    gaps.forEach(({ over, next }, i) => {
      expect.soft(over, `${name}: field ${i + 1}'s label over it`).toBeCloseTo(6, 0);
      if (next !== null) {
        expect.soft(next, `${name}: field ${i + 1} to the next label`).toBeCloseTo(gap, 0);
      }
    });
  };
  await page.goto(`${symbiote.url}start`);
  // A page of its own, its goal's field tall: a little more air between its parts.
  await check('New Workspace', '.start-form > .start-field', 20);
  await page.goto(`${symbiote.url}skills`);
  await check('New skill', '.skills-new > .skills-field');
  await page.goto(`${symbiote.url}git`);
  await page
    .locator('.commit')
    .first()
    .click({ button: 'right', position: { x: 120, y: 10 } });
  await page.getByRole('menuitem', { name: 'New Branch Here…' }).click();
  // Once it stands: it grows as it opens.
  await page
    .locator('.dialog')
    .evaluate((dialog) =>
      Promise.all(dialog.getAnimations({ subtree: true }).map((each) => each.finished)),
    );
  await check('A dialog', '.dialog .git-field');
  const box = await page.locator('.dialog').boundingBox();
  const heading = await page.locator('.dialog h2').boundingBox();
  expect((heading?.x ?? 0) - (box?.x ?? 0), "A dialog's heading in").toBeCloseTo(20, 0);
});
