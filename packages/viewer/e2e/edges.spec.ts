import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Graph, GraphEdge, GraphNode } from '@symbiote/core';
import { showSide } from './review-page.js';
import { graphPage, serveFixture, wholeFirst, type Running } from './symbiote.js';

// React Flow checks every edge it is given on every frame of a move (V8c). A generated change
// with more edges than a moving view draws: 21 symbols of `a.ts` call each of 20 in `b.ts`, and
// `first` also calls `c.ts`. On the map each linked file pair is one edge; while the view moves,
// only the selected symbol's edges are drawn. The `callers` fixture is small: nothing changes.
let symbiote: Running;
const errors: string[] = [];

function manyEdges(): Graph {
  const callers = ['src/a.ts#first', ...Array.from({ length: 20 }, (_, i) => `src/a.ts#a${i}`)];
  const callees = Array.from({ length: 20 }, (_, i) => `src/b.ts#b${i}`);
  return callsGraph([
    ...callers.flatMap((from) => callees.map((to): [string, string] => [from, to])),
    ['src/a.ts#first', 'src/c.ts#c'],
  ]);
}

/** The symbols of those calls, all changed, and nothing else. */
function callsGraph(pairs: [from: string, to: string][]): Graph {
  const base = JSON.parse(
    readFileSync(
      new URL('../../core/test/__snapshots__/graph-callers.json', import.meta.url),
      'utf8',
    ),
  ) as Graph;
  const node = (id: string): GraphNode => ({
    id,
    kind: 'function',
    name: id.slice(id.indexOf('#') + 1),
    container: null,
    language: 'typescript',
    exported: true,
    status: 'modified',
    previousId: null,
    base: null,
    head: null,
  });
  const edges: GraphEdge[] = pairs.map(([from, to], i) => ({
    id: `e${i}`,
    from,
    to,
    kind: 'call',
    side: 'both',
    resolution: 'resolved',
    sites: {},
  }));
  return {
    ...base,
    nodes: [...new Set(pairs.flat())].map(node),
    edges,
    findings: [],
    warnings: [],
  };
}

test.beforeAll(async () => {
  symbiote = await serveFixture('callers');
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

async function open(page: Page, graph?: Graph) {
  const url = new URL(graphPage(symbiote.url));
  if (graph) {
    await page.route('**/many-edges.json', (route) => route.fulfill({ json: graph }));
    url.searchParams.set('graph', './many-edges.json');
  }
  await page.goto(url.toString());
  await expect(page.locator('.react-flow__node-symbol').first()).toBeAttached();
}

/** Holds the mouse down on the canvas after moving it a little: the view moves until released. */
async function holdDrag(page: Page) {
  const pane = await page.locator('.react-flow__pane').boundingBox();
  if (!pane) throw new Error('no canvas');
  await page.mouse.move(pane.x + 30, pane.y + 30);
  await page.mouse.down();
  await page.mouse.move(pane.x + 90, pane.y + 60, { steps: 6 });
}

/** Picks `first` in the list and waits for the view to come to it: the whole graph is a map. */
async function pickFirst(page: Page) {
  await showSide(page, 'Changes');
  await page.locator('.list-link', { hasText: 'first' }).click();
  await expect(page.locator('.panel-title')).toHaveText('first');
  await expect(page.locator('.react-flow.map')).toHaveCount(0);
}

const edges = (page: Page, selector = '') => page.locator(`.react-flow__edge${selector}`);

test('on the map, one edge per linked file pair stands for their symbols’ edges', async ({
  page,
}) => {
  await open(page, manyEdges());
  const zoom = async (button: 'in' | 'out', map: boolean) => {
    for (let i = 0; i < 12; i++) {
      if ((await page.locator('.react-flow.map').count()) === (map ? 1 : 0)) return;
      await page.locator(`.react-flow__controls-zoom${button}`).click();
    }
  };
  await zoom('out', true);
  await expect(page.locator('.react-flow.map')).toBeVisible();
  const files = (from: string, to: string) =>
    page.locator(`.react-flow__edge[data-id="files:group:file:${from} → group:file:${to}"]`);
  await expect(edges(page, '.edge-files')).toHaveCount(2);
  await expect(edges(page, ':not(.edge-files)')).toHaveCount(0);
  // 420 calls weigh more than one.
  await expect(files('src/a.ts', 'src/b.ts')).toHaveClass(/edge-files-4/);
  await expect(files('src/a.ts', 'src/c.ts')).toHaveClass(/edge-files-1/);
  await test.info().attach('map', { body: await page.screenshot(), contentType: 'image/png' });

  // Out of the map, the symbols' edges are back.
  await zoom('in', false);
  await expect(page.locator('.react-flow.map')).toHaveCount(0);
  await expect(edges(page, '.edge-files')).toHaveCount(0);
  await expect.poll(() => edges(page).count()).toBeGreaterThan(2);
});

test('while the view moves, only the selected symbol’s edges are drawn', async ({ page }) => {
  await open(page, manyEdges());
  // A press that does not move the view (a click) leaves every edge drawn.
  await expect.poll(() => edges(page).count()).toBeGreaterThan(0);
  const all = await edges(page).count();
  const pane = await page.locator('.react-flow__pane').boundingBox();
  await page.mouse.move((pane?.x ?? 0) + 30, (pane?.y ?? 0) + 30);
  await page.mouse.down();
  await page.waitForTimeout(300);
  expect(await edges(page).count()).toBe(all);
  await page.mouse.up();

  await pickFirst(page);
  const others = edges(page, ':not(.edge-active)');
  await expect.poll(() => others.count()).toBeGreaterThan(0);

  await holdDrag(page);
  await expect(others).toHaveCount(0);
  await expect(edges(page, '.edge-active').first()).toBeAttached();
  await page.mouse.up();
  await expect.poll(() => others.count()).toBeGreaterThan(0);
});

test('a small graph keeps its edges while the view moves', async ({ page }) => {
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  await open(page);
  await expect(edges(page)).toHaveCount(4);
  await holdDrag(page);
  await page.waitForTimeout(300);
  await expect(edges(page)).toHaveCount(4);
  await page.mouse.up();
});

// V90 (decision 836): the picked symbol's calls are drawn above every other, and take no pointer, so
// a node still takes its click. Under the nodes since V119, a name they pass whole: they go around
// the cards, which hid them before (the next test).
test("draws the picked symbol's calls above every other, the pointer passing through", async ({
  page,
}) => {
  await open(page, manyEdges());
  await pickFirst(page);
  const raised = edges(page, '.edge-raised');
  await expect.poll(() => raised.count()).toBeGreaterThan(0);
  await expect(edges(page, '.edge-raised:not(.edge-active)')).toHaveCount(0);

  const stack = await page.evaluate(() => {
    const z = (el: Element) => Number(getComputedStyle(el).zIndex) || 0;
    const svgs = [...document.querySelectorAll('.react-flow__edges > svg')];
    const nodes = [...document.querySelectorAll('.react-flow__node')];
    const lifted = svgs.filter((svg) => svg.querySelector('.edge-raised'));
    const others = svgs.filter((svg) => !svg.querySelector('.edge-raised'));
    return {
      lowestRaised: Math.min(...lifted.map(z)),
      highestRaised: Math.max(...lifted.map(z)),
      highestOther: Math.max(...others.map(z)),
      nodes: [...new Set(nodes.map(z))],
      pointer: lifted.map(
        (svg) => getComputedStyle(svg.querySelector('.edge-raised')!).pointerEvents,
      ),
    };
  });
  expect(stack.lowestRaised).toBeGreaterThan(stack.highestOther);
  expect(stack.nodes).toHaveLength(1);
  expect(stack.highestRaised).toBeLessThan(stack.nodes[0]!);
  expect(new Set(stack.pointer)).toEqual(new Set(['none']));

  // A point on a raised call: what is under the pointer there is not the call.
  const hit = await page.evaluate(() => {
    const path = document.querySelector<SVGPathElement>('.edge-raised path.react-flow__edge-path');
    if (!path) return null;
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    const matrix = path.getScreenCTM();
    if (!matrix) return null;
    const at = new DOMPoint(point.x, point.y).matrixTransform(matrix);
    return document.elementFromPoint(at.x, at.y)?.closest('.edge-raised') ? 'edge' : 'under';
  });
  expect(hit).toBe('under');
});

// V119: around the nodes between. `first` calls three symbols one behind the other.
test("draws the picked symbol's calls around the nodes between, never through their words", async ({
  page,
}) => {
  const chain = ['src/a.ts#first', 'src/b.ts#second', 'src/b.ts#third', 'src/c.ts#fourth'];
  await open(
    page,
    callsGraph([
      ...chain.slice(1).map((to, i): [string, string] => [chain[i]!, to]),
      ['src/a.ts#first', 'src/b.ts#third'],
      ['src/a.ts#first', 'src/c.ts#fourth'],
    ]),
  );
  await pickFirst(page);
  await expect(edges(page, '.edge-raised')).toHaveCount(3);
  const lines = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.react-flow__node-symbol')].map((card) => ({
      id: card.getAttribute('data-id')!,
      box: card.getBoundingClientRect(),
    }));
    return [...document.querySelectorAll('.edge-raised')].map((edge) => {
      const path = edge.querySelector<SVGPathElement>('path.react-flow__edge-path')!;
      const matrix = path.getScreenCTM()!;
      const length = path.getTotalLength();
      const crossed = new Set<string>();
      // Not at its ends: they stand on their cards' sides.
      for (let at = 2; at < length - 2; at += 2) {
        const { x, y } = path.getPointAtLength(at);
        const point = new DOMPoint(x, y).matrixTransform(matrix);
        for (const { id, box } of cards)
          if (
            point.x > box.left &&
            point.x < box.right &&
            point.y > box.top &&
            point.y < box.bottom
          )
            crossed.add(id);
      }
      return { crossed: [...crossed], head: getComputedStyle(path).markerEnd !== 'none' };
    });
  });
  expect(lines).toEqual(Array.from({ length: 3 }, () => ({ crossed: [], head: true })));
});

// V119: React Flow measured a card again each time its object changed (a pick, a mark), and when two
// changes came close together it did not: the pick stood without its lines, and no fit moved the view.
test('the picked symbol keeps its lines, and the view its fits, with its card measured once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen = new WeakSet<Element>();
    window.ResizeObserver = class extends ResizeObserver {
      override observe(target: Element, options?: ResizeObserverOptions) {
        if (target.classList.contains('react-flow__node')) {
          if (seen.has(target)) return;
          seen.add(target);
        }
        super.observe(target, options);
      }
    };
  });
  await open(page, manyEdges());
  await pickFirst(page);
  await expect(edges(page, '.edge-raised')).not.toHaveCount(0);
  await page.keyboard.press('r');
  await expect(page.locator('.symbol.selected.reviewed')).toBeVisible();
  await expect(edges(page, '.edge-raised')).not.toHaveCount(0);

  // The whole change is a map again.
  await page.locator('.react-flow__controls-fitview').click();
  await expect(page.locator('.react-flow.map')).toBeVisible();
});
