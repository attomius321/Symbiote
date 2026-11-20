// Live's one edge (V112c): a route as the layout drew it — the chamfered trace in its newest wire's
// colour, bright for 30 s and faded after (decision 1165), a pad where it leaves its group, an
// arrow at the end its newest wire arrives at — its chip at the group's end, packed in its row
// (decision 1167), and a pulse for each wire the page has just been told of (decision 1166): a dot
// of zero length on the route's own path, moved once by `stroke-dashoffset`, so reduced motion
// stops it in CSS alone.
import { EdgeLabelRenderer, type Edge, type EdgeProps } from '@xyflow/react';
import { createContext, useContext } from 'react';
import { FEED_ICONS } from '../overview/parts.js';
import { ageWords } from './live-age.js';
import type { LiveChip, LiveWireData } from './live-flow.js';
import { useSecond } from './useSecond.js';

/** The wires pulsing now, by id: the canvas adds a new wire's and takes it out once it ran. */
export const LivePulses = createContext<ReadonlySet<string>>(new Set());

/**
 * What a chip tells the canvas (V112d): the pointer over it (its route lit, its hover card) or off
 * it, a click (its route's station picked). One object for the page's life.
 */
export interface LiveChipEvents {
  enter: (route: string, box: DOMRect) => void;
  leave: (route: string) => void;
  pick: (route: string) => void;
}
export const LiveChipActions = createContext<LiveChipEvents | null>(null);

/** A pulse's speed along its route, and its least time (`cons.js`). */
const PULSE_PX_S = 260;
const PULSE_LEAST_S = 0.9;
/** How long a pulse runs along a route `length` px long, in ms. */
export const pulseMs = (length: number) => Math.max(PULSE_LEAST_S, length / PULSE_PX_S) * 1000;

/** An arrowhead with its tip at `at`, pointing the way a wire arrives (`cons.js`'s `ah`). */
function arrowPath(at: { x: number; y: number; angle: number }): string {
  const a = (at.angle * Math.PI) / 180;
  const side = (turn: number) =>
    `${(at.x + 6 * Math.cos(a + turn)).toFixed(2)},${(at.y + 6 * Math.sin(a + turn)).toFixed(2)}`;
  return `M${at.x},${at.y} L${side(Math.PI * 0.82)} L${side(-Math.PI * 0.82)} Z`;
}

/** A route's chip: its icon in its tone, its words, how long ago; its icon alone when folded. */
function Chip({ chip, lit }: { chip: LiveChip; lit: boolean }) {
  const now = useSecond();
  const actions = useContext(LiveChipActions);
  const Icon = FEED_ICONS[chip.icon];
  const age = ageWords(chip.at, now);
  // Its words, folded or cut, are the hover card's (decision 1176), which lists its route's wires.
  return (
    <div
      className="live-chip nodrag nopan"
      data-route={chip.key}
      data-tone={chip.tone}
      {...(chip.faded ? { 'data-faded': '' } : {})}
      {...(chip.folded ? { 'data-folded': '' } : {})}
      {...(lit ? { 'data-lit': '' } : {})}
      style={{
        transform: `translate(-50%, -50%) translate(${chip.x}px, ${chip.y}px)`,
        width: chip.width,
      }}
      onPointerEnter={(event) =>
        actions?.enter(chip.key, event.currentTarget.getBoundingClientRect())
      }
      onPointerLeave={() => actions?.leave(chip.key)}
      onClick={() => actions?.pick(chip.key)}
    >
      <Icon />
      {!chip.folded && (
        <>
          <span
            className="live-chip-words"
            style={chip.cut !== undefined ? { maxWidth: chip.cut } : undefined}
          >
            {chip.words}
          </span>
          <span className="live-chip-age">{age}</span>
        </>
      )}
    </div>
  );
}

export function WireEdge({ id, data }: EdgeProps<Edge<LiveWireData>>) {
  const pulsing = useContext(LivePulses);
  if (!data) return null;
  // Lit by a hover on its chip or its trace (`decorateLive`).
  const lit = data.lit === true;
  const { kind, path, tone, phase, holds, port, arrow, chip } = data;
  const duration = `${pulseMs(data.length)}ms`;
  return (
    <>
      <g
        className="live-wire"
        data-route={id.slice(2)}
        data-kind={kind}
        data-tone={tone}
        data-phase={phase}
        {...(holds ? { 'data-holds': '' } : {})}
      >
        {kind !== 'tether' && <path className="live-wire-hit" d={path} />}
        {kind !== 'tether' && <path className="live-wire-under" d={path} />}
        <path className="live-wire-trace" d={path} />
        {port && <circle className="live-wire-pad" cx={port.x} cy={port.y} r={3.5} />}
        {arrow && (
          <path
            className="live-wire-arrow"
            d={arrowPath(arrow === 'end' ? data.end : data.start)}
          />
        )}
        {data.wires
          .filter((w) => pulsing.has(w.id))
          .map((w) => (
            <path
              key={w.id}
              className="live-pulse"
              {...(w.reverse ? { 'data-reverse': '' } : {})}
              d={path}
              pathLength={100}
              data-wire={w.id}
              style={{ animationDuration: duration }}
            />
          ))}
      </g>
      {chip && (
        <EdgeLabelRenderer>
          <Chip chip={chip} lit={lit} />
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** React Flow's edge types: one object for the page's life. */
export const LIVE_EDGE_TYPES = { 'live-wire': WireEdge };
