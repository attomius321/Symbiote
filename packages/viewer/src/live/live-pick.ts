// What a click on Live's canvas picks (V112d, decision 1173): a group, one of its stations, a
// participant on the spine, or the core (Hive's Hive) when nothing else is. A pick and a hover
// mark the canvas by a class on the picked nodes and on the lit route's edge, every other node and
// edge the same object (decision 1175), so React Flow draws only those again and nothing is laid
// out (1159). The tab keeps the pick and the view, so Live opened again ("← Live", Back, a reload)
// is as it was. Pure but for the tab's storage, which may be blocked.
//
// The core is the mode's (V117a, decision 1227): in memory its pick is `CORE_PICK`, and the tab
// keeps it as the spec's `storedCore` (Hive's `hive`, as since V112d), so a kept view reads back.
import type { LiveLayout, LiveRoute } from './live-layout.js';
import type { LiveSpec } from './live-spec.js';

export type LivePick<P extends string = string, S extends string = string> =
  { kind: 'core' } | { kind: 'group'; key: string; station?: S } | { kind: 'participant'; name: P };

/** A pick on `LiveSpec<P, S, C>`'s canvas: a participant's is never the core's, `C`. */
export type SpecPick<P extends string, S extends string, C extends P> = LivePick<Exclude<P, C>, S>;

/** The core: picked when nothing else is. */
export const CORE_PICK: { kind: 'core' } = { kind: 'core' };

/** A participant's pick: the core's is the core. */
export const participantPick = <P extends string, S extends string, C extends P>(
  spec: LiveSpec<P, S, C>,
  name: P,
): SpecPick<P, S, C> =>
  name === spec.core ? CORE_PICK : { kind: 'participant', name: name as Exclude<P, C> };

/**
 * What a click on the node `id` picks (`live-flow.ts`'s ids); the spine's own nodes pick the core.
 */
export function pickOfNode<P extends string, S extends string, C extends P>(
  spec: LiveSpec<P, S, C>,
  id: string,
): SpecPick<P, S, C> {
  if (id.startsWith('g:')) return { kind: 'group', key: id.slice(2) };
  if (id.startsWith('s:')) {
    const at = id.lastIndexOf(':');
    return { kind: 'group', key: id.slice(2, at), station: id.slice(at + 1) as S };
  }
  if (id.startsWith('p:')) return participantPick(spec, id.slice(2) as P);
  return CORE_PICK;
}

/** What a click on a route picks: its station; on the spine, the participant it starts from. */
export function pickOfRoute<P extends string, S extends string, C extends P>(
  spec: LiveSpec<P, S, C>,
  route: Pick<LiveRoute<P, S>, 'kind' | 'group' | 'station' | 'ends'>,
): SpecPick<P, S, C> {
  if (route.group !== undefined) {
    return route.station
      ? { kind: 'group', key: route.group, station: route.station }
      : { kind: 'group', key: route.group };
  }
  const [from] = route.ends;
  return from === 'group' ? CORE_PICK : participantPick(spec, from);
}

/** The pick while it is drawn: a group gone gives the core, a station gone its group. */
export function pickDrawn<P extends string, S extends string>(
  pick: LivePick<P, S>,
  groups: readonly { key: string; stations: readonly { name: string }[] }[],
): LivePick<P, S> {
  if (pick.kind !== 'group') return pick;
  const group = groups.find((g) => g.key === pick.key);
  if (!group) return CORE_PICK;
  if (pick.station && !group.stations.some((s) => s.name === pick.station)) {
    return { kind: 'group', key: pick.key };
  }
  return pick;
}

/** Where a pick stands on the map; none for the core, whose place is its middle. */
export function pickBox<P extends string, S extends string>(
  layout: Pick<LiveLayout<P, S>, 'groups' | 'spine'>,
  pick: LivePick<P, S>,
): { x: number; y: number; width: number; height: number } | null {
  if (pick.kind === 'group') return layout.groups.find((g) => g.key === pick.key) ?? null;
  if (pick.kind !== 'participant') return null;
  const { x, y, r, words, top, bottom } = layout.spine.participants[pick.name];
  return { x: x - words / 2, y: Math.min(top, y - r), width: words, height: bottom - top };
}

/** The side of the canvas the details open at (V119): the one what is picked is not at. */
export function pickSide<P extends string, S extends string>(
  layout: Pick<LiveLayout<P, S>, 'groups' | 'spine' | 'map'>,
  pick: LivePick<P, S>,
): 'left' | 'right' {
  const box = pickBox(layout, pick);
  return box && box.x + box.width / 2 > layout.map.width / 2 + 1 ? 'left' : 'right';
}

/** The ids of the nodes a pick marks: the group and its station, the participant, the core's. */
function pickedIds(spec: Pick<LiveSpec, 'core'>, pick: LivePick): Set<string> {
  switch (pick.kind) {
    case 'core':
      return new Set([`p:${spec.core}`]);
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
  spec: Pick<LiveSpec, 'core'>,
  nodes: readonly N[],
  edges: readonly E[],
  picked: LivePick | null,
  lit: string | null,
): { nodes: N[]; edges: E[] } {
  const ids = picked ? pickedIds(spec, picked) : new Set<string>();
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
export interface LiveKeptView<P extends string = string, S extends string = string> {
  pick: LivePick<P, S>;
  view?: { x: number; y: number; zoom: number; width: number; height: number };
}

/** A kept pick, the core's as the spec keeps it; null: not a pick. */
const pickOf = <P extends string, S extends string>(
  spec: Pick<LiveSpec, 'storedCore'>,
  pick: unknown,
): LivePick<P, S> | null => {
  const p = pick as Partial<{ kind: string; key: unknown; name: unknown; station: unknown }>;
  if (p?.kind === spec.storedCore) return CORE_PICK;
  if (p?.kind === 'participant')
    return typeof p.name === 'string' ? (pick as LivePick<P, S>) : null;
  if (p?.kind === 'group') {
    return typeof p.key === 'string' && (p.station === undefined || typeof p.station === 'string')
      ? (pick as LivePick<P, S>)
      : null;
  }
  return null;
};

/**
 * The pick and the view the tab keeps, under the spec's key (decision 1169; 1239), beside the
 * layout's `kept`; null when it keeps none, or storage is blocked.
 */
export function readLiveView<P extends string, S extends string>(
  spec: Pick<LiveSpec, 'storedCore' | 'stored'>,
): LiveKeptView<P, S> | null {
  let text: string | null;
  try {
    text = window.sessionStorage.getItem(spec.stored.view);
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    const kept = JSON.parse(text) as Partial<LiveKeptView>;
    const pick = pickOf<P, S>(spec, kept.pick);
    if (!pick) return null;
    const v = kept.view;
    const view =
      v && [v.x, v.y, v.zoom, v.width, v.height].every((n) => typeof n === 'number')
        ? { view: v }
        : {};
    return { pick, ...view };
  } catch {
    return null;
  }
}

/**
 * Keeps the pick and the view in the tab, the core's as the spec keeps it; nothing where storage is
 * blocked.
 */
export function writeLiveView<P extends string, S extends string>(
  spec: Pick<LiveSpec, 'storedCore' | 'stored'>,
  kept: LiveKeptView<P, S>,
): void {
  const pick = kept.pick.kind === 'core' ? { kind: spec.storedCore } : kept.pick;
  try {
    window.sessionStorage.setItem(spec.stored.view, JSON.stringify({ ...kept, pick }));
  } catch {
    // Storage blocked: Live opens on the core and its first view.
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
