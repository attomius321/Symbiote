// What a click on Live's canvas picks (V112d, decision 1173): a group, one of its stations, a
// participant on the spine, or Hive when nothing else is. A pick and a hover mark the canvas by a
// class on the picked nodes and on the lit route's edge, every other node and edge the same object
// (decision 1175), so React Flow draws only those again and nothing is laid out (1159). The tab
// keeps the pick and the view, so Live opened again ("← Live", Back, a reload) is as it was. Pure
// but for the tab's storage, which may be blocked.
import type { LiveShared, LiveStation } from '@symbiote/core';
import type { LiveRoute } from './live-layout.js';

export type LivePick =
  | { kind: 'hive' }
  | { kind: 'group'; key: string; station?: LiveStation }
  | { kind: 'participant'; name: Exclude<LiveShared, 'hive'> };

/** Hive: picked when nothing else is. */
export const HIVE_PICK: LivePick = { kind: 'hive' };

/** A participant's pick: Hive's is Hive. */
export const participantPick = (name: LiveShared): LivePick =>
  name === 'hive' ? HIVE_PICK : { kind: 'participant', name };

/** What a click on the node `id` picks (`live-flow.ts`'s ids); the spine's own nodes pick Hive. */
export function pickOfNode(id: string): LivePick {
  if (id.startsWith('g:')) return { kind: 'group', key: id.slice(2) };
  if (id.startsWith('s:')) {
    const at = id.lastIndexOf(':');
    return { kind: 'group', key: id.slice(2, at), station: id.slice(at + 1) as LiveStation };
  }
  if (id.startsWith('p:')) return participantPick(id.slice(2) as LiveShared);
  return HIVE_PICK;
}

/** What a click on a route picks: the station it leaves; on the spine, the participant it starts from. */
export function pickOfRoute(
  route: Pick<LiveRoute, 'kind' | 'group' | 'station' | 'ends'>,
): LivePick {
  if (route.group !== undefined) {
    return route.kind === 'station' && route.station
      ? { kind: 'group', key: route.group, station: route.station }
      : { kind: 'group', key: route.group };
  }
  const [from] = route.ends;
  return from === 'group' ? HIVE_PICK : participantPick(from as LiveShared);
}

/** The pick while it is drawn: a group gone gives Hive, a station gone its group. */
export function pickDrawn(
  pick: LivePick,
  groups: readonly { key: string; stations: readonly { name: LiveStation }[] }[],
): LivePick {
  if (pick.kind !== 'group') return pick;
  const group = groups.find((g) => g.key === pick.key);
  if (!group) return HIVE_PICK;
  if (pick.station && !group.stations.some((s) => s.name === pick.station)) {
    return { kind: 'group', key: pick.key };
  }
  return pick;
}

/** The ids of the nodes a pick marks: the group and its station, the participant, Hive's. */
function pickedIds(pick: LivePick): Set<string> {
  switch (pick.kind) {
    case 'hive':
      return new Set(['p:hive']);
    case 'participant':
      return new Set([`p:${pick.name}`]);
    case 'group':
      return new Set([`g:${pick.key}`, ...(pick.station ? [`s:${pick.key}:${pick.station}`] : [])]);
  }
}

/** The class of a picked node and of the lit route's edge (Live.css). */
const PICKED = 'live-picked';
const LIT = 'live-lit';

/**
 * The nodes and edges with the pick's marks (`picked`, null: none shown) and the lit route's
 * (`lit`, its key): those get a class, every other node and edge is given back as it was.
 */
export function decorateLive<
  N extends { id: string; className?: string },
  E extends { id: string; className?: string; data?: object },
>(
  nodes: readonly N[],
  edges: readonly E[],
  picked: LivePick | null,
  lit: string | null,
): { nodes: N[]; edges: E[] } {
  const ids = picked ? pickedIds(picked) : new Set<string>();
  const litId = lit === null ? null : `r:${lit}`;
  return {
    nodes: nodes.map((n) => (ids.has(n.id) ? { ...n, className: PICKED } : n)),
    // The lit edge's data says so too: its chip is drawn outside the edge's element.
    edges: edges.map((e) =>
      e.id === litId
        ? { ...e, className: LIT, ...(e.data ? { data: { ...e.data, lit: true } } : {}) }
        : e,
    ),
  };
}

/** What the tab keeps: the pick, and the view with the canvas's size it was taken at. */
export interface LiveKeptView {
  pick: LivePick;
  view?: { x: number; y: number; zoom: number; width: number; height: number };
}

/** Where the tab keeps it, beside the layout's `kept` (decision 1169). */
const KEY = 'symbiote-live-view';

const isPick = (pick: unknown): pick is LivePick => {
  const p = pick as Partial<{ kind: string; key: unknown; name: unknown; station: unknown }>;
  if (p?.kind === 'hive') return true;
  if (p?.kind === 'participant') return typeof p.name === 'string';
  if (p?.kind === 'group') {
    return typeof p.key === 'string' && (p.station === undefined || typeof p.station === 'string');
  }
  return false;
};

/** The pick and the view the tab keeps; null when it keeps none, or storage is blocked. */
export function readLiveView(): LiveKeptView | null {
  let text: string | null;
  try {
    text = window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    const kept = JSON.parse(text) as Partial<LiveKeptView>;
    if (!isPick(kept.pick)) return null;
    const v = kept.view;
    const view =
      v && [v.x, v.y, v.zoom, v.width, v.height].every((n) => typeof n === 'number')
        ? { view: v }
        : {};
    return { pick: kept.pick, ...view };
  } catch {
    return null;
  }
}

/** Keeps the pick and the view in the tab; nothing where storage is blocked. */
export function writeLiveView(kept: LiveKeptView): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Storage blocked: Live opens on Hive and its first view.
  }
}

/** The view to take back in a canvas of `width` × `height`; null: the first view (1168). */
export function keptViewport(
  kept: LiveKeptView | null,
  width: number,
  height: number,
): { x: number; y: number; zoom: number } | null {
  const view = kept?.view;
  if (!view || view.width !== width || view.height !== height) return null;
  return { x: view.x, y: view.y, zoom: view.zoom };
}
