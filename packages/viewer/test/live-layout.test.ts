// V112b (decisions 1160–1163): Live's layout, pure — the spine, each group's kept slot and its
// stations, and one route for each pair of ends that shares no lane with another. Checked against
// the design's renderer (`spikes/hive-constellation/src/cons.js`, rendered at the proofs' windows)
// and against the wires of V112a's real records (`fixtures/live/`, written by
// `packages/cli/test/live-wires-real.test.ts`).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  LIVE_SHARED,
  LIVE_STATIONS,
  type LiveEnd,
  type LiveHive,
  type LiveWire,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { LiveGroupIn } from '../src/live/live-groups.js';
import type { LiveKept } from '../src/live/live-layout.js';
import {
  LIVE_REGIONS,
  LIVE_STATION_ORDER,
  type LiveLayout,
  type LiveRoute,
  liveLayout,
} from '../src/live/hive-live-spec.js';

/** The canvases of the proofs' windows, as the spike's page measures them. */
const LARGE = 1828; // 2560 × 1360: a canvas of 1828 × 1214
const SMALL = 1156; // 1440 × 900: 1156 × 754

const group = (key: string, over: Partial<LiveGroupIn> = {}): LiveGroupIn => ({
  key,
  branch: key,
  tether: true,
  ...over,
});
let seq = 0;
const wire = (
  branch: string | { issue?: number; branch?: string } | null,
  from: LiveEnd,
  to: LiveEnd,
  at: string,
  over: Partial<LiveWire> = {},
): LiveWire => ({
  id: `w${++seq}@${at}`,
  kind: 'message',
  ...(branch === null ? {} : { group: typeof branch === 'string' ? { branch } : branch }),
  from,
  to,
  tone: 'run',
  icon: 'send',
  words: `${from} to ${to}`,
  at,
  ...over,
});
const T = (s: number) => new Date(Date.UTC(2026, 10, 16, 12, 0, s)).toISOString();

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
  const all = layout.routes.flatMap(pieces);
  for (const p of all) {
    if (p.x1 !== p.x2 && p.y1 !== p.y2) out.push(`${p.route}: a piece neither across nor down`);
  }
  // No two routes share a lane: parallel pieces closer than 4 px over the same span.
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      if (a.route === b.route) continue;
      const across = a.y1 === a.y2 && b.y1 === b.y2;
      const down = a.x1 === a.x2 && b.x1 === b.x2;
      if (across && Math.abs(a.y1 - b.y1) < 4 && overlap(a.x1, a.x2, b.x1, b.x2) > 0.5)
        out.push(`${a.route} and ${b.route} share a lane at y ${a.y1}`);
      if (down && Math.abs(a.x1 - b.x1) < 4 && overlap(a.y1, a.y2, b.y1, b.y2) > 0.5)
        out.push(`${a.route} and ${b.route} share a lane at x ${a.x1}`);
    }
  }
  // No route crosses a group, or a participant's disc but its own.
  for (const route of layout.routes) {
    for (const p of pieces(route)) {
      for (const g of layout.groups) {
        const inside =
          overlap(p.x1, p.x2, g.x + 1, g.x + g.width - 1) > 0 &&
          overlap(p.y1, p.y2, g.y + 1, g.y + g.height - 1) > 0;
        if (inside) out.push(`${route.key} crosses the group ${g.key}`);
      }
      for (const [name, part] of Object.entries(layout.spine.participants)) {
        if (route.ends.includes(name as LiveEnd)) continue;
        const { x, y, r } = part.disc;
        if (overlap(p.x1, p.x2, x - r, x + r) > 0 && overlap(p.y1, p.y2, y - r, y + r) > 0)
          out.push(`${route.key} crosses ${name}`);
      }
      // A lane never runs through the spine: the bus alone does, between neighbours.
      const across = p.y1 === p.y2;
      const inSpine = p.y1 > layout.spine.top - 14 && p.y1 < layout.spine.top + layout.spine.height;
      if (across && inSpine && p.y1 !== layout.spine.bus.y)
        out.push(`${route.key} runs through the spine at y ${p.y1}`);
    }
    // Corners cut at 45°: every piece of its path across, down, or as far across as down.
    const nums = [...route.path.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    for (let i = 2; i + 1 < nums.length; i += 2) {
      const dx = Math.abs(nums[i]! - nums[i - 2]!);
      const dy = Math.abs(nums[i + 1]! - nums[i - 1]!);
      if (dx > 0.02 && dy > 0.02 && Math.abs(dx - dy) > 0.02)
        out.push(`${route.key}: a corner not at 45° (${dx} × ${dy})`);
    }
  }
  return out;
}

/** Each group's box and each route's points: what must not move. */
const placed = (layout: LiveLayout) => ({
  groups: Object.fromEntries(layout.groups.map((g) => [g.key, [g.slot, g.x, g.y, g.width]])),
  routes: Object.fromEntries(layout.routes.map((r) => [r.key, r.points])),
});

describe('the spine and the stations', () => {
  it('lists the spine’s participants and a group’s stations in core’s order', () => {
    expect(LIVE_REGIONS.flatMap((r) => r.participants)).toEqual([...LIVE_SHARED]);
    expect(LIVE_REGIONS.map((r) => r.name)).toEqual(['Issues', 'Hive', 'Landing']);
    expect(LIVE_STATION_ORDER).toEqual([...LIVE_STATIONS]);
  });

  it('places the spine and the slots as the design does at 2560 (proofs 03, 03b)', () => {
    // cons.js at 2560 × 1360: columns at 60, 644, 1228, groups 540 × 240, the participants a
    // sixth, a half and five sixths of their column, 172 wide; 170 px between a row and the spine,
    // and below it the tab's 12 more: a route leaves a group there over its tab (decision 1162).
    const six = ['redesign', 'hv4', 'hv5', 'fix', 'hv6', 'docs'].map((k) => group(k));
    const layout = liveLayout({ width: LARGE, groups: six, wires: [] });
    expect(layout.scale).toBe('large');
    expect(layout.groups.map((g) => [g.key, g.slot, g.row, g.column, g.x, g.width])).toEqual([
      ['redesign', 1, 0, 0, 60, 540],
      ['hv4', 2, 0, 1, 644, 540],
      ['hv5', 3, 0, 2, 1228, 540],
      ['fix', 4, 1, 0, 60, 540],
      ['hv6', 5, 1, 1, 644, 540],
      ['docs', 6, 1, 2, 1228, 540],
    ]);
    const [first, , , fourth] = layout.groups;
    expect(first!.height).toBe(240);
    expect(layout.spine.top - (first!.y + first!.height)).toBe(170);
    expect(fourth!.y - (layout.spine.top + layout.spine.height)).toBe(182);
    expect(layout.spine.height).toBe(128);
    expect(first!.stations.map((s) => [s.name, s.x, s.y])).toEqual([
      ['write', 60, 130],
      ['check', 200, 130],
      ['review', 340, 130],
      ['land', 480, 130],
    ]);
    const parts = layout.spine.participants;
    expect(LIVE_SHARED.map((p) => parts[p].x)).toEqual([
      150, 330, 510, 734, 914, 1094, 1318, 1498, 1678,
    ]);
    expect(parts.hive.width).toBe(172);
    expect(parts.hive.y).toBe(layout.spine.top + 30);
    expect(layout.spine.bus).toEqual({ y: layout.spine.top + 48, x1: 150, x2: 1678 });
    expect(layout.spine.regions.map((r) => [r.name, r.x])).toEqual([
      ['Issues', 60],
      ['Hive', 644],
      ['Landing', 1228],
    ]);
    // Four groups (proof 03): the same first four slots.
    const four = liveLayout({ width: LARGE, groups: six.slice(0, 4), wires: [] });
    expect(four.groups.map((g) => [g.slot, g.x, g.y])).toEqual(
      layout.groups.slice(0, 4).map((g) => [g.slot, g.x, g.y]),
    );
  });

  it('places them as the design does at 1440 (proofs 16, 16b), the channel 98 px', () => {
    const layout = liveLayout({
      width: SMALL,
      groups: ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => group(k)),
      wires: [],
    });
    expect(layout.scale).toBe('small');
    const xs = [20, 399.33, 778.67];
    for (const [i, g] of layout.groups.entries()) {
      expect(g.slot).toBe(i + 1);
      expect(g.x).toBeCloseTo(xs[i % 3]!, 2);
      expect(g.width).toBeCloseTo(357.33, 2);
      expect(g.height).toBe(218);
    }
    const [first] = layout.groups;
    // cons.js's 69 px from the canvas's height held one to three lanes; HV12's 13:11:45 needs
    // eight, and 98 px holds nine 6 px apart (decision 1162).
    const [, , , fourth] = layout.groups;
    expect(layout.spine.top - (first!.y + first!.height)).toBe(98);
    expect(fourth!.y - (layout.spine.top + layout.spine.height)).toBe(110);
    expect(first!.stations.map((s) => s.x)).toEqual([54, 137.11, 220.22, 303.33]);
    expect(first!.stations.every((s) => s.y === 112)).toBe(true);
    const parts = layout.spine.participants;
    const want = [79.56, 198.67, 317.78, 458.89, 578, 697.11, 838.22, 957.33, 1076.44];
    LIVE_SHARED.forEach((p, i) => expect(parts[p].x).toBeCloseTo(want[i]!, 2));
    expect(parts.watch.width).toBeCloseTo(111.11, 2);
  });

  it('draws a group’s tab, its track, the round’s arc, and its request as a fifth station', () => {
    const layout = liveLayout({
      width: LARGE,
      groups: [group('a'), group('b', { request: true })],
      wires: [],
    });
    const [a, b] = layout.groups;
    expect(a!.tab).toEqual({ x: 14, y: -12, height: 24, maxWidth: 512 });
    expect(a!.track).toEqual([
      { x1: 77, x2: 183, y: 130, to: 'check' },
      { x1: 217, x2: 323, y: 130, to: 'review' },
      { x1: 357, x2: 463, y: 130, to: 'land' },
    ]);
    // From Review up to the arc's line, back over Check, down to Write's top.
    expect(a!.arc.path).toBe('M340,108 L340,96 Q340,86 330,86 L70,86 Q60,86 60,96 L60,107');
    expect(a!.arc.chip).toEqual({ x: 200, y: 86 });
    expect(a!.live).toBe(198);
    expect(b!.stations.map((s) => [s.name, s.x])).toEqual([
      ['write', 60],
      ['check', 165],
      ['review', 270],
      ['land', 375],
      ['request', 480],
    ]);
    expect(b!.track.at(-1)).toEqual({ x1: 392, x2: 464, y: 130, to: 'request' });
  });
});

describe('slots', () => {
  it('gives one to nine groups slots 1 to 9: three above the spine, then rows below', () => {
    for (let n = 1; n <= 9; n++) {
      const groups = Array.from({ length: n }, (_, i) => group(`g${i + 1}`));
      for (const width of [LARGE, SMALL]) {
        const layout = liveLayout({ width, groups, wires: [] });
        expect(layout.groups.map((g) => g.slot)).toEqual(groups.map((_, i) => i + 1));
        for (const g of layout.groups) {
          expect(g.row).toBe(Math.floor((g.slot - 1) / 3));
          expect(g.column).toBe((g.slot - 1) % 3);
          if (g.row === 0) expect(g.y + g.height).toBeLessThan(layout.spine.top);
          else expect(g.y).toBeGreaterThan(layout.spine.top + layout.spine.height);
          for (const s of g.stations) expect(s.x > 0 && s.x < g.width).toBe(true);
        }
        // No two groups overlap, their tabs included.
        for (const [i, a] of layout.groups.entries()) {
          for (const b of layout.groups.slice(i + 1)) {
            const apart =
              overlap(a.x, a.x + a.width, b.x, b.x + b.width) <= 0 ||
              overlap(a.y - 12, a.y + a.height, b.y - 12, b.y + b.height) <= 0;
            expect(apart, `${a.key} and ${b.key}`).toBe(true);
          }
        }
        expect(problems(layout)).toEqual([]);
        for (const g of layout.groups) {
          expect(
            layout.bounds.x <= g.x &&
              layout.bounds.y <= g.y - 12 &&
              g.x + g.width <= layout.bounds.x + layout.bounds.width &&
              g.y + g.height <= layout.bounds.y + layout.bounds.height,
          ).toBe(true);
        }
      }
    }
  });

  it('keeps every slot when a group arrives or leaves; a new group takes the first free', () => {
    const wires = [
      wire('a', 'write', 'hive', T(1)),
      wire('b', 'hive', 'check', T(2)),
      wire('c', 'land', 'merge-queue', T(3)),
    ];
    const one = liveLayout({ width: LARGE, groups: [group('a'), group('b'), group('c')], wires });
    // a leaves: b and c, their stations and their routes stay where they were.
    const two = liveLayout(
      { width: LARGE, groups: [group('b'), group('c')], wires: wires.slice(1) },
      one.kept,
    );
    expect(two.groups.map((g) => [g.key, g.slot])).toEqual([
      ['b', 2],
      ['c', 3],
    ]);
    const before = placed(one);
    expect(placed(two).routes).toEqual({
      [`b check hive`]: before.routes['b check hive'],
      [`c land merge-queue`]: before.routes['c land merge-queue'],
    });
    // d arrives: the first free slot, 1; e the next, 4.
    const three = liveLayout(
      {
        width: LARGE,
        groups: [group('b'), group('c'), group('d'), group('e')],
        wires: [...wires.slice(1), wire('d', 'write', 'issues', T(4))],
      },
      two.kept,
    );
    expect(three.groups.map((g) => [g.key, g.slot])).toEqual([
      ['d', 1],
      ['b', 2],
      ['c', 3],
      ['e', 4],
    ]);
    for (const key of ['b', 'c']) {
      expect(placed(three).groups[key]).toEqual(before.groups[key]);
    }
    for (const key of ['b check hive', 'c land merge-queue'])
      expect(placed(three).routes[key]).toEqual(before.routes[key]);
  });

  it('keys a forming group by its issue, and gives its slot and lanes to its workspace', () => {
    const forming = liveLayout({
      width: LARGE,
      groups: [group('fix/13'), { key: '#14', issue: 14, forming: true }],
      wires: [
        wire('fix/13', 'hive', 'review', T(1)),
        wire({ issue: 14 }, 'issues', 'write', T(2), { holds: true, kind: 'at-once' }),
      ],
    });
    const f = forming.groups[1]!;
    expect([f.key, f.slot, f.forming, f.issue, f.branch]).toEqual(['#14', 2, true, 14, undefined]);
    const waits = forming.routes.find((r) => r.key === '#14 write issues')!;
    expect(waits.group).toBe('#14');
    // #13 lands and leaves; #14's workspace starts: the slot and the lane are its.
    const started = liveLayout(
      {
        width: LARGE,
        groups: [group('fix/14', { issue: 14 })],
        wires: [wire({ branch: 'fix/14', issue: 14 }, 'issues', 'write', T(3))],
      },
      forming.kept,
    );
    const s = started.groups[0]!;
    expect([s.key, s.slot, s.forming, s.issue]).toEqual(['fix/14', 2, false, 14]);
    expect(started.routes.find((r) => r.key === 'fix/14 write issues')!.points).toEqual(
      waits.points,
    );
    // A forming group that leaves without a workspace frees its slot.
    const gone = liveLayout(
      { width: LARGE, groups: [group('fix/13'), group('other')], wires: [] },
      forming.kept,
    );
    expect(gone.groups.map((g) => [g.key, g.slot])).toEqual([
      ['fix/13', 1],
      ['other', 2],
    ]);
  });
});

describe('routes', () => {
  const groups = [group('a'), group('b'), group('c'), group('d')];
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
    const one = liveLayout({ width: LARGE, groups, wires });
    expect(liveLayout({ width: LARGE, groups, wires })).toEqual(one);
    expect(liveLayout({ width: LARGE, groups, wires: [...wires].reverse() })).toEqual(one);
    // Laid out again with what it kept: the same picture.
    expect(liveLayout({ width: LARGE, groups, wires }, one.kept)).toEqual(one);
    expect(problems(one)).toEqual([]);
  });

  it('draws one route for each pair of ends, from the station’s port into the participant', () => {
    const both = [...wires, wire('a', 'check', 'hive', T(8), { kind: 'check' })];
    const layout = liveLayout({ width: LARGE, groups, wires: both });
    const check = layout.routes.find((r) => r.key === 'a check hive')!;
    expect(check.wires).toEqual([wires[1]!.id, both.at(-1)!.id]);
    expect(check.ends).toEqual(['check', 'hive']);
    expect(check.kind).toBe('station');
    const a = layout.groups.find((g) => g.key === 'a')!;
    // The port is on a's lower edge, under Check; the chip 19 px below it; the route ends at the
    // top of Hive's hexagon.
    expect(check.points[0]).toEqual(check.port);
    expect(check.port!.y).toBe(a.y + a.height);
    expect(Math.abs(check.port!.x - (a.x + 200))).toBeLessThanOrEqual(28);
    expect(check.chip).toEqual({ x: check.port!.x, y: a.y + a.height + 19 });
    const hive = layout.spine.participants.hive;
    expect(check.points.at(-1)!.y).toBe(hive.top);
    // d is below the spine: its route rises into Limits from under its words.
    const limits = layout.routes.find((r) => r.key === 'd write limits')!;
    expect(limits.points.at(-1)!.y).toBe(layout.spine.top + layout.spine.height);
    expect(problems(layout)).toEqual([]);
  });

  it('runs neighbours on the spine along the bus, the others over its labels', () => {
    const layout = liveLayout({ width: LARGE, groups, wires });
    const merging = layout.routes.find((r) => r.key === 'merge-queue main')!;
    expect(merging.kind).toBe('spine');
    expect(merging.points.map((p) => p.y)).toEqual([layout.spine.bus.y, layout.spine.bus.y]);
    const failed = layout.routes.find((r) => r.key === 'hive merge-queue')!;
    expect(failed.ends).toEqual(['hive', 'merge-queue']);
    expect(Math.min(...failed.points.map((p) => p.y))).toBeLessThan(layout.spine.top - 15);
  });

  it('keeps a quiet group’s tether to Hive, and none for a group that talks or forms', () => {
    const layout = liveLayout({
      width: LARGE,
      groups: [...groups, group('quiet'), { key: '#9', issue: 9, forming: true }],
      wires,
    });
    const tethers = layout.routes.filter((r) => r.kind === 'tether');
    expect(tethers.map((t) => t.key)).toEqual(['quiet tether']);
    expect(tethers[0]!.ends).toEqual(['group', 'hive']);
    expect(problems(layout)).toEqual([]);
  });

  it('moves no route when a wire arrives, joins a route, or ends', () => {
    const one = liveLayout({ width: LARGE, groups, wires });
    const joins = wire('a', 'hive', 'write', T(10));
    const more = [...wires, wire('b', 'write', 'forge', T(9)), joins];
    const two = liveLayout({ width: LARGE, groups, wires: more }, one.kept);
    for (const [key, points] of Object.entries(placed(one).routes))
      expect(placed(two).routes[key], key).toEqual(points);
    expect(two.routes.find((r) => r.key === 'a write hive')!.wires).toEqual([
      wires[0]!.id,
      joins.id,
    ]);
    // a's first two wires end: 'a check hive' goes, the rest stay.
    const three = liveLayout({ width: LARGE, groups, wires: more.slice(2) }, two.kept);
    expect(three.routes.some((r) => r.key === 'a check hive')).toBe(false);
    for (const [key, points] of Object.entries(placed(three).routes))
      expect(points, key).toEqual(placed(two).routes[key]);
    // c's request opens: its stations spread to five; no other group's route moves.
    const four = liveLayout(
      { width: LARGE, groups, wires: [...more.slice(2), wire('c', 'request', 'forge', T(11))] },
      three.kept,
    );
    expect(four.groups.find((g) => g.key === 'c')!.stations).toHaveLength(5);
    for (const [key, points] of Object.entries(placed(three).routes)) {
      if (!key.startsWith('c ')) expect(placed(four).routes[key], key).toEqual(points);
    }
    for (const layout of [two, three, four]) expect(problems(layout)).toEqual([]);
  });

  it('when a channel is full, drops the oldest route that holds nothing', () => {
    // One group at 1440: seven lanes under it. Twelve pairs of ends, all to the right.
    const ends: [LiveEnd, LiveEnd][] = [];
    for (const station of ['write', 'check', 'review', 'land'] as const)
      for (const p of ['limits', 'main', 'forge'] as const) ends.push([station, p]);
    const many = ends.map(([s, p], i) =>
      wire('a', s, p, T(i + 1), i === 0 ? { holds: true, kind: 'paused' } : {}),
    );
    const layout = liveLayout({ width: SMALL, groups: [group('a')], wires: many });
    expect(problems(layout)).toEqual([]);
    const drawn = new Set(layout.routes.flatMap((r) => r.wires));
    const left = layout.left.filter((l) => l.why === 'no-room').map((l) => l.id);
    expect(left.length).toBeGreaterThan(0);
    expect(drawn.size + left.length).toBe(many.length);
    // What holds stays; every route left out is older than every route drawn but what holds.
    expect(drawn.has(many[0]!.id)).toBe(true);
    const at = (id: string) => many.find((w) => w.id === id)!.at;
    const newestLeft = left.map(at).sort().at(-1)!;
    const drawnAts = [...drawn].filter((id) => id !== many[0]!.id).map(at);
    expect(drawnAts.every((a) => a > newestLeft)).toBe(true);
    // A route left out stays out while its wires live; a new message on it brings it back.
    const again = liveLayout({ width: SMALL, groups: [group('a')], wires: many }, layout.kept);
    expect(again.left).toEqual(layout.left);
  });

  it('takes a station’s other side when the side it heads to is full', () => {
    // Three ports a side: a fourth route heading right leaves from the left.
    const four = liveLayout({
      width: LARGE,
      groups: [group('a')],
      wires: (['hive', 'limits', 'main', 'forge'] as const).map((p, i) =>
        wire('a', 'write', p, T(i + 1)),
      ),
    });
    expect(four.left).toEqual([]);
    const write = four.groups[0]!.x + 60;
    expect(
      Object.fromEntries(four.routes.map((r) => [r.key, Math.sign(r.port!.x - write)])),
    ).toEqual({
      'a write hive': 1,
      'a write limits': 1,
      'a write main': 1,
      'a write forge': -1,
    });
    expect(problems(four)).toEqual([]);
    // HV12's #8 at 13:03:35 at 1440: its request opened right over GitHub, by its push's arrival.
    const request = liveLayout({
      width: SMALL,
      groups: [group('a'), group('b'), group('c', { request: true })],
      wires: [wire('c', 'write', 'forge', T(1)), wire('c', 'request', 'forge', T(2))],
    });
    expect(request.left).toEqual([]);
    expect(problems(request)).toEqual([]);
  });

  it('leaves out a wire whose group is not drawn, and says why', () => {
    const layout = liveLayout({
      width: LARGE,
      groups: [group('a')],
      wires: [
        wire('gone', 'write', 'hive', T(1)),
        wire({ issue: 16 }, 'issues', 'write', T(2), { kind: 'turn' }),
        wire('a', 'write', 'hive', T(3)),
      ],
    });
    expect(layout.left.map((l) => l.why)).toEqual(['no-group', 'no-group']);
    expect(layout.routes.map((r) => r.key)).toEqual(['a write hive']);
  });

  it('routes a third row along its channel and up the gap nearest its participant', () => {
    const nine = Array.from({ length: 9 }, (_, i) => group(`g${i + 1}`));
    const busy = nine.flatMap((g, i) => [
      wire(g.key, 'write', 'hive', T(i * 4 + 1)),
      wire(g.key, 'check', 'issues', T(i * 4 + 2)),
      wire(g.key, 'review', 'forge', T(i * 4 + 3)),
      wire(g.key, 'land', 'merge-queue', T(i * 4 + 4)),
    ]);
    const large = liveLayout({ width: LARGE, groups: nine, wires: busy });
    expect(problems(large)).toEqual([]);
    expect(large.left).toEqual([]);
    const g7 = large.groups.find((g) => g.key === 'g7')!;
    const up = large.routes.find((r) => r.key === 'g7 write hive')!;
    expect(up.port!.y).toBe(g7.y);
    // It climbs between the groups above it, not through them: the gap after g7's column.
    const climb = pieces(up).find((p) => p.x1 === p.x2 && p.y2 - p.y1 > g7.height)!;
    expect(climb.x1).toBeGreaterThan(g7.x + g7.width);
    expect(climb.x1).toBeLessThan(g7.x + g7.width + 44);
    // At 1440 the channel under the spine has six lanes for two rows: the oldest give way.
    const small = liveLayout({ width: SMALL, groups: nine, wires: busy });
    expect(problems(small)).toEqual([]);
    expect(small.left.every((l) => l.why === 'no-room')).toBe(true);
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
    ['hv13b-151724', [group(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }]],
    ['hv13b-151737', [group(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }]],
    [
      'hv12-130240',
      [
        group('fix/1-parse-1h-30m-throws-a', { issue: 1, request: true }),
        group('feature/2-support-days-d-in-parse', { issue: 2, request: true }),
        group('fix/8-dur-exits-0-when-an', { issue: 8 }),
      ],
    ],
    [
      'hv12-131145',
      [
        group('fix/1-parse-1h-30m-throws-a-2', { issue: 1 }),
        group('feature/2-support-days-d-in-parse-2', { issue: 2 }),
      ],
    ],
    ['hv4-082251', [group('feature/hive-pull-requests')]],
    ['hv4-084830', [group('feature/hive-pull-requests')]],
  ];

  it.each(moments)('%s: every wire drawn, no two routes sharing a lane', (name, groups) => {
    const { wires } = part(name);
    for (const width of [LARGE, SMALL]) {
      const layout = liveLayout({ width, groups, wires });
      expect(problems(layout)).toEqual([]);
      expect(layout.left).toEqual([]);
      const drawn = layout.routes.flatMap((r) => r.wires).sort();
      expect(drawn).toEqual(wires.map((w) => w.id).sort());
    }
  });

  it('keeps each route’s lane from one moment to the next', () => {
    const groups = moments[0]![1];
    const first = liveLayout({ width: SMALL, groups, wires: part('hv13b-151724').wires });
    const next = liveLayout(
      { width: SMALL, groups, wires: part('hv13b-151737').wires },
      first.kept satisfies LiveKept,
    );
    const later = placed(next).routes;
    for (const [key, points] of Object.entries(placed(first).routes)) {
      if (later[key]) expect(later[key], key).toEqual(points);
    }
  });
});
