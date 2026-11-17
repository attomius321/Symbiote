// The real records Live's details card reads (V112d), as the routes would answer them at one of
// V112c's moments: a group's activity (`/api/workspaces/activity`), Hive's detail of it
// (`/api/workspaces/hive`) and a review's log (`/api/workspaces/hive/log`), each cut at the moment
// from the trimmed copies in `fixtures/live/records/` (their README says what was trimmed). Used by
// the unit tests and by `e2e/live-card.spec.ts`.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type {
  ActivityEntry,
  HiveCheck,
  HiveLanding,
  HiveLogLine,
  HiveReview,
  WorkspaceHive,
  WorkspaceHiveDetail,
} from '@symbiote/core';

export type LiveRun = 'hv13b' | 'hv12' | 'hv4';

const file = (run: LiveRun, path: string) =>
  fileURLToPath(new URL(`./fixtures/live/records/${run}/${path}`, import.meta.url));

const jsonl = <T>(path: string): T[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);

/** When a log was started, from its id: `2026-11-15T15-17-14-001Z-6b405f`. */
export const logStart = (id: string) =>
  Date.parse(id.slice(0, 24).replace(/T(\d\d)-(\d\d)-(\d\d)-(\d\d\d)Z/, 'T$1:$2:$3.$4Z'));

/** The writer's calls recorded by `at`, as the activity route answers; null with none at all. */
export function toolsAt(run: LiveRun, branch: string, at: string): ActivityEntry[] | null {
  const path = file(run, `activity/${branch}.jsonl`);
  if (!existsSync(path)) return null;
  const until = Date.parse(at);
  return jsonl<ActivityEntry>(path).filter((e) => Date.parse(e.at) <= until);
}

/** A review's log, the lines written by `at`; null when the records have no such log. */
export function logAt(run: LiveRun, branch: string, id: string, at: string): HiveLogLine[] | null {
  const path = file(run, `hive/${branch}/logs/${id}.jsonl`);
  if (!existsSync(path)) return null;
  const until = Date.parse(at);
  return jsonl<HiveLogLine>(path).filter((line) => line.at <= until);
}

interface Record {
  branch: string;
  checks: HiveCheck[];
  reviews: HiveReview[];
  landings?: HiveLanding[];
  spent?: { at: string; writer?: number };
}

/**
 * Hive's detail of a group at `at`, as `/api/workspaces/hive` would have answered: the checks and
 * reviews ended by then, the landings queued by then (an outcome after it left out), the writer's
 * spend read by then; its step and round, push, request and pause are the moment's `hive` (the
 * `workspaces` part's, which `e2e/live-data.ts` writes from the same records).
 */
export function detailAt(
  run: LiveRun,
  hive: WorkspaceHive,
  branch: string,
  at: string,
  budget?: number,
): WorkspaceHiveDetail {
  const record = JSON.parse(readFileSync(file(run, `hive/${branch}.json`), 'utf8')) as Record;
  const until = Date.parse(at);
  const ended = (log: string | undefined, started: string | undefined, ms: number) => {
    const from = started ? Date.parse(started) : log ? logStart(log) : NaN;
    return Number.isFinite(from) && from + ms <= until;
  };
  const checks = record.checks.filter((c) => ended(c.log, c.started, c.ms));
  const reviews = record.reviews.filter((r) => ended(r.log, undefined, r.ms));
  const landings = (record.landings ?? [])
    .filter((l) => Date.parse(l.queued) <= until)
    .map((l): HiveLanding => {
      if (!l.ended || Date.parse(l.ended) <= until) return l;
      // Not ended by then: no outcome yet.
      const open = { ...l };
      delete open.outcome;
      delete open.ended;
      delete open.merge;
      return open;
    });
  const writer =
    record.spent && Date.parse(record.spent.at) <= until ? record.spent.writer : undefined;
  const costed = reviews.filter((r) => r.cost !== undefined);
  const reviewCost = costed.reduce((sum, r) => sum + (r.cost ?? 0), 0);
  return {
    branch,
    step: hive.step,
    round: hive.round,
    rounds: hive.rounds,
    on: true,
    checks,
    reviews,
    ...(hive.live ? { live: hive.live } : {}),
    tests: `hive/${branch}`,
    ...(landings.length ? { landings } : {}),
    ...(hive.pushed ? { pushed: hive.pushed } : {}),
    ...(hive.request ? { request: hive.request } : {}),
    ...(hive.pause ? { pause: hive.pause } : {}),
    spend: {
      ...(writer !== undefined ? { writer } : {}),
      reviews: reviewCost,
      reviewed: costed.length,
      total: (writer ?? 0) + reviewCost,
      ...(budget !== undefined ? { budget } : {}),
    },
  };
}
