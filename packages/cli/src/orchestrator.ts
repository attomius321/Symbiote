// Alpha Ceph as orchestrator (NU10): what it does without the person's Confirm while Hive mode is
// on. Everything, unless the person keeps limits on it (NU12, decisions 1395, 1397); then by group
// (decision 1120). Kept as NU8 keeps its switch: `symbiote/orchestrator.json` beside `hive.json`,
// never committed (a tracked file reads as limits and all off), set only by Settings. And what the
// tools' limits read of a Hive workspace (decision 1124): its step, the commit Hive would land, the
// stops Hive recorded.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  mainWorktree,
  ORCHESTRATOR_GROUPS,
  trackedFiles,
  type GitRepo,
  type HivePause,
  type HiveReview,
  type HiveStep,
  type OrchestratorGroup,
  type OrchestratorGroups,
} from '@symbiote/core';
import { writeFileWhole } from './file-write.js';
import { prepareSymbioteFolder, reviewPlace } from './reviews.js';
import { readPacingConfig } from './hive-pacing.js';
import { HIVE_STOPS, hiveEventsPath, readHive, type HiveStopKind } from './hive-record.js';
import { readIssueLandsBy, readLandsBy } from './hive-request.js';
import { limitsIn, ORCHESTRATOR_FILE, switchValue } from './nucleus-limits.js';

/** Each asked tool's group (decision 1120); starts are NU8's, outside the groups. */
export const ORCHESTRATED: Readonly<Record<string, OrchestratorGroup>> = {
  restart_agent: 'agents',
  queue_merge: 'merges',
  recheck_merge: 'merges',
  retry_merge: 'merges',
  merge_resolution: 'merges',
  land_merge: 'merges',
  remove_merge: 'merges',
  finish_review: 'verdicts',
  clean_workspace: 'cleanups',
  mark_merged: 'marks',
};

/** Every group off: the default, and what a missing, broken, foreign or tracked file reads as. */
export const ALL_OFF: OrchestratorGroups = Object.fromEntries(
  ORCHESTRATOR_GROUPS.map((group) => [group, false]),
) as OrchestratorGroups;

/** What a Hive workspace's records say, for the tools' limits. */
export interface HiveFacts {
  step: HiveStep;
  /** The commit Hive's landing would take: the one its check passed on (or found none). */
  checked?: string;
  /** Hive's stops, oldest first, from its events (`stuck`, decision 1072). */
  stops: HiveStopKind[];
  /** Its running reviewer's last verdict, and the commit it was on (HV3). */
  review?: Pick<HiveReview, 'at' | 'verdict'>;
}

/** Alpha Ceph as orchestrator: the person's limits and groups, and what the limits read. */
export interface Orchestrator {
  /** Whether the person keeps limits on it (NU12, decision 1397); the groups count only then. */
  limits(): Promise<boolean>;
  /** Puts limits on it, or takes them off; the file keeps the groups. */
  setLimits(on: boolean): Promise<boolean>;
  groups(): Promise<OrchestratorGroups>;
  /** Sets one group; the file keeps the others. */
  set(group: OrchestratorGroup, on: boolean): Promise<OrchestratorGroups>;
  /** A Hive workspace's facts; null when Hive drives no workspace on `branch`. */
  hive(branch: string): Promise<HiveFacts | null>;
  /** Hive's usage gate now (HV5): its pause, or null. */
  paused(): Promise<HivePause | null>;
  /** How Hive lands a workspace: a workspace from an issue by `hive.issues.lands`, else `hive.lands`. */
  lands(issue: boolean): 'queue' | 'request';
  /**
   * How many restarts of an agent go without a Confirm for each kind of stop (`hive.restarts`,
   * decisions 1359, 1370), read at each ask.
   */
  restarts(): number;
}

/** The groups in a file's value; anything not a group, or not `true`, is off. */
export function groupsOf(value: unknown): OrchestratorGroups {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(
    ORCHESTRATOR_GROUPS.map((group) => [group, (v as Record<string, unknown>)[group] === true]),
  ) as OrchestratorGroups;
}

/** The stop kinds of a workspace's Hive events, oldest first. */
export function stopsOf(events: string): HiveStopKind[] {
  const stops: HiveStopKind[] = [];
  for (const line of events.split('\n')) {
    if (!line.includes('"stuck"')) continue;
    try {
      const event = JSON.parse(line) as { kind?: unknown; stop?: unknown };
      if (event.kind === 'stuck' && HIVE_STOPS.includes(event.stop as HiveStopKind)) {
        stops.push(event.stop as HiveStopKind);
      }
    } catch {
      // A line cut by a crash.
    }
  }
  return stops;
}

/** Alpha Ceph as orchestrator for `repo`: its file placed as Hive's (`reviewPlace`). */
export function repositoryOrchestrator(
  repo: GitRepo,
  cacheDir: string,
  {
    now = () => new Date(),
    paused = () => Promise.resolve(null),
  }: { now?: () => Date; paused?: () => Promise<HivePause | null> } = {},
): Orchestrator {
  const place = async () => {
    const where = await reviewPlace(repo, cacheDir);
    return { where, file: join(dirname(where.dir), ORCHESTRATOR_FILE) };
  };
  /**
   * The file's value: null when it cannot be read, and for one git tracks in `symbiote/`, a
   * commit's and not the person's; their own is kept in the cache then (`reviewPlace`).
   */
  async function read(): Promise<unknown> {
    const { where, file } = await place();
    const value = switchValue(file);
    if (where.place === 'cache' && value !== undefined) return value;
    const main = { ...repo, root: mainWorktree(repo) };
    const committed = await trackedFiles(main, `symbiote/${ORCHESTRATOR_FILE}`);
    return committed.length > 0 ? null : value;
  }
  const groups = async () => groupsOf(await read());
  const limits = async () => limitsIn(await read());
  async function write(change: { limits: boolean } | Partial<OrchestratorGroups>): Promise<void> {
    const { where, file } = await place();
    await prepareSymbioteFolder(where, { agents: false });
    const value = switchValue(file);
    // Written once the person chose, or where a file that cannot be read kept them.
    const said = limitsIn(value) || (value as { limits?: unknown } | undefined)?.limits === false;
    const next = {
      ...(said ? { limits: limitsIn(value) } : {}),
      ...groupsOf(value),
      ...change,
      since: now().toISOString(),
    };
    await writeFileWhole(file, `${JSON.stringify(next, null, 2)}\n`);
  }
  return {
    limits,
    async setLimits(on) {
      await write({ limits: on });
      return limits();
    },
    groups,
    async set(group, on) {
      await write({ [group]: on });
      return groups();
    },
    async hive(branch) {
      const { where } = await place();
      const record = await readHive(where, branch);
      if (!record) return null;
      const events = await readFile(hiveEventsPath(where, branch), 'utf8').catch(() => '');
      const review = record.reviews.at(-1);
      return {
        step: record.step,
        ...(record.checked ? { checked: record.checked } : {}),
        stops: stopsOf(events),
        ...(review ? { review: { at: review.at, verdict: review.verdict } } : {}),
      };
    },
    paused,
    lands: (issue) => (issue ? readIssueLandsBy(repo.root) : readLandsBy(repo.root)),
    restarts: () => readPacingConfig(repo.root).restarts,
  };
}
