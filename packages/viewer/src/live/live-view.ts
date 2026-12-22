// Live's view of its map (V112c, decision 1168), and the layout's `kept` across a reload (1169). The
// first view is at 100 %, from the map's top left: the canvas's text is the page's, and scaled
// Chromium set its letters unevenly ("con flict", V37's trap). The map is as large as the canvas, so
// that is all of it, but where its cards need more room (V119); then `f` shrinks it to fit.
import type { LiveKept, LiveLayout } from './live-layout.js';
import type { LiveSpec } from './live-spec.js';

export interface LiveViewport {
  x: number;
  y: number;
  zoom: number;
}

export const FIRST_VIEW: LiveViewport = { x: 0, y: 0, zoom: 1 };

/** All of the map in the canvas it was laid out for: at 100 %, or smaller and in its middle. */
export function wholeView({
  width,
  height,
  map,
}: Pick<LiveLayout, 'width' | 'height' | 'map'>): LiveViewport {
  const zoom = Math.min(1, width / map.width, height / map.height);
  return {
    x: Math.round((width - map.width * zoom) / 2),
    y: Math.round((height - map.height * zoom) / 2),
    zoom,
  };
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * The layout's `kept` the tab holds, under the spec's key (decision 1169; 1239). None when storage is
 * blocked or holds nothing readable: what an older Symbiote kept, too.
 */
export function readKept(spec: Pick<LiveSpec, 'stored'>): LiveKept | undefined {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(spec.stored.kept) ?? 'null') as unknown;
    return record(kept) && record(kept.places) && record(kept.ports) && record(kept.lanes)
      ? (kept as unknown as LiveKept)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the last layout's `kept` in the tab's session under the spec's key; nothing where blocked. */
export function writeKept(spec: Pick<LiveSpec, 'stored'>, kept: LiveKept): void {
  try {
    window.sessionStorage.setItem(spec.stored.kept, JSON.stringify(kept));
  } catch {
    // Storage blocked: a reload gives places again in the groups' order.
  }
}
