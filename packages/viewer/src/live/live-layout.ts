// Live's layout (V112b, decisions 1159–1161; V119): everything the Live canvas draws, placed as
// plain data — the spine of shared participants across the middle, the groups at work over it and
// those that wait for the person under it, each group's stations, and one route for each group and
// participant (or two participants) that talk. The numbers are the drawing's
// (`spikes/native-mac-design/src/screens/live.js`). Pure: no DOM, no React.
//
// The map fills the canvas: its width gives the columns, its height the spine's place and whether a
// card has room for its last steps (V119; before it the height placed nothing, 1162). Where the
// cards need more than the canvas has, the map is larger and pans.
//
// Nothing already drawn moves when a group or a wire comes or goes: a group keeps its place on its
// side while it lives there, a route its port, a participant its line. That needs what the last
// layout gave, so the last layout's `kept` is an input: the same input and `kept` give the same
// picture. A group changes sides when its own turn does. Selection and hover are never an input
// (the viewer's rule: they are classes).
//
// The spine's participants and a group's stations are the mode's (V117a, decision 1226). A
// participant drawn only while wired keeps its place while it is not (1228).
import type { LiveGroupIn, LiveSpec, LiveWireIn } from './live-spec.js';

export interface Point {
  x: number;
  y: number;
}

/** The page's text in px, as Settings' text size sets it: a card's lines follow it. */
export interface LiveText {
  caption: number;
  small: number;
  body: number;
}

export interface LiveLayoutInput<E extends string = string> {
  /** The canvas's size: the map fills it. */
  width: number;
  height: number;
  /** The groups to draw: with nothing kept, they take places in this order. */
  groups: readonly LiveGroupIn[];
  /** The wires to draw, as the page ages them (V112c). */
  wires: readonly LiveWireIn<E>[];
  text?: LiveText;
}

/** A side of the spine: over it what works, under it what waits for the person. */
export type LiveSide = 'above' | 'below';

/** What a layout gives the next one, so that nothing it drew moves (decision 1160). */
export interface LiveKept {
  /** Each group's side and its place there, from 1, by its key. */
  places: Record<string, { side: LiveSide; place: number }>;
  /** Each route's port on its card, by its key: 0 the middle, 1 the next at its right, -1 left. */
  ports: Record<string, number>;
  /** Each line's place, from 0: a participant's on a side (`above main`), a route's over the discs. */
  lanes: Record<string, number>;
}

/** A participant on the spine. */
export interface LiveParticipantBox {
  /** Its disc's centre and radius. */
  x: number;
  y: number;
  r: number;
  /** The most its words may take: under its disc, or at the core's right where there is room. */
  words: number;
  beside: boolean;
  /** Where a route from above ends (over its disc), and one from below (under its words). */
  top: number;
  bottom: number;
  /** Drawn only while a wire reaches it, and none does: its place, kept (decision 1228). */
  hidden?: true;
}

export interface LiveSpine<P extends string = string> {
  /** The line through the discs. */
  y: number;
  x1: number;
  x2: number;
  participants: Record<P, LiveParticipantBox>;
}

/** A station, relative to its group: its sign's centre, the width its name may take, its height. */
export interface LiveStationBox<S extends string = string> {
  name: S;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LiveGroupBox<S extends string = string> {
  key: string;
  branch?: string;
  issue?: number;
  forming: boolean;
  side: LiveSide;
  /** Its place on its side, from 1: along the rows, from the top. */
  place: number;
  row: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
  stations: LiveStationBox<S>[];
}

/** An end of a route: a participant, or `group`, its card. */
export type LiveRouteEnd<P extends string = string> = P | 'group';

/** A route: the line every wire between its two ends travels (decision 1161). */
export interface LiveRoute<P extends string = string, S extends string = string> {
  /** `<group> <participant>` or `<participant> <participant>`. */
  key: string;
  kind: 'group' | 'spine';
  group?: string;
  /** The station its newest wire speaks of: what a click on it picks. */
  station?: S;
  /** Its first point's end and its last's. */
  ends: [LiveRouteEnd<P>, LiveRouteEnd<P>];
  /** Its wires' ids, oldest first; the newest's `at`; whether one holds. None: a group's tether. */
  wires: string[];
  newest?: string;
  holds: boolean;
  /** Its corners before they are rounded, and its path with them rounded. */
  points: Point[];
  path: string;
  length: number;
  /** It meets others at its last corner, which is square: a T. */
  joined?: true;
  /** Each end and the way a wire arrives there (degrees, 0 to the right, 90 down). */
  start: { x: number; y: number; angle: number };
  end: { x: number; y: number; angle: number };
  /**
   * Where what is said on it stands: on it, in a row with others, inside `from`–`to`. A group's
   * route: at its participant, where all its side's are one line, so one place for all of them.
   */
  label: { row: string; x: number; y: number; from: number; to: number };
}

/** A wire not drawn, and why: its group is not drawn, or its ends are not known. */
export interface LiveLeftOut {
  id: string;
  why: 'no-group' | 'no-end';
}

export interface LiveLayout<P extends string = string, S extends string = string> {
  /** The canvas it was laid out for, and what it draws: as large, or larger. */
  width: number;
  height: number;
  map: { width: number; height: number };
  /** The cards have room for their last steps. */
  tall: boolean;
  spine: LiveSpine<P>;
  /** Over the spine, then under it, each in its places' order. */
  groups: LiveGroupBox<S>[];
  /** By key. */
  routes: LiveRoute<P, S>[];
  left: LiveLeftOut[];
  kept: LiveKept;
}

/** The text's sizes at each of Settings' (`ui/base.css`), and at its default. */
export const LIVE_TEXTS = {
  compact: { caption: 12, small: 13, body: 14 },
  default: { caption: 13, small: 14, body: 15 },
  large: { caption: 14, small: 15, body: 16 },
} as const satisfies Record<string, LiveText>;
export const LIVE_TEXT: LiveText = LIVE_TEXTS.default;

/** Around the map: at the sides, over the first row, under the last. */
const SIDE = 24;
const TOP = 22;
const BOTTOM = 22;
/** Between two cards. */
const GAP = 18;
const ROW_GAP = 18;
/** Columns by the canvas's width: four from 1,300 px, as drawn. */
const COLUMNS: readonly (readonly [number, number])[] = [
  [1300, 4],
  [900, 3],
  [620, 2],
];
/** A canvas this high has room for the cards' last steps, where every row fits with them. */
const TALL_FROM = 1000;

/** The discs, the core's the larger. */
export const DISC = 32;
const CORE = 36;
/** A participant's words from its disc; the core's words at its right need this much. */
const WORDS_GAP = 6;
const BESIDE = 108;
/** From the words under the spine to the line that joins its routes, and from it to the cards. */
const WORDS_CLEAR = 18;
const CARD_CLEAR = 37;

/** A line ends this far from its participant's disc. */
const TIP_GAP = 6;
/** What is said on a line stands this far from its participant, or half way to where it turns. */
const SAID = 26;
/** What is said and the line beside it: half its line's height, and a little air. */
const SAID_CLEAR = 13;
/** Two lines side by side. */
const PITCH = 9;
/** Two rows of what is said: a row's ground (`--height-row`) and 2 px. */
const SAID_PITCH = 26;
/** The first line over the discs, a row over what is said at them. */
const OVER = TIP_GAP + SAID + SAID_PITCH;
/** Where lines stand in the 18 px between two rows, and between two columns. */
const IN_ROW_GAP = [9, 5.5, 12.5, 2];
const IN_GAP = [0, -4, 4, -7.5, 7.5];
/** Two ports on a card. */
const PORT = 24;
/** A line this near its participant's middle goes straight. */
const STRAIGHT = 14;
/** A corner's radius. */
const CORNER = 10;

/** A line on half a pixel: 1.5 px drawn even. */
const half = (v: number) => Math.floor(v) + 0.5;

/** A station: its sign, a gap, its name's line. */
const stationHeight = ({ caption }: LiveText) => 18 + 5 + (caption + 3);
/** Over a card's stations: its title's line and its branch's. */
const headHeight = ({ caption, body }: LiveText) => 13 + (body + 5) + (caption + 5) + 16;

/** A card's height, its lines as `Live.css` sets them; `last`: its last steps with it. */
export function cardHeight(text: LiveText, last = false): number {
  const line = text.small + 6;
  const foot = 1 + 9 + line + 11;
  const steps = last ? 1 + 9 + 3 * line + 2 * 3 + 10 : 0;
  return headHeight(text) + stationHeight(text) + 14 + steps + foot;
}

/** A path through points, each corner rounded, by the length each side of it has. */
export function rounded(
  points: readonly Point[],
  /** The last corner square: where a line joins others, they meet in a T. */
  joined = false,
  /** How far along the points it goes: to a corner, that corner turned. All of it by default. */
  stop = Infinity,
): { path: string; length: number } {
  let path = '';
  let length = 0;
  let along = 0;
  for (const [i, b] of points.entries()) {
    const a = points[i - 1];
    const c = points[i + 1];
    if (!a) {
      path = `M${b.x} ${b.y}`;
      continue;
    }
    const side = Math.hypot(b.x - a.x, b.y - a.y);
    if (along + side > stop + 0.01) {
      const k = (stop - along) / side;
      path += `L${a.x + (b.x - a.x) * k} ${a.y + (b.y - a.y) * k}`;
      length += side * k;
      break;
    }
    along += side;
    length += side;
    if (!c || (joined && i === points.length - 2)) path += `L${b.x} ${b.y}`;
    else {
      const back = (p: Point) => {
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        const r = Math.min(CORNER, d / 2);
        return { r, x: b.x + ((p.x - b.x) / d) * r, y: b.y + ((p.y - b.y) / d) * r };
      };
      const [from, to] = [back(a), back(c)];
      path += `L${from.x} ${from.y}Q${b.x} ${b.y} ${to.x} ${to.y}`;
      // A quarter's curve is shorter than its two sides.
      length -= (from.r + to.r) * 0.19;
    }
    if (along > stop - 0.01) break;
  }
  return { path, length: Math.round(length * 10) / 10 };
}

/** What a joined line is made of: its corners, and whether the last is square. */
type Line = Pick<LiveRoute, 'points' | 'joined'>;

/**
 * How long two lines that end at one point are the same line, back from there. Where `other` turns
 * into it and `line` comes straight, from the end of that corner: until there it is round.
 */
function sharedEnd({ points: line }: Line, { points: other, joined }: Line): number {
  let [i, j] = [line.length - 1, other.length - 1];
  let at = line[i]!;
  if (at.x !== other[j]!.x || at.y !== other[j]!.y) return 0;
  let shared = 0;
  while (i > 0 && j > 0) {
    const [a, b] = [line[i - 1]!, other[j - 1]!];
    const [dx, dy] = [Math.sign(a.x - at.x), Math.sign(a.y - at.y)];
    if (dx !== Math.sign(b.x - at.x) || dy !== Math.sign(b.y - at.y)) break;
    const [toA, toB] = [a, b].map((c) => Math.abs(c.x - at.x) + Math.abs(c.y - at.y)) as [
      number,
      number,
    ];
    const step = Math.min(toA, toB);
    shared += step;
    at = { x: at.x + dx * step, y: at.y + dy * step };
    if (toA === step) i--;
    if (toB === step) j--;
  }
  const corner = other[j]!;
  const turns = j > 0 && j < other.length - 1 && corner.x === at.x && corner.y === at.y;
  const straight = line[i]!.x !== at.x || line[i]!.y !== at.y;
  if (!turns || !straight || (joined && j === other.length - 2)) return shared;
  const next = other[j + 1]!;
  return shared - Math.min(CORNER, Math.hypot(next.x - at.x, next.y - at.y) / 2);
}

/**
 * The part of a route's path that is its own: up to where it joins one of `drawn` on its way to the
 * same participant. A line that several share is drawn once (V119): over itself it would be heavier
 * than the others, its edges' part pixels added up.
 */
export function ownPath(route: Line & Pick<LiveRoute, 'path'>, drawn: readonly Line[]): string {
  const shared = Math.max(0, ...drawn.map((d) => sharedEnd(route, d)));
  if (shared === 0) return route.path;
  const whole = route.points
    .slice(1)
    .reduce((sum, p, i) => sum + Math.hypot(p.x - route.points[i]!.x, p.y - route.points[i]!.y), 0);
  return rounded(route.points, route.joined, whole - shared).path;
}

const angle = (from: Point, to: Point) =>
  Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);

/** The wires of a route, as they were asked for. */
interface Ask<P extends string, S extends string> {
  key: string;
  group?: string;
  /** A group's participant; a spine route's two, in the spine's order. */
  to: P;
  from?: P;
  wires: LiveWireIn<P | S>[];
}

/** The layout of `spec`'s spine and stations: see the file's head. */
export function liveLayout<P extends string, S extends string>(
  spec: LiveSpec<P, S>,
  input: LiveLayoutInput<P | S>,
  kept?: LiveKept,
): LiveLayout<P, S> {
  const text = input.text ?? LIVE_TEXT;
  const order = spec.spine.map((p) => p.name);
  const shared = new Set<string>(order);
  const stationNames = new Set<string>(spec.stations);

  // ---------- The groups, their sides and their places (decision 1160) ----------
  const groupsIn: LiveGroupIn[] = [];
  const seen = new Set<string>();
  for (const g of input.groups) {
    if (seen.has(g.key)) continue;
    seen.add(g.key);
    groupsIn.push(g);
  }
  const sideOf = (g: LiveGroupIn): LiveSide => (g.waits ? 'below' : 'above');
  const before = kept?.places ?? {};
  const places = new Map<string, number>();
  const taken = { above: new Set<number>(), below: new Set<number>() };
  const take = (g: LiveGroupIn, place: number) => {
    places.set(g.key, place);
    taken[sideOf(g)].add(place);
  };
  for (const g of groupsIn) {
    const was = before[g.key];
    if (was && was.side === sideOf(g) && was.place >= 1 && !taken[was.side].has(was.place))
      take(g, was.place);
  }
  // A forming group's place goes to its workspace when its branch is made; so do its ports.
  const renamed = new Map<string, string>();
  for (const g of groupsIn) {
    if (g.issue === undefined || g.forming) continue;
    const forming = `#${g.issue}`;
    const was = before[forming];
    if (!was || seen.has(forming)) continue;
    renamed.set(forming, g.key);
    if (!places.has(g.key) && was.side === sideOf(g) && !taken[was.side].has(was.place))
      take(g, was.place);
  }
  for (const g of groupsIn) {
    if (places.has(g.key)) continue;
    let free = 1;
    while (taken[sideOf(g)].has(free)) free++;
    take(g, free);
  }

  // ---------- The map ----------
  const n = spec.spine.length;
  const least = 8 * text.caption;
  const width = Math.max(input.width, 2 * SIDE + n * least);
  const columns = COLUMNS.find(([from]) => width >= from)?.[1] ?? 1;
  const card = (width - 2 * SIDE - (columns - 1) * GAP) / columns;
  const left = (c: number) => Math.round(SIDE + c * (card + GAP));
  const right = (c: number) => Math.round(SIDE + c * (card + GAP) + card);
  // A row on each side at least: the spine stays where it is when the first group comes.
  const rowsOf = (side: LiveSide) => Math.max(1, Math.ceil(Math.max(0, ...taken[side]) / columns));
  const rows = { above: rowsOf('above'), below: rowsOf('below') };
  const words = DISC + WORDS_GAP + (text.body + 5) + (text.caption + 5);
  const clear = words + WORDS_CLEAR + CARD_CLEAR;
  const block = (count: number, h: number) => count * h + (count - 1) * ROW_GAP;
  const need = (h: number) =>
    TOP + block(rows.above, h) + 2 * clear + block(rows.below, h) + BOTTOM;
  const high = cardHeight(text, true);
  const tall = input.height >= TALL_FROM && need(high) <= input.height;
  const cardHigh = tall ? high : cardHeight(text);
  const height = Math.max(input.height, need(cardHigh));
  /** The edges the routes leave from: the last row's over the spine, the first row's under it. */
  const edge = {
    above: TOP + block(rows.above, cardHigh),
    below: height - BOTTOM - block(rows.below, cardHigh),
  };
  const between = (edge.above + edge.below) / 2;
  const y = Math.round(between);

  // ---------- The spine ----------
  // Each participant at its share of the map; where that is too near, as near as their words allow.
  const span = width - 2 * SIDE;
  const xs = spec.spine.map((p) => SIDE + p.at * span);
  for (let i = n - 1; i >= 0; i--)
    xs[i] = Math.min(xs[i]!, i === n - 1 ? width - SIDE - least / 2 : xs[i + 1]! - least);
  for (let i = 0; i < n; i++)
    xs[i] = Math.round(Math.max(xs[i]!, i === 0 ? SIDE + least / 2 : xs[i - 1]! + least));
  const wired = new Set<string>(spec.wired);
  const reached = new Set<string>(input.wires.flatMap((w) => [w.from, w.to]));
  const hidden = (name: P) => wired.has(name) && !reached.has(name);
  /** Where a line from below ends: under a participant's words. */
  const foot = y + words + 4;
  const participants = {} as Record<P, LiveParticipantBox>;
  order.forEach((name, i) => {
    const x = xs[i]!;
    const r = name === spec.core ? CORE : DISC;
    const next = xs[i + 1];
    // Beside it by the next one's place, drawn or not; as far as the next that is drawn.
    const beside = name === spec.core && next !== undefined && next - DISC - (x + r) >= BESIDE;
    const seenNext = order.findIndex((other, k) => k > i && !hidden(other));
    const room = Math.min(
      i === 0 ? 2 * x : x - xs[i - 1]!,
      next === undefined ? 2 * (width - x) : next - x,
    );
    participants[name] = {
      x,
      y,
      r,
      words: beside ? (xs[seenNext] ?? width) - DISC - (x + r) : room - 6,
      beside,
      top: y - r - TIP_GAP,
      bottom: beside ? y + r + TIP_GAP : foot,
      ...(hidden(name) ? { hidden: true as const } : {}),
    };
  });

  // ---------- The wires, as routes (decision 1161) ----------
  const drawnIssue = new Map<number, string>();
  for (const branch of [false, true])
    for (const g of groupsIn)
      if (g.issue !== undefined && !drawnIssue.has(g.issue) && !!g.branch === branch)
        drawnIssue.set(g.issue, g.key);
  const groupOf = (w: LiveWireIn<P | S>): string | undefined => {
    const branch = w.group?.branch;
    if (branch !== undefined && seen.has(branch)) return branch;
    const issue = w.group?.issue;
    return issue === undefined ? undefined : drawnIssue.get(issue);
  };
  const out: LiveLeftOut[] = [];
  const asks = new Map<string, Ask<P, S>>();
  const ask = (a: Omit<Ask<P, S>, 'wires'>, wire?: LiveWireIn<P | S>) => {
    const known = asks.get(a.key) ?? { ...a, wires: [] };
    if (wire) known.wires.push(wire);
    asks.set(a.key, known);
  };
  const requested = new Set<string>();
  const byTime = (p: { at: string; id: string }, q: { at: string; id: string }) =>
    p.at.localeCompare(q.at) || p.id.localeCompare(q.id);
  for (const w of [...input.wires].sort(byTime)) {
    const own = stationNames.has(w.from);
    if (own || stationNames.has(w.to)) {
      const station = (own ? w.from : w.to) as S;
      const to = own ? w.to : w.from;
      const group = groupOf(w);
      if (!shared.has(to)) out.push({ id: w.id, why: 'no-end' });
      else if (group === undefined) out.push({ id: w.id, why: 'no-group' });
      else {
        if (station === spec.asked) requested.add(group);
        ask({ key: `${group} ${to}`, group, to: to as P }, w);
      }
    } else if (!shared.has(w.from) || !shared.has(w.to) || w.from === w.to) {
      out.push({ id: w.id, why: 'no-end' });
    } else {
      const [from, to] = [w.from as P, w.to as P].sort(
        (p, q) => order.indexOf(p) - order.indexOf(q),
      ) as [P, P];
      ask({ key: `${from} ${to}`, from, to }, w);
    }
  }
  // A quiet group's line to the core: the route its next message takes.
  if (spec.tether)
    for (const g of groupsIn)
      if (g.tether) ask({ key: `${g.key} ${spec.core}`, group: g.key, to: spec.core });

  // ---------- The cards ----------
  const groups: LiveGroupBox<S>[] = groupsIn
    .map((g): LiveGroupBox<S> => {
      const side = sideOf(g);
      const place = places.get(g.key)!;
      const row = Math.floor((place - 1) / columns);
      const column = (place - 1) % columns;
      const x = left(column);
      const wide = right(column) - x;
      const names = spec.stations.filter(
        (s) => s !== spec.asked || g.request || requested.has(g.key),
      );
      // Their signs on whole pixels: an even width, from a whole left edge.
      const share = (wide - 20) / names.length;
      const room = 2 * Math.floor(share / 2);
      return {
        key: g.key,
        ...(g.branch !== undefined ? { branch: g.branch } : {}),
        ...(g.issue !== undefined ? { issue: g.issue } : {}),
        forming: g.forming === true,
        side,
        place,
        row,
        column,
        x,
        y: (side === 'above' ? TOP : edge.below) + row * (cardHigh + ROW_GAP),
        width: wide,
        height: cardHigh,
        stations: names.map((name, k) => ({
          name,
          x: Math.round(10 + (k + 0.5) * share - room / 2) + room / 2,
          y: headHeight(text) + 9,
          width: room,
          height: stationHeight(text),
        })),
      };
    })
    .sort((p, q) => p.side.localeCompare(q.side) || p.place - q.place);
  const boxes = new Map(groups.map((g) => [g.key, g]));

  // ---------- Ports, and each participant's line on a side ----------
  const portsKept = { ...(kept?.ports ?? {}) };
  for (const [key, port] of Object.entries(kept?.ports ?? {})) {
    const at = key.lastIndexOf(' ');
    const now = renamed.get(key.slice(0, at));
    if (now !== undefined) portsKept[now + key.slice(at)] ??= port;
  }
  const ports = new Map<string, number>();
  const used = new Set<string>();
  const byGroup = [...asks.values()].filter((a) => a.group !== undefined);
  const port = (a: Ask<P, S>, k: number) => {
    if (used.has(`${a.group!} ${k}`)) return false;
    used.add(`${a.group!} ${k}`);
    ports.set(a.key, k || 0); // never -0
    return true;
  };
  for (const a of byGroup) if (portsKept[a.key] !== undefined) port(a, portsKept[a.key]!);
  // The core's line from the middle of its card; the others beside it, on the side they head to.
  const coreFirst = (a: Ask<P, S>) => (a.to === spec.core ? 0 : 1);
  for (const a of [...byGroup].sort(
    (p, q) => coreFirst(p) - coreFirst(q) || p.key.localeCompare(q.key),
  )) {
    if (ports.has(a.key)) continue;
    const g = boxes.get(a.group!)!;
    const heads = participants[a.to].x < g.x + g.width / 2 ? -1 : 1;
    for (let k = 0; !ports.has(a.key); k++) if (!port(a, k * heads)) port(a, -k * heads);
  }

  const lanes: Record<string, number> = {};
  /** The line that joins a side's routes, half way between the cards and the spine's words. */
  const middle = {
    above: Math.round((edge.above + y - DISC) / 2),
    below: Math.round((between + words + WORDS_CLEAR + edge.below) / 2),
  };
  /** The row of what is said at the participants, over their discs and under their words. */
  const top = y - DISC - TIP_GAP;
  const row = {
    above: top - Math.round(Math.min(SAID, (top - middle.above) / 2)),
    below: foot + Math.round(Math.min(SAID, (middle.below - foot) / 2)),
  };
  // Each participant's line: the middle one first, then from it away from the cards and back, by
  // turns, as far as the cards and what is said at the spine let them; then between those; then,
  // where that is too few, through what is said, which stands over them.
  const steps = Array.from({ length: 41 }, (_, i) => (i % 2 ? (i + 1) / 2 : -i / 2));
  const linesOf = (side: LiveSide) => {
    const at = (k: number) => half(middle[side] + (side === 'above' ? k : -k) * PITCH);
    const off = (v: number) => (side === 'above' ? v - edge.above : edge.below - v);
    const clear = (v: number) =>
      side === 'above' ? v <= y - DISC - OVER - PITCH + 1 : v >= row.below + SAID_CLEAR;
    const fits = (v: number) => (side === 'above' ? v <= y - DISC - PITCH : v >= foot + 2);
    const between = steps.slice(1).map((k) => k - 0.5 * Math.sign(k));
    const all = [...steps.slice(1), ...between].map(at).filter((v) => off(v) >= 24);
    return [at(0), ...all.filter(clear), ...all.filter((v) => fits(v) && !clear(v))];
  };
  const lines = { above: linesOf('above'), below: linesOf('below') };
  for (const side of ['above', 'below'] as const) {
    const talks = order.filter((name) =>
      byGroup.some((a) => a.to === name && boxes.get(a.group!)!.side === side),
    );
    const held = new Set<number>();
    const lane = (name: P, q: number) => {
      held.add(q);
      lanes[`${side} ${name}`] = q;
    };
    for (const name of talks) {
      const was = kept?.lanes[`${side} ${name}`];
      if (was !== undefined && !held.has(was) && was < lines[side].length) lane(name, was);
    }
    for (const name of [...talks].sort(
      (p, q) => Number(q === spec.core) - Number(p === spec.core),
    )) {
      if (lanes[`${side} ${name}`] !== undefined) continue;
      const free = lines[side].findIndex((_, q) => !held.has(q));
      lane(name, Math.max(0, free));
    }
  }

  // ---------- The routes ----------
  /** The gaps between columns; with one column, the map's margins. */
  const gutter = (g: LiveGroupBox<S>, to: number) => {
    const gaps =
      columns === 1
        ? [SIDE / 2, width - SIDE / 2]
        : [g.column - 1, g.column]
            .filter((c) => c >= 0 && c < columns - 1)
            .map((c) => (right(c) + left(c + 1)) / 2);
    return gaps.sort((p, q) => Math.abs(p - to) - Math.abs(q - to))[0]!;
  };
  interface Laid {
    ask: Ask<P, S>;
    points: Point[];
    label: LiveRoute['label'];
    /** Where it comes from as it joins its participant's line: left, right, or straight. */
    joins?: string;
  }
  const fromGroup = (a: Ask<P, S>): Laid => {
    const g = boxes.get(a.group!)!;
    const to = participants[a.to];
    const { side } = g;
    const dir = side === 'above' ? 1 : -1;
    const lane = lanes[`${side} ${a.to}`]!;
    const at = lines[side][lane]!;
    const tx = half(to.x);
    const end = { x: tx, y: side === 'above' ? to.top : to.bottom };
    const k = ports.get(a.key)!;
    const px = half(g.x + g.width / 2 + k * PORT);
    const from = side === 'above' ? g.y + g.height : g.y;
    // The core's words stand beside it: what is said to it from below, right under its disc.
    const label =
      side === 'below' && to.beside
        ? { row: `${side} ${a.to}`, x: tx, y: to.bottom + SAID, from: SIDE, to: width - SIDE }
        : { row: side, x: tx, y: row[side], from: SIDE, to: width - SIDE };
    // The row by the spine: out of the card, along the line, into the participant.
    if (from === edge[side]) {
      const x = k === 0 && Math.abs(px - tx) <= STRAIGHT ? tx : px;
      const p0 = { x, y: from + dir * 4 };
      const points = x === tx ? [p0, end] : [p0, { x, y: at }, { x: tx, y: at }, end];
      return {
        ask: a,
        points,
        label,
        joins: x === tx ? 'straight' : x < tx ? 'left' : 'right',
      };
    }
    // A row further out: between the rows to the gap beside its column, and along that.
    const off = IN_ROW_GAP[lane % IN_ROW_GAP.length]!;
    const between = from + dir * (off - 0.5);
    const near = gutter(g, tx);
    const gx = Math.abs(near - tx) <= GAP / 2 ? tx : half(near) + IN_GAP[lane % IN_GAP.length]!;
    const p0 = { x: px, y: from + dir * Math.min(3, off / 2) };
    const out = [p0, { x: px, y: between }, { x: gx, y: between }];
    return {
      ask: a,
      points: gx === tx ? [...out, end] : [...out, { x: gx, y: at }, { x: tx, y: at }, end],
      label,
      joins: gx === tx ? 'straight' : gx < tx ? 'left' : 'right',
    };
  };

  /** The routes over the discs, by their line: two share one where they do not meet. */
  const over = new Map<number, [number, number][]>();
  const onSpine = (a: Ask<P, S>): Laid => {
    const [p, q] = [participants[a.from!], participants[a.to]];
    const [i, j] = [order.indexOf(a.from!), order.indexOf(a.to)];
    const next = order.slice(i + 1, j).every((name) => participants[name].hidden);
    if (next) {
      const [x1, x2] = [p.x + p.r, q.x - q.r];
      // What is said on it after the core's words, which stand on the same line.
      const said = p.beside ? BESIDE - 8 : 0;
      return {
        ask: a,
        points: [
          { x: x1 + TIP_GAP, y: half(y) },
          { x: x2 - TIP_GAP, y: half(y) },
        ],
        label: {
          row: a.key,
          x: (x1 + said + x2) / 2,
          y: half(y),
          from: x1 + said + 12,
          to: x2 - 12,
        },
      };
    }
    const free = (k: number) =>
      (over.get(k) ?? []).every(([from, to]) => to <= p.x + 8 || from >= q.x - 8);
    const was = kept?.lanes[a.key];
    let k = was !== undefined && free(was) ? was : 0;
    while (!free(k)) k++;
    over.set(k, [...(over.get(k) ?? []), [p.x, q.x]]);
    lanes[a.key] = k;
    const at = half(y - DISC - OVER - k * SAID_PITCH);
    const [x1, x2] = [half(p.x), half(q.x)];
    return {
      ask: a,
      points: [
        { x: x1, y: p.top },
        { x: x1, y: at },
        { x: x2, y: at },
        { x: x2, y: q.top },
      ],
      label: { row: a.key, x: (x1 + x2) / 2, y: at, from: x1 + 14, to: x2 - 14 },
    };
  };
  const byKey = (p: Ask<P, S>, q: Ask<P, S>) => p.key.localeCompare(q.key);
  const spineAsks = [...asks.values()].filter((a) => a.group === undefined).sort(byKey);
  const laid = [
    ...byGroup.sort(byKey).map(fromGroup),
    // Those that kept their line over the discs before the new ones.
    ...[
      ...spineAsks.filter((a) => kept?.lanes[a.key] !== undefined),
      ...spineAsks.filter((a) => kept?.lanes[a.key] === undefined),
    ].map(onSpine),
  ];
  // Lines that join from more than one way meet in a T, as drawn; from one way they turn together.
  const ways = new Map<string, Set<string>>();
  const joint = (l: Laid) => `${boxes.get(l.ask.group ?? '')?.side} ${l.ask.to}`;
  for (const l of laid)
    if (l.joins) ways.set(joint(l), (ways.get(joint(l)) ?? new Set()).add(l.joins));
  const routes = laid
    .map(({ ask: a, points, label, joins }): LiveRoute<P, S> => {
      const joined =
        joins !== undefined &&
        joins !== 'straight' &&
        ways.get(joint({ ask: a, points, label }))!.size > 1;
      const { path, length } = rounded(points, joined);
      const newest = a.wires.at(-1);
      const station = newest && [newest.from, newest.to].find((e) => stationNames.has(e));
      const [first, second] = [points[0]!, points[1]!];
      const [last, last2] = [points.at(-1)!, points.at(-2)!];
      return {
        key: a.key,
        kind: a.group !== undefined ? 'group' : 'spine',
        ...(a.group !== undefined ? { group: a.group } : {}),
        ...(station ? { station: station as S } : {}),
        ends: [a.from ?? 'group', a.to],
        wires: a.wires.map((w) => w.id),
        ...(newest ? { newest: newest.at } : {}),
        holds: a.wires.some((w) => w.holds),
        points,
        path,
        length,
        ...(joined ? { joined: true as const } : {}),
        start: { ...first, angle: angle(second, first) },
        end: { ...last, angle: angle(last2, last) },
        label,
      };
    })
    .sort((p, q) => p.key.localeCompare(q.key));

  return {
    width: input.width,
    height: input.height,
    map: { width, height },
    tall,
    spine: { y, x1: xs[0]!, x2: xs[n - 1]!, participants },
    groups,
    routes,
    left: out,
    kept: {
      places: Object.fromEntries(groups.map((g) => [g.key, { side: g.side, place: g.place }])),
      ports: Object.fromEntries([...ports].sort(([p], [q]) => p.localeCompare(q))),
      lanes: Object.fromEntries(Object.entries(lanes).sort(([p], [q]) => p.localeCompare(q))),
    },
  };
}
