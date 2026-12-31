// A Hive workspace's Review tab (HV3, decision 681): what Hive did with it — each round's check and
// running review, their findings and the tests kept for the writer — and, since HV4, each landing
// Hive tried and the branch's last push. Hive lands on its own (decision 767): no Land.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GitRepo, HiveLogRead, HiveSaid, WorkspaceHiveDetail } from '@symbiote/core';
import type { HiveRecord } from './hive.js';
import { hiveLive, hiveLogs, isHiveLogId } from './hive-live.js';
import { readPacingConfig, spendOf } from './hive-pacing.js';
import { hiveTestsDir, readHive, readHives, shownPause, type HiveFile } from './hive-record.js';
import { runsOf } from './hive-runs.js';
import { reviewPlace } from './reviews.js';

/** What the Review tab asks of a Hive workspace. */
export interface HiveWorkspace {
  /** Its rounds; null when Hive does not drive it. */
  detail(branch: string): Promise<WorkspaceHiveDetail | null>;
  /** A kept test's text: a file of a round's kept findings; null when there is none. */
  test(branch: string, round: number, path: string): Promise<string | null>;
  /**
   * A check's or a review's log from byte `from` (decision 695); null when its record names no
   * such log.
   */
  log(branch: string, id: string, from: number): Promise<HiveLogRead | null>;
  /**
   * An ended review's log read once (V114, decision 1203): its lines without the commands' output,
   * the last `SAID_LINES`; null when its record names no such log.
   */
  said(branch: string, id: string): Promise<HiveSaid | null>;
}

/** The lines of a log `said` gives at most: the newest; Live's card keeps as many. */
export const SAID_LINES = 400;

/** The logs a record names: its checks' and reviews', and the run in progress. */
const logsOf = (record: HiveFile) =>
  new Set(
    [
      ...record.checks.map((c) => c.log),
      ...record.reviews.map((r) => r.log),
      record.check?.log,
      record.review?.log,
      ...(record.landings ?? []).map((l) => l.log),
    ].filter((id): id is string => id !== undefined),
  );

/** The Review tab's service of `repo`'s Hive workspaces. */
export function hiveWorkspace(
  repo: GitRepo,
  cacheDir: string,
  {
    hive,
    root = repo.root,
  }: {
    hive: Pick<HiveRecord, 'on'>;
    /** Where `symbiote/config.json` is read: the budget (HV5). */
    root?: string;
  },
): HiveWorkspace {
  const recordOf = async (branch: string) => readHive(await reviewPlace(repo, cacheDir), branch);

  /** The files of `round`'s findings that the writer was sent: the only ones the tab may read. */
  const sentFiles = (record: HiveFile, round: number) =>
    new Set(
      record.reviews
        .filter((r) => r.round === round)
        .flatMap((r) => r.findings.filter((f) => f.kept || f.unproven).flatMap((f) => f.files)),
    );

  const log = async (branch: string, id: string, from: number) => {
    const record = await recordOf(branch);
    if (!record || !isHiveLogId(id) || !logsOf(record).has(id)) return null;
    return hiveLogs(await reviewPlace(repo, cacheDir), branch).read(id, from);
  };

  return {
    async detail(branch) {
      const record = await recordOf(branch);
      if (!record) return null;
      const where = await reviewPlace(repo, cacheDir);
      const on = await hive.on().catch(() => false);
      // What runs now (decision 697), while Hive is on.
      const live = on ? await hiveLive(where, record, () => readHives(where)) : undefined;
      // Its runs (decision 1141): a record before them split by its events' restarts.
      const runs = await runsOf(where, record);
      return {
        branch: record.branch,
        step: record.step,
        round: record.round,
        rounds: record.rounds,
        ...(runs.run !== undefined ? { run: runs.run } : {}),
        ...(runs.runs ? { runs: runs.runs } : {}),
        on,
        ...(record.checked ? { checked: record.checked } : {}),
        ...(record.note ? { note: record.note } : {}),
        // Its stop's kind, and what was open then (decisions 1361, 1366).
        ...(record.step === 'stuck' && record.stop ? { stop: record.stop } : {}),
        ...(record.open ? { open: record.open } : {}),
        checks: runs.checks,
        reviews: runs.reviews,
        ...(live ? { live } : {}),
        tests: join(hiveTestsDir(where, branch, 1), '..'),
        ...(record.landings?.length ? { landings: record.landings } : {}),
        ...(record.pushed ? { pushed: record.pushed } : {}),
        ...(record.request ? { request: record.request } : {}),
        ...(shownPause(record) ? { pause: shownPause(record) } : {}),
        // What it spent (HV5): the writer as Hive last read it, the reviews, the budget.
        spend: spendOf(record, record.spent?.writer, readPacingConfig(root).budget),
      };
    },

    async test(branch, round, path) {
      const record = await recordOf(branch);
      if (!record || !sentFiles(record, round).has(path)) return null;
      const where = await reviewPlace(repo, cacheDir);
      return readFile(join(hiveTestsDir(where, branch, round), path), 'utf8').catch(() => null);
    },

    log,

    async said(branch, id) {
      const read = await log(branch, id, 0);
      if (!read) return null;
      const said = read.lines.filter((line) => !('out' in line));
      const cut = said.length > SAID_LINES;
      return { lines: cut ? said.slice(-SAID_LINES) : said, ...(cut ? { cut } : {}) };
    },
  };
}
