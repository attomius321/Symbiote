// Live's one edge (V112c, V119): a route as the layout drew it, in its newest wire's colour, bright
// for 30 s and paler after (decision 1165), with an open tip at the end its newest wire arrives at;
// what was just said on it, at its participant (decision 1167; at its card before V119); and a pulse
// for each wire the page has just been told of (decision 1166): a dot of zero length on the route's
// own path, moved once by `stroke-dashoffset`, so reduced motion stops it in CSS alone.
import { EdgeLabelRenderer, type Edge, type EdgeProps } from '@xyflow/react';
import { createContext, useContext } from 'react';
import { FEED_ICONS } from '../overview/parts.js';
import { ageWords } from './live-age.js';
import type { LiveChip, LiveWireData } from './live-flow.js';
import { useSecond } from './useSecond.js';

/** The wires pulsing now, by id: the canvas adds a new wire's and takes it out once it ran. */
export const LivePulses = createContext<ReadonlySet<string>>(new Set());

/**
 * What the words on a wire tell the canvas (V112d): the pointer over them (their route lit, its
 * hover card) or off them, a click (its route's station picked). One object for the page's life.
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

/** An open tip at `at`, pointing the way a wire arrives: 7 px back, 5 px to each side. */
function tipPath({ x, y, angle }: { x: number; y: number; angle: number }): string {
  const a = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  const back = (side: 1 | -1) => `${x - 7 * cos - 5 * side * sin} ${y - 7 * sin + 5 * side * cos}`;
  return `M${back(1)}L${x} ${y}L${back(-1)}`;
}

/** What was just said on a route: its words, how long ago; an icon alone when folded. */
function Chip({ chip, lit }: { chip: LiveChip; lit: boolean }) {
  const now = useSecond();
  const actions = useContext(LiveChipActions);
  const Icon = FEED_ICONS[chip.icon];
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
      {chip.folded ? (
        <Icon />
      ) : (
        <>
          <span
            className="live-chip-words"
            style={chip.cut !== undefined ? { maxWidth: chip.cut } : undefined}
          >
            {chip.words}
          </span>
          <span className="live-chip-age">{ageWords(chip.at, now)}</span>
        </>
      )}
    </div>
  );
}

export function WireEdge({ id, data }: EdgeProps<Edge<LiveWireData>>) {
  const pulsing = useContext(LivePulses);
  if (!data) return null;
  // Lit by a hover on it or on its words (`decorateLive`).
  const lit = data.lit === true;
  const { kind, path, trace, tone, phase, holds, arrow, tipped, chip, wires, moved } = data;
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
        // No wire on it now: a quiet group's line to the core.
        {...(wires.length === 0 ? { 'data-quiet': '' } : {})}
      >
        {wires.length > 0 && <path className="live-wire-hit" d={path} />}
        {/* Drawn anew where its card went: it comes in once the card is there. Lit, all of it: the
            part it shares with others too, which one of them draws for all. */}
        <g key={moved ?? 0} {...(moved ? { className: 'live-wire-came' } : {})}>
          <path className="live-wire-trace" d={lit ? path : trace} />
          {arrow && (lit || !tipped) && (
            <path className="live-wire-tip" d={tipPath(arrow === 'end' ? data.end : data.start)} />
          )}
        </g>
        {wires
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
