// V112c: V112b's layout as React Flow's nodes and edges, with no layout of React Flow's own. The
// groups are parent nodes and their stations children; the spine's participants are nodes, and
// one node holds the bus and the region labels; each route is one `live-wire` edge that draws the
// layout's path. The nodes depend on the layout and the words, the edges on the layout and the
// wires' phases: a wire fading touches only its edge.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LiveHive, LiveShared, LiveWire } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { LiveGroupIn } from '../src/live/live-groups.js';
import { LIVE_REGIONS, liveLayout, participantTones } from '../src/live/hive-live-spec.js';
import { liveEdges, liveNodes } from '../src/live/live-flow.js';
import { CHIP_APART } from '../src/live/live-chips.js';
import type { LiveGroupWords, LiveParticipantWords } from '../src/live/live-words.js';

const LARGE = 1828;
const SMALL = 1156;
const part = (name: string): LiveHive =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`./fixtures/live/${name}.json`, import.meta.url)), 'utf8'),
  ) as LiveHive;
const group = (branch: string, over: Partial<LiveGroupIn> = {}): LiveGroupIn => ({
  key: branch,
  branch,
  tether: true,
  ...over,
});
const I13 = 'fix/13-clock-of-a-negative-span';
const MOMENTS: [string, string, LiveGroupIn[]][] = [
  [
    'hv13b-151724',
    '2026-11-15T15:17:24.000Z',
    [group(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }],
  ],
  [
    'hv13b-151737',
    '2026-11-15T15:17:37.000Z',
    [group(I13, { issue: 13 }), { key: '#14', issue: 14, forming: true }],
  ],
  [
    'hv12-130240',
    '2026-11-14T13:02:40.000Z',
    [
      group('fix/1-parse-1h-30m-throws-a', { issue: 1, request: true }),
      group('feature/2-support-days-d-in-parse', { issue: 2, request: true }),
      group('fix/8-dur-exits-0-when-an', { issue: 8 }),
    ],
  ],
  [
    'hv12-131145',
    '2026-11-14T13:11:45.000Z',
    [
      group('fix/1-parse-1h-30m-throws-a-2', { issue: 1 }),
      group('feature/2-support-days-d-in-parse-2', { issue: 2 }),
    ],
  ],
  ['hv4-082251', '2026-11-02T08:22:51.000Z', [group('feature/hive-pull-requests')]],
  ['hv4-084830', '2026-11-02T08:48:30.000Z', [group('feature/hive-pull-requests')]],
];

const words = (key: string): LiveGroupWords => ({
  title: key,
  status: { word: 'Writing', tone: 'run' },
  sub: 'started 15:16',
  stations: {
    write: { state: 'now' },
    check: { state: 'todo' },
    review: { state: 'todo' },
    land: { state: 'todo' },
  },
  acting: 'write',
});
const SAYS = Object.fromEntries(
  LIVE_REGIONS.flatMap((r) => r.participants).map((name) => [name, { name, lines: [] }]),
) as unknown as Record<LiveShared, LiveParticipantWords>;

function moment(name: string, at: string, groups: LiveGroupIn[], width: number) {
  const { wires } = part(name);
  const now = Date.parse(at);
  const layout = liveLayout({ width, groups, wires });
  const says = Object.fromEntries(groups.map((g) => [g.key, words(g.key)]));
  return { wires, now, layout, says };
}

describe('the nodes', () => {
  it('draw the layout where it put everything: groups, their stations inside, the spine', () => {
    const [name, at, groups] = MOMENTS[0]!;
    const { layout, says } = moment(name, at, groups, LARGE);
    const nodes = liveNodes(layout, says, SAYS, {});
    const ids = nodes.map((n) => n.id);
    expect(ids.slice(0, 2)).toEqual(['spine', 'regions']);
    for (const g of layout.groups) {
      const box = nodes.find((n) => n.id === `g:${g.key}`)!;
      expect(box).toMatchObject({
        type: 'live-group',
        position: { x: g.x, y: g.y },
        width: g.width,
        height: g.height,
      });
      for (const st of g.stations) {
        const node = nodes.find((n) => n.id === `s:${g.key}:${st.name}`)!;
        expect(node.parentId).toBe(`g:${g.key}`);
        // Parents before their children, as React Flow needs them.
        expect(ids.indexOf(node.id)).toBeGreaterThan(ids.indexOf(box.id));
        // Centred on the station's hexagon, relative to its group.
        expect(node.position.x + node.width / 2).toBeCloseTo(st.x, 5);
      }
    }
    for (const [p, box] of Object.entries(layout.spine.participants)) {
      const node = nodes.find((n) => n.id === `p:${p}`)!;
      expect(node.position.x + node.width / 2).toBeCloseTo(box.x, 5);
      expect(node.position.y).toBe(box.y);
    }
  });

  it('carry their measured size, so React Flow keeps their handles when a part changes (V112e)', () => {
    // Without it, a new node object drops its handles until measured again: every edge at it is
    // drawn as nothing for a frame and mounted anew, its pulse started again (the real run of V112e:
    // up to six times a pulse) and its chip blinking.
    const [name, at, groups] = MOMENTS[0]!;
    const { layout, says } = moment(name, at, groups, LARGE);
    for (const node of liveNodes(layout, says, SAYS, {})) {
      expect(node.measured, node.id).toEqual({ width: node.width, height: node.height });
    }
  });

  it('give the same nodes for the same layout and words', () => {
    const [name, at, groups] = MOMENTS[3]!;
    const a = moment(name, at, groups, SMALL);
    const b = moment(name, at, groups, SMALL);
    expect(liveNodes(a.layout, a.says, SAYS, {})).toEqual(liveNodes(b.layout, b.says, SAYS, {}));
  });

  it('tint a participant by the newest bright wire it has', () => {
    const [name, at] = MOMENTS[3]!;
    const { wires } = part(name);
    const tones = participantTones(wires, Date.parse(at));
    // 13:11:43, two seconds before: the queue told Hive the landing conflicted.
    expect(tones['merge-queue']).toBe('error');
    expect(tones.alpha).toBeUndefined();
  });
});

describe('the edges', () => {
  it.each(MOMENTS)(
    '%s: one edge a route, from its station to its participant',
    (name, at, groups) => {
      for (const width of [LARGE, SMALL]) {
        const { wires, now, layout } = moment(name, at, groups, width);
        const edges = liveEdges(layout, wires, now);
        expect(edges.map((e) => e.id).sort()).toEqual(
          layout.routes.map((r) => `r:${r.key}`).sort(),
        );
        for (const route of layout.routes) {
          const edge = edges.find((e) => e.id === `r:${route.key}`)!;
          expect(edge.type).toBe('live-wire');
          expect(edge.data.path).toBe(route.path);
          if (route.kind === 'station') {
            expect(edge.source).toBe(`s:${route.group}:${route.station}`);
            expect(edge.target).toBe(`p:${route.ends[1]}`);
            expect(edge.data.chip).toBeDefined();
          }
          if (route.kind === 'tether') {
            expect(edge.source).toBe(`g:${route.group}`);
            expect(edge.data.chip).toBeUndefined();
          }
        }
      }
    },
  );

  it.each(MOMENTS)(
    '%s: no two chips of one row overlapping, each in its row',
    (name, at, groups) => {
      for (const width of [LARGE, SMALL]) {
        const { wires, now, layout } = moment(name, at, groups, width);
        const chips = liveEdges(layout, wires, now).flatMap((e) =>
          e.data.chip ? [e.data.chip] : [],
        );
        const rows = new Map<number, typeof chips>();
        for (const c of chips) rows.set(c.y, [...(rows.get(c.y) ?? []), c]);
        for (const row of rows.values()) {
          const sorted = [...row].sort((p, q) => p.x - q.x);
          sorted.slice(1).forEach((c, i) => {
            const before = sorted[i]!;
            expect(
              c.x - c.width / 2 - (before.x + before.width / 2),
              `${name} ${width} ${c.key}`,
            ).toBeGreaterThanOrEqual(CHIP_APART - 0.01);
          });
        }
        for (const g of layout.groups) {
          for (const c of chips.filter((c) => c.key.startsWith(`${g.key} `))) {
            expect(c.x - c.width / 2).toBeGreaterThanOrEqual(g.x - 8 - 0.01);
            expect(c.x + c.width / 2).toBeLessThanOrEqual(g.x + g.width + 8 + 0.01);
          }
        }
      }
    },
  );

  it('show a route’s newest wire: its tone, its age, its arrow at its receiver', () => {
    const at = '2026-11-02T08:22:51.000Z';
    const { wires, now, layout } = moment(
      'hv4-082251',
      at,
      [group('feature/hive-pull-requests')],
      LARGE,
    );
    const edges = liveEdges(layout, wires, now);
    // review → hive: "2 defects proven by failing tests", red, arriving at Hive.
    const review = edges.find((e) => e.id === 'r:feature/hive-pull-requests review hive')!;
    expect(review.data).toMatchObject({ tone: 'error', phase: 'bright', arrow: 'end' });
    // hive → write: "Sent the review's defects", amber, arriving at the writer's port.
    const write = edges.find((e) => e.id === 'r:feature/hive-pull-requests write hive')!;
    expect(write.data).toMatchObject({ tone: 'run', arrow: 'start' });
    expect(write.data.wires).toEqual([{ id: expect.any(String) as string, reverse: true }]);
    expect(write.data.chip?.words).toBe("Sent the review's defects");
  });

  it('fade a route 30 s after its newest wire; a phase change touches no node', () => {
    const at = '2026-11-02T08:22:51.000Z';
    const { wires, now, layout } = moment(
      'hv4-082251',
      at,
      [group('feature/hive-pull-requests')],
      LARGE,
    );
    const later = liveEdges(layout, wires, now + 30_000);
    expect(later.every((e) => e.data.phase === 'faded')).toBe(true);
    expect(liveEdges(layout, wires, now).every((e) => e.data.phase === 'bright')).toBe(true);
  });

  it('never fade what holds', () => {
    const held: LiveWire = {
      id: 'queued@fix/1',
      kind: 'queued',
      group: { branch: 'fix/1' },
      from: 'land',
      to: 'merge-queue',
      tone: 'run',
      icon: 'queued',
      words: 'Queued 2nd',
      at: '2026-11-14T13:00:00.000Z',
      holds: true,
    };
    const layout = liveLayout({ width: LARGE, groups: [group('fix/1')], wires: [held] });
    const [edge] = liveEdges(layout, [held], Date.parse('2026-11-14T13:30:00.000Z'));
    expect(edge?.data).toMatchObject({ phase: 'bright', holds: true });
  });
});
