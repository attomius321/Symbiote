// Live's layout as React Flow's nodes and edges (V112c): React Flow draws them where V112b's layout
// put them, and lays nothing out itself. The groups are parent nodes and their stations children;
// the spine's participants are nodes, and one node draws the bus, its arrows and the region labels;
// each route is one `live-wire` edge that draws the layout's path, its chip packed in its row
// (`live-chips.ts`). The nodes follow the layout and the words; the edges the layout and the wires'
// phases, so a wire fading touches only its edge. Pure: plain data, typed as React Flow takes it.
import type { HiveIcon } from '@symbiote/core';
import { ageWords, livePhase } from './live-age.js';
import { packChips, type ChipIn, type ChipPlaced, type ChipRow } from './live-chips.js';
import type { LiveLayout, LiveParticipantBox, LiveRoute, Point } from './live-layout.js';
import type {
  LiveGroupWords,
  LiveParticipantWords,
  LiveSpec,
  LiveStationWords,
  LiveWireIn,
} from './live-spec.js';

/** A wire's colour: the feed's tones, `fail` drawn red and `idle` in the edge's grey. */
export type LiveWireTone = 'run' | 'ok' | 'error' | 'you' | 'info' | 'muted';
const TONE: Record<LiveWireIn['tone'], LiveWireTone> = {
  run: 'run',
  ok: 'ok',
  fail: 'error',
  you: 'you',
  info: 'info',
  idle: 'muted',
};

/** The bus and its arrows, relative to the spine's node. */
export interface LiveSpineData extends Record<string, unknown> {
  bus: { y: number; x1: number; x2: number };
  arrows: Point[];
}
/** The region labels, relative to their node: drawn over the wires, which may cross them. */
export interface LiveRegionsData extends Record<string, unknown> {
  regions: { name: string; x: number; y: number }[];
}
export interface LiveParticipantData<P extends string = string> extends Record<string, unknown> {
  name: P;
  words: LiveParticipantWords;
  tone?: LiveWireTone;
  /** Its disc's centre, relative to the node. */
  disc: { x: number; y: number; r: number };
}
export interface LiveGroupData extends Record<string, unknown> {
  key: string;
  branch?: string;
  issue?: number;
  forming: boolean;
  words?: LiveGroupWords;
  tab: { maxWidth: number };
  track: { x1: number; x2: number; y: number; to: string; done: boolean }[];
  arc?: { path: string; arrow: string; chip: Point };
  /** The top of the line that says who acts now. */
  live: number;
}
export interface LiveStationData<S extends string = string> extends Record<string, unknown> {
  name: S;
  words: LiveStationWords;
  acting: boolean;
}

interface NodeBase<T extends string, D> {
  id: string;
  type: T;
  position: Point;
  data: D;
  width: number;
  height: number;
  /**
   * The size React Flow would measure, known from the layout (V112e): a node object without it
   * loses its handles until measured again, and every edge at it is drawn as nothing for a frame
   * and mounted anew — its pulse started again, its chip blinking.
   */
  measured?: { width: number; height: number };
  parentId?: string;
  zIndex?: number;
}
export type LiveNode =
  | NodeBase<'live-spine', LiveSpineData>
  | NodeBase<'live-regions', LiveRegionsData>
  | NodeBase<'live-participant', LiveParticipantData>
  | NodeBase<'live-group', LiveGroupData>
  | NodeBase<'live-station', LiveStationData>;

/** A route's chip: where it goes, and what it says. */
export interface LiveChip extends ChipPlaced {
  words: string;
  icon: HiveIcon;
  tone: LiveWireTone;
  /** Its newest wire's `at`: the chip counts its age from it. */
  at: string;
  holds: boolean;
  faded: boolean;
}
export interface LiveWireData extends Record<string, unknown> {
  kind: LiveRoute['kind'];
  path: string;
  length: number;
  /** Where it leaves its group: a pad. */
  port?: Point;
  tone: LiveWireTone;
  phase: 'bright' | 'faded';
  holds: boolean;
  /** The end its newest wire arrives at: the arrow's. None on a tether. */
  arrow?: 'start' | 'end';
  start: LiveRoute['start'];
  end: LiveRoute['end'];
  /** Its wires drawn, each with its way along the path: a pulse runs from `from` to `to`. */
  wires: { id: string; reverse: boolean }[];
  chip?: LiveChip;
  /** A hover on its chip or its trace lights it (V112d, `decorateLive`). */
  lit?: true;
}
export interface LiveEdge {
  id: string;
  type: 'live-wire';
  source: string;
  target: string;
  data: LiveWireData;
}

/** A station's node: its hexagon (30 × 33), its name and its fact under it. */
export const STATION_HEIGHT = 76;
const HEX_HALF = 16.5;
/** Above a participant's box: the region labels' band; the spine's node starts there. */
const SPINE_PAD = 4;
/** The region labels' band, from the spine's node's top. */
const REGIONS_HEIGHT = 20;
/** How far a group's row of chips may reach past its edges, into the gap beside it. */
const CHIP_REACH = 8;

const nodeId = {
  group: (key: string) => `g:${key}`,
  station: (key: string, name: string) => `s:${key}:${name}`,
  participant: (name: string) => `p:${name}`,
};

/** The nodes: the spine's, its participants, then each group before its stations. */
export function liveNodes<P extends string, S extends string>(
  layout: LiveLayout<P, S>,
  groups: Readonly<Record<string, LiveGroupWords<S>>>,
  participants: Readonly<Record<P, LiveParticipantWords>>,
  tones: Readonly<Partial<Record<P, LiveWireTone>>>,
): LiveNode[] {
  const { spine } = layout;
  const top = spine.top - SPINE_PAD;
  const left = layout.bounds.x;
  const nodes: LiveNode[] = [
    {
      id: 'spine',
      type: 'live-spine',
      position: { x: left, y: top },
      width: layout.bounds.width,
      height: spine.height + SPINE_PAD,
      data: {
        bus: { y: spine.bus.y - top, x1: spine.bus.x1 - left, x2: spine.bus.x2 - left },
        arrows: spine.arrows.map((a) => ({ x: a.x - left, y: a.y - top })),
      },
    },
    {
      // Over the wires (an edge is at z-index 1, a lit one up to 3) and their chips (3, Live.css):
      // at 1440 the Landing region's label starts where a wire arrives at the merge queue from
      // the left.
      id: 'regions',
      type: 'live-regions',
      position: { x: left, y: top },
      width: layout.bounds.width,
      height: REGIONS_HEIGHT,
      zIndex: 3,
      data: {
        regions: spine.regions.map((r) => ({ name: r.name, x: r.x - left, y: r.y - top })),
      },
    },
  ];
  for (const [name, p] of Object.entries(spine.participants) as [
    P,
    LiveLayout['spine']['participants'][P],
  ][]) {
    // Drawn only while wired, and no wire reaches it: its place stays empty (decision 1228).
    if (p.hidden) continue;
    const tone = tones[name];
    nodes.push({
      id: nodeId.participant(name),
      type: 'live-participant',
      position: { x: p.x - p.width / 2, y: p.y },
      width: p.width,
      height: spine.top + spine.height - p.y,
      data: {
        name,
        words: participants[name],
        ...(tone ? { tone } : {}),
        disc: { x: p.width / 2, y: p.disc.y - p.y, r: p.disc.r },
      },
    });
  }
  for (const g of layout.groups) {
    const words = groups[g.key];
    const state = (name: string) => words?.stations[name as S]?.state;
    nodes.push({
      id: nodeId.group(g.key),
      type: 'live-group',
      position: { x: g.x, y: g.y },
      width: g.width,
      height: g.height,
      data: {
        key: g.key,
        ...(g.branch !== undefined ? { branch: g.branch } : {}),
        ...(g.issue !== undefined ? { issue: g.issue } : {}),
        forming: g.forming,
        ...(words ? { words } : {}),
        tab: { maxWidth: g.tab.maxWidth },
        // A link is done once the station before it is, and the one after has been reached.
        track: g.track.map((t, k) => {
          const before = state(g.stations[k]!.name);
          const after = state(t.to);
          return { ...t, done: before === 'done' && after !== undefined && after !== 'todo' };
        }),
        ...(g.arc ? { arc: g.arc } : {}),
        live: g.live,
      },
    });
    for (const st of g.stations) {
      const said = words?.stations[st.name] ?? { state: 'todo' };
      nodes.push({
        id: nodeId.station(g.key, st.name),
        type: 'live-station',
        parentId: nodeId.group(g.key),
        position: { x: st.x - st.width / 2, y: st.y - HEX_HALF },
        width: st.width,
        height: STATION_HEIGHT,
        data: { name: st.name, words: said, acting: words?.acting === st.name },
      });
    }
  }
  for (const n of nodes) n.measured = { width: n.width, height: n.height };
  return nodes;
}

/** Each participant's colour: its newest bright wire's tone, but a grey one. */
export function participantTones<P extends string, S extends string>(
  spec: LiveSpec<P, S>,
  wires: readonly LiveWireIn<P | S>[],
  now: number,
): Partial<Record<P, LiveWireTone>> {
  const stations = new Set<string>(spec.stations);
  const newest = new Map<string, LiveWireIn<P | S>>();
  for (const w of wires) {
    if (livePhase(w, now) !== 'bright') continue;
    for (const end of [w.from, w.to]) {
      const was = newest.get(end);
      if (!was || was.at <= w.at) newest.set(end, w);
    }
  }
  const out: Partial<Record<P, LiveWireTone>> = {};
  for (const [end, w] of newest) {
    const tone = TONE[w.tone];
    if (tone !== 'muted' && !stations.has(end)) out[end as P] = tone;
  }
  return out;
}

/** The edges: one a route, its newest wire's tone, phase, arrow and chip; its wires' pulses. */
export function liveEdges<P extends string, S extends string>(
  layout: LiveLayout<P, S>,
  wires: readonly LiveWireIn<P | S>[],
  now: number,
  size = 13,
): LiveEdge[] {
  const byId = new Map(wires.map((w) => [w.id, w]));
  const drawn = (route: LiveRoute) =>
    route.wires.flatMap((id) => {
      const w = byId.get(id);
      return w && livePhase(w, now) !== 'gone' ? [w] : [];
    });
  const rows = new Map<string, ChipRow>();
  const groups = new Map(layout.groups.map((g) => [g.key, g]));
  const xs: LiveParticipantBox[] = Object.values(layout.spine.participants);
  const spineFrom = Math.min(...xs.map((p) => p.x - p.width / 2));
  const spineTo = Math.max(...xs.map((p) => p.x + p.width / 2));
  const edges: LiveEdge[] = [];
  const chips = new Map<string, Omit<LiveChip, keyof ChipPlaced>>();
  for (const route of layout.routes) {
    const live = drawn(route);
    const newest = live.reduce<LiveWireIn<P | S> | undefined>(
      (best, w) => (!best || best.at < w.at || (best.at === w.at && best.id < w.id) ? w : best),
      undefined,
    );
    const holds = live.some((w) => w.holds);
    const phase = holds || !newest || livePhase(newest, now) === 'bright' ? 'bright' : 'faded';
    const tone: LiveWireTone = newest ? TONE[newest.tone] : 'muted';
    const source =
      route.kind === 'station'
        ? nodeId.station(route.group!, route.station!)
        : route.kind === 'tether'
          ? nodeId.group(route.group!)
          : nodeId.participant(route.ends[0]);
    const data: LiveWireData = {
      kind: route.kind,
      path: route.path,
      length: route.length,
      ...(route.port && route.kind === 'station' ? { port: route.port } : {}),
      tone,
      phase,
      holds,
      ...(newest && route.kind !== 'tether'
        ? { arrow: newest.to === route.ends[1] ? ('end' as const) : ('start' as const) }
        : {}),
      start: route.start,
      end: route.end,
      wires: live.map((w) => ({ id: w.id, reverse: w.to === route.ends[0] })),
    };
    edges.push({
      id: `r:${route.key}`,
      type: 'live-wire',
      source,
      target: nodeId.participant(route.ends[1]),
      data,
    });
    if (!newest || !route.chip) continue;
    const g = route.group !== undefined ? groups.get(route.group) : undefined;
    const rowKey = g ? `g ${g.key}` : `s ${route.chip.y}`;
    const row = rows.get(rowKey) ?? {
      key: rowKey,
      y: route.chip.y,
      from: g ? g.x - CHIP_REACH : spineFrom,
      to: g ? g.x + g.width + CHIP_REACH : spineTo,
      chips: [],
    };
    const chip: ChipIn = {
      key: route.key,
      anchor: route.chip.x,
      words: newest.words,
      age: ageWords(newest.at, now),
      newest: newest.at,
      holds,
      faded: phase === 'faded',
    };
    row.chips.push(chip);
    rows.set(rowKey, row);
    chips.set(route.key, {
      words: newest.words,
      icon: newest.icon,
      tone,
      at: newest.at,
      holds,
      faded: phase === 'faded',
    });
  }
  const placed = new Map<string, ChipPlaced>();
  for (const row of rows.values()) for (const p of packChips(row, size)) placed.set(p.key, p);
  for (const edge of edges) {
    const key = edge.id.slice(2);
    const at = placed.get(key);
    const said = chips.get(key);
    if (at && said) edge.data.chip = { ...at, ...said };
  }
  return edges;
}
