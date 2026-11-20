// A Live wire's age by the page's own clock (V112c, decision 1165): bright for 30 s after its
// `at`, faded until 60 s, then gone; a relation that holds is bright at any age. The `hive` part is
// read on a trigger and at the stream's safety read, so a message may stay in it past its minute:
// the page ages wires, and lays the canvas out again when one is gone. Pure.
import type { LiveWire } from '@symbiote/core';
import { clockWords } from '../ui/clock-words.js';

/** How long a wire is bright after its `at`, and when it is gone. */
export const BRIGHT_MS = 30_000;
export const GONE_MS = 60_000;

export type LivePhase = 'bright' | 'faded' | 'gone';

/** What ageing reads of a wire, whatever its mode's ends (decision 1240). */
type Timed = Pick<LiveWire, 'at' | 'holds'>;

/**
 * A wire's phase at `now`. A wire said a little in the future (the browser's clock behind the
 * server's) is bright; one whose time cannot be read is not drawn, unless it holds.
 */
export function livePhase(wire: Timed, now: number): LivePhase {
  if (wire.holds) return 'bright';
  const age = now - Date.parse(wire.at);
  if (Number.isNaN(age)) return 'gone';
  return age < BRIGHT_MS ? 'bright' : age < GONE_MS ? 'faded' : 'gone';
}

/** The wires still drawn at `now`, in their order. */
export function liveWiresAt<W extends Timed>(wires: readonly W[], now: number): W[] {
  return wires.filter((w) => livePhase(w, now) !== 'gone');
}

/**
 * In how many ms the first wire changes phase (bright to faded, faded to gone), or null when none
 * will: only holds, or nothing. Never 0: a wire on a boundary has crossed it.
 */
export function nextPhaseIn(wires: readonly Timed[], now: number): number | null {
  let soonest: number | null = null;
  for (const w of wires) {
    if (w.holds) continue;
    const age = now - Date.parse(w.at);
    if (Number.isNaN(age)) continue;
    const at = age < BRIGHT_MS ? BRIGHT_MS - age : age < GONE_MS ? GONE_MS - age : null;
    if (at !== null && (soonest === null || at < soonest)) soonest = at;
  }
  return soonest;
}

/**
 * In how many ms the canvas next changes by the clock alone: a wire's phase, or a landed group
 * leaving at its 30 s (`leaves`, decision 1181), whichever comes first; null when neither will.
 * A landed group's own time sets a timer: its wires' phases need not come when it leaves.
 */
export function nextChangeIn(
  wires: readonly Timed[],
  leaves: readonly string[],
  now: number,
): number | null {
  let soonest = nextPhaseIn(wires, now);
  for (const at of leaves) {
    const left = Date.parse(at) - now;
    if (left > 0 && (soonest === null || left < soonest)) soonest = left;
  }
  return soonest;
}

/** How long ago `at` was, as a chip says it: "9 s" under a minute, then "1:15", "1:02:03". */
export function ageWords(at: string, now: number): string {
  const ms = Math.max(0, now - Date.parse(at));
  if (Number.isNaN(ms)) return '';
  return ms < 60_000 ? `${Math.floor(ms / 1000)} s` : clockWords(ms);
}
