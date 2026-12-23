// Live's view of its map (V112c, decision 1168; V119): the first at 100 %, from the map's top left, as
// a 13 px caption is never drawn at 12 px; `f` shows all of it, smaller only where the cards need
// more than the canvas. And the layout's `kept` across a reload (1169), in the tab's session.
import { afterEach, describe, expect, it } from 'vitest';
import { liveLayout, readKept, writeKept } from '../src/live/hive-live-spec.js';
import type { LiveKept } from '../src/live/live-layout.js';
import { FIRST_VIEW, wholeView } from '../src/live/live-view.js';

/** The map of `count` cards that wait: under the spine, in rows. */
const map = (width: number, height: number, count: number) =>
  liveLayout({
    width,
    height,
    groups: Array.from({ length: count }, (_, i) => ({ key: `fix/${i}`, waits: true as const })),
    wires: [],
  });

describe('the view', () => {
  it('is first at 100 %, the map’s top left at the canvas’s', () => {
    expect(FIRST_VIEW).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('all of the map is the same view where it fits: the map is as large as its canvas', () => {
    expect(wholeView(map(1040, 848, 3))).toEqual(FIRST_VIEW);
    expect(wholeView(map(2160, 1308, 8))).toEqual(FIRST_VIEW);
  });

  it('is smaller, in the middle, where the cards need more', () => {
    const more = map(1040, 848, 12);
    expect(more.map.height).toBeGreaterThan(848);
    const view = wholeView(more);
    expect(view.zoom).toBeCloseTo(848 / more.map.height);
    expect(view.y).toBe(0);
    // As much free at the left as at the right.
    expect(Math.abs(1040 - more.map.width * view.zoom - 2 * view.x)).toBeLessThanOrEqual(1);
  });

  it('shows a map wider than a narrow canvas whole', () => {
    const narrow = map(600, 848, 1);
    expect(narrow.map.width).toBeGreaterThan(600);
    const { x, zoom } = wholeView(narrow);
    expect(x).toBe(0);
    expect(zoom).toBeCloseTo(600 / narrow.map.width);
  });
});

describe('kept across a reload', () => {
  const stored = new Map<string, string>();
  const g = globalThis as { window?: unknown };
  afterEach(() => {
    stored.clear();
    delete g.window;
  });
  const storage = () => {
    g.window = {
      sessionStorage: {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => void stored.set(k, v),
      },
    };
  };
  const kept: LiveKept = {
    places: { 'fix/13': { side: 'above', place: 1 }, '#14': { side: 'below', place: 2 } },
    ports: { 'fix/13 hive': 0 },
    lanes: { 'above hive': 0 },
  };

  it('gives back what was kept', () => {
    storage();
    writeKept(kept);
    expect(readKept()).toEqual(kept);
  });

  it('gives nothing for what a Symbiote before V119 kept', () => {
    storage();
    stored.set('symbiote-live-kept', '{"scale":"small","slots":{"fix/13":1},"routes":{}}');
    expect(readKept()).toBeUndefined();
  });

  it('gives nothing where storage is blocked or holds nothing readable', () => {
    expect(readKept()).toBeUndefined();
    writeKept(kept);
    storage();
    stored.set('symbiote-live-kept', 'not json');
    expect(readKept()).toBeUndefined();
    g.window = {
      sessionStorage: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      },
    };
    expect(readKept()).toBeUndefined();
    expect(() => writeKept(kept)).not.toThrow();
  });
});
