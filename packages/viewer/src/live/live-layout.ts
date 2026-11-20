// Live's layout (V112b, decisions 1159–1163): everything the Live canvas draws, placed as plain
// data — the spine of shared participants, each working group's slot, stations, track and arc,
// and one route for each pair of ends that talk (a group's station and a participant, or two
// participants), each in a lane of its own with its corners cut at 45° (the design's circuit
// traces, `spikes/hive-constellation/src/cons.js`). Pure: no DOM, no React. V112c hands the
// positions to React Flow as they are.
//
// Nothing already drawn moves when a group or a wire comes or goes: each group keeps its slot and
// each route its port, lanes and arrival while it lives. That needs what the last layout gave, so
// the last layout's `kept` is an input: the same input and `kept` give the same picture. Selection
// and hover are never an input (the viewer's rule: they are classes).
//
// The spine's participants and a group's stations are the mode's (V117a, decision 1226): its
// `LiveSpec` says them, which disc is the core's, whether a quiet group is tethered and whether a
// round's arc is drawn. A region spreads its one to three participants evenly (1229); a participant
// drawn only while wired keeps its place while it is not (1228).
import type { LiveGroupIn, LiveSpec, LiveWireIn } from './live-spec.js';

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LiveLayoutInput<E extends string = string> {
  /** The canvas's width: it decides the scale and the groups' width. Its height places nothing. */
  width: number;
  /** The groups to draw (Hive's `liveGroups`): with nothing kept, they take slots in this order. */
  groups: readonly LiveGroupIn[];
  /** The wires to draw (Hive's: the `hive` part's), as the page ages them (V112c). */
  wires: readonly LiveWireIn<E>[];
}

/** What a layout gives the next one, so that nothing it drew moves (decision 1160). */
export interface LiveKept {
  /** Each group's slot, by its key. */
  slots: Record<string, number>;
  /** Each route's places, by its key. */
  routes: Record<string, LiveKeptRoute>;
}

export interface LiveKeptRoute {
  /**
   * Its port's place at its station (below zero: on the side away from its participant, -1 the
   * first); its arrival's at its participant (a lift: at each end).
   */
  port?: number;
  arrive?: number;
  arriveB?: number;
  /** Its lane in each channel it runs along, in path order; the gap between groups it climbs, and its lane there. */
  lanes?: number[];
  gap?: number;
  gutter?: number;
  /** Left out for room while its newest wire was this one's `at` (decision 1163). */
  dropped?: string;
}

/** A participant on the spine. */
export interface LiveParticipantBox {
  /** Its centre's x, and the top of its box (disc, name, lines). */
  x: number;
  y: number;
  width: number;
  disc: { x: number; y: number; r: number };
  /** Where a route from above ends (over its disc), and one from below (under its words). */
  top: number;
  bottom: number;
  /** Drawn only while a wire reaches it, and none does: its place, kept (decision 1228). */
  hidden?: true;
}

export interface LiveSpine<P extends string = string> {
  /** The band's top (the region labels) and height. */
  top: number;
  height: number;
  /** The line through the discs, and the arrows between the regions on it. */
  bus: { y: number; x1: number; x2: number };
  arrows: Point[];
  regions: { name: string; x: number; y: number }[];
  participants: Record<P, LiveParticipantBox>;
}

/** A station, relative to its group: its hexagon's centre and the width its words may take. */
export interface LiveStationBox<S extends string = string> {
  name: S;
  x: number;
  y: number;
  width: number;
}

export interface LiveGroupBox<S extends string = string> {
  key: string;
  branch?: string;
  issue?: number;
  forming: boolean;
  slot: number;
  /** 0 above the spine, 1 below it, 2 and on further below. */
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Relative to the group: the branch tab on its top edge. */
  tab: { x: number; y: number; height: number; maxWidth: number };
  stations: LiveStationBox<S>[];
  /** The stage track between two stations, `to` the later one. */
  track: { x1: number; x2: number; y: number; to: S }[];
  /**
   * The round's arc back to an earlier station (Hive's: Review to Write), its arrowhead and its
   * chip's centre; none when the spec draws none.
   */
  arc?: { path: string; arrow: string; chip: Point };
  /** The top of the line that says who acts now. */
  live: number;
}

/** An end of a route: a station or a participant; a tether's group end is `group`. */
export type LiveRouteEnd<E extends string = string> = E | 'group';

/** A route: the trace every wire between its two ends travels (decision 1161). */
export interface LiveRoute<P extends string = string, S extends string = string> {
  /** `<group> <station> <participant>`, `<participant> <participant>`, or `<group> tether`. */
  key: string;
  kind: 'station' | 'spine' | 'tether';
  group?: string;
  station?: S;
  /** Its first point's end and its last's. */
  ends: [LiveRouteEnd<P | S>, LiveRouteEnd<P | S>];
  /** Its wires' ids, oldest first; the newest's `at`; whether one holds. */
  wires: string[];
  newest?: string;
  holds: boolean;
  /** Its corners before they are cut, and its path with them cut at 45°. */
  points: Point[];
  path: string;
  length: number;
  /** Where it leaves its group, and where its chip goes: on it, just outside the group. */
  port?: Point;
  chip?: Point;
  /** Each end and the way a wire arrives there (degrees, 0 to the right, 90 down). */
  start: { x: number; y: number; angle: number };
  end: { x: number; y: number; angle: number };
}

/** A wire not drawn, and why: its group is not drawn, its ends are not known, or no room. */
export interface LiveLeftOut {
  id: string;
  why: 'no-group' | 'no-end' | 'no-room';
}

export interface LiveLayout<P extends string = string, S extends string = string> {
  scale: 'large' | 'small';
  width: number;
  /** Everything placed, with the first two rows always in it. */
  bounds: Box;
  spine: LiveSpine<P>;
  /** In slot order. */
  groups: LiveGroupBox<S>[];
  /** By key. */
  routes: LiveRoute<P, S>[];
  left: LiveLeftOut[];
  kept: LiveKept;
}

/** A scale's numbers, from `cons.js` at 2560 and 1440 px, but the channel (decision 1162). */
interface Scale {
  name: 'large' | 'small';
  groupMax: number;
  groupMin: number;
  groupHeight: number;
  gap: number;
  margin: number;
  pad: number;
  inset: number;
  arcY: number;
  trackY: number;
  liveTop: number;
  /** From a row's edge to the spine (and between rows below it). */
  channel: number;
  /** Between two lanes; between two routes arriving at a participant. */
  pitch: number;
  arrivePitch: number;
}

const LARGE: Scale = {
  name: 'large',
  groupMax: 540,
  groupMin: 420,
  groupHeight: 240,
  gap: 44,
  margin: 40,
  pad: 16,
  inset: 44,
  arcY: 86,
  trackY: 130,
  liveTop: 198,
  channel: 170,
  pitch: 12,
  arrivePitch: 8,
};
const SMALL: Scale = {
  name: 'small',
  groupMax: 380,
  groupMin: 300,
  groupHeight: 218,
  gap: 22,
  margin: 20,
  pad: 14,
  inset: 40,
  arcY: 74,
  trackY: 112,
  liveTop: 176,
  channel: 98,
  pitch: 6,
  arrivePitch: 6,
};
/** A canvas wider than this is drawn at the large scale (`cons.js`'s `big`). */
export const LARGE_ABOVE = 1500;

/** Above the first row: its tabs stand 12 px over its edge. */
const TOP = 24;
const SPINE_HEIGHT = 128;
/** From the spine's top: a participant's box, its disc's centre (the bus). */
const NODE_TOP = 30;
const BUS = 48;
const DISC = 18;
/** The core's disc (Hive's crimson hexagon, 52 px). */
const CORE_DISC = 26;
/** The branch tab: 24 px high, half over the group's top edge. */
const TAB = 12;
/** A chip's centre from where its route leaves the group; the first lane from there. */
const CHIP = 19;
const CHIP_BAND = 34;
/** The last lane from the spine: over its region labels. */
const SPINE_CLEAR = 16;
/** A station's ports on each side: their spacing and how many. */
const PORT_PITCH = 6;
const PORTS = 3;
/** A route that finds no room tries this many of the oldest routes in its way (decision 1163). */
const TRIES = 8;
/** Lanes in a gap between two groups (a third row's way up): their spacing. */
const GUTTER_PITCH = 6;
/** Two parallel pieces closer than this read as one. */
const NEAR = 5;
/** A corner's cut: a station's route, a spine's. */
const CUT = 12;
const CUT_SPINE = 10;

const r2 = (v: number) => Math.round(v * 100) / 100;
const pt = (x: number, y: number): Point => ({ x: r2(x), y: r2(y) });

/** A straight piece of a route: across (`h`) at `c` from `a` to `b`, or down at `c`. */
interface Piece {
  h: boolean;
  c: number;
  a: number;
  b: number;
  owner: string;
}
const piece = (owner: string, p: Point, q: Point): Piece =>
  p.y === q.y
    ? { h: true, c: p.y, a: Math.min(p.x, q.x), b: Math.max(p.x, q.x), owner }
    : { h: false, c: p.x, a: Math.min(p.y, q.y), b: Math.max(p.y, q.y), owner };
const piecesOf = (owner: string, points: readonly Point[]) =>
  points
    .slice(1)
    .map((q, i) => piece(owner, points[i]!, q))
    .filter((p) => p.b - p.a > 0.01);

/** A path through points, each corner cut at 45° by up to `cut` (`cons.js`'s `chamfer`). */
export function chamfer(points: readonly Point[], cut: number): { path: string; length: number } {
  const q = points.filter(
    (p, i) => i === 0 || Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) > 0.5,
  );
  const out: Point[] = [q[0]!];
  for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1]!;
    const b = q[i]!;
    const n = q[i + 1]!;
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(n.x - b.x, n.y - b.y);
    const k = Math.min(cut, l1 / 2, l2 / 2);
    out.push(
      pt(b.x + ((a.x - b.x) * k) / l1, b.y + ((a.y - b.y) * k) / l1),
      pt(b.x + ((n.x - b.x) * k) / l2, b.y + ((n.y - b.y) * k) / l2),
    );
  }
  out.push(q[q.length - 1]!);
  let length = 0;
  for (let i = 1; i < out.length; i++)
    length += Math.hypot(out[i]!.x - out[i - 1]!.x, out[i]!.y - out[i - 1]!.y);
  const path = out.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  return { path, length: r2(length) };
}

/** What a route asks for: its ends, its wires. */
interface Want<P extends string, S extends string> {
  key: string;
  kind: LiveRoute['kind'];
  group?: GroupPlace<S>;
  station?: S;
  /** A station's or a tether's participant; a spine route's two, in the spine's order. */
  to?: P;
  a?: P;
  b?: P;
  wires: LiveWireIn<P | S>[];
  newest: string;
  holds: boolean;
}

interface GroupPlace<S extends string> {
  input: LiveGroupIn;
  key: string;
  slot: number;
  row: number;
  column: number;
  x: number;
  y: number;
  /** Each station's x, relative to the group. */
  stations: Map<S, number>;
}

/** A route placed: its points, pieces, the places it holds and what it keeps. */
interface Placed<P extends string, S extends string> {
  want: Want<P, S>;
  points: Point[];
  pieces: Piece[];
  holds: string[];
  kept: LiveKeptRoute;
  port?: Point;
  chip?: Point;
}

/** The layout of `spec`'s spine and stations: see the file's head. */
export function liveLayout<P extends string, St extends string>(
  spec: LiveSpec<P, St>,
  input: LiveLayoutInput<P | St>,
  kept?: LiveKept,
): LiveLayout<P, St> {
  type W = Want<P, St>;
  type PL = Placed<P, St>;
  const SPINE_ORDER: readonly P[] = spec.regions.flatMap((r) => r.participants);
  const SHARED = new Set<string>(SPINE_ORDER);
  const STATIONS = new Set<string>(spec.stations);
  const S = input.width > LARGE_ABOVE ? LARGE : SMALL;
  const gw = Math.min(
    S.groupMax,
    Math.max(S.groupMin, (input.width - 2 * S.margin - 2 * S.gap) / 3),
  );
  const x0 = Math.max(S.margin, (input.width - 3 * gw - 2 * S.gap) / 2);
  const cols = [0, 1, 2].map((i) => x0 + i * (gw + S.gap));
  const col = (i: number) => cols[i]!;
  const gh = S.groupHeight;
  const spineTop = TOP + gh + S.channel;
  const spineBottom = spineTop + SPINE_HEIGHT;
  // Below the spine a channel is the tab's height more: a route leaves a group there over its tab.
  const below = S.channel + TAB;
  const rowTop = (row: number) =>
    row === 0 ? TOP : spineBottom + below + (row - 1) * (gh + below);

  // ---------- The spine ----------
  // A participant drawn only while wired is hidden while no wire reaches it, in its place.
  const wired = new Set<string>(spec.wired);
  const reached = new Set<string>(input.wires.flatMap((w) => [w.from, w.to]));
  const participants = {} as Record<P, LiveParticipantBox>;
  spec.regions.forEach((region, i) => {
    const n = region.participants.length;
    region.participants.forEach((name, k) => {
      const x = col(i) + (gw * (2 * k + 1)) / (2 * n);
      const r = name === spec.core ? CORE_DISC : DISC;
      const cy = spineTop + BUS;
      participants[name] = {
        x: r2(x),
        y: r2(spineTop + NODE_TOP),
        width: r2(gw / n - 8),
        disc: { x: r2(x), y: r2(cy), r },
        top: r2(cy - r - 3),
        bottom: r2(spineBottom),
        ...(wired.has(name) && !reached.has(name) ? { hidden: true as const } : {}),
      };
    });
  });
  const first = participants[SPINE_ORDER[0]!];
  const last = participants[SPINE_ORDER[SPINE_ORDER.length - 1]!];
  const busY = r2(spineTop + BUS);
  const spine: LiveSpine<P> = {
    top: r2(spineTop),
    height: SPINE_HEIGHT,
    bus: { y: busY, x1: first.x, x2: last.x },
    arrows: [pt(col(1) - S.gap / 2, busY), pt(col(2) - S.gap / 2, busY)],
    regions: spec.regions.map((region, i) => ({
      name: region.name,
      x: r2(col(i)),
      y: r2(spineTop - 2),
    })),
    participants,
  };

  // ---------- Slots (decision 1160) ----------
  const groupsIn: LiveGroupIn[] = [];
  const seen = new Set<string>();
  for (const g of input.groups) {
    if (seen.has(g.key)) continue;
    seen.add(g.key);
    groupsIn.push(g);
  }
  const before = kept?.slots ?? {};
  const slots = new Map<string, number>();
  const used = new Set<number>();
  for (const g of groupsIn) {
    const s = before[g.key];
    if (s !== undefined && s >= 1 && !used.has(s)) {
      slots.set(g.key, s);
      used.add(s);
    }
  }
  // A forming group's slot goes to its workspace when its branch is made; so do its lanes.
  const renamed = new Map<string, string>();
  for (const g of groupsIn) {
    if (slots.has(g.key) || g.issue === undefined || g.forming) continue;
    const forming = `#${g.issue}`;
    const s = before[forming];
    if (s === undefined || used.has(s) || seen.has(forming)) continue;
    slots.set(g.key, s);
    used.add(s);
    renamed.set(forming, g.key);
  }
  let free = 1;
  for (const g of groupsIn) {
    if (slots.has(g.key)) continue;
    while (used.has(free)) free++;
    slots.set(g.key, free);
    used.add(free);
  }

  // ---------- The wires, as routes (decision 1161) ----------
  const drawnIssue = new Map<number, string>();
  for (const g of groupsIn) {
    if (g.issue !== undefined && !drawnIssue.has(g.issue) && !g.branch)
      drawnIssue.set(g.issue, g.key);
  }
  for (const g of groupsIn) {
    if (g.issue !== undefined && !drawnIssue.has(g.issue)) drawnIssue.set(g.issue, g.key);
  }
  const groupOf = (w: LiveWireIn<P | St>): string | undefined => {
    const branch = w.group?.branch;
    if (branch !== undefined && seen.has(branch)) return branch;
    const issue = w.group?.issue;
    return issue === undefined ? undefined : drawnIssue.get(issue);
  };
  const wires = [...input.wires].sort(
    (a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id),
  );
  const left: LiveLeftOut[] = [];
  const asks = new Map<
    string,
    {
      kind: W['kind'];
      group?: string;
      station?: St;
      to?: P;
      a?: P;
      b?: P;
      wires: LiveWireIn<P | St>[];
    }
  >();
  const requested = new Set<string>();
  for (const w of wires) {
    const fromStation = STATIONS.has(w.from);
    const toStation = STATIONS.has(w.to);
    if (fromStation || toStation) {
      const station = (fromStation ? w.from : w.to) as St;
      const other = fromStation ? w.to : w.from;
      if ((fromStation && toStation) || !SHARED.has(other)) {
        left.push({ id: w.id, why: 'no-end' });
        continue;
      }
      const group = groupOf(w);
      if (group === undefined) {
        left.push({ id: w.id, why: 'no-group' });
        continue;
      }
      if (station === spec.asked) requested.add(group);
      const key = `${group} ${station} ${other}`;
      const ask = asks.get(key) ?? {
        kind: 'station' as const,
        group,
        station,
        to: other as P,
        wires: [],
      };
      ask.wires.push(w);
      asks.set(key, ask);
      continue;
    }
    if (!SHARED.has(w.from) || !SHARED.has(w.to) || w.from === w.to) {
      left.push({ id: w.id, why: 'no-end' });
      continue;
    }
    const [a, b] = [w.from as P, w.to as P].sort(
      (p, q) => SPINE_ORDER.indexOf(p) - SPINE_ORDER.indexOf(q),
    ) as [P, P];
    const key = `${a} ${b}`;
    const ask = asks.get(key) ?? { kind: 'spine' as const, a, b, wires: [] };
    ask.wires.push(w);
    asks.set(key, ask);
  }

  // ---------- The groups ----------
  const places = new Map<string, GroupPlace<St>>();
  const groups: LiveGroupBox<St>[] = [];
  for (const g of [...groupsIn].sort((p, q) => slots.get(p.key)! - slots.get(q.key)!)) {
    const slot = slots.get(g.key)!;
    const row = Math.floor((slot - 1) / 3);
    const column = (slot - 1) % 3;
    const x = col(column);
    const y = rowTop(row);
    const names = spec.stations.filter(
      (s) => s !== spec.asked || g.request || requested.has(g.key),
    );
    const firstX = S.pad + S.inset;
    const step = (gw - 2 * (S.pad + S.inset)) / (names.length - 1);
    const stations = new Map<St, number>(names.map((s, k) => [s, firstX + k * step]));
    places.set(g.key, { input: g, key: g.key, slot, row, column, x, y, stations });
    const at = (s: St) => stations.get(s)!;
    // The round's arc: up from its later station, across, down to its earlier one.
    const top = S.trackY - 22;
    const ay = S.arcY;
    const rr = 10;
    const arcOf = ({ from, to }: { from: St; to: St }) => {
      const xr = r2(at(from));
      const xw = r2(at(to));
      return {
        path: `M${xr},${top} L${xr},${ay + rr} Q${xr},${ay} ${r2(xr - rr)},${ay} L${r2(xw + rr)},${ay} Q${xw},${ay} ${xw},${ay + rr} L${xw},${top - 1}`,
        arrow: `M${r2(xw - 4.5)},${top - 7} L${r2(xw + 4.5)},${top - 7} L${xw},${top - 1} Z`,
        chip: pt((xw + xr) / 2, ay),
      };
    };
    groups.push({
      key: g.key,
      ...(g.branch !== undefined ? { branch: g.branch } : {}),
      ...(g.issue !== undefined ? { issue: g.issue } : {}),
      forming: g.forming === true,
      slot,
      row,
      column,
      x: r2(x),
      y: r2(y),
      width: r2(gw),
      height: gh,
      tab: { x: 14, y: -TAB, height: 2 * TAB, maxWidth: r2(gw - 28) },
      stations: names.map((name) => ({
        name,
        x: r2(at(name)),
        y: S.trackY,
        width: Math.floor(step - 8),
      })),
      track: names.slice(1).map((to, k) => ({
        x1: r2(at(names[k]!) + 17),
        x2: r2(at(to) - (to === spec.asked ? 16 : 17)),
        y: S.trackY,
        to,
      })),
      ...(spec.arc ? { arc: arcOf(spec.arc) } : {}),
      live: S.liveTop,
    });
  }

  const wants: W[] = [];
  for (const [key, ask] of asks) {
    const last = ask.wires[ask.wires.length - 1]!;
    wants.push({
      key,
      kind: ask.kind,
      ...(ask.group !== undefined ? { group: places.get(ask.group)! } : {}),
      ...(ask.station !== undefined ? { station: ask.station } : {}),
      ...(ask.to !== undefined ? { to: ask.to } : {}),
      ...(ask.a !== undefined ? { a: ask.a, b: ask.b! } : {}),
      wires: ask.wires,
      newest: last.at,
      holds: ask.wires.some((w) => w.holds),
    });
  }
  const talking = new Set(wants.flatMap((w) => (w.group ? [w.group.key] : [])));
  for (const g of places.values()) {
    if (spec.tether && g.input.tether && !talking.has(g.key))
      wants.push({
        key: `${g.key} tether`,
        kind: 'tether',
        group: g,
        to: spec.core,
        wires: [],
        newest: '',
        holds: false,
      });
  }

  // ---------- Room: channels, gaps, ports, arrivals ----------
  const lanesIn = () => Math.floor((S.channel - CHIP_BAND - SPINE_CLEAR) / S.pitch) + 1;
  /** A lane's y: channel 0 is above the spine, channel r above row r; lane 0 nearest the group. */
  const laneY = (channel: number, k: number) =>
    channel === 0
      ? rowTop(0) + gh + CHIP_BAND + k * S.pitch
      : rowTop(channel) - TAB - CHIP_BAND - k * S.pitch;
  /**
   * Lanes in the order a route looks for one: the one it kept first, then from the group's edge,
   * or from the spine's.
   */
  const laneOrder = (channel: number, from: 'group' | 'spine', keep?: number) => {
    const n = lanesIn();
    const ks = Array.from({ length: n }, (_, k) => k);
    return keptFirst(from === 'group' ? ks : ks.reverse(), keep);
  };
  const gutterReach = S.gap / 2 - 4;
  const gutterOffsets: number[] = [0];
  for (let k = 1; k * GUTTER_PITCH <= gutterReach; k++)
    gutterOffsets.push(-k * GUTTER_PITCH, k * GUTTER_PITCH);
  const gutterX = (g: number, k: number) =>
    (g < 3 ? col(g) - S.gap / 2 : col(2) + gw + S.gap / 2) + gutterOffsets[k]!;
  /**
   * The two gaps between groups nearest `x`, the nearer first; of two as near (to half a pixel:
   * Hive is midway between the two beside its column), the one nearer the group first.
   */
  const gapsToward = (x: number, centre: number) => {
    const far = (g: number, from: number) => Math.round(Math.abs(gutterX(g, 0) - from) * 2);
    return [0, 1, 2, 3]
      .sort((p, q) => far(p, x) - far(q, x) || far(p, centre) - far(q, centre) || p - q)
      .slice(0, 2);
  };

  // The pieces placed, by direction and by `NEAR`-wide bands of their coordinate: a piece can only
  // touch those in its band and the two beside it.
  const bands = new Map<string, Piece[]>();
  const bandOf = (p: Piece, at = p.c) => `${p.h ? 'h' : 'v'}${Math.floor(at / NEAR)}`;
  const taken = new Map<string, string>();
  const placedBy = new Map<string, PL>();
  const clear = (cand: readonly Piece[]) =>
    cand.every((p) =>
      [-NEAR, 0, NEAR].every((d) =>
        (bands.get(bandOf(p, p.c + d)) ?? []).every(
          (q) => Math.abs(q.c - p.c) >= NEAR || Math.min(p.b, q.b) - Math.max(p.a, q.a) <= -S.pitch,
        ),
      ),
    );
  const take = (p: PL) => {
    for (const q of p.pieces) {
      const band = bands.get(bandOf(q));
      if (band) band.push(q);
      else bands.set(bandOf(q), [q]);
    }
    for (const h of p.holds) taken.set(h, p.want.key);
    placedBy.set(p.want.key, p);
  };
  const release = (key: string) => {
    const p = placedBy.get(key);
    if (!p) return;
    placedBy.delete(key);
    for (const q of p.pieces) {
      const band = bands.get(bandOf(q))!;
      band.splice(band.indexOf(q), 1);
    }
    for (const h of p.holds) taken.delete(h);
  };
  /** The places free on one side, the kept one first when it is free. */
  const freeOf = (prefix: string, count: number, keep: number | undefined) => {
    const out: number[] = [];
    if (keep !== undefined && keep < count && !taken.has(`${prefix}${keep}`)) out.push(keep);
    for (let k = 0; k < count; k++) if (k !== keep && !taken.has(`${prefix}${k}`)) out.push(k);
    return out;
  };

  // As many arrivals on each side of a participant as its box holds: Hive talks with every group.
  const arrivals = Math.floor((gw / 3 - 8) / 2 / S.arrivePitch - 0.5) + 1;
  /**
   * Where a route may end at a participant, over its disc (`top`) or under its words, on the side
   * it comes from: the kept place and the first free. Each has an x of its own, so a third rarely
   * helps where two did not, and trying every one costs the most when a channel is full.
   */
  const arrival = (to: P, side: 'top' | 'bottom', from: number, keep?: number) => {
    const p = participants[to];
    const sign = from < p.x ? -1 : 1;
    const prefix = `arrive ${to} ${side} ${sign} `;
    return freeOf(prefix, arrivals, keep)
      .slice(0, 2)
      .map((k) => ({
        k,
        hold: `${prefix}${k}`,
        at: pt(p.x + sign * (k + 0.5) * S.arrivePitch, side === 'top' ? p.top : p.bottom),
      }));
  };

  /** A station's route, or a tether, from its group to its participant. */
  const fromGroup = (want: W, keep: LiveKeptRoute | undefined): PL | null => {
    const g = want.group!;
    const to = participants[want.to!];
    const edge = g.row === 0 ? g.y + gh : g.y;
    const out = g.row === 0 ? 1 : -1;
    const centre = g.x + gw / 2;
    const sx = want.station ? g.x + g.stations.get(want.station)! : centre;
    const lanesFrom = want.kind === 'tether' ? 'spine' : 'group';
    /**
     * Its port: on the side it heads to, the kept place, else the first free; then the first free
     * on the other side (a participant just under the station may be easier reached from there).
     */
    const portsTo = (heading: number): { k?: number; hold?: string; x: number }[] => {
      if (!want.station) return [{ x: sx }];
      const near = heading < sx ? -1 : 1;
      const kept = keep?.port;
      const far = kept !== undefined && kept < 0;
      return (far ? [-near, near] : [near, -near]).flatMap((sign) => {
        const prefix = `port ${g.key} ${want.station} ${sign} `;
        const keepHere = sign === near ? (far ? undefined : kept) : far ? -1 - kept : undefined;
        const k = freeOf(prefix, PORTS, keepHere)[0];
        return k === undefined
          ? []
          : [
              {
                k: sign === near ? k : -1 - k,
                hold: `${prefix}${k}`,
                x: sx + sign * (PORTS - k - 0.5) * PORT_PITCH,
              },
            ];
      });
    };
    const base = (
      port: { k?: number; hold?: string; x: number },
      hold: string,
      points: Point[],
      k: LiveKeptRoute,
    ): PL => ({
      want,
      points,
      pieces: piecesOf(want.key, points),
      holds: [...(port.hold ? [port.hold] : []), hold],
      kept: { ...(port.k !== undefined ? { port: port.k } : {}), ...k },
      port: points[0]!,
      ...(want.kind === 'station'
        ? { chip: pt(port.x, edge + out * (g.row === 0 ? CHIP : TAB + CHIP)) }
        : {}),
    });
    if (g.row < 2) {
      const channel = g.row;
      for (const port of portsTo(to.x)) {
        const p0 = pt(port.x, edge);
        for (const end of arrival(want.to!, g.row === 0 ? 'top' : 'bottom', p0.x, keep?.arrive)) {
          // Its participant just under it: straight down, no lane (a jog of a pixel or two reads
          // as a slip).
          if (Math.abs(end.at.x - p0.x) < 2) {
            const straight = base(port, end.hold, [p0, pt(p0.x, end.at.y)], { arrive: end.k });
            if (clear(straight.pieces)) return straight;
            continue;
          }
          for (const k of laneOrder(channel, lanesFrom, keep?.lanes?.[0])) {
            const y = laneY(channel, k);
            const points = [p0, pt(p0.x, y), pt(end.at.x, y), end.at];
            const cand = base(port, end.hold, points, { arrive: end.k, lanes: [k] });
            if (clear(cand.pieces)) return cand;
          }
        }
      }
      return null;
    }
    // A third row and on: along its own row's channel to a gap between the groups above, up it,
    // along the channel under the spine, into the participant from below. The gap nearest the
    // participant first, then the next: the channel under the spine, which the row below the
    // spine uses too, carries only the last stretch.
    for (const gap of keptFirst(gapsToward(to.x, centre), keep?.gap)) {
      const port = portsTo(gutterX(gap, 0))[0];
      if (!port) continue;
      const p0 = pt(port.x, edge);
      const tracks = keptFirst(
        gutterOffsets.map((_, k) => k),
        keep?.gap === gap ? keep.gutter : undefined,
      );
      for (const gk of tracks) {
        const gx = r2(gutterX(gap, gk));
        const k1 = laneOrder(g.row, 'group', keep?.lanes?.[0]).find((k) => {
          const y = laneY(g.row, k);
          return clear(piecesOf(want.key, [p0, pt(p0.x, y), pt(gx, y)]));
        });
        if (k1 === undefined) continue;
        const y1 = r2(laneY(g.row, k1));
        for (const end of arrival(want.to!, 'bottom', gx, keep?.arrive)) {
          for (const k2 of laneOrder(1, 'spine', keep?.lanes?.[1])) {
            const y2 = laneY(1, k2);
            const points = [p0, pt(p0.x, y1), pt(gx, y1), pt(gx, y2), pt(end.at.x, y2), end.at];
            const cand = base(port, end.hold, points, {
              arrive: end.k,
              lanes: [k1, k2],
              gap,
              gutter: gk,
            });
            if (clear(cand.pieces)) return cand;
          }
        }
      }
    }
    return null;
  };

  /** Two participants: neighbours along the bus, the others over a lane above the labels. */
  const onSpine = (want: W, keep: LiveKeptRoute | undefined): PL | null => {
    const a = participants[want.a!];
    const b = participants[want.b!];
    const neighbours = Math.abs(SPINE_ORDER.indexOf(want.a!) - SPINE_ORDER.indexOf(want.b!)) === 1;
    if (neighbours) {
      const points = [pt(a.x + a.disc.r + 4, busY), pt(b.x - b.disc.r - 4, busY)];
      const cand: PL = {
        want,
        points,
        pieces: piecesOf(want.key, points),
        holds: [],
        kept: {},
        chip: pt((points[0]!.x + points[1]!.x) / 2, busY - 24),
      };
      return clear(cand.pieces) ? cand : null;
    }
    for (const ea of arrival(want.a!, 'top', b.x, keep?.arrive)) {
      for (const eb of arrival(want.b!, 'top', a.x, keep?.arriveB)) {
        const order = laneOrder(0, 'spine', keep?.lanes?.[0]);
        for (const k of order) {
          const y = laneY(0, k);
          const points = [ea.at, pt(ea.at.x, y), pt(eb.at.x, y), eb.at];
          const cand: PL = {
            want,
            points,
            pieces: piecesOf(want.key, points),
            holds: [ea.hold, eb.hold],
            kept: { arrive: ea.k, arriveB: eb.k, lanes: [k] },
            chip: pt((ea.at.x + eb.at.x) / 2, y),
          };
          if (clear(cand.pieces)) return cand;
        }
      }
    }
    return null;
  };

  const plan = (want: W, keep?: LiveKeptRoute) =>
    want.kind === 'spine' ? onSpine(want, keep) : fromGroup(want, keep);

  /** What a route competes for: its channels, its station's ports, its participants' arrivals. */
  const families = new Map<string, Set<string>>();
  const familyOf = (want: W) => {
    let f = families.get(want.key);
    if (f) return f;
    f = new Set<string>();
    if (want.kind === 'spine') {
      f.add('channel 0').add(`arrive ${want.a!} top`).add(`arrive ${want.b!} top`);
    } else {
      const row = want.group!.row;
      f.add(`channel ${Math.min(row, 1)}`).add(`channel ${row}`);
      f.add(`arrive ${want.to!} ${row === 0 ? 'top' : 'bottom'}`);
      if (want.station) f.add(`port ${want.group!.key} ${want.station}`);
    }
    families.set(want.key, f);
    return f;
  };
  const competes = (p: W, q: W) => [...familyOf(p)].some((x) => familyOf(q).has(x));

  // ---------- Placing: what was kept, then what is new, then the tethers ----------
  const previous = new Map<string, LiveKeptRoute>();
  for (const [key, route] of Object.entries(kept?.routes ?? {})) {
    const [head, ...rest] = key.split(' ');
    const to = head !== undefined ? renamed.get(head) : undefined;
    const now = to !== undefined ? [to, ...rest].join(' ') : key;
    if (!previous.has(now) || to === undefined) previous.set(now, route);
  }
  const dropped = new Map<string, string>();
  const byAge = (p: W, q: W) => p.newest.localeCompare(q.newest) || p.key.localeCompare(q.key);
  const routes = wants.filter((w) => w.kind !== 'tether');
  const fresh: W[] = [];
  for (const want of [...routes].sort((p, q) => p.key.localeCompare(q.key))) {
    const keep = previous.get(want.key);
    if (keep?.dropped !== undefined && keep.dropped >= want.newest) {
      dropped.set(want.key, keep.dropped);
      continue;
    }
    const again = keep && keep.dropped === undefined ? plan(want, keep) : null;
    if (again && sameAs(again.kept, keep!)) take(again);
    else fresh.push(want);
  }
  for (const want of fresh.sort(byAge)) {
    const p = plan(want, previous.get(want.key));
    if (p) {
      take(p);
      continue;
    }
    // No room: the oldest route in its way that holds nothing, older than this one, gives way
    // (1163); of the oldest few, the first whose place lets it in.
    const victims = [...placedBy.values()]
      .map((v) => v.want)
      .filter((v) => v.kind !== 'tether' && !v.holds && byAge(v, want) < 0 && competes(v, want))
      .sort(byAge)
      .slice(0, TRIES);
    let placed = false;
    for (const victim of victims) {
      const keepVictim = placedBy.get(victim.key)!;
      release(victim.key);
      const q = plan(want, previous.get(want.key));
      if (q) {
        take(q);
        dropped.set(victim.key, victim.newest);
        placed = true;
        break;
      }
      take(keepVictim);
    }
    if (!placed) dropped.set(want.key, want.newest);
  }
  for (const want of wants
    .filter((w) => w.kind === 'tether')
    .sort((p, q) => p.key.localeCompare(q.key))) {
    const p = plan(want, previous.get(want.key));
    if (p) take(p);
  }
  for (const want of routes) {
    if (dropped.has(want.key)) for (const w of want.wires) left.push({ id: w.id, why: 'no-room' });
  }
  const when = new Map(input.wires.map((w) => [w.id, w.at]));
  left.sort(
    (p, q) =>
      (when.get(p.id) ?? '').localeCompare(when.get(q.id) ?? '') || p.id.localeCompare(q.id),
  );

  // ---------- Out ----------
  const out: LiveRoute<P, St>[] = [...placedBy.values()]
    .sort((p, q) => p.want.key.localeCompare(q.want.key))
    .map((p) => route(p));
  const keptOut: LiveKept = {
    slots: Object.fromEntries(
      [...slots].sort((p, q) => p[1] - q[1]).map(([key, slot]) => [key, slot]),
    ),
    routes: Object.fromEntries(
      [
        ...[...placedBy.values()].map((p): [string, LiveKeptRoute] => [p.want.key, p.kept]),
        ...[...dropped].map(([key, newest]): [string, LiveKeptRoute] => [key, { dropped: newest }]),
      ].sort((p, q) => p[0].localeCompare(q[0])),
    ),
  };
  const lastRow = Math.max(1, ...groups.map((g) => g.row));
  const xs = [col(0) - S.margin, col(2) + gw + S.margin];
  const ys = [0, rowTop(lastRow) + gh + TOP];
  for (const r of out) {
    xs.push(...r.points.map((p) => p.x));
    ys.push(...r.points.map((p) => p.y));
  }
  const bounds: Box = {
    x: r2(Math.min(...xs)),
    y: r2(Math.min(...ys)),
    width: r2(Math.max(...xs) - Math.min(...xs)),
    height: r2(Math.max(...ys) - Math.min(...ys)),
  };
  return {
    scale: S.name,
    width: input.width,
    bounds,
    spine,
    groups,
    routes: out,
    left,
    kept: keptOut,
  };
}

/** The places in their order, the kept one first. */
function keptFirst(order: number[], keep: number | undefined): number[] {
  return keep !== undefined && order.includes(keep)
    ? [keep, ...order.filter((k) => k !== keep)]
    : order;
}

/** Whether a route was placed where it was kept. */
function sameAs(now: LiveKeptRoute, keep: LiveKeptRoute): boolean {
  return (
    now.port === keep.port &&
    now.arrive === keep.arrive &&
    now.arriveB === keep.arriveB &&
    now.gap === keep.gap &&
    now.gutter === keep.gutter &&
    (now.lanes ?? []).join() === (keep.lanes ?? []).join()
  );
}

/** The direction from one point to the next, in degrees. */
const angle = (from: Point, to: Point) =>
  Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);

function route<P extends string, S extends string>(p: Placed<P, S>): LiveRoute<P, S> {
  const { want, points } = p;
  const { path, length } = chamfer(points, want.kind === 'spine' ? CUT_SPINE : CUT);
  const ends: [LiveRouteEnd<P | S>, LiveRouteEnd<P | S>] =
    want.kind === 'spine'
      ? [want.a!, want.b!]
      : [want.kind === 'tether' ? 'group' : want.station!, want.to!];
  const first = points[0]!;
  const second = points[1]!;
  const end = points[points.length - 1]!;
  const before = points[points.length - 2]!;
  return {
    key: want.key,
    kind: want.kind,
    ...(want.group ? { group: want.group.key } : {}),
    ...(want.station ? { station: want.station } : {}),
    ends,
    wires: want.wires.map((w) => w.id),
    ...(want.newest ? { newest: want.newest } : {}),
    holds: want.holds,
    points,
    path,
    length,
    ...(p.port ? { port: p.port } : {}),
    ...(p.chip ? { chip: p.chip } : {}),
    start: { ...first, angle: angle(second, first) },
    end: { ...end, angle: angle(before, end) },
  };
}
