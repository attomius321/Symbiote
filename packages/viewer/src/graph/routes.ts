// The ways of the picked symbol's lines (V119, amending decision 836): drawn above every card, they go
// around the cards between, never through their words, and from the side that faces the other end.
import { GROUP_PAD, RAISED_EDGE_Z, type FlowEdge, type FlowNode } from './flow.js';

/** A line passes a card, or its file's box where the card stands at its edge, this far off. */
const CLEAR = 6;
/** One nearer than this touches it. */
const NEAR = 3;
/** The least room, along its way, in which a line turns; and how far aside asks for that. */
const TURN = { along: 12, aside: 24 };
/** From a card's corner, where a line leaves its foot or reaches its top. */
const CORNER = 16;
/** How far beside a column of cards a line comes back into it. */
const BESIDE = 22;
/** Ways are looked for again between the cards gone around, this deep. */
const DEPTH = 4;
/** A box's name: a character, and the room before it (estimates, as `nodeWidth`'s). */
const NAME = { char: 6, side: 14 };

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a line goes, all in all. */
type Heading = 'right' | 'left' | 'down' | 'up';

/** A point as a line sees it: how far along its heading, how far across. */
interface Step {
  along: number;
  across: number;
  /** Reached on a level line, past a card, not on a curve. */
  level?: true;
}

/** What a line goes around, as it sees it; `card`: whose, none for a box's name. */
interface Obstacle {
  card?: string;
  from: number;
  to: number;
  low: number;
  high: number;
}

/** All of them for one heading, by where they start; `longest`: how far one goes along it at most. */
interface Field {
  list: readonly Obstacle[];
  longest: number;
}

/** What one line goes around: a field without the two cards it joins. */
interface Around extends Field {
  ends: readonly [string, string];
}

/** Where a layout's nodes are on the canvas, and what stands in a line's way there. */
export interface Places {
  rects: ReadonlyMap<string, Rect>;
  /** The box each card is in. */
  boxes: ReadonlyMap<string, string>;
  fields: Readonly<Record<Heading, Field>>;
  /** The ways found so far: the canvas asks again whenever the view starts or ends a move. */
  found: Map<string, string | null>;
}

/** Once for a layout, of its own nodes: neither a pick nor a mark moves one. */
export function placesOf(nodes: readonly FlowNode[]): Places {
  const rects = new Map<string, Rect>();
  const boxes = new Map<string, string>();
  const right: Obstacle[] = [];
  const down: Obstacle[] = [];
  // A box comes before what is in it, as React Flow wants them.
  for (const node of nodes) {
    const parent = 'parentId' in node ? node.parentId : undefined;
    const box = parent === undefined ? undefined : rects.get(parent);
    const { width, height } = node;
    const x = node.position.x + (box?.x ?? 0);
    const y = node.position.y + (box?.y ?? 0);
    rects.set(node.id, { x, y, width, height });
    if (node.type === 'file' || node.type === 'project') {
      const name = node.type === 'file' ? (node.data.local ?? node.data.label) : node.data.name;
      const to = x + Math.min(width, 2 * NAME.side + name.length * NAME.char);
      right.push({ from: x, to, low: y, high: y + GROUP_PAD.top });
      continue;
    }
    if (parent !== undefined) boxes.set(node.id, parent);
    // At its box's edge the box ends the card: no line fits between them, nor through its name.
    const edge = (at: number, of: number | undefined, pad: number) =>
      of !== undefined && Math.abs(at - of) <= pad ? of : at;
    const ends = { right: x + width, foot: y + height };
    right.push({
      card: node.id,
      from: x,
      to: ends.right,
      low: edge(y, box?.y, GROUP_PAD.top),
      high: edge(ends.foot, box && box.y + box.height, GROUP_PAD.bottom),
    });
    down.push({
      card: node.id,
      from: y,
      to: ends.foot,
      low: edge(x, box?.x, GROUP_PAD.side),
      high: edge(ends.right, box && box.x + box.width, GROUP_PAD.side),
    });
  }
  const back = (all: Obstacle[]) => all.map((o) => ({ ...o, from: -o.to, to: -o.from }));
  const field = (all: Obstacle[]): Field => ({
    list: all.sort((p, q) => p.from - q.from),
    longest: all.reduce((most, o) => Math.max(most, o.to - o.from), 0),
  });
  return {
    rects,
    boxes,
    fields: {
      left: field(back(right)),
      right: field(right),
      up: field(back(down)),
      down: field(down),
    },
    found: new Map(),
  };
}

/** The picked symbol's edges (`decorateEdges`), each on its way; every other edge as it is. */
export function routeEdges(edges: readonly FlowEdge[], places: Places): FlowEdge[] {
  return edges.map((edge) => {
    if (edge.zIndex !== RAISED_EDGE_Z) return edge;
    const ends = `${edge.source}\n${edge.target}`;
    let path = places.found.get(ends);
    if (path === undefined) {
      path = routeBetween(places, edge.source, edge.target);
      places.found.set(ends, path);
    }
    return path === null ? edge : { ...edge, type: 'routed', data: { ...edge.data, path } };
  });
}

/** The path from one card to another; null where React Flow's own curve meets none. */
function routeBetween(places: Places, source: string, target: string): string | null {
  const from = places.rects.get(source);
  const to = places.rects.get(target);
  if (!from || !to) return null;
  const beside = to.x >= from.x + from.width ? 'right' : to.x + to.width <= from.x ? 'left' : null;
  const over = to.y >= from.y + from.height ? 'down' : to.y + to.height <= from.y ? 'up' : null;
  const box = places.boxes.get(source);
  const line = (heading: Heading | null) =>
    heading && lineTo(heading, from, to, { ...places.fields[heading], ends: [source, target] });
  const level = line(beside);
  // One curve to the right is what React Flow draws; one back would leave from the far side.
  const own = beside === 'right' && level?.plain;
  if (level?.trouble === 0) return own ? null : level.path;
  const upright = line(over);
  // In a column of one file, with a card between: beside the column.
  if (!level && upright && !upright.plain && box !== undefined && box === places.boxes.get(target))
    return besideColumn(from, to);
  if (upright && (!level || upright.trouble < level.trouble)) return upright.path;
  return level && !own ? level.path : null;
}

/** A line with that heading: `plain`, one curve; `trouble`, the cards it meets and turns too tight. */
function lineTo(
  heading: Heading,
  from: Rect,
  to: Rect,
  around: Around,
): { path: string; plain: boolean; trouble: number } {
  const [start, end] = endsOf(heading, from, to);
  const way = steps(start, end, around, DEPTH);
  let trouble = 0;
  let at = start;
  for (const step of way) {
    if (!step.level) {
      trouble += metOn(at, step, around).filter((o) => o.card !== undefined).length;
      const aside = Math.abs(step.across - at.across);
      if (aside > TURN.aside && step.along - at.along < TURN.along) trouble++;
    }
    at = step;
  }
  return { path: drawn(heading, start, way), plain: way.length === 1, trouble };
}

/** Where it leaves one card and reaches the other: the middles of their sides, or foot and top. */
function endsOf(heading: Heading, from: Rect, to: Rect): [Step, Step] {
  const between = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low), high);
  if (heading === 'right' || heading === 'left') {
    const middle = (r: Rect) => r.y + r.height / 2;
    const [start, end] =
      heading === 'right' ? [from.x + from.width, to.x] : [-from.x, -to.x - to.width];
    return [
      { along: start, across: middle(from) },
      { along: end, across: middle(to) },
    ];
  }
  const inside = (r: Rect, x: number) => between(x, r.x + CORNER, r.x + r.width - CORNER);
  const leaves = inside(from, to.x + to.width / 2);
  const [start, end] =
    heading === 'down' ? [from.y + from.height, to.y] : [-from.y, -to.y - to.height];
  return [
    { along: start, across: leaves },
    { along: end, across: inside(to, leaves) },
  ];
}

/**
 * From `a` on to `b`: the points the line goes through, `b` the last. Where its curve would meet cards,
 * the row or column they stand in is passed where the nearest room is, on a level line.
 */
function steps(a: Step, b: Step, around: Around, depth: number): Step[] {
  const met = depth === 0 ? [] : metOn(a, b, around);
  if (met.length === 0) return [b];
  const ranks: { from: number; to: number }[] = [];
  for (const { from, to } of met) {
    const last = ranks.at(-1);
    if (last && from - CLEAR < last.to + CLEAR) last.to = Math.max(last.to, to);
    else ranks.push({ from, to });
  }
  const way: Step[] = [];
  let at = a;
  for (const { from, to } of ranks) {
    const across = roomAt(acrossAt(a, b, (from + to) / 2), from, to, around);
    const enter: Step = { along: Math.max(at.along, from - CLEAR), across };
    const leave: Step = { along: Math.min(b.along, to + CLEAR), across, level: true };
    way.push(...steps(at, enter, around, depth - 1), leave);
    at = leave;
  }
  way.push(...steps(at, b, around, depth - 1));
  return way;
}

/** How far across the curve from `a` to `b` is there: level at both ends, as React Flow draws it. */
function acrossAt(a: Step, b: Step, along: number): number {
  if (b.along <= a.along) return b.across;
  const share = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along)));
  // At `t` the curve is t³ − 1.5t² + 1.5t of the way along: with u = t − ½, u³ + ¾u = share − ½.
  const half = (share - 0.5) / 2;
  const root = Math.sqrt(half * half + 1 / 64);
  const t = 0.5 + Math.cbrt(half + root) + Math.cbrt(half - root);
  return a.across + (b.across - a.across) * t * t * (3 - 2 * t);
}

/** What stands from `from` to `to` along the way, in its order. */
function standing({ list, longest, ends }: Around, from: number, to: number): Obstacle[] {
  let [first, last] = [0, list.length];
  while (first < last) {
    const half = (first + last) >> 1;
    if ((list[half]?.from ?? 0) < from - longest) first = half + 1;
    else last = half;
  }
  const found: Obstacle[] = [];
  for (let i = first, o = list[i]; o && o.from < to; o = list[++i])
    if (o.to > from && o.card !== ends[0] && o.card !== ends[1]) found.push(o);
  return found;
}

/** What the curve from `a` to `b` touches, in the way's order. */
function metOn(a: Step, b: Step, around: Around): Obstacle[] {
  const low = Math.min(a.across, b.across) - NEAR;
  const high = Math.max(a.across, b.across) + NEAR;
  return standing(around, a.along - NEAR, b.along + NEAR).filter((o) => {
    // The curve stays between its ends: most cards are told apart by that alone.
    if (o.low >= high || o.high <= low) return false;
    const from = Math.max(o.from - NEAR, a.along);
    const to = Math.min(o.to + NEAR, b.along);
    if (from >= to) return false;
    const [p, q] = [acrossAt(a, b, from), acrossAt(a, b, to)];
    return Math.max(p, q) > o.low - NEAR && Math.min(p, q) < o.high + NEAR;
  });
}

/** The place nearest to `across` where nothing stands from `from` to `to`. */
function roomAt(across: number, from: number, to: number, around: Around): number {
  const taken = standing(around, from - CLEAR, to + CLEAR)
    .map((o) => ({ low: o.low - CLEAR, high: o.high + CLEAR }))
    .sort((p, q) => p.low - q.low);
  let block: { low: number; high: number } | undefined;
  for (const { low, high } of taken) {
    // Two cards 12 apart leave one line's room: where one's ends, the other's starts.
    if (block && low < block.high) block.high = Math.max(block.high, high);
    else if (block && block.high > across) break;
    else block = { low, high };
  }
  if (!block || across <= block.low || across >= block.high) return across;
  return across - block.low < block.high - across ? block.low : block.high;
}

/** From a card to another of its column, out on the right and back. */
function besideColumn(from: Rect, to: Rect): string {
  const [x1, x2] = [from.x + from.width, to.x + to.width];
  const [y1, y2] = [from.y + from.height / 2, to.y + to.height / 2];
  const out = Math.max(x1, x2) + BESIDE;
  return `M${x1},${y1} C${out},${y1} ${out},${y2} ${x2},${y2}`;
}

/** The steps as a path on the canvas: a curve to each, or a level line. */
function drawn(heading: Heading, start: Step, way: readonly Step[]): string {
  const at = (along: number, across: number) =>
    heading === 'right'
      ? `${along},${across}`
      : heading === 'left'
        ? `${-along},${across}`
        : heading === 'down'
          ? `${across},${along}`
          : `${across},${-along}`;
  let path = `M${at(start.along, start.across)}`;
  let last = start;
  for (const step of way) {
    const half = (last.along + step.along) / 2;
    const end = at(step.along, step.across);
    path += step.level ? ` L${end}` : ` C${at(half, last.across)} ${at(half, step.across)} ${end}`;
    last = step;
  }
  return path;
}
