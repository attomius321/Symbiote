import { memo } from 'react';
import type { LaneRow } from './lanes.js';
import { tip } from '../ui/tip.js';

/** Every row of the commits' table is this tall, so rows can be placed by number: a control's height
 * (V119; 24 px since V87, decision 761). */
export const ROW_HEIGHT = 28;

/** The lanes' column (V119): its room before the first lane, and on both sides of them together. */
export const GRAPH_START = 11;
export const GRAPH_ROOM = 20;

/** The middle of a lane, from the column's left edge. */
export const laneAt = (lane: number, spacing: number): number =>
  GRAPH_START + spacing / 2 + lane * spacing;

/** HEAD's ring, which the lines stop at: it is hollow, on whatever ground the row has. */
const HEAD_RING = 5;

/** `lane-0` is the current branch's accent; others cycle through six colors. */
const laneClass = (lane: number) => `lane-${lane === 0 ? 0 : ((lane - 1) % 6) + 1}`;

/**
 * A line between a lane at the row's edge (its top or its foot) and a dot in another lane: down its own
 * lane, then across. At HEAD's ring it ends at the ring's shoulder, on the lane's side.
 */
const bend = (x: number, edge: number, cx: number, head: boolean) => {
  const mid = ROW_HEIGHT / 2;
  const side = Math.sign(x - cx);
  const away = Math.sign(edge - mid);
  const [ex, ey] = head ? [cx + side * 3.4, mid + away * 3.7] : [cx, mid];
  const across = head ? ex + side * 5 : cx;
  return `M${x} ${edge}C${x} ${mid + away * 4} ${across} ${mid + away * (head ? 6.5 : 8)} ${ex} ${ey}`;
};

/**
 * One row's slice of the commit graph: lines passing by, lines from its children into its dot
 * and from its dot to its parents, and arrows for lines too long to draw (a click goes to the
 * other end). Each row draws itself alone: lanes never move sideways between rows.
 */
export const GraphCell = memo(function GraphCell({
  row,
  index,
  spacing,
  width,
  head,
  fork = false,
  onJump,
}: {
  row: LaneRow;
  /** The row's number, to say how far an arrow goes. */
  index: number;
  spacing: number;
  width: number;
  /** HEAD's commit: its dot is a ring, so it stands out. */
  head: boolean;
  /** The fork point of two diverged picks (V10c): a dashed ring. */
  fork?: boolean;
  onJump: (row: number) => void;
}) {
  const h = ROW_HEIGHT;
  const mid = h / 2;
  const x = (lane: number) => laneAt(lane, spacing);
  const cx = x(row.lane);
  // Where the lines from above and to below meet the dot.
  const over = head ? mid - HEAD_RING : mid;
  const under = head ? mid + HEAD_RING : mid;
  // Arrows lean towards the next lane, clear of any line in the dot's own.
  const ax = cx + Math.min(spacing * 0.6, 7);
  const lane = laneClass(row.lane);
  return (
    <svg className="graph" width={width} height={h} aria-hidden="true">
      {row.through.map((l) => (
        <path key={`t${l}`} className={laneClass(l)} d={`M${x(l)} 0V${h}`} />
      ))}
      {row.from.map((l) => (
        <path
          key={`f${l}`}
          className={laneClass(l)}
          d={l === row.lane ? `M${cx} 0V${over}` : bend(x(l), 0, cx, head)}
        />
      ))}
      {row.to.map((l, i) => (
        <path
          key={`o${i}`}
          // A line that joins one passing by keeps its own colour; a lane opened here has its own.
          className={row.through.includes(l) ? lane : laneClass(l)}
          d={l === row.lane ? `M${cx} ${under}V${h}` : bend(x(l), h, cx, head)}
        />
      ))}
      {row.down.map((target, i) => (
        <Arrow
          key={`d${i}`}
          className={lane}
          d={`M${cx} ${under}L${ax} ${h - 2}M${ax - 3} ${h - 6}L${ax} ${h - 2}L${ax + 2} ${h - 7}`}
          title={
            target >= 0
              ? `Its parent is ${target - index} rows below: click to go there`
              : 'Its parent is below the commits listed'
          }
          onClick={target >= 0 ? () => onJump(target) : undefined}
        />
      ))}
      {row.up.map((child, i) => (
        <Arrow
          key={`u${i}`}
          className={lane}
          d={`M${cx} ${over}L${ax} 2M${ax - 3} 6L${ax} 2L${ax + 2} 7`}
          title={`A child is ${index - child} rows above: click to go there`}
          onClick={() => onJump(child)}
        />
      ))}
      {fork && <circle className="fork-ring" cx={cx} cy={mid} r={head ? 9 : 7.5} />}
      {head ? (
        <circle className={`commit-dot head-ring ${lane}`} cx={cx} cy={mid} r={HEAD_RING} />
      ) : (
        <circle className={`commit-dot ${lane}`} cx={cx} cy={mid} r={4} />
      )}
    </svg>
  );
});

function Arrow({
  className,
  d,
  title,
  onClick,
}: {
  className: string;
  d: string;
  title: string;
  onClick: (() => void) | undefined;
}) {
  return (
    <g
      className={`arrow ${className}`}
      {...tip(title)}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
    >
      <path className="arrow-hit" d={d} />
      <path d={d} />
    </g>
  );
}
