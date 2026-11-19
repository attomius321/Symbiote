// History (V77): the finished workspaces — cleaned up, their records kept — and what became of
// their branches, read from Symbiote's own files and git, never from an agent (decision 564).
import { stat } from 'node:fs/promises';
import type {
  FinishedHiveCost,
  FinishedWorkspace,
  HiveReview,
  ThreadEntry,
  WorkspaceOutcome,
} from '@symbiote/core';
import { writerTranscripts } from './hive-pacing.js';
import type { HiveFile } from './hive-record.js';
import type { WorkspaceFile, WorkspaceSpent } from './workspace-record.js';

/** A record Clean up finished. */
export type FinishedRecord = WorkspaceFile & { finished: string };

/** What became of a finished workspace's branch, as History says it. */
export interface WorkspaceEnd {
  outcome: WorkspaceOutcome;
  into?: string;
  end?: string;
}

/**
 * The commit a finished workspace ended at (decision 565): the tip Clean up recorded (V77), else
 * its branch's tip while the branch is kept, else its review's last Approve; null when none is
 * known.
 */
export function endOf(
  workspace: WorkspaceFile,
  branchTip: string | null,
  approved: string | null,
): string | null {
  return workspace.tip ?? branchTip ?? approved;
}

/** The commit of a review's last Approve; null without one. */
export function approvedHead(verdicts: readonly { event: string; head: string }[]): string | null {
  return verdicts.findLast((v) => v.event === 'approve')?.head || null;
}

/** Dollars to a millionth: a sum of floating counts is not exact (`transcriptSpend`'s rule). */
const millionths = (dollars: number) => Math.round(dollars * 1e6) / 1e6;

/**
 * What a finished workspace cost, when Hive drove it (V113, decision 1199): its writer's spend as
 * its record keeps it (a Codex writer counts no dollars) and its reviews' costs. A review that ran
 * with no cost told leaves that part not wholly known; one `unavailable` made no model call. None
 * without a Hive record.
 */
export function hiveCostOf(
  workspace: Pick<WorkspaceFile, 'agent' | 'spent'>,
  hive: { reviews: readonly Pick<HiveReview, 'verdict' | 'cost'>[] } | undefined,
): FinishedHiveCost | undefined {
  if (!hive) return undefined;
  const codex = workspace.agent?.kind === 'codex';
  const writer = codex ? undefined : workspace.spent?.writer;
  let reviews = 0;
  let reviewed = 0;
  let unpriced = 0;
  for (const review of hive.reviews) {
    if (review.cost !== undefined) {
      reviews += review.cost;
      reviewed++;
    } else if (review.verdict !== 'unavailable') {
      unpriced++;
    }
  }
  return {
    ...(writer !== undefined
      ? { writer: millionths(writer) }
      : { writerUnknown: codex ? ('codex' as const) : ('unread' as const) }),
    reviews: millionths(reviews),
    reviewed,
    unpriced,
  };
}

/** A transcript's spend, undefined when it holds none (`transcriptSpend`). */
export interface SpendReader {
  of(path: string): Promise<number | undefined>;
}

/**
 * A Hive workspace's writer's spend to keep in its record (V113, decision 1197): every transcript
 * its thread names, summed (one with no usage costs nothing), when every one is still there; else
 * Hive's last count; else no `writer`, not known. Read at Clean up, before Claude Code deletes the
 * transcripts (30 days on).
 */
export async function writerSpent(
  thread: readonly ThreadEntry[],
  hive: Pick<HiveFile, 'spent'>,
  spend: SpendReader,
  at: string,
): Promise<WorkspaceSpent> {
  const paths = writerTranscripts(thread);
  let read: number | undefined = paths.length > 0 ? 0 : undefined;
  for (const path of paths) {
    const there = await stat(path).then(
      (file) => file.isFile(),
      () => false,
    );
    if (!there) {
      read = undefined;
      break;
    }
    read = (read ?? 0) + ((await spend.of(path)) ?? 0);
  }
  const writer = read ?? hive.spent?.writer;
  return { ...(writer !== undefined ? { writer: millionths(writer) } : {}), at };
}

/** A finished record as History lists it, with its cost when Hive drove it (V113). */
export function finishedEntry(
  workspace: FinishedRecord,
  ended: WorkspaceEnd,
  hive?: FinishedHiveCost,
): FinishedWorkspace {
  const agent = workspace.agent;
  return {
    branch: workspace.branch,
    ...(workspace.kind ? { kind: workspace.kind } : {}),
    ...(workspace.title ? { title: workspace.title } : {}),
    brief: workspace.brief,
    created: workspace.created,
    finished: workspace.finished,
    ...(workspace.by ? { by: workspace.by } : {}),
    ...(workspace.via ? { via: workspace.via } : {}),
    planFirst: workspace.planFirst,
    ...(agent
      ? {
          agent: {
            kind: agent.kind,
            ...(agent.model ? { model: agent.model } : {}),
            ...(agent.effort ? { effort: agent.effort } : {}),
          },
        }
      : {}),
    ...ended,
    ...(hive ? { hive } : {}),
  };
}

/** Newest finished first; one time, by branch. */
export const byFinished = (a: FinishedWorkspace, b: FinishedWorkspace) =>
  b.finished.localeCompare(a.finished) || a.branch.localeCompare(b.branch);

/** `task` on each of `items`, `at` most at once, the answers in their order. */
export async function eachLimited<T, R>(
  items: readonly T[],
  at: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const answers = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      answers[index] = await task(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, worker));
  return answers;
}
