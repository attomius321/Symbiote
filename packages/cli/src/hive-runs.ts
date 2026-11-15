// A Hive workspace's runs (decision 1141): its rounds started again by the person's message or by
// a landing sent back to the writer. Each check and review says its run, and each earlier run how
// it ended; a record before 1141 has none, and is split by its events' restarts.
import { readFile } from 'node:fs/promises';
import type { HiveLanding, HiveRunEnd } from '@symbiote/core';
import { hiveEventsPath, OUTCOMES, type HiveFile } from './hive-record.js';
import type { ReviewPlace } from './reviews.js';

/** A record's runs: the run Hive is on, the earlier ones' ends, each check's and review's run. */
export type HiveRuns = Pick<HiveFile, 'checks' | 'reviews' | 'run' | 'runs'>;

/** One line of Hive's events, as `hiveEvent` writes it. */
interface HiveEventLine {
  at: string;
  kind: string;
  [key: string]: unknown;
}

function eventsOf(text: string): HiveEventLine[] {
  const lines: HiveEventLine[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const value = JSON.parse(line) as Partial<HiveEventLine>;
      if (typeof value.at === 'string' && typeof value.kind === 'string') {
        lines.push(value as HiveEventLine);
      }
    } catch {
      // A line cut by a killed process: the others still count.
    }
  }
  return lines;
}

/**
 * A record before decision 1141 split into runs by its events: each `rounds-again`, and each
 * `hive.land` message (a landing sent back), starts a new run once the run before it has a check
 * or a review. A check is placed by its start (since 693), else by its event's time; a review by
 * its event's time. A run with nothing in it is not one: the person's messages before any check
 * stay in run 1. Pure.
 */
export function splitRuns(record: HiveFile, events: string): HiveRuns {
  const lines = eventsOf(events);
  const restarts: Omit<HiveRunEnd, 'run'>[] = [];
  let stuck: string | undefined;
  let landing: HiveLanding['outcome'];
  const checkTimes: string[] = [];
  const reviewTimes: string[] = [];
  for (const line of lines) {
    if (line.kind === 'stuck') stuck = typeof line.note === 'string' ? line.note : '';
    if (line.kind === 'land-failed') landing = OUTCOMES.find((o) => o === line.outcome);
    if (line.kind === 'check') checkTimes.push(line.at);
    if (line.kind === 'review') reviewTimes.push(line.at);
    if (line.kind === 'check' || line.kind === 'review') stuck = undefined;
    if (line.kind === 'rounds-again') {
      const at = typeof line.prompt === 'string' ? line.prompt : line.at;
      const after = line.after === 'stuck' || stuck !== undefined;
      restarts.push({
        at,
        by: 'message',
        ...(after ? { after: 'stuck' as const } : {}),
        ...(after && stuck ? { note: stuck } : {}),
      });
      stuck = undefined;
    }
    if (line.kind === 'message' && line.key === 'hive.land') {
      restarts.push({ at: line.at, by: 'landing', ...(landing ? { outcome: landing } : {}) });
      landing = undefined;
    }
  }
  // Each entry's raw run: one more than the restarts before it; an entry with no time, its
  // neighbour's before it.
  const rawOf = (at: string | undefined, before: number) =>
    at === undefined ? before : 1 + restarts.filter((r) => r.at < at).length;
  let previous = 1;
  const checkRaw = record.checks.map((check, i) => {
    previous = rawOf(check.started ?? checkTimes[i], previous);
    return previous;
  });
  previous = 1;
  const reviewRaw = record.reviews.map((_, i) => {
    previous = rawOf(reviewTimes[i], previous);
    return previous;
  });
  // Runs with something in them, numbered from 1; the run Hive is on after them.
  const used = [...new Set([...checkRaw, ...reviewRaw])].sort((a, b) => a - b);
  const number = new Map(used.map((raw, i) => [raw, i + 1]));
  const rawNow = 1 + restarts.length;
  const run = number.get(rawNow) ?? used.length + 1;
  const runs: HiveRunEnd[] = used
    .filter((raw) => raw < rawNow)
    .flatMap((raw) => {
      const end = restarts[raw - 1];
      return end ? [{ run: number.get(raw) ?? 1, ...end }] : [];
    });
  return {
    checks: record.checks.map((check, i) => ({ ...check, run: number.get(checkRaw[i] ?? 1) ?? 1 })),
    reviews: record.reviews.map((review, i) => ({
      ...review,
      run: number.get(reviewRaw[i] ?? 1) ?? 1,
    })),
    run,
    ...(runs.length > 0 ? { runs } : {}),
  };
}

/** A record's runs: its own since 1141, else split by its events (read, never written). */
export async function runsOf(where: ReviewPlace, record: HiveFile): Promise<HiveRuns> {
  if (record.run !== undefined) {
    return {
      checks: record.checks,
      reviews: record.reviews,
      run: record.run,
      ...(record.runs ? { runs: record.runs } : {}),
    };
  }
  const events = await readFile(hiveEventsPath(where, record.branch), 'utf8').catch(() => '');
  return splitRuns(record, events);
}

/**
 * The rounds started again at `at` (decision 1141): a new run once the one Hive is on has a check
 * or a review, its end said; else the same run. A record before 1141 gets its runs first.
 */
export async function nextRun(
  where: ReviewPlace,
  record: HiveFile,
  end: Omit<HiveRunEnd, 'run'>,
): Promise<HiveRuns> {
  const runs = await runsOf(where, record);
  const now = runs.run ?? 1;
  const used = [...runs.checks, ...runs.reviews].some((entry) => (entry.run ?? 1) === now);
  if (!used) return runs;
  return { ...runs, run: now + 1, runs: [...(runs.runs ?? []), { run: now, ...end }] };
}
