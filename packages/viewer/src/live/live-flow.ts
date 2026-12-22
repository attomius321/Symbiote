// Live's layout as React Flow's nodes and edges (V112c): React Flow draws them where V112b's layout
// put them, and lays nothing out itself. The groups are parent nodes and their stations children;
// the spine's participants are nodes, and one node draws the line through them; each route is one
// `live-wire` edge that draws the layout's path, and what was just said on it, packed in its row
// (`live-chips.ts`). The nodes follow the layout and the words; the edges the layout and the wires'
// phases, so a wire fading touches only its edge. Pure: plain data, typed as React Flow takes it.
import type { HiveIcon } from '@symbiote/core';
import { ageWords, livePhase } from './live-age.js';
import { CHIP_FOLDED, packChips, type ChipPlaced, type ChipRow } from './live-chips.js';
import { ownPath, rounded, type LiveLayout, type LiveRoute, type Point } from './live-layout.js';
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

/** The line through the discs is as wide as its node: it needs no more. */
export type LiveSpineData = Record<string, never>;
export interface LiveParticipantData<P extends string = string> extends Record<string, unknown> {
  name: P;
  words: LiveParticipantWords;
  tone?: LiveWireTone;
  /** The core: the larger disc. */
  core: boolean;
  /** The most its words may take, and whether they stand at its right. */
  room: number;
  beside: boolean;
}
export interface LiveGroupData extends Record<string, unknown> {
  key: string;
  branch?: string;
  issue?: number;
  forming: boolean;
  words?: LiveGroupWords;
  /** The lines between its stations' signs, and how far down those stand. */
  track: { x1: number; x2: number }[];
  signs: number;
  /** It has room for its last steps. */
  tall: boolean;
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
   * and mounted anew — its pulse started again, what is said on it blinking.
   */
  measured?: { width: number; height: number };
  parentId?: string;
  zIndex?: number;
}
export type LiveNode =
  | NodeBase<'live-spine', LiveSpineData>
  | NodeBase<'live-participant', LiveParticipantData>
  | NodeBase<'live-group', LiveGroupData>
  | NodeBase<'live-station', LiveStationData>;

/** What was just said on a route: where it stands, and its words. */
export interface LiveChip extends ChipPlaced {
  words: string;
  icon: HiveIcon;
  tone: LiveWireTone;
  /** Its wire's `at`: its age counts from it. */
  at: string;
  faded: boolean;
}
export interface LiveWireData extends Record<string, unknown> {
  kind: LiveRoute['kind'];
  path: string;
  length: number;
  /** What it draws of its path unless it is lit: up to where it joins a line another draws. */
  trace: string;
  tone: LiveWireTone;
  phase: 'bright' | 'faded';
  holds: boolean;
  /** The end its newest wire arrives at: the arrow's. None on a quiet group's line to the core. */
  arrow?: 'start' | 'end';
  /** Another that arrives there draws the tip. */
  tipped?: true;
  start: LiveRoute['start'];
  end: LiveRoute['end'];
  /** Its wires drawn, each with its way along the path: a pulse runs from `from` to `to`. */
  wires: { id: string; reverse: boolean }[];
  chip?: LiveChip;
  /** A hover on it lights it (V112d, `decorateLive`). */
  lit?: true;
  /** How often it has moved with its card while the canvas stood still (`LiveCanvas.tsx`). */
  moved?: number;
}
export interface LiveEdge {
  id: string;
  type: 'live-wire';
  source: string;
  target: string;
  zIndex: number;
  data: LiveWireData;
}

/** A sign's half, the gap from it to the line beside it; a station's sign and its name's gap. */
const SIGN = 9;
const SIGN_GAP = 4;
/** What stands over what: the wires over the spine's line, the brighter over the quieter (V119). */
const LAYER = { quiet: 1, wire: 2, you: 3, lit: 4, node: 5 };

const nodeId = {
  group: (key: string) => `g:${key}`,
  station: (key: string, name: string) => `s:${key}:${name}`,
  participant: (name: string) => `p:${name}`,
};

/** The nodes: the spine's line, its participants, then each group before its stations. */
export function liveNodes<P extends string, S extends string>(
  layout: LiveLayout<P, S>,
  groups: Readonly<Record<string, LiveGroupWords<S>>>,
  participants: Readonly<Record<P, LiveParticipantWords>>,
  tones: Readonly<Partial<Record<P, LiveWireTone>>>,
  core?: P,
): LiveNode[] {
  const { spine } = layout;
  const nodes: LiveNode[] = [
    {
      id: 'spine',
      type: 'live-spine',
      position: { x: spine.x1, y: spine.y - 1.5 },
      width: spine.x2 - spine.x1,
      height: 3,
      zIndex: 0,
      data: {},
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
      position: { x: p.x - p.r, y: p.y - p.r },
      width: 2 * p.r,
      height: 2 * p.r,
      zIndex: LAYER.node,
      data: {
        name,
        words: participants[name],
        ...(tone ? { tone } : {}),
        core: name === core,
        room: p.words,
        beside: p.beside,
      },
    });
  }
  for (const g of layout.groups) {
    const words = groups[g.key];
    nodes.push({
      id: nodeId.group(g.key),
      type: 'live-group',
      position: { x: g.x, y: g.y },
      width: g.width,
      height: g.height,
      zIndex: LAYER.node,
      data: {
        key: g.key,
        ...(g.branch !== undefined ? { branch: g.branch } : {}),
        ...(g.issue !== undefined ? { issue: g.issue } : {}),
        forming: g.forming,
        ...(words ? { words } : {}),
        track: g.stations.slice(1).map((s, k) => ({
          x1: g.stations[k]!.x + SIGN + SIGN_GAP,
          x2: s.x - SIGN - SIGN_GAP,
        })),
        signs: g.stations[0]?.y ?? 0,
        tall: layout.tall,
      },
    });
    for (const st of g.stations) {
      nodes.push({
        id: nodeId.station(g.key, st.name),
        type: 'live-station',
        parentId: nodeId.group(g.key),
        position: { x: st.x - st.width / 2, y: st.y - SIGN },
        width: st.width,
        height: st.height,
        data: {
          name: st.name,
          words: words?.stations[st.name] ?? { state: 'todo' },
          acting: words?.acting === st.name,
        },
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

const newestOf = <W extends { at: string; id: string }>(wires: readonly W[]) =>
  wires.reduce<W | undefined>(
    (best, w) => (!best || best.at < w.at || (best.at === w.at && best.id < w.id) ? w : best),
    undefined,
  );

/**
 * The edges: one a route, its newest wire's tone, phase and arrow, its wires' pulses, and what was
 * just said on it, the last at its place. What holds is on its card or its participant already
 * (V119): no words on its line, but over it (the hover card).
 */
export function liveEdges<P extends string, S extends string>(
  layout: LiveLayout<P, S>,
  wires: readonly LiveWireIn<P | S>[],
  now: number,
  size = 13,
): LiveEdge[] {
  const byId = new Map(wires.map((w) => [w.id, w]));
  const edges: LiveEdge[] = [];
  // What was said last at each place: the lines into a participant are one line there (V119).
  const said = new Map<string, { route: LiveRoute<P, S>; wire: LiveWireIn<P | S> }>();
  for (const route of layout.routes) {
    const live = route.wires.flatMap((id) => {
      const w = byId.get(id);
      return w && livePhase(w, now) !== 'gone' ? [w] : [];
    });
    const newest = newestOf(live);
    const holds = live.some((w) => w.holds);
    const phase =
      newest && (holds || livePhase(newest, now) === 'bright')
        ? ('bright' as const)
        : ('faded' as const);
    const tone: LiveWireTone = newest ? TONE[newest.tone] : 'muted';
    const end = (e: LiveRoute<P, S>['ends'][number]) =>
      e === 'group' ? nodeId.group(route.group!) : nodeId.participant(e);
    edges.push({
      id: `r:${route.key}`,
      type: 'live-wire',
      source: end(route.ends[0]),
      target: end(route.ends[1]),
      zIndex: phase === 'faded' ? LAYER.quiet : tone === 'you' ? LAYER.you : LAYER.wire,
      data: {
        kind: route.kind,
        path: route.path,
        length: route.length,
        trace: route.path,
        tone,
        phase,
        holds,
        // It arrives at the participant the route ends at, or at the other end.
        ...(newest ? { arrow: newest.to === route.ends[1] ? 'end' : 'start' } : {}),
        start: route.start,
        end: route.end,
        wires: live.map((w) => ({ id: w.id, reverse: w.to !== route.ends[1] })),
      },
    });
    const passing = newestOf(live.filter((w) => !w.holds));
    const { label } = route;
    if (!passing || label.to - label.from < CHIP_FOLDED) continue;
    const place = `${label.row} ${label.x}`;
    const before = said.get(place);
    if (!before || newestOf([before.wire, passing]) === passing)
      said.set(place, { route, wire: passing });
  }
  joinLines(layout.routes, edges);
  const rows = new Map<string, ChipRow>();
  const chips = new Map<string, Omit<LiveChip, keyof ChipPlaced>>();
  for (const { route, wire } of said.values()) {
    const { key, label } = route;
    const { icon, at } = wire;
    const faded = livePhase(wire, now) === 'faded';
    const words = wire.short ?? wire.words;
    const row = rows.get(label.row) ?? { key: label.row, ...label, chips: [] };
    row.chips.push({ key, anchor: label.x, words, age: ageWords(at, now), at, faded });
    rows.set(label.row, row);
    chips.set(key, { words, icon, tone: TONE[wire.tone], at, faded });
  }
  const placed = new Map(
    [...rows.values()].flatMap((row) => packChips(row, size)).map((c) => [c.key, c]),
  );
  for (const edge of edges) {
    const at = placed.get(edge.id.slice(2));
    if (at) edge.data.chip = { ...at, ...chips.get(at.key)! };
  }
  return edges;
}

/** A line as it comes to a participant: a group's route whole, half of one over the discs. */
interface Coming {
  route: LiveRoute;
  edge: LiveEdge;
  line: Pick<LiveRoute, 'points' | 'joined' | 'path'>;
  /** Its newest wire arrives there: it has a tip. */
  arrives: boolean;
}

/**
 * Has each line that several join on their way to a participant drawn once, and its tip: by the one
 * that stands over the others, among those one that arrives there — the line and its tip are one
 * colour —, the one said first: a new one joins what is drawn, and coming in it takes nothing else
 * with it. The others draw their own part, up to that line.
 */
function joinLines(routes: readonly LiveRoute[], edges: readonly LiveEdge[]): void {
  const byEnd = new Map<string, Coming[]>();
  const comes = (coming: Coming) => {
    const { x, y } = coming.line.points.at(-1)!;
    byEnd.set(`${x} ${y}`, [...(byEnd.get(`${x} ${y}`) ?? []), coming]);
  };
  routes.forEach((route, i) => {
    const edge = edges[i]!;
    const arrives = (end: 'start' | 'end') => edge.data.arrow === end;
    if (route.kind === 'group') return comes({ route, edge, line: route, arrives: arrives('end') });
    // Over the discs it comes to two; along the spine's line, between two discs, it is alone.
    const [first, up, down, last] = route.points;
    if (!first || !up || !down || !last) return;
    const middle = { x: (up.x + down.x) / 2, y: up.y };
    for (const [end, points] of [
      ['start', [middle, up, first]],
      ['end', [middle, down, last]],
    ] as const) {
      const line = { points: [...points], path: rounded(points).path };
      comes({ route, edge, line, arrives: arrives(end) });
    }
  });
  /** What each draws of its line, where that is not all of it: one part an end. */
  const own = new Map<LiveEdge, { drawn: string[]; all: boolean }>();
  for (const joined of byEnd.values()) {
    const drawn: Coming['line'][] = [];
    let tip = false;
    joined.sort(
      (p, q) =>
        q.edge.zIndex - p.edge.zIndex ||
        Number(q.arrives) - Number(p.arrives) ||
        (p.route.newest ?? '').localeCompare(q.route.newest ?? '') ||
        p.route.key.localeCompare(q.route.key),
    );
    for (const { edge, line, arrives } of joined) {
      const path = ownPath(line, drawn);
      const part = own.get(edge) ?? { drawn: [], all: true };
      own.set(edge, { drawn: [...part.drawn, path], all: part.all && path === line.path });
      drawn.push(line);
      if (!arrives) continue;
      if (tip) edge.data.tipped = true;
      tip = true;
    }
  }
  for (const [edge, { drawn, all }] of own) if (!all) edge.data.trace = drawn.join('');
}
