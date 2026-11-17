// What Live's keys pick or open (V112e, decision 1179): `j` `k` the groups in slot order, `→` `←`
// the picked group's stations then the spine, `y` what waits for the person, `↵` `r` `o` `⇧O` the
// card's jumps. Tab stays the browser's: taken, it would keep keyboard users on the canvas. Pure.
import type { LiveShared, LiveStation } from '@symbiote/core';
import type { LiveJump } from './live-card.js';
import { participantPick, type LivePick } from './live-pick.js';

/** Whether two picks are the same thing, a station of a group being the group's. */
const sameThing = (a: LivePick, b: LivePick) =>
  a.kind === b.kind &&
  (a.kind !== 'group' || (b.kind === 'group' && a.key === b.key)) &&
  (a.kind !== 'participant' || (b.kind === 'participant' && a.name === b.name));

/** A pick's place on the spine; Hive's is its own. */
const onSpine = (pick: LivePick): LiveShared | null =>
  pick.kind === 'participant' ? pick.name : pick.kind === 'hive' ? 'hive' : null;

/** The next (`j`) or previous (`k`) group, in slot order; null: nothing to move to. */
export function stepGroup(order: readonly string[], pick: LivePick, step: 1 | -1): LivePick | null {
  if (order.length === 0) return null;
  const at = pick.kind === 'group' ? order.indexOf(pick.key) : -1;
  const next = at < 0 ? (step === 1 ? 0 : order.length - 1) : at + step;
  const key = order[next];
  return key === undefined ? null : { kind: 'group', key };
}

/**
 * Along the picked group's stations, then the spine (`→`, `←`); back from the spine's first, to
 * `from`, the station the walk left its group from. Null: nothing to move to.
 */
export function stepAlong(
  pick: LivePick,
  stations: readonly LiveStation[],
  spine: readonly LiveShared[],
  step: 1 | -1,
  from?: LivePick,
): LivePick | null {
  const shared = onSpine(pick);
  if (shared !== null) {
    const at = spine.indexOf(shared);
    if (at === 0 && step === -1) return from ?? null;
    const name = spine[at + step];
    return name === undefined ? null : participantPick(name);
  }
  if (pick.kind !== 'group') return null;
  // The group, then its stations, then the spine.
  const at = pick.station === undefined ? -1 : stations.indexOf(pick.station);
  const next = at + step;
  if (next < -1) return null;
  if (next === -1) return { kind: 'group', key: pick.key };
  const station = stations[next];
  if (station !== undefined) return { kind: 'group', key: pick.key, station };
  return spine[0] === undefined ? null : participantPick(spine[0]);
}

/** The next thing that waits for the person after `pick` (`y`), round again; null: none waits. */
export function nextWaiting(waiting: readonly LivePick[], pick: LivePick): LivePick | null {
  if (waiting.length === 0) return null;
  const at = waiting.findIndex((w) => sameThing(w, pick));
  return waiting[(at + 1) % waiting.length] ?? null;
}

/** The card's jump a key opens: `↵` its terminal, `r` its Run tab, `o` its issue, `⇧O` the forge's. */
export function jumpOfKey(key: string, jumps: readonly LiveJump[]): LiveJump | null {
  const kinds: Record<string, readonly LiveJump['kind'][]> = {
    Enter: ['terminal'],
    r: ['run'],
    o: ['issue'],
    O: ['request', 'forge'],
  };
  for (const kind of kinds[key] ?? []) {
    const jump = jumps.find((j) => j.kind === kind);
    if (jump) return jump;
  }
  return null;
}

/** The key that opens `jump` among the card's `jumps`, for its hint; none for a page's. */
export function keyOfJump(jump: LiveJump, jumps: readonly LiveJump[]): string | undefined {
  const keys = [
    ['Enter', '↵'],
    ['r', 'r'],
    ['o', 'o'],
    ['O', '⇧O'],
  ] as const;
  return keys.find(([key]) => jumpOfKey(key, jumps) === jump)?.[1];
}
