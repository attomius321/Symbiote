// Live's first view (V112c, decision 1168) and the layout's `kept` across a reload (1169). The view
// is at 100 %: the canvas's text is the page's, and scaled (0.96 fitted both rows at 1440 × 900)
// Chromium set its letters unevenly ("con flict", V37's trap). It centres both rows of groups and
// the spine — the layout's frame with nothing in it, so a group arriving below moves nothing —
// when they fit, and starts at the top when they do not: at 1440 × 900 a group below the spine
// shows all but its last 30 px until the canvas is panned. A canvas narrower than the frame starts
// at its left (V112e, decision 1183): centred, it cut slot 1 by 84 px at 800 × 900.
import type { LiveKept, LiveLayout } from './live-layout.js';
import { liveLayout } from './live-layout.js';
import type { LiveSpec } from './live-spec.js';

/** Above the first row: its tabs stand 12 px over its top, which is 24 px from the frame's. */
const ABOVE = 12;
/** Under the second row: the frame's own margin. */
const BELOW = 24;

export interface LiveViewport {
  x: number;
  y: number;
  zoom: number;
}

/** The frame a view fits at `width`: both rows and `spec`'s spine, tabs included. */
export function liveFrame(
  spec: LiveSpec,
  width: number,
): { x: number; y: number; width: number; height: number } {
  const { bounds } = liveLayout(spec, { width, groups: [], wires: [] });
  return {
    x: bounds.x,
    y: bounds.y + ABOVE,
    width: bounds.width,
    height: bounds.height - ABOVE - BELOW,
  };
}

/** The first view of `frame` in a canvas of `width` × `height`: see the file's head. */
export function liveView(
  frame: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
): LiveViewport {
  // Narrower than the frame (a narrow window, V112e's decision 1183): from its left, slot 1 whole.
  const x = frame.width <= width ? (width - frame.width) / 2 - frame.x : -frame.x;
  const y = frame.height <= height ? (height - frame.height) / 2 - frame.y : -frame.y;
  return { x: Math.round(x), y: Math.round(y), zoom: 1 };
}

/** What a reload takes back: the kept places at the scale they were laid out at. */
interface Stored {
  scale: LiveLayout['scale'];
  kept: LiveKept;
}

/**
 * The layout's `kept` the tab holds for `scale`, under the spec's key (decision 1169; 1239): whole at the same scale; at another, the slots
 * alone (the routes are laid out afresh, as at a first load at that width). None when storage is
 * blocked or holds nothing readable.
 */
export function readKept(
  spec: Pick<LiveSpec, 'stored'>,
  scale: LiveLayout['scale'],
): LiveKept | undefined {
  let text: string | null;
  try {
    text = window.sessionStorage.getItem(spec.stored.kept);
  } catch {
    return undefined;
  }
  if (!text) return undefined;
  try {
    const stored = JSON.parse(text) as Partial<Stored>;
    const kept = stored.kept;
    if (!kept || typeof kept.slots !== 'object' || typeof kept.routes !== 'object')
      return undefined;
    return stored.scale === scale ? kept : { slots: kept.slots, routes: {} };
  } catch {
    return undefined;
  }
}

/** Keeps the last layout's `kept` in the tab's session under the spec's key; nothing where blocked. */
export function writeKept(
  spec: Pick<LiveSpec, 'stored'>,
  scale: LiveLayout['scale'],
  kept: LiveKept,
): void {
  try {
    window.sessionStorage.setItem(
      spec.stored.kept,
      JSON.stringify({ scale, kept } satisfies Stored),
    );
  } catch {
    // Storage blocked: a reload gives slots again in start order.
  }
}
