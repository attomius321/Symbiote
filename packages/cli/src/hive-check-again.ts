// When a check that failed runs again (fix/hive-night-problems, decisions 1360, 1365, 1368). A
// failure may be the machine's: a database that did not answer, a port still taken. Of 22 failed
// checks in this machine's Hive records 8 passed later on the same commit. So a commit's first
// failure goes to the writer, who may say its change is not the cause; from the second on, with
// nothing changed, the next check waits, longer each time, and then Hive stops as what it is. Where
// no round is left to ask the writer in, the first failure waits, once (decision 1405).
import type { HiveCheck, HiveLanding } from '@symbiote/core';
import type { HiveFile } from './hive-record.js';

const MINUTE = 60_000;

/** How long the next check of a commit waits after its second, third and fourth failure there. */
export const CHECK_WAITS_MS: readonly number[] = [10 * MINUTE, 20 * MINUTE, 40 * MINUTE];

/** A check, or a landing's check, that failed. */
export interface Failure {
  /** The command that failed, and the end of its output. */
  failed?: string;
  output?: string;
  /** When it ended, in ms; absent in a record that does not say. */
  ended?: number;
}

/** How it failed: its command and last words. */
type FailedAs = Pick<Failure, 'failed' | 'output'>;

const time = (at: string | undefined, more = 0): Pick<Failure, 'ended'> => {
  const ended = Date.parse(at ?? '') + more;
  return Number.isFinite(ended) ? { ended } : {};
};

/** The checks that failed on `tip` in the run Hive is on since one passed there, oldest first. */
export function failedChecks(record: HiveFile, tip: string): (HiveCheck & Failure)[] {
  const here = record.checks.filter((c) => c.at === tip && (c.run ?? 1) === (record.run ?? 1));
  return here
    .slice(here.findLastIndex((c) => c.ok) + 1)
    .map((c) => ({ ...c, ...time(c.started, c.ms) }));
}

/**
 * The landings of `tip` whose merge failed its check since the person's last message: each one sent
 * back starts a run of its own, so the run Hive is on does not say them.
 */
export function failedLandings(record: HiveFile, tip: string): Failure[] {
  const since = record.runs?.findLast((run) => run.by === 'message')?.at ?? '';
  return (record.landings ?? [])
    .filter((l: HiveLanding) => l.at === tip && l.outcome === 'check-failed' && l.queued >= since)
    .map(({ failed, output, ended }) => ({
      ...(failed ? { failed } : {}),
      ...(output ? { output } : {}),
      ...time(ended),
    }));
}

/**
 * Until when a commit's next check waits, given its failures: not at all after the first, which the
 * writer is asked about. `unasked`: it cannot be (decision 1405), and the first waits too. On record
 * what passed later did so within 3 to 8 minutes, so one wait is what such a failure gets.
 */
export function waitsUntil(failures: readonly Failure[], unasked = false): number | undefined {
  const wait = CHECK_WAITS_MS[failures.length - (unasked ? 1 : 2)];
  const ended = failures.at(-1)?.ended;
  return wait === undefined || ended === undefined ? undefined : ended + wait;
}

/** Whether the writer was asked about a commit's failures: the first of them started a round. */
export const wasAsked = (failures: readonly HiveCheck[], round: number): boolean =>
  failures[0] !== undefined && failures[0].round < round;

/** Whether a commit's check failed as often as Hive tries it. */
export const triedOut = (failures: readonly Failure[]): boolean =>
  failures.length >= CHECK_WAITS_MS.length + 2;

// The escape that starts a terminal's colour code.
const COLOURS = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/** An output's words: no colours, its numbers (times, counts, ports) all alike. */
const words = (output = '') => output.replace(COLOURS, '').replace(/\d+/g, '#').trim();

/**
 * The same failure again: the same command, and the same last words but for their numbers. Said
 * only of what truly reads the same: a failure taken for another one is only sent once more, one
 * taken for the same would be kept from the writer.
 */
export const sameFailure = (a: FailedAs, b: FailedAs): boolean =>
  a.failed === b.failed && words(a.output) === words(b.output);
