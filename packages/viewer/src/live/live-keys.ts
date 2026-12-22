// What Live's keys pick or open (V112e, decision 1179): `j` `k` the groups as they stand, `→` `←`
// the picked group's stations then the spine, `y` what waits for the person, `↵` `r` `o` `⇧O` the
// details' jumps. Tab stays the browser's: taken, it would keep keyboard users on the canvas. Pure.
// The spine, the core and the jumps each key opens are the mode's (V117a, decision 1226).
import { participantPick, type LivePick, type SpecPick } from './live-pick.js';
import type { LiveJumpIn, LiveJumpKey, LiveSpec } from './live-spec.js';

/** Whether two picks are the same thing, a station of a group being the group's. */
const sameThing = <P extends string, S extends string>(a: LivePick<P, S>, b: LivePick<P, S>) =>
  a.kind === b.kind &&
  (a.kind !== 'group' || (b.kind === 'group' && a.key === b.key)) &&
  (a.kind !== 'participant' || (b.kind === 'participant' && a.name === b.name));

/** A pick's place on the spine; the core's is its own. */
const onSpine = <P extends string, S extends string, C extends P>(
  spec: LiveSpec<P, S, C>,
  pick: SpecPick<P, S, C>,
): P | null => (pick.kind === 'participant' ? pick.name : pick.kind === 'core' ? spec.core : null);

/** The next (`j`) or previous (`k`) group, row by row; null: nothing to move to. */
export function stepGroup<P extends string, S extends string>(
  order: readonly string[],
  pick: LivePick<P, S>,
  step: 1 | -1,
): LivePick<P, S> | null {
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
export function stepAlong<P extends string, S extends string, C extends P>(
  spec: LiveSpec<P, S, C>,
  pick: SpecPick<P, S, C>,
  stations: readonly S[],
  spine: readonly P[],
  step: 1 | -1,
  from?: SpecPick<P, S, C>,
): SpecPick<P, S, C> | null {
  const shared = onSpine(spec, pick);
  if (shared !== null) {
    const at = spine.indexOf(shared);
    if (at === 0 && step === -1) return from ?? null;
    const name = spine[at + step];
    return name === undefined ? null : participantPick(spec, name);
  }
  if (pick.kind !== 'group') return null;
  // The group, then its stations, then the spine.
  const at = pick.station === undefined ? -1 : stations.indexOf(pick.station);
  const next = at + step;
  if (next < -1) return null;
  if (next === -1) return { kind: 'group', key: pick.key };
  const station = stations[next];
  if (station !== undefined) return { kind: 'group', key: pick.key, station };
  return spine[0] === undefined ? null : participantPick(spec, spine[0]);
}

/** The next thing that waits for the person after `pick` (`y`), round again; null: none waits. */
export function nextWaiting<P extends string, S extends string>(
  waiting: readonly LivePick<P, S>[],
  pick: LivePick<P, S>,
): LivePick<P, S> | null {
  if (waiting.length === 0) return null;
  const at = waiting.findIndex((w) => sameThing(w, pick));
  return waiting[(at + 1) % waiting.length] ?? null;
}

/**
 * The details' jump a key opens, as the mode says (Hive's: `↵` its terminal, `r` its Run tab, `o` its
 * issue, `⇧O` the forge's).
 */
export function jumpOfKey<J extends LiveJumpIn>(
  spec: Pick<LiveSpec, 'jumpKeys'>,
  key: string,
  jumps: readonly J[],
): J | null {
  const kinds: Partial<Record<string, readonly string[]>> = spec.jumpKeys;
  for (const kind of kinds[key] ?? []) {
    const jump = jumps.find((j) => j.kind === kind);
    if (jump) return jump;
  }
  return null;
}

/** The key that opens `jump` among the details' `jumps`, for its tooltip; none for a page's. */
export function keyOfJump<J extends LiveJumpIn>(
  spec: Pick<LiveSpec, 'jumpKeys'>,
  jump: J,
  jumps: readonly J[],
): string | undefined {
  const keys: readonly (readonly [LiveJumpKey, string])[] = [
    ['Enter', '↵'],
    ['r', 'r'],
    ['o', 'o'],
    ['O', '⇧O'],
  ];
  return keys.find(([key]) => jumpOfKey(spec, key, jumps) === jump)?.[1];
}
