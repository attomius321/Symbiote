// V112c, V119: the layout as React Flow's nodes and edges, with no layout of React Flow's own. The
// groups are parent nodes and their stations children; the spine's participants are nodes, and one
// node draws the line through them; each route is one `live-wire` edge that draws the layout's
// path, a line that several join once. The nodes depend on the layout and the words, the edges on
// the layout and the wires' phases: a wire fading touches only its edge.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LiveEnd, LiveHive, LiveShared, LiveWire, NormalEnd } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { LiveGroupIn } from '../src/live/live-groups.js';
import {
  HIVE_LIVE,
  liveLayout as hiveLayout,
  participantTones,
} from '../src/live/hive-live-spec.js';
import { liveEdges, liveNodes } from '../src/live/live-flow.js';
import { CHIP_APART } from '../src/live/live-chips.js';
import { liveLayout } from '../src/live/live-layout.js';
import type { LiveWireIn } from '../src/live/live-spec.js';
import type { LiveGroupWords, LiveParticipantWords } from '../src/live/live-words.js';
import { NORMAL_LIVE } from '../src/normal-live/normal-live-spec.js';

/** The canvases of 1440 × 900 and 2560 × 1360. */
const SMALL = { width: 1040, height: 848 };
const LARGE = { width: 2160, height: 1308 };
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
      group('feature/2-support-days-d-in-parse-2', { issue: 2, waits: true }),
    ],
  ],
  ['hv4-082251', '2026-11-02T08:22:51.000Z', [group('feature/hive-pull-requests')]],
  ['hv4-084830', '2026-11-02T08:48:30.000Z', [group('feature/hive-pull-requests')]],
];

const words = (key: string): LiveGroupWords => ({
  title: key,
  status: { word: 'Writing', tone: 'run' },
  stations: {
    write: { state: 'now' },
    check: { state: 'todo' },
    review: { state: 'todo' },
    land: { state: 'todo' },
  },
  acting: 'write',
});
const SAYS = Object.fromEntries(
  HIVE_LIVE.spine.map(({ name }) => [name, { name }]),
) as unknown as Record<LiveShared, LiveParticipantWords>;

function moment(name: string, at: string, groups: LiveGroupIn[], size: typeof LARGE) {
  const { wires } = part(name);
  const now = Date.parse(at);
  const layout = hiveLayout({ ...size, groups, wires });
  const says = Object.fromEntries(groups.map((g) => [g.key, words(g.key)]));
  return { wires, now, layout, says };
}

describe('the nodes', () => {
  it('draw the layout where it put everything: groups, their stations inside, the spine', () => {
    const [name, at, groups] = MOMENTS[0]!;
    const { layout, says } = moment(name, at, groups, LARGE);
    const nodes = liveNodes(layout, says, SAYS, {}, 'hive');
    const ids = nodes.map((n) => n.id);
    // The line through the discs first: everything stands over it.
    const line = nodes[0]!;
    expect(line.id).toBe('spine');
    expect(line.position.y + line.height / 2).toBe(layout.spine.y);
    for (const g of layout.groups) {
      const box = nodes.find((n) => n.id === `g:${g.key}`)!;
      expect(box).toMatchObject({
        type: 'live-group',
        position: { x: g.x, y: g.y },
        width: g.width,
        height: g.height,
        data: { tall: true },
      });
      for (const st of g.stations) {
        const node = nodes.find((n) => n.id === `s:${g.key}:${st.name}`)!;
        expect(node.parentId).toBe(`g:${g.key}`);
        // Parents before their children, as React Flow needs them.
        expect(ids.indexOf(node.id)).toBeGreaterThan(ids.indexOf(box.id));
        // Centred on the station's sign, relative to its group.
        expect(node.position.x + node.width / 2).toBe(st.x);
        expect(node.position.y + 9).toBe(st.y);
      }
    }
    for (const [p, box] of Object.entries(layout.spine.participants)) {
      const node = nodes.find((n) => n.id === `p:${p}`)!;
      expect(node.position.x + node.width / 2).toBe(box.x);
      expect(node.position.y + node.height / 2).toBe(box.y);
      expect(node.data).toMatchObject({ core: p === 'hive', room: box.words });
    }
  });

  it('leave a participant out while nothing reaches it (decision 1228)', () => {
    const layout = liveLayout(NORMAL_LIVE, { ...SMALL, groups: [], wires: [] });
    const said = Object.fromEntries(
      NORMAL_LIVE.spine.map(({ name }) => [name, { name }]),
    ) as unknown as Record<NormalEnd, LiveParticipantWords>;
    expect(liveNodes(layout, {}, said, {}, 'you').map((n) => n.id)).toEqual([
      'spine',
      'p:nucleus',
      'p:you',
      'p:merge-queue',
      'p:main',
    ]);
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
  it.each(MOMENTS)('%s: one edge a route, from its card to its participant', (name, at, groups) => {
    for (const size of [LARGE, SMALL]) {
      const { wires, now, layout } = moment(name, at, groups, size);
      const edges = liveEdges(layout, wires, now);
      expect(edges.map((e) => e.id).sort()).toEqual(layout.routes.map((r) => `r:${r.key}`).sort());
      for (const route of layout.routes) {
        const edge = edges.find((e) => e.id === `r:${route.key}`)!;
        expect(edge.type).toBe('live-wire');
        expect(edge.data.path).toBe(route.path);
        const from = route.kind === 'group' ? `g:${route.group}` : `p:${route.ends[0]}`;
        expect([edge.source, edge.target]).toEqual([from, `p:${route.ends[1]}`]);
        // A quiet group's line to the core: nothing on it, no tip.
        if (route.wires.length === 0) {
          expect(edge.data).toMatchObject({ tone: 'muted', phase: 'faded', wires: [] });
          expect(edge.data.arrow).toBeUndefined();
          expect(edge.data.chip).toBeUndefined();
        }
      }
    }
  });

  it.each(MOMENTS)(
    '%s: no two words of one row overlapping, all in the map',
    (name, at, groups) => {
      for (const size of [LARGE, SMALL]) {
        const { wires, now, layout } = moment(name, at, groups, size);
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
              `${name} ${size.width} ${c.key}`,
            ).toBeGreaterThanOrEqual(CHIP_APART - 0.01);
          });
          expect(sorted[0]!.x - sorted[0]!.width / 2).toBeGreaterThanOrEqual(0);
          expect(sorted.at(-1)!.x + sorted.at(-1)!.width / 2).toBeLessThanOrEqual(layout.map.width);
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
    const [edge] = liveEdges(layout, wires, now).filter((e) => e.source.startsWith('g:'));
    // Two wires travel it: the review's result to Hive, then Hive's word to the writer, the newest.
    expect(edge!.data).toMatchObject({ tone: 'run', arrow: 'start', phase: 'bright' });
    expect(edge!.data.chip?.words).toBe("Sent the review's defects");
    expect(edge!.data.wires.map((w) => w.reverse)).toEqual([false, true]);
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

  it('never fade what holds, and say nothing on it: its card says it (V119)', () => {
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
    const layout = hiveLayout({ ...LARGE, groups: [group('fix/1')], wires: [held] });
    const edge = liveEdges(layout, [held], Date.parse('2026-11-14T13:30:00.000Z')).find(
      (e) => e.target === 'p:merge-queue',
    );
    expect(edge?.data).toMatchObject({ phase: 'bright', holds: true });
    expect(edge?.data.chip).toBeUndefined();
  });
});

describe('what a line says (V119)', () => {
  it('is short where its hand-off has a shorter form', () => {
    const told: LiveWireIn<LiveEnd> = {
      id: 'fix/1@review',
      kind: 'review',
      group: { branch: 'fix/1' },
      from: 'review',
      to: 'hive',
      tone: 'ok',
      icon: 'review',
      words: 'Review passed: no defect proven',
      short: 'Review passed',
      at: '2026-11-14T13:00:00.000Z',
    };
    const layout = hiveLayout({ ...LARGE, groups: [group('fix/1')], wires: [told] });
    const said = (wire: LiveWireIn<LiveEnd>) =>
      liveEdges(layout, [wire], Date.parse('2026-11-14T13:00:05.000Z')).find((e) => e.data.chip)
        ?.data.chip?.words;
    expect(said(told)).toBe('Review passed');
    const whole = { ...told };
    delete whole.short;
    expect(said(whole)).toBe('Review passed: no defect proven');
  });
});

describe('what is said at a participant (V119)', () => {
  const at = (s: number) => `2026-11-14T13:00:0${s}.000Z`;
  const told = (key: string, s: number, over: Partial<LiveWireIn<LiveEnd>> = {}) => ({
    id: `${key}@${s}`,
    kind: 'check',
    group: { branch: key },
    from: 'check' as const,
    to: 'hive' as const,
    tone: 'ok' as const,
    icon: 'check' as const,
    words: `Check passed ${key}`,
    at: at(s),
    ...over,
  });
  const said = (groups: LiveGroupIn[], wires: LiveWireIn<LiveEnd>[]) => {
    const layout = hiveLayout({ ...LARGE, groups, wires });
    return liveEdges(layout, wires, Date.parse(at(9))).flatMap((e) =>
      e.data.chip ? [[e.data.chip.key, e.data.chip.words]] : [],
    );
  };

  it('is what was said there last, whoever said it: its lines are one line there', () => {
    const groups = [group('fix/1'), group('fix/2')];
    expect(said(groups, [told('fix/1', 1), told('fix/2', 4)])).toEqual([
      ['fix/2 hive', 'Check passed fix/2'],
    ]);
    // What holds says nothing on its line, and leaves the place to the other.
    expect(said(groups, [told('fix/1', 1), told('fix/2', 4, { holds: true })])).toEqual([
      ['fix/1 hive', 'Check passed fix/1'],
    ]);
  });

  it('is one of each side of the spine, and of each participant', () => {
    const groups = [group('fix/1'), group('fix/2', { waits: true })];
    const wires = [
      told('fix/1', 1),
      told('fix/2', 2),
      told('fix/1', 3, { from: 'write', to: 'limits' }),
    ];
    expect(said(groups, wires).map(([key]) => key)).toEqual([
      'fix/1 hive',
      'fix/1 limits',
      'fix/2 hive',
    ]);
  });
});

describe('a line that several join (V119)', () => {
  const T = (s: number) => new Date(Date.UTC(2026, 10, 16, 12, 0, s)).toISOString();
  const wire = (
    key: string,
    at: string,
    over: Partial<LiveWireIn<NormalEnd>> = {},
  ): LiveWireIn<NormalEnd> => ({
    id: `${key}@${at}`,
    kind: 'report',
    group: { branch: key },
    from: 'review',
    to: 'you',
    tone: 'you',
    icon: 'review',
    words: 'Ready for your review',
    at,
    ...over,
  });
  const waiting = (keys: string[]) =>
    keys.map((k) => ({ key: k, branch: k, waits: true as const }));
  const edgesOf = (wires: LiveWireIn<NormalEnd>[], now: string) => {
    const groups = waiting(['a', 'b', 'c']);
    const layout = liveLayout(NORMAL_LIVE, { ...SMALL, groups, wires });
    return Object.fromEntries(
      liveEdges(layout, wires, Date.parse(now)).map((e) => [e.id.slice(2, 3), e.data]),
    );
  };

  it('is drawn once, by the one that waits longest; the others draw their own part of it', () => {
    const held = [
      wire('a', T(3), { holds: true }),
      wire('b', T(1), { holds: true }),
      wire('c', T(2), { holds: true }),
    ];
    const { a, b, c } = edgesOf(held, T(40));
    expect(b!.trace).toBe(b!.path);
    for (const part of [a!, c!]) {
      expect(part.trace).not.toBe(part.path);
      expect(part.path.startsWith(part.trace)).toBe(true);
    }
    // One tip where they arrive.
    expect([a!, b!, c!].map((d) => d.tipped ?? false)).toEqual([true, false, true]);
  });

  it('is drawn by the brighter: a line that fades joins the one that does not', () => {
    const { a, b } = edgesOf(
      [wire('a', T(1)), wire('b', T(2), { holds: true }), wire('c', T(3), { tone: 'info' })],
      T(35),
    );
    // a's was 34 s ago: it is faded and the older, and still gives way.
    expect(a).toMatchObject({ phase: 'faded', tipped: true });
    expect(a!.trace).not.toBe(a!.path);
    expect(b!.trace).toBe(b!.path);
  });

  it('is drawn by one that arrives there: the line has its tip’s colour', () => {
    // b's leaves the participant, and is the older; c's comes in, done.
    const { b, c } = edgesOf(
      [wire('b', T(1), { from: 'you', to: 'work', tone: 'fail' }), wire('c', T(3), { tone: 'ok' })],
      T(5),
    );
    expect(c).toMatchObject({ arrow: 'end', tone: 'ok' });
    expect(c!.trace).toBe(c!.path);
    expect(b!.trace).not.toBe(b!.path);
  });

  it('is one with a line over the discs, where that comes down to its participant', () => {
    const hive = (id: string, from: LiveEnd, to: LiveEnd, at: string, key?: string) => ({
      id,
      kind: id,
      ...(key ? { group: { branch: key } } : {}),
      from,
      to,
      tone: 'fail' as const,
      icon: 'merge' as const,
      words: id,
      at,
    });
    const queued = hive('queued', 'land', 'merge-queue', T(1), 'a');
    const failed = hive('failed', 'merge-queue', 'hive', T(4));
    const drawn = (wires: LiveWireIn<LiveEnd>[]) => {
      const groups = [{ key: 'a', branch: 'a' }];
      const layout = hiveLayout({ ...SMALL, groups, wires });
      const { hive: core, 'merge-queue': queue } = layout.spine.participants;
      const of = Object.fromEntries(
        liveEdges(layout, wires, Date.parse(T(5))).map((e) => [e.id.slice(2), e.data]),
      );
      /** How far down a line is drawn at `x`. */
      const down = (key: string, x: number) =>
        Math.max(
          ...[...of[key]!.trace.matchAll(/([\d.]+) ([\d.]+)/g)]
            .filter((m) => Number(m[1]) === x + 0.5)
            .map((m) => Number(m[2])),
        );
      return { of, core, queue, down };
    };
    // Alone it is whole, down to both.
    const alone = drawn([failed]);
    expect(alone.of['hive merge-queue']!.trace).toBe(alone.of['hive merge-queue']!.path);
    // The queue is where a's line arrives: that one draws the end they share, and its tip.
    const { of, core, queue, down } = drawn([queued, failed]);
    expect(of['a merge-queue']!.trace).toBe(of['a merge-queue']!.path);
    expect(down('a merge-queue', queue.x)).toBe(queue.top);
    expect(queue.top - down('hive merge-queue', queue.x)).toBeGreaterThan(30);
    expect(down('hive merge-queue', core.x)).toBe(core.top);
    expect(of['hive merge-queue']!.tipped).toBeUndefined();
    // At Hive it arrives, and Hive's own word to a leaves: a's line gives way there.
    const told = hive('told', 'hive', 'write', T(5), 'a');
    const both = drawn([failed, told]);
    expect(both.down('hive merge-queue', core.x)).toBe(core.top);
    expect(core.top - both.down('a hive', core.x)).toBeGreaterThan(30);
  });

  it('keeps a tip where only the one that joins it arrives there', () => {
    const { a, b } = edgesOf(
      [
        wire('a', T(1), { from: 'you', to: 'work', words: 'You wrote' }),
        wire('b', T(2), { holds: true, tone: 'info' }),
        wire('c', T(3)),
      ],
      T(5),
    );
    expect(a).toMatchObject({ arrow: 'start' });
    expect(a!.tipped).toBeUndefined();
    expect(b!.arrow).toBe('end');
  });
});
