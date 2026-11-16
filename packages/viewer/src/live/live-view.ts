// Live's first view (V112c, decision 1168) and the layout's `kept` across a reload (1169). The view
// fits both rows of groups and the spine — the layout's frame with nothing in it, so a group
// arriving below moves nothing — at most 100 %, and never under the zoom at which 13 px captions
// would be drawn under 12 px: under it, the view keeps that zoom and starts at the top.
import type { LiveKept, LiveLayout } from './live-layout.js';
import { liveLayout } from './live-layout.js';

/** The least zoom a fit takes: a 13 px caption at 12 px. */
export const LEAST_FIT = 12 / 13;
/** Above the first row: its tabs stand 12 px over its top, which is 24 px from the frame's. */
const ABOVE = 12;
/** Under the second row: the frame's own margin. */
const BELOW = 24;

export interface LiveViewport {
  x: number;
  y: number;
  zoom: number;
}

/** The frame a view fits at `width`: both rows and the spine, tabs included. */
export function liveFrame(width: number): { x: number; y: number; width: number; height: number } {
  const { bounds } = liveLayout({ width, groups: [], wires: [] });
  return {
    x: bounds.x,
    y: bounds.y + ABOVE,
    width: bounds.width,
    height: bounds.height - ABOVE - BELOW,
  };
}

/** The view that fits `frame` in a canvas of `width` × `height`: see the file's head. */
export function liveView(
  frame: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
): LiveViewport {
  const fit = Math.min(1, width / frame.width, height / frame.height);
  const zoom = Math.max(LEAST_FIT, fit);
  const x = (width - frame.width * zoom) / 2 - frame.x * zoom;
  const tall = frame.height * zoom <= height;
  const y = tall ? (height - frame.height * zoom) / 2 - frame.y * zoom : -frame.y * zoom;
  return { x: round(x), y: round(y), zoom: round(zoom, 1e4) };
}

const round = (v: number, by = 100) => Math.round(v * by) / by;

/** Where the tab keeps the last layout's `kept` (decision 1169). */
const KEY = 'symbiote-live-kept';

/** What a reload takes back: the kept places at the scale they were laid out at. */
interface Stored {
  scale: LiveLayout['scale'];
  kept: LiveKept;
}

/**
 * The layout's `kept` the tab holds for `scale`: whole at the same scale; at another, the slots
 * alone (the routes are laid out afresh, as at a first load at that width). None when storage is
 * blocked or holds nothing readable.
 */
export function readKept(scale: LiveLayout['scale']): LiveKept | undefined {
  let text: string | null;
  try {
    text = window.sessionStorage.getItem(KEY);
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

/** Keeps the last layout's `kept` in the tab's session, for a reload; nothing where blocked. */
export function writeKept(scale: LiveLayout['scale'], kept: LiveKept): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ scale, kept } satisfies Stored));
  } catch {
    // Storage blocked: a reload gives slots again in start order.
  }
}
