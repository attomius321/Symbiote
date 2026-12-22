import { describe, expect, it } from 'vitest';
import type { FlowEdge, FlowNode } from '../src/graph/flow.js';
import { RAISED_EDGE_Z } from '../src/graph/flow.js';
import { placesOf, routeEdges } from '../src/graph/routes.js';

// The picked symbol's lines were drawn above every card (V90, decision 836): since V119 they go around
// the cards between, as the drawing has them, never through their words.

interface Box {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

/** Cards of 200 × 50 at their places on the canvas; `files`: their boxes, 32 over and 9 around. */
function canvas(cards: Record<string, Box>, files: Record<string, Box> = {}): FlowNode[] {
  const node = (type: string, id: string, at: Box, parent?: [string, Box]) =>
    ({
      id,
      type,
      ...(parent ? { parentId: parent[0] } : {}),
      position: { x: at.x - (parent?.[1].x ?? 0), y: at.y - (parent?.[1].y ?? 0) },
      width: at.width ?? 200,
      height: at.height ?? 50,
      data: { label: id },
    }) as unknown as FlowNode;
  const inside = (at: Box) =>
    Object.entries(files).find(
      ([, f]) =>
        at.x >= f.x && at.y >= f.y && at.x < f.x + (f.width ?? 0) && at.y < f.y + (f.height ?? 0),
    );
  return [
    ...Object.entries(files).map(([id, at]) => node('file', id, at)),
    ...Object.entries(cards).map(([id, at]) => node('symbol', id, at, inside(at))),
  ];
}

const edge = (source: string, target: string, picked = true): FlowEdge => ({
  id: `${source} → ${target}`,
  source,
  target,
  className: 'edge-both',
  ...(picked ? { zIndex: RAISED_EDGE_Z } : {}),
  data: { edge: null },
});

/** The way drawn from one card to another; null where React Flow's own curve is kept. */
function way(nodes: FlowNode[], source: string, target: string): string | null {
  const [drawn] = routeEdges([edge(source, target)], placesOf(nodes));
  return drawn?.type === 'routed' ? (drawn.data.path ?? null) : null;
}

type Point = [number, number];

/** Points along a path of `M`, `L` and `C`, 40 a piece. */
function along(path: string): Point[] {
  const points: Point[] = [];
  let at: Point = [0, 0];
  for (const [, command = '', rest = ''] of path.matchAll(/([MLC])([^MLC]*)/g)) {
    const n = rest
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const p: Point[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i] ?? NaN, n[i + 1] ?? NaN]);
    const end = p.at(-1) ?? at;
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      const [c1, c2] = command === 'C' ? [p[0] ?? at, p[1] ?? end] : [at, end];
      const mix = (k: 0 | 1) =>
        command === 'C'
          ? (1 - t) ** 3 * at[k] +
            3 * (1 - t) ** 2 * t * c1[k] +
            3 * (1 - t) * t ** 2 * c2[k] +
            t ** 3 * end[k]
          : (1 - t) * at[k] + t * end[k];
      if (command !== 'M') points.push([mix(0), mix(1)]);
    }
    if (command === 'M') points.push(end);
    at = end;
  }
  return points;
}

/** The cards a path goes through, or closer than 2 to. */
function through(path: string, cards: Record<string, Box>, ends: string[]): string[] {
  const points = along(path);
  return Object.entries(cards)
    .filter(([id]) => !ends.includes(id))
    .filter(([, c]) =>
      points.some(
        ([x, y]) =>
          x > c.x - 2 &&
          x < c.x + (c.width ?? 200) + 2 &&
          y > c.y - 2 &&
          y < c.y + (c.height ?? 50) + 2,
      ),
    )
    .map(([id]) => id);
}

describe('the ways of the picked symbol’s lines (V119)', () => {
  it('leaves React Flow’s own curve where no card is between', () => {
    const cards = { a: { x: 0, y: 0 }, b: { x: 300, y: 200 }, c: { x: 300, y: 0 } };
    expect(way(canvas(cards), 'a', 'b')).toBeNull();
  });

  it('leaves every edge that is not the picked symbol’s', () => {
    const cards = { a: { x: 0, y: 0 }, m: { x: 300, y: 0 }, b: { x: 600, y: 0 } };
    const other = edge('a', 'b', false);
    expect(routeEdges([other], placesOf(canvas(cards)))[0]).toBe(other);
  });

  it('goes around a card on its way, from one’s right side to the other’s left', () => {
    const cards = { a: { x: 0, y: 0 }, m: { x: 300, y: 0 }, b: { x: 600, y: 0 } };
    const path = way(canvas(cards), 'a', 'b') ?? '';
    const points = along(path);
    expect(points[0]).toEqual([200, 25]);
    expect(points.at(-1)).toEqual([600, 25]);
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
    // Close to the card, not far around it.
    expect(Math.max(...points.map(([, y]) => Math.abs(y - 25)))).toBeLessThan(40);
  });

  it('takes the gap between two cards of a column, the nearest one', () => {
    const column = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`m${i}`, { x: 300, y: i * 62 }]),
    );
    const cards = { a: { x: 0, y: 124 }, ...column, b: { x: 600, y: 310 } };
    const path = way(canvas(cards), 'a', 'b') ?? '';
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
    const ys = along(path).map(([, y]) => y);
    expect(Math.min(...ys)).toBeGreaterThan(100);
    expect(Math.max(...ys)).toBeLessThan(380);
  });

  it('goes around each column between, across several files', () => {
    const cards = {
      a: { x: 0, y: 300 },
      m1: { x: 300, y: 290 },
      m2: { x: 300, y: 352 },
      n1: { x: 560, y: 250 },
      n2: { x: 560, y: 312 },
      o1: { x: 830, y: 320 },
      b: { x: 1100, y: 330 },
    };
    const path = way(canvas(cards), 'a', 'b') ?? '';
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
  });

  it('goes outside its file’s box where the card is at its edge, not through its name', () => {
    const files = { 'src/pricing/rules.ts': { x: 291, y: -32, width: 458, height: 91 } };
    const cards = { a: { x: 0, y: 0 }, m: { x: 300, y: 0 }, b: { x: 540, y: 0 } };
    const path = way(canvas(cards, files), 'a', 'b') ?? '';
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
    const beside = along(path).filter(([x]) => x > 300 && x < 500);
    expect(beside.length).toBeGreaterThan(0);
    for (const [, y] of beside) expect(y < -32 || y > 59).toBe(true);
  });

  it('goes to a card before it from the side that faces it, not around both', () => {
    const cards = { b: { x: 0, y: 0 }, a: { x: 300, y: 80 } };
    const points = along(way(canvas(cards), 'a', 'b') ?? '');
    expect(points[0]).toEqual([300, 105]);
    expect(points.at(-1)).toEqual([200, 25]);
    for (const [x] of points) expect(x >= 200 && x <= 300).toBe(true);
  });

  it('goes around the cards between on its way back too', () => {
    const cards = { b: { x: 0, y: 0 }, m: { x: 300, y: 0 }, a: { x: 600, y: 0 } };
    const path = way(canvas(cards), 'a', 'b') ?? '';
    expect(along(path)[0]).toEqual([600, 25]);
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
  });

  it('goes straight to the card under it, or over it', () => {
    const cards = { a: { x: 0, y: 0 }, b: { x: 60, y: 90 } };
    const down = along(way(canvas(cards), 'a', 'b') ?? '');
    const [first, last] = [down[0] ?? [0, 0], down.at(-1) ?? [0, 0]];
    expect([first[1], last[1]]).toEqual([50, 90]);
    expect(first[0]).toBe(last[0]);
    expect(first[0]).toBeGreaterThan(60);
    expect(first[0]).toBeLessThan(200);
    const up = along(way(canvas(cards), 'b', 'a') ?? '');
    expect([up[0]?.[1], up.at(-1)?.[1]]).toEqual([90, 50]);
  });

  it('goes down between the columns to a card far under, past what is over it', () => {
    // As Bitwarden's 737ee3f: six types in two columns under the class that names them, a frame each.
    const files: Record<string, Box> = {};
    const cards: Record<string, Box> = { a: { x: 0, y: 0, width: 360 } };
    for (const [column, x] of [0, 300].entries())
      for (const row of [0, 1, 2]) {
        const at = { x, y: 200 + row * 170 };
        cards[`t${column}${row}`] = at;
        files[`f${column}${row}`] = { x: at.x - 9, y: at.y - 32, width: 218, height: 91 };
      }
    const nodes = canvas(cards, files);
    for (const id of Object.keys(cards).filter((card) => card !== 'a')) {
      const path = way(nodes, 'a', id) ?? '';
      const target = cards[id]!;
      expect(through(path, cards, ['a', id]), id).toEqual([]);
      // From its foot to the other's top, never further out than the two columns are.
      const points = along(path);
      expect(points[0]?.[1], id).toBe(50);
      expect(points.at(-1)?.[1], id).toBe(target.y);
      for (const [x] of points) expect(x > -20 && x < 520, id).toBe(true);
    }
  });

  it('turns to the foot of a card where there is no room to turn beside it', () => {
    // The target starts right of the first card, under a column as wide: no way in from its left.
    const cards = {
      a: { x: 0, y: 0 },
      m: { x: 206, y: 120, width: 240 },
      b: { x: 206, y: 300 },
    };
    const path = way(canvas(cards), 'a', 'b') ?? '';
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
    expect(along(path).at(-1)?.[1]).toBe(300);
  });

  it('goes beside the cards of its own column', () => {
    const files = { 'src/a.ts': { x: -9, y: -32, width: 218, height: 215 } };
    const cards = { a: { x: 0, y: 0 }, m: { x: 0, y: 62 }, b: { x: 0, y: 124 } };
    const path = way(canvas(cards, files), 'a', 'b') ?? '';
    expect(through(path, cards, ['a', 'b'])).toEqual([]);
    const points = along(path);
    expect(points[0]).toEqual([200, 25]);
    expect(points.at(-1)).toEqual([200, 149]);
    expect(Math.max(...points.map(([x]) => x))).toBeLessThan(230);
  });
});
