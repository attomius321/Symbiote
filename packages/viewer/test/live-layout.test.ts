// V112b, V119 (decisions 1160, 1161): Live's layout, pure — the spine across the map, what works over
// it and what waits for the person under it, each group's kept place, and one route for each group and
// participant that talk. The numbers are the drawing's, measured in its page
// (`spikes/native-mac-design/src/screens/live.js` at 1440 × 900 and 2560 × 1360); the wires those of
// V112a's real records (`fixtures/live/`, written by `packages/cli/test/live-wires-real.test.ts`).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  LIVE_SHARED,
  LIVE_STATIONS,
  type LiveEnd,
  type LiveHive,
  type LiveWire,
  type NormalEnd,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  HIVE_LIVE,
  LIVE_STATION_ORDER,
  liveLayout as hiveLayout,
} from '../src/live/hive-live-spec.js';
import type { LiveGroupIn } from '../src/live/live-groups.js';
import {
  cardHeight,
  LIVE_TEXT,
  LIVE_TEXTS,
  liveLayout,
  ownPath,
  rounded,
  type LiveKept,
  type LiveLayout,
  type LiveRoute,
} from '../src/live/live-layout.js';
import type { LiveWireIn } from '../src/live/live-spec.js';
import { NORMAL_LIVE } from '../src/normal-live/normal-live-spec.js';

/** The canvases of the drawing's two windows: beside the sidebar, under the toolbar. */
const SMALL = { width: 1040, height: 848 }; // 1440 × 900
const LARGE = { width: 2160, height: 1308 }; // 2560 × 1360

const group = (key: string, over: Partial<LiveGroupIn> = {}): LiveGroupIn => ({
  key,
  branch: key,
  ...over,
});
const works = (...keys: string[]) => keys.map((k) => group(k));
const waits = (...keys: string[]) => keys.map((k) => group(k, { waits: true }));
const inFlight = (key: string, over: Partial<LiveGroupIn> = {}) =>
  group(key, { tether: true, ...over });

let seq = 0;
const wire = <E extends string = LiveEnd>(
  branch: string | { issue?: number; branch?: string } | null,
  from: E,
  to: E,
  at: string,
  over: Partial<LiveWire> = {},
): LiveWireIn<E> => ({
  id: `w${++seq}@${at}`,
  kind: 'message',
  ...(branch === null ? {} : { group: typeof branch === 'string' ? { branch } : branch }),
  tone: 'run',
  icon: 'send',
  words: `${from} to ${to}`,
  at,
  ...over,
  from,
  to,
});
const T = (s: number) => new Date(Date.UTC(2026, 10, 16, 12, 0, s)).toISOString();

/** The drawing's day: three at work, one of them merging; four that wait. */
const DAY = {
  groups: [
    ...works('order-pages', 'stock-levels', 'order-total'),
    ...waits('discount-code', 'saved-carts', 'catalog-search', 'shipping-tax'),
  ],
  wires: [
    wire<NormalEnd>('order-total', 'merge', 'merge-queue', T(1), { holds: true }),
    ...['discount-code', 'saved-carts', 'catalog-search', 'shipping-tax'].map((key, i) =>
      wire<NormalEnd>(key, 'review', 'you', T(i + 2), { tone: 'you', holds: true }),
    ),
  ],
};
const day = (size: { width: number; height: number }) =>
  liveLayout(NORMAL_LIVE, { ...size, ...DAY });

/** A route's straight pieces, from its points. */
interface Piece {
  route: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
const pieces = (route: LiveRoute): Piece[] =>
  route.points.slice(1).map((p, i) => {
    const q = route.points[i]!;
    return {
      route: route.key,
      x1: Math.min(p.x, q.x),
      y1: Math.min(p.y, q.y),
      x2: Math.max(p.x, q.x),
      y2: Math.max(p.y, q.y),
    };
  });
const overlap = (a1: number, a2: number, b1: number, b2: number) =>
  Math.min(a2, b2) - Math.max(a1, b1);

/** Everything a picture must never do, in words: empty when it holds. */
function problems(layout: LiveLayout): string[] {
  const out: string[] = [];
  const { spine } = layout;
  const all = layout.routes.flatMap((r) => pieces(r).map((p) => ({ ...p, ends: r.ends })));
  for (const p of all) {
    if (p.x1 !== p.x2 && p.y1 !== p.y2) out.push(`${p.route}: a piece neither across nor down`);
  }
  // Two routes share a line only on their way to the same participant.
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      if (a.route === b.route) continue;
      if (a.ends.some((e) => e !== 'group' && b.ends.includes(e))) continue;
      const across = a.y1 === a.y2 && b.y1 === b.y2;
      const down = a.x1 === a.x2 && b.x1 === b.x2;
      if (across && Math.abs(a.y1 - b.y1) < 3.5 && overlap(a.x1, a.x2, b.x1, b.x2) > 0.5)
        out.push(`${a.route} and ${b.route} share a line at y ${a.y1}`);
      if (down && Math.abs(a.x1 - b.x1) < 3.5 && overlap(a.y1, a.y2, b.y1, b.y2) > 0.5)
        out.push(`${a.route} and ${b.route} share a line at x ${a.x1}`);
    }
  }
  for (const route of layout.routes) {
    for (const p of pieces(route)) {
      for (const g of layout.groups) {
        const inside =
          overlap(p.x1, p.x2, g.x + 1, g.x + g.width - 1) >= 0 &&
          overlap(p.y1, p.y2, g.y + 1, g.y + g.height - 1) >= 0;
        if (inside) out.push(`${route.key} crosses the card ${g.key}`);
      }
      for (const [name, part] of Object.entries(spine.participants)) {
        if (route.ends.includes(name) || part.hidden) continue;
        const { x, y, r } = part;
        if (overlap(p.x1, p.x2, x - r, x + r) > 0 && overlap(p.y1, p.y2, y - r, y + r) >= 0)
          out.push(`${route.key} crosses ${name}`);
      }
    }
  }
  // Nothing outside the map, no two cards on each other.
  const { width, height } = layout.map;
  for (const [i, g] of layout.groups.entries()) {
    if (g.x < 0 || g.y < 0 || g.x + g.width > width || g.y + g.height > height)
      out.push(`${g.key} stands outside the map`);
    for (const h of layout.groups.slice(i + 1)) {
      const on =
        overlap(g.x, g.x + g.width, h.x, h.x + h.width) > 0 &&
        overlap(g.y, g.y + g.height, h.y, h.y + h.height) > 0;
      if (on) out.push(`${g.key} and ${h.key} stand on each other`);
    }
  }
  for (const p of all)
    if (p.x1 < 0 || p.y1 < 0 || p.x2 > width || p.y2 > height)
      out.push(`${p.route} runs outside the map`);
  return out;
}

/** Each card's box and each route's points: what must not move. */
const placed = (layout: LiveLayout) => ({
  groups: Object.fromEntries(
    layout.groups.map((g) => [g.key, [g.side, g.place, g.x, g.y, g.width]]),
  ),
  routes: Object.fromEntries(layout.routes.map((r) => [r.key, r.points])),
});
const routeOf = (layout: LiveLayout, key: string) => layout.routes.find((r) => r.key === key)!;

describe('the map, as drawn', () => {
  it('lists the spine’s participants and a group’s stations in core’s order', () => {
    expect(HIVE_LIVE.spine.map((p) => p.name)).toEqual([...LIVE_SHARED]);
    expect(LIVE_STATION_ORDER).toEqual([...LIVE_STATIONS]);
  });

  it('1440 × 900: three cards over the spine, four under it in two rows', () => {
    const layout = day(SMALL);
    expect(layout.groups.map((g) => [g.key, g.side, g.place, g.x, g.y, g.width])).toEqual([
      ['order-pages', 'above', 1, 24, 22, 319],
      ['stock-levels', 'above', 2, 361, 22, 318],
      ['order-total', 'above', 3, 697, 22, 319],
      ['discount-code', 'below', 1, 24, 486, 319],
      ['saved-carts', 'below', 2, 361, 486, 318],
      ['catalog-search', 'below', 3, 697, 486, 319],
      ['shipping-tax', 'below', 4, 24, 665, 319],
    ]);
    expect(layout.tall).toBe(false);
    expect(layout.groups.every((g) => g.height === 161)).toBe(true);
    // 22 px under the last row; the spine half way between the rows beside it.
    expect(665 + 161 + 22).toBe(SMALL.height);
    expect(layout.map).toEqual(SMALL);
    expect(layout.spine.y).toBe(335);
    const { you, nucleus } = layout.spine.participants;
    expect([nucleus.x, nucleus.r]).toEqual([184, 32]);
    expect([you.x, you.r, you.beside]).toEqual([520, 36, true]);
    expect(problems(layout)).toEqual([]);
  });

  it('2560 × 1360: four columns, and the cards have their last steps', () => {
    const layout = day(LARGE);
    expect(layout.groups.map((g) => [g.key, g.x, g.y, g.height])).toEqual([
      ['order-pages', 24, 22, 247],
      ['stock-levels', 557, 22, 247],
      ['order-total', 1089, 22, 247],
      ['discount-code', 24, 1039, 247],
      ['saved-carts', 557, 1039, 247],
      ['catalog-search', 1089, 1039, 247],
      ['shipping-tax', 1622, 1039, 247],
    ]);
    expect(layout.tall).toBe(true);
    expect(layout.spine.y).toBe(654);
    expect(layout.spine.participants.you.x).toBe(1080);
    expect(problems(layout)).toEqual([]);
  });

  it('puts a card’s signs on its line, whole pixels, a name’s width each', () => {
    const [first] = day(SMALL).groups;
    // 10 px in from the card, four equal shares; the sign's middle 76 px down.
    expect(first!.stations.map((s) => [s.name, s.x, s.y])).toEqual([
      ['plan', 47, 76],
      ['work', 122, 76],
      ['review', 197, 76],
      ['merge', 272, 76],
    ]);
    for (const s of first!.stations) expect(s.width % 2).toBe(0);
    const five = hiveLayout({
      ...SMALL,
      groups: [group('a', { request: true })],
      wires: [],
    }).groups[0]!;
    expect(five.stations.map((s) => s.name)).toEqual([
      'write',
      'check',
      'review',
      'land',
      'request',
    ]);
  });

  it('follows the text size: a card is as high as its lines', () => {
    expect(cardHeight(LIVE_TEXT)).toBe(161);
    expect(cardHeight(LIVE_TEXT, true)).toBe(247);
    const large = { caption: 14, small: 15, body: 16 };
    expect(cardHeight(large)).toBe(165);
    const layout = liveLayout(NORMAL_LIVE, { ...SMALL, ...DAY, text: large });
    expect(layout.groups.every((g) => g.height === 165)).toBe(true);
    expect(problems(layout)).toEqual([]);
  });

  it('knows the sizes Settings’ text size gives the page (ui/base.css)', () => {
    const css = readFileSync(fileURLToPath(new URL('../src/ui/base.css', import.meta.url)), 'utf8');
    const sizes = (selector: string) => {
      const from = css.indexOf(`${selector} {`);
      expect(from, selector).toBeGreaterThan(-1);
      const block = css.slice(from, css.indexOf('\n}', from));
      const px = (name: string) =>
        Number(new RegExp(`--size-${name}: (\\d+)px`).exec(block)?.[1] ?? NaN);
      return { caption: px('caption'), small: px('small'), body: px('body') };
    };
    expect(sizes(':root')).toEqual(LIVE_TEXTS.default);
    expect(sizes(":root[data-text-size='compact']")).toEqual(LIVE_TEXTS.compact);
    expect(sizes(":root[data-text-size='large']")).toEqual(LIVE_TEXTS.large);
  });

  it('gives the cards their last steps only where every row fits with them', () => {
    const many = (n: number) => ({
      ...LARGE,
      groups: [
        ...works(...Array.from({ length: n }, (_, i) => `a${i}`)),
        ...waits(...Array.from({ length: n }, (_, i) => `b${i}`)),
      ],
      wires: [],
    });
    expect(liveLayout(NORMAL_LIVE, many(4)).tall).toBe(true);
    // Two rows on each side of 247 px need more than the 1,308 px.
    const two = liveLayout(NORMAL_LIVE, many(5));
    expect(two.tall).toBe(false);
    expect(two.map).toEqual(LARGE);
    expect(liveLayout(NORMAL_LIVE, { ...many(1), height: 990 }).tall).toBe(false);
  });

  it('is higher than its canvas when the rows need more: it pans, nothing is squeezed', () => {
    const layout = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [...works('a', 'b', 'c', 'd'), ...waits('e', 'f', 'g', 'h')],
      wires: [],
    });
    expect(layout.map.width).toBe(SMALL.width);
    expect(layout.map.height).toBe(22 + 340 + 2 * 131 + 340 + 22);
    expect(problems(layout)).toEqual([]);
  });

  it('has fewer columns in a narrow canvas, and never less than the spine needs', () => {
    const at = (width: number) =>
      liveLayout(NORMAL_LIVE, { width, height: 748, groups: works('a', 'b', 'c'), wires: [] });
    const columns = (width: number) => new Set(at(width).groups.map((g) => g.x)).size;
    expect([1040, 800, 600].map(columns)).toEqual([3, 2, 1]);
    // Five participants, 104 px each at least.
    expect(at(400).map.width).toBe(2 * 24 + 5 * 104);
    for (const width of [1040, 800, 600, 400]) {
      const layout = at(width);
      expect(problems(layout)).toEqual([]);
      const xs = Object.values(layout.spine.participants).map((p) => p.x);
      xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeGreaterThanOrEqual(104));
    }
    // Hive's nine side by side, Hive in the middle.
    const hive = hiveLayout({ ...SMALL, groups: [], wires: [] });
    expect(hive.map.width).toBe(SMALL.width);
    expect(hive.spine.participants.hive.x).toBe(520);
  });

  it('writes the core’s words at its right where there is room, else under it', () => {
    const you = (width: number) =>
      liveLayout(NORMAL_LIVE, { width, height: 748, groups: [], wires: [] }).spine.participants.you;
    // Beside it, a route from below ends at its disc; under it, under its words.
    expect(you(1040)).toMatchObject({ beside: true, r: 36 });
    expect(you(1040).bottom - you(1040).y).toBe(42);
    expect(you(700)).toMatchObject({ beside: false });
    // Then in one line with the others', whose discs are smaller.
    expect(you(700).bottom - you(700).y).toBe(80);
    // As far as the next that is drawn: the merger's agent, only while it acts, or the queue.
    expect(you(1040).words).toBe(220);
    const resolving = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [],
      wires: [wire<NormalEnd>(null, 'merger', 'merge-queue', T(1), { holds: true })],
    });
    expect(resolving.spine.participants.you).toMatchObject({ beside: true, words: 116 });
  });
});

describe('places', () => {
  it('fills a side’s rows from the left, the first row at the top; the other side from its own', () => {
    for (let n = 0; n <= 9; n++) {
      const above = Array.from({ length: n }, (_, i) => `a${i + 1}`);
      const below = Array.from({ length: 9 - n }, (_, i) => `b${i + 1}`);
      for (const size of [SMALL, LARGE]) {
        const layout = liveLayout(NORMAL_LIVE, {
          ...size,
          groups: [...works(...above), ...waits(...below)],
          wires: [],
        });
        const columns = size === SMALL ? 3 : 4;
        for (const g of layout.groups) {
          expect(Number(g.key.slice(1))).toBe(g.place);
          expect([g.row, g.column]).toEqual([
            Math.floor((g.place - 1) / columns),
            (g.place - 1) % columns,
          ]);
          if (g.side === 'above') expect(g.y + g.height).toBeLessThan(layout.spine.y - 100);
          else expect(g.y).toBeGreaterThan(layout.spine.y + 100);
        }
        expect(problems(layout)).toEqual([]);
      }
    }
  });

  it('keeps every place when a group arrives or leaves; a new one takes the first free', () => {
    const one = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [...works('a', 'b', 'c'), ...waits('d', 'e')],
      wires: [wire<NormalEnd>('e', 'plan', 'you', T(1))],
    });
    // a and d leave: the others stay where they are, their routes too.
    const two = liveLayout(
      NORMAL_LIVE,
      {
        ...SMALL,
        groups: [...works('b', 'c'), ...waits('e')],
        wires: [wire<NormalEnd>('e', 'plan', 'you', T(1))],
      },
      one.kept,
    );
    const was = placed(one);
    for (const key of ['b', 'c', 'e']) expect(placed(two).groups[key]).toEqual(was.groups[key]);
    expect(placed(two).routes).toEqual(was.routes);
    // f takes a's place; g the next free one, 4.
    const three = liveLayout(
      NORMAL_LIVE,
      { ...SMALL, groups: [...works('b', 'c', 'f', 'g'), ...waits('e')], wires: [] },
      two.kept,
    );
    expect(three.groups.map((g) => [g.key, g.side, g.place])).toEqual([
      ['f', 'above', 1],
      ['b', 'above', 2],
      ['c', 'above', 3],
      ['g', 'above', 4],
      ['e', 'below', 2],
    ]);
  });

  it('moves a group to the other side when its own turn changes, and only that one', () => {
    const one = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [...works('a', 'b', 'c'), ...waits('d')],
      wires: [],
    });
    const two = liveLayout(
      NORMAL_LIVE,
      { ...SMALL, groups: [...works('a', 'c'), ...waits('b', 'd')], wires: [] },
      one.kept,
    );
    const was = placed(one).groups;
    const now = placed(two).groups;
    expect(now.b!.slice(0, 2)).toEqual(['below', 2]);
    for (const key of ['a', 'c', 'd']) expect(now[key]).toEqual(was[key]);
  });

  it('keys a forming group by its issue, and gives its place and port to its workspace', () => {
    const forming = hiveLayout({
      ...LARGE,
      groups: [inFlight('fix/13'), { key: '#14', issue: 14, forming: true }],
      wires: [
        wire('fix/13', 'hive', 'review', T(1)),
        wire({ issue: 14 }, 'issues', 'write', T(2), { holds: true, kind: 'at-once' }),
      ],
    });
    const f = forming.groups[1]!;
    expect([f.key, f.place, f.forming, f.issue, f.branch]).toEqual(['#14', 2, true, 14, undefined]);
    const line = routeOf(forming, '#14 issues');
    expect(line.group).toBe('#14');
    // #13 lands and leaves; #14's workspace starts: the place and the line are its.
    const started = hiveLayout(
      {
        ...LARGE,
        groups: [group('fix/14', { issue: 14 })],
        wires: [wire({ branch: 'fix/14', issue: 14 }, 'issues', 'write', T(3))],
      },
      forming.kept,
    );
    const s = started.groups[0]!;
    expect([s.key, s.place, s.forming, s.issue]).toEqual(['fix/14', 2, false, 14]);
    expect(routeOf(started, 'fix/14 issues').points).toEqual(line.points);
    // A forming group that leaves without a workspace frees its place.
    const gone = hiveLayout(
      { ...LARGE, groups: [inFlight('fix/13'), inFlight('other')], wires: [] },
      forming.kept,
    );
    expect(gone.groups.map((g) => [g.key, g.place])).toEqual([
      ['fix/13', 1],
      ['other', 2],
    ]);
  });
});

describe('routes, as drawn', () => {
  it('what waits joins one line up to you; a merge goes to the queue', () => {
    const layout = day(SMALL);
    // Out of the cards at the sides, along one line, up into You; the middle one straight up.
    expect(routeOf(layout, 'discount-code you').path).toBe(
      'M183.5 482L183.5 467.5Q183.5 457.5 193.5 457.5L520.5 457.5L520.5 377',
    );
    expect(routeOf(layout, 'saved-carts you').path).toBe('M520.5 482L520.5 377');
    expect(routeOf(layout, 'catalog-search you').path).toBe(
      'M856.5 482L856.5 467.5Q856.5 457.5 846.5 457.5L520.5 457.5L520.5 377',
    );
    // The second row's goes between the rows to the gap beside its column, and up it.
    expect(routeOf(layout, 'shipping-tax you').path).toBe(
      'M183.5 662L183.5 659.25Q183.5 656.5 193.5 656.5L342.5 656.5Q352.5 656.5 352.5 646.5' +
        'L352.5 467.5Q352.5 457.5 362.5 457.5L520.5 457.5L520.5 377',
    );
    // The merge: down, half way between its card and the queue's disc, into it.
    expect(routeOf(layout, 'order-total merge-queue').path).toBe(
      'M856.5 187L856.5 233.5Q856.5 243.5 846.5 243.5L818.5 243.5Q808.5 243.5 808.5 253.5L808.5 297',
    );
    expect(routeOf(layout, 'order-total merge-queue').end).toEqual({ x: 808.5, y: 297, angle: 90 });
  });

  it('2560 × 1360: the same lines, and a row further out goes up the middle', () => {
    const layout = day(LARGE);
    const at = (key: string) => routeOf(layout, `${key} you`).points.map((p) => p.y);
    expect(at('discount-code')).toEqual([1035, 894.5, 894.5, 696]);
    // You stands over the gap between the second column and the third.
    const five = liveLayout(NORMAL_LIVE, {
      ...LARGE,
      groups: waits('a', 'b', 'c', 'd', 'e', 'f'),
      wires: [wire<NormalEnd>('f', 'plan', 'you', T(1))],
    });
    const up = routeOf(five, 'f you').points;
    expect(up).toHaveLength(4);
    expect(up.at(-1)!.x).toBe(up.at(-2)!.x);
    expect(problems(five)).toEqual([]);
  });

  it('turns a corner by the length each side has, and meets others in a T', () => {
    const corner = [
      { x: 0, y: 0 },
      { x: 0, y: 6 },
      { x: 40, y: 6 },
    ];
    expect(rounded(corner).path).toBe('M0 0L0 3Q0 6 10 6L40 6');
    expect(rounded(corner, true).path).toBe('M0 0L0 6L40 6');
    // One group alone on its line turns into You; two from both sides meet square.
    const one = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: waits('a'),
      wires: [wire<NormalEnd>('a', 'plan', 'you', T(1))],
    });
    expect(routeOf(one, 'a you').path).toMatch(/Q520\.5 \d+\.5 520\.5 /);
    expect(routeOf(day(SMALL), 'discount-code you').path).not.toMatch(/Q520\.5/);
  });
});

describe('a line that several join (V119)', () => {
  it('is drawn once: each after the first up to where it meets one that is drawn', () => {
    const layout = day(SMALL);
    const [a, b, c, d] = ['discount-code', 'saved-carts', 'catalog-search', 'shipping-tax'].map(
      (key) => routeOf(layout, `${key} you`),
    ) as [LiveRoute, LiveRoute, LiveRoute, LiveRoute];
    expect(ownPath(a, [])).toBe(a.path);
    expect(ownPath(b, [a])).toBe('M520.5 482L520.5 457.5');
    expect(ownPath(c, [a, b])).toBe('M856.5 482L856.5 467.5Q856.5 457.5 846.5 457.5L520.5 457.5');
    // From further out it joins before the middle, its corner turned into the line.
    expect(ownPath(d, [c, b, a])).toBe(
      'M183.5 662L183.5 659.25Q183.5 656.5 193.5 656.5L342.5 656.5Q352.5 656.5 352.5 646.5' +
        'L352.5 467.5Q352.5 457.5 362.5 457.5',
    );
    // The other way round: the straight one whole, the others up to it.
    expect(ownPath(b, [])).toBe(b.path);
    expect(ownPath(a, [b])).toBe('M183.5 482L183.5 467.5Q183.5 457.5 193.5 457.5L520.5 457.5');
  });

  it('goes on under the corner another turns into it: no gap where that one is round', () => {
    // From two cards on one side of it: b's corner is round, and a passes it.
    const layout = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: works('a', 'b'),
      wires: ['a', 'b'].map((g) => wire<NormalEnd>(g, 'merge', 'merge-queue', T(1))),
    });
    const [a, b] = [routeOf(layout, 'a merge-queue'), routeOf(layout, 'b merge-queue')];
    expect(b.path).toContain('Q520.5 288.5 530.5 288.5');
    expect(ownPath(a, [b])).toMatch(/L530\.5 288\.5$/);
    // Where they meet in a T the corner is square, and it stops there.
    const day = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: works('a', 'b', 'c'),
      wires: ['a', 'c'].map((g) => wire<NormalEnd>(g, 'work', 'you', T(1))),
    });
    const [left, right] = [routeOf(day, 'a you'), routeOf(day, 'c you')];
    expect(ownPath(right, [left])).toMatch(/L520\.5 [\d.]+$/);
  });

  it('is whole where it meets none: another participant’s, or the same from the other side', () => {
    const layout = day(SMALL);
    const merge = routeOf(layout, 'order-total merge-queue');
    expect(
      ownPath(
        merge,
        layout.routes.filter((r) => r !== merge),
      ),
    ).toBe(merge.path);
    const both = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [...works('a'), ...waits('b')],
      wires: [wire<NormalEnd>('a', 'work', 'you', T(1)), wire<NormalEnd>('b', 'plan', 'you', T(2))],
    });
    const [over, under] = [routeOf(both, 'a you'), routeOf(both, 'b you')];
    expect(ownPath(over, [under])).toBe(over.path);
    expect(ownPath(under, [over])).toBe(under.path);
  });
});

describe('routes', () => {
  const groups = [
    inFlight('a'),
    inFlight('b'),
    inFlight('c'),
    inFlight('d', { waits: true }),
    inFlight('e', { waits: true }),
  ];
  const wires = [
    wire('a', 'write', 'hive', T(1)),
    wire('a', 'hive', 'check', T(2)),
    wire('b', 'review', 'hive', T(3)),
    wire('c', 'land', 'merge-queue', T(4), { holds: true, kind: 'queued' }),
    wire('d', 'limits', 'write', T(5)),
    wire(null, 'merge-queue', 'main', T(6), { holds: true, kind: 'merging' }),
    wire({ branch: 'a' }, 'merge-queue', 'hive', T(7), { kind: 'land-failed' }),
  ];

  it('gives the same picture for the same input, whatever its order', () => {
    const one = hiveLayout({ ...LARGE, groups, wires });
    expect(hiveLayout({ ...LARGE, groups, wires })).toEqual(one);
    expect(hiveLayout({ ...LARGE, groups, wires: [...wires].reverse() })).toEqual(one);
    // Laid out again with what it kept: the same picture.
    expect(hiveLayout({ ...LARGE, groups, wires }, one.kept)).toEqual(one);
    expect(problems(one)).toEqual([]);
  });

  it('draws one route for each group and participant, whatever its stations and their way', () => {
    const layout = hiveLayout({ ...LARGE, groups, wires });
    const a = routeOf(layout, 'a hive');
    expect(a).toMatchObject({ kind: 'group', group: 'a', ends: ['group', 'hive'] });
    expect(a.wires).toEqual([wires[0]!.id, wires[1]!.id]);
    // A click on it picks what its newest wire speaks of.
    expect(a.station).toBe('check');
    const box = layout.groups.find((g) => g.key === 'a')!;
    // From 4 px under its card, to 6 px over Hive's disc.
    expect(a.points[0]!.y).toBe(box.y + box.height + 4);
    const { hive, limits } = layout.spine.participants;
    expect(a.end).toEqual({ x: hive.x + 0.5, y: hive.y - hive.r - 6, angle: 90 });
    // d is under the spine: its line goes up to Limits, under its words.
    expect(routeOf(layout, 'd limits').end).toEqual({
      x: limits.x + 0.5,
      y: limits.y + 80,
      angle: -90,
    });
  });

  it('keeps a quiet group’s line to the core, the one its next message takes', () => {
    const layout = hiveLayout({ ...LARGE, groups, wires: [] });
    expect(layout.routes.map((r) => [r.key, r.wires, r.holds])).toEqual([
      ['a hive', [], false],
      ['b hive', [], false],
      ['c hive', [], false],
      ['d hive', [], false],
      ['e hive', [], false],
    ]);
    const spoken = hiveLayout({ ...LARGE, groups, wires: [wire('b', 'write', 'hive', T(1))] });
    expect(routeOf(spoken, 'b hive').points).toEqual(routeOf(layout, 'b hive').points);
    // Forming, landed, or in a mode with no tether: none.
    const none = [{ key: '#9', issue: 9, forming: true as const }, group('x', { landed: true })];
    expect(hiveLayout({ ...LARGE, groups: none, wires: [] }).routes).toEqual([]);
    expect(liveLayout(NORMAL_LIVE, { ...LARGE, groups, wires: [] }).routes).toEqual([]);
  });

  it('moves no route when a wire arrives, joins a route, or ends', () => {
    const one = hiveLayout({ ...SMALL, groups, wires });
    const joins = wire('a', 'hive', 'write', T(10));
    const more = [...wires, wire('b', 'write', 'forge', T(9)), joins];
    const two = hiveLayout({ ...SMALL, groups, wires: more }, one.kept);
    for (const [key, points] of Object.entries(placed(one).routes))
      expect(placed(two).routes[key], key).toEqual(points);
    expect(routeOf(two, 'a hive').wires).toEqual([wires[0]!.id, wires[1]!.id, joins.id]);
    // c's queueing ends, then its request opens: its stations spread to five; no other line moves.
    const three = hiveLayout(
      { ...SMALL, groups, wires: more.filter((w) => w.id !== wires[3]!.id) },
      two.kept,
    );
    expect(three.routes.some((r) => r.key === 'c merge-queue')).toBe(false);
    const four = hiveLayout(
      { ...SMALL, groups, wires: [...more, wire('c', 'request', 'forge', T(11))] },
      three.kept,
    );
    expect(four.groups.find((g) => g.key === 'c')!.stations).toHaveLength(5);
    for (const layout of [three, four]) {
      const now = placed(layout).routes;
      for (const [key, points] of Object.entries(placed(two).routes))
        if (now[key] && !key.startsWith('c ')) expect(now[key], key).toEqual(points);
      expect(problems(layout)).toEqual([]);
    }
  });

  it('gives each participant a line of its own on a side, and every wire its place', () => {
    // One group that talks to five: five ports, five lines, none left out.
    const all = (['hive', 'limits', 'merge-queue', 'main', 'forge'] as const).map((p, i) =>
      wire('a', 'write', p, T(i + 1)),
    );
    for (const size of [SMALL, LARGE]) {
      const layout = hiveLayout({ ...size, groups, wires: all });
      expect(problems(layout)).toEqual([]);
      expect(layout.left).toEqual([]);
      const ours = layout.routes.filter((r) => r.group === 'a');
      expect(new Set(ours.map((r) => r.points[0]!.x)).size).toBe(5);
      expect(new Set(ours.map((r) => r.points[1]!.y)).size).toBe(5);
      // Hive's from the middle of the card.
      const box = layout.groups.find((g) => g.key === 'a')!;
      expect(
        Math.abs(routeOf(layout, 'a hive').points[0]!.x - (box.x + box.width / 2)),
      ).toBeLessThan(1);
    }
  });

  it('runs neighbours on the spine along its line, the others over the discs', () => {
    const layout = hiveLayout({ ...LARGE, groups, wires });
    const merging = routeOf(layout, 'merge-queue main');
    expect(merging.kind).toBe('spine');
    const { y } = layout.spine;
    expect(merging.points.map((p) => p.y)).toEqual([y + 0.5, y + 0.5]);
    const failed = routeOf(layout, 'hive merge-queue');
    expect(failed.ends).toEqual(['hive', 'merge-queue']);
    expect(Math.min(...failed.points.map((p) => p.y))).toBeLessThan(y - 36);
    // Normal mode's merger is not drawn while it does nothing: the queue is You's neighbour.
    const approved = liveLayout(NORMAL_LIVE, {
      ...SMALL,
      groups: [],
      wires: [wire<NormalEnd>(null, 'you', 'merge-queue', T(1))],
    });
    expect(routeOf(approved, 'you merge-queue').points).toHaveLength(2);
  });

  it('leaves out a wire whose group is not drawn, and says why', () => {
    const layout = hiveLayout({
      ...LARGE,
      groups: [group('a')],
      wires: [
        wire('gone', 'write', 'hive', T(1)),
        wire({ issue: 16 }, 'issues', 'write', T(2), { kind: 'turn' }),
        wire('a', 'write', 'hive', T(3)),
        wire('a', 'write', 'check', T(4)),
      ],
    });
    expect(layout.left.map((l) => l.why)).toEqual(['no-group', 'no-group', 'no-end']);
    expect(layout.routes.map((r) => r.key)).toEqual(['a hive']);
  });

  it('crosses no card with nine groups talking to four participants each', () => {
    const nine = Array.from({ length: 9 }, (_, i) =>
      inFlight(`g${i + 1}`, i % 2 ? { waits: true } : {}),
    );
    const busy = nine.flatMap((g, i) => [
      wire(g.key, 'write', 'hive', T(i * 4 + 1)),
      wire(g.key, 'check', 'issues', T(i * 4 + 2)),
      wire(g.key, 'review', 'forge', T(i * 4 + 3)),
      wire(g.key, 'land', 'merge-queue', T(i * 4 + 4)),
    ]);
    for (const size of [SMALL, LARGE]) {
      const layout = hiveLayout({ ...size, groups: nine, wires: busy });
      expect(problems(layout)).toEqual([]);
      expect(layout.left).toEqual([]);
      expect(layout.routes.filter((r) => r.kind === 'group')).toHaveLength(36);
    }
  });
});

describe('where what is said on a line stands (V119)', () => {
  const groups = [
    ...['a', 'b', 'c'].map((key) => inFlight(key)),
    inFlight('d', { waits: true, request: true }),
  ];
  const wires = [
    ...(['hive', 'limits', 'merge-queue', 'main', 'forge'] as const).map((to, i) =>
      wire('a', 'write', to, T(i + 1)),
    ),
    wire('b', 'review', 'hive', T(7)),
    wire('c', 'issues', 'write', T(8)),
    wire('d', 'request', 'forge', T(9)),
    wire('d', 'hive', 'write', T(10)),
    wire(null, 'hive', 'forge', T(11)),
    wire(null, 'merge-queue', 'hive', T(12)),
  ];

  it('is at its participant: on the last of its line, in one row over the discs', () => {
    for (const size of [SMALL, LARGE]) {
      const layout = hiveLayout({ ...size, groups, wires });
      const above = layout.routes.filter((r) => r.group === 'a' || r.group === 'b');
      expect(above).toHaveLength(6);
      for (const { key, end, points, label } of above) {
        expect(label.x, key).toBe(end.x);
        // Between where its line comes down and its tip, clear of both.
        expect(label.y - points.at(-2)!.y, key).toBeGreaterThan(20);
        expect(end.y - label.y, key).toBeGreaterThan(18);
      }
      expect(new Set(above.map((r) => `${r.label.row} ${r.label.y}`)).size).toBe(1);
      // Two lines into one participant are one line there: what is said on them has one place.
      const at = (key: string) => routeOf(layout, key).label;
      expect(at('a hive')).toEqual(at('b hive'));
    }
  });

  it('under the spine, under the participant’s words', () => {
    for (const size of [SMALL, LARGE]) {
      const layout = hiveLayout({ ...size, groups, wires });
      for (const key of ['d hive', 'd forge']) {
        const { end, points, label } = routeOf(layout, key);
        expect(label.x, key).toBe(end.x);
        expect(label.y - end.y, key).toBeGreaterThan(18);
        expect(points.at(-2)!.y - label.y, key).toBeGreaterThan(12);
      }
    }
  });

  it('no line runs across it: a line over the discs goes over what is said there', () => {
    for (const [size, input] of [
      [SMALL, { groups, wires }],
      [LARGE, { groups, wires }],
      [LARGE, { groups: DAY.groups, wires: [] }],
    ] as const) {
      const layout = hiveLayout({ ...size, ...input });
      const across = layout.routes.flatMap((r) => pieces(r)).filter((p) => p.y1 === p.y2);
      for (const { key, label } of layout.routes.filter((r) => r.kind === 'group')) {
        const through = across.filter(
          (p) => p.x1 < label.x && p.x2 > label.x && Math.abs(p.y1 - label.y) < 11,
        );
        expect(through, key).toEqual([]);
      }
    }
  });

  it('a row of words apart from the next, over it: a line over the discs, and a second one', () => {
    for (const size of [SMALL, LARGE]) {
      const layout = hiveLayout({ ...size, groups, wires });
      const rows = new Set(
        layout.routes
          .filter((r) => r.label.y < layout.spine.y - 20)
          .map((r) => Math.floor(r.label.y)),
      );
      const [first, ...rest] = [...rows].sort((p, q) => q - p);
      expect(rest).toHaveLength(2);
      // A row's ground is 24 px high.
      rest.reduce((under, y) => {
        expect(under - y).toBeGreaterThanOrEqual(25);
        return y;
      }, first!);
    }
  });
});

describe('V112a’s real records', () => {
  const part = (name: string): LiveHive =>
    JSON.parse(
      readFileSync(fileURLToPath(new URL(`./fixtures/live/${name}.json`, import.meta.url)), 'utf8'),
    ) as LiveHive;
  const I13 = 'fix/13-clock-of-a-negative-span';
  // The groups at each moment, from the runs' workspace and Hive records, in the order they
  // started; a group landed within 30 s is still drawn (V112e).
  const moments: [string, LiveGroupIn[]][] = [
    ['hv13b-151724', [inFlight(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }]],
    ['hv13b-151737', [inFlight(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }]],
    [
      'hv12-130240',
      [
        inFlight('fix/1-parse-1h-30m-throws-a', { issue: 1, request: true }),
        inFlight('feature/2-support-days-d-in-parse', { issue: 2, request: true }),
        inFlight('fix/8-dur-exits-0-when-an', { issue: 8 }),
      ],
    ],
    [
      'hv12-131145',
      [
        inFlight('fix/1-parse-1h-30m-throws-a-2', { issue: 1 }),
        inFlight('feature/2-support-days-d-in-parse-2', { issue: 2 }),
      ],
    ],
    ['hv4-082251', [inFlight('feature/hive-pull-requests')]],
    ['hv4-084830', [group('feature/hive-pull-requests', { waits: true })]],
  ];

  it.each(moments)('%s: every wire drawn, none across a card', (name, groups) => {
    const { wires } = part(name);
    for (const size of [LARGE, SMALL]) {
      const layout = hiveLayout({ ...size, groups, wires });
      expect(problems(layout)).toEqual([]);
      expect(layout.left).toEqual([]);
      const drawn = layout.routes.flatMap((r) => r.wires).sort();
      expect(drawn).toEqual(wires.map((w) => w.id).sort());
    }
  });

  it('keeps each route’s line from one moment to the next', () => {
    const groups = moments[0]![1];
    const first = hiveLayout({ ...SMALL, groups, wires: part('hv13b-151724').wires });
    const next = hiveLayout(
      { ...SMALL, groups, wires: part('hv13b-151737').wires },
      first.kept satisfies LiveKept,
    );
    const later = placed(next).routes;
    for (const [key, points] of Object.entries(placed(first).routes)) {
      if (later[key]) expect(later[key], key).toEqual(points);
    }
  });
});
