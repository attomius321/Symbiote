import { describe, expect, it } from 'vitest';
import type { CodeFile, FileKind } from '@symbiote/monitor';
import { codeTree } from '../src/monitor/codemap.js';
import {
  BAND,
  layoutTreemap,
  MAX_DEPTH,
  MIN_AREA,
  PAD,
  squarify,
  type Tile,
} from '../src/monitor/treemap.js';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const file = (path: string, code: number): CodeFile => ({
  path,
  kind: 'source',
  language: 'TypeScript',
  lines: code,
  code,
  comments: 0,
  blank: 0,
});
const SOURCE = new Set<FileKind>(['source']);

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (inner: Box, outer: Box, eps = 1e-9) =>
  inner.x >= outer.x - eps &&
  inner.y >= outer.y - eps &&
  inner.x + inner.w <= outer.x + outer.w + eps &&
  inner.y + inner.h <= outer.y + outer.h + eps;
const aspect = (r: Box) => Math.max(r.w / r.h, r.h / r.w);

describe('squarify', () => {
  // Bruls, Huizing and van Wijk's example: 6, 6, 4, 3, 2, 2, 1 in a 6 × 4 rectangle.
  const values = [6, 6, 4, 3, 2, 2, 1];
  const area = { x: 0, y: 0, w: 6, h: 4 };
  const rects = squarify(values, area);

  it('gives each value an area in proportion, inside the rectangle, without overlaps', () => {
    expect(rects).toHaveLength(values.length);
    rects.forEach((r, i) => expect(r.w * r.h).toBeCloseTo(values[i]!, 9));
    for (const r of rects) expect(within(r, area)).toBe(true);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
    }
  });

  it('keeps rectangles near squares, the largest first at the top left', () => {
    expect(Math.max(...rects.map(aspect))).toBeLessThan(3);
    expect(rects[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('gives one value the whole rectangle, and none nothing', () => {
    expect(squarify([5], area)).toEqual([area]);
    expect(squarify([], area)).toEqual([]);
  });
});

describe('layoutTreemap', () => {
  // V119: a folder's name stands over its tiles, its 18 px line 4 px from the top; the tiles 3 px in.
  it('leaves a folder 26 px for its name and 3 px around its tiles', () => {
    expect([BAND, PAD]).toEqual([26, 3]);
  });

  const W = 800;
  const H = 500;
  const tiny = Array.from({ length: 120 }, (_, i) => file(`app/small/s${i}.ts`, 1));
  // `app/small` holds only 1-line files: a frame of its own inside `app`'s, its files one tile.
  // The 1-line files of `app` itself are too small too.
  const loose = Array.from({ length: 30 }, (_, i) => file(`app/t${i}.ts`, 1));
  const tree = codeTree(
    [
      file('app/a.ts', 400),
      file('app/b.ts', 300),
      file('app/c.ts', 200),
      ...loose,
      ...tiny,
      file('lib/d.ts', 100),
      file('x.ts', 50),
    ],
    SOURCE,
  );
  const tiles = layoutTreemap(tree, W, H);
  const byId = new Map(tiles.map((t) => [t.id, t]));

  it("draws the folder's children, a folder with room as a frame with its own inside", () => {
    const top = tiles.filter((t) => t.depth === 1);
    expect(top.map((t) => [t.id, t.type])).toEqual([
      ['app', 'frame'],
      ['lib', 'frame'],
      ['x.ts', 'file'],
    ]);
    const inApp = tiles.filter((t) => t.parent === 'app');
    expect(inApp.map((t) => [t.id, t.type])).toEqual([
      ['app/a.ts', 'file'],
      ['app/b.ts', 'file'],
      ['app/c.ts', 'file'],
      ['app/small', 'frame'],
      ['app/…', 'more'],
    ]);
    expect(tiles.filter((t) => t.parent === 'app/small').map((t) => [t.id, t.files])).toEqual([
      ['app/small/…', 120],
    ]);
    expect(byId.get('app/small')!.depth).toBe(2);
    // Parents come first: a frame is drawn under its tiles.
    expect(tiles.findIndex((t) => t.id === 'app')).toBeLessThan(
      tiles.findIndex((t) => t.parent === 'app'),
    );
  });

  // RM2 (decision 334): a section, a child of the folder in view, lights up under the pointer.
  it('gives each tile the section holding it: the level-1 tile, itself at level 1', () => {
    const sections = new Map(tiles.map((t) => [t.id, t.section]));
    expect(sections.get('app')).toBe('app');
    expect(sections.get('x.ts')).toBe('x.ts');
    expect(sections.get('app/a.ts')).toBe('app');
    expect(sections.get('app/small')).toBe('app');
    expect(sections.get('app/small/…')).toBe('app');
    expect(sections.get('lib/d.ts')).toBe('lib');
    for (const t of tiles) expect(byId.get(t.section)?.depth, t.id).toBe(1);
  });

  it('merges the files too small to draw into one tile per folder', () => {
    expect(byId.get('app/…')).toMatchObject({ type: 'more', path: 'app', files: 30, lines: 30 });
    for (const t of tiles)
      if (t.type !== 'more' && t.type !== 'frame') {
        expect(t.w * t.h, t.id).toBeGreaterThanOrEqual(MIN_AREA);
      }
  });

  it('keeps every tile inside its frame and the picture, on whole pixels, without overlaps', () => {
    for (const t of tiles) {
      expect(within(t, { x: 0, y: 0, w: W, h: H }), t.id).toBe(true);
      expect([t.x, t.y, t.w, t.h].every(Number.isInteger), t.id).toBe(true);
      const frame = t.parent ? byId.get(t.parent) : undefined;
      if (frame) {
        const inner = {
          x: frame.x + PAD,
          y: frame.y + BAND,
          w: frame.w - 2 * PAD,
          h: frame.h - BAND - PAD,
        };
        expect(within(t, inner), t.id).toBe(true);
      }
    }
    const siblings = new Map<string, Tile[]>();
    for (const t of tiles)
      siblings.set(t.parent ?? '', [...(siblings.get(t.parent ?? '') ?? []), t]);
    for (const group of siblings.values()) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          expect(overlaps(group[i]!, group[j]!), `${group[i]!.id} ${group[j]!.id}`).toBe(false);
        }
      }
    }
  });

  it("sizes the folder's children by their lines", () => {
    const area = (id: string) => byId.get(id)!.w * byId.get(id)!.h;
    // app 1,050 lines, lib 100, x.ts 50: rounding to whole pixels moves an area by its perimeter.
    expect(area('app') / area('lib')).toBeCloseTo(10.5, 0);
    expect(area('lib') / area('x.ts')).toBeCloseTo(2, 0);
    expect(tiles.filter((t) => t.depth === 1).reduce((sum, t) => sum + t.w * t.h, 0)).toBe(W * H);
  });

  it(`nests frames ${MAX_DEPTH} levels deep at most: a folder there is drawn whole`, () => {
    // A folder and a file at each level, so that no chain is folded into one name.
    const levels = ['a', 'a/b', 'a/b/c', 'a/b/c/d', 'a/b/c/d/e', 'a/b/c/d/e/f'];
    const deep = layoutTreemap(
      codeTree(
        levels.map((level) => file(`${level}/x.ts`, 100)),
        SOURCE,
      ),
      1600,
      1200,
    );
    expect(Math.max(...deep.map((t) => t.depth))).toBe(MAX_DEPTH);
    expect(deep.find((t) => t.id === levels[MAX_DEPTH - 1])).toMatchObject({
      type: 'folder',
      depth: MAX_DEPTH,
    });
    expect(deep.find((t) => t.id === levels[MAX_DEPTH - 2])?.type).toBe('frame');
  });

  // V119: 2 px between two tiles, 8 px between a tile and a folder drawn as a frame: an edge on a line
  // where a frame stands is as far in as the frame's own tiles are, so that all of them are in line.
  it('draws a tile inside its place, in line with the tiles of the frames beside it', () => {
    const files = [file('app/x.ts', 600), file('a.ts', 200), file('b.ts', 200)];
    const [app, x, a, b] = layoutTreemap(codeTree(files, SOURCE), 400, 300);
    expect(app).toMatchObject({ type: 'frame', w: 240, at: { x: 0, y: 0, w: 240, h: 300 } });
    // `app`'s tile ends 4 px over its foot; right of it `a.ts` over `b.ts`, 2 px between them.
    expect(x!.at).toEqual({ x: 4, y: BAND + 1, w: 232, h: 269 });
    expect(a!.at).toEqual({ x: 244, y: 4, w: 152, h: 145 });
    expect(b!.at).toEqual({ x: 244, y: 151, w: 152, h: 145 });
  });

  it('draws a thin tile as wide as its place lets it, not thinner for the sake of the line', () => {
    const files = [file('app/x.ts', 1000), file('a.ts', 30)];
    const thin = layoutTreemap(codeTree(files, SOURCE), 400, 300).at(-1)!;
    expect([thin.x, thin.w]).toEqual([388, 12]);
    expect(thin.at).toEqual({ x: 389, y: 4, w: 10, h: 292 });
  });

  it('draws tiles on one line equally far from it, whatever stands on it', () => {
    for (let w = 300; w <= 1500; w += 60) {
      const byLine = new Map<string, Set<number>>();
      const add = (key: string, by: number) =>
        byLine.set(key, (byLine.get(key) ?? new Set()).add(by));
      for (const t of layoutTreemap(tree, w, Math.round(w * 0.6))) {
        if (t.type === 'frame' || !t.at) continue;
        const folder = `${w} ${t.parent ?? ''}`;
        // Under 16 px a side is a thin tile's: it keeps half a gap.
        if (t.w >= 16) {
          add(`${folder} x ${t.x}`, t.at.x - t.x);
          add(`${folder} x ${t.x + t.w}`, t.x + t.w - (t.at.x + t.at.w));
        }
        if (t.h >= 16) {
          add(`${folder} y ${t.y}`, t.at.y - t.y);
          add(`${folder} y ${t.y + t.h}`, t.y + t.h - (t.at.y + t.at.h));
        }
      }
      for (const [line, far] of byLine) expect([...far], line).toHaveLength(1);
    }
  });

  it('a folder of files alone: 2 px between two of them, as inside a frame', () => {
    const flat = layoutTreemap(codeTree([file('a.ts', 300), file('b.ts', 200)], SOURCE), 400, 300);
    const [a, b] = flat.map((t) => t.at!);
    expect([a!.x, a!.y, b!.y]).toEqual([1, 1, 1]);
    expect(b!.x - (a!.x + a!.w)).toBe(2);
  });

  it('draws no sliver: thinner than 3 px it read as a line between two folders', () => {
    const drawn = [1200, 900, 600, 300].flatMap((w) => layoutTreemap(tree, w, 40));
    for (const t of drawn)
      expect(t.at === null, `${t.id} ${t.w} × ${t.h}`).toBe(
        t.type !== 'frame' && Math.min(t.w, t.h) < 5,
      );
    const thin = layoutTreemap(codeTree([file('a.ts', 1000), file('b.ts', 9)], SOURCE), 400, 200);
    expect(thin.map((t) => [t.id, t.w, t.at === null])).toEqual([
      ['a.ts', 396, false],
      ['b.ts', 4, true],
    ]);
  });

  it('labels only what fits: the name and lines, the name, or nothing', () => {
    expect(byId.get('app/a.ts')!.label).toBe('full');
    // Two lines need 44 px, one 26 (V119: 18 px a line at the largest text, 4 px over and under them):
    // a shorter tile would cut its words. A name has room for some letters: 8 px of padding at each
    // side leave 38 of 54.
    for (let w = 300; w <= 900; w += 40)
      for (const t of layoutTreemap(tree, w, Math.round(w * 0.6))) {
        if (t.type === 'frame' || t.label === 'none') continue;
        const at = t.at!;
        expect(at.h, `${t.id} at ${w}`).toBeGreaterThanOrEqual(t.label === 'full' ? 44 : 26);
        expect(at.w, `${t.id} at ${w}`).toBeGreaterThanOrEqual(54);
      }
    const small = layoutTreemap(codeTree([file('a.ts', 1000), file('b.ts', 3)], SOURCE), 400, 300);
    expect(small.find((t) => t.id === 'b.ts')?.label ?? 'merged').not.toBe('full');
  });

  it('draws the same picture for the same tree, and nothing for an empty one', () => {
    expect(layoutTreemap(tree, W, H)).toEqual(tiles);
    expect(layoutTreemap(codeTree([], SOURCE), W, H)).toEqual([]);
    expect(layoutTreemap(tree, 0, 0)).toEqual([]);
  });
});
