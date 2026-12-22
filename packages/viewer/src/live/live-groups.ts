// Which working groups Live draws (V112b, decision 1164), from the `workspaces` part and the
// `hive` part: the Hive workspaces the sidenav lists In flight and Stopped, and those landed in the
// last 30 s (V112c, decision 1172), then each issue the queue has taken, is starting or holds for
// the person, before its workspace is made. Their order is the order a layout with nothing kept
// gives places in; what waits for the person — a merge on the forge, a stop, a start held — says so,
// and stands under the spine (V119).
import type { BranchReviewList, IssueQueueState, LiveHive, WorkspaceSummary } from '@symbiote/core';
import { hiveGroups, hiveRowWords } from '../workspaces/workspace-groups.js';
import type { LiveGroupIn } from './live-spec.js';

// A group's shape is the engine's since V117a (decision 1226).
export type { LiveGroupIn };

/** How long a landed group stays drawn after its landing ended (the design's 30 s). */
export const LANDED_MS = 30_000;

/** The queue's states in which an issue is a group on its way: taken, starting, held for a click. */
const FORMING: ReadonlySet<IssueQueueState> = new Set(['take', 'starting', 'held']);

/** The tones of a row that is the person's turn: it waits for them, or Hive stopped it. */
const YOURS: ReadonlySet<string> = new Set(['you', 'fail']);

/** The groups Live draws, in the order a layout with nothing kept gives them places. */
export function liveGroups(
  workspaces: readonly WorkspaceSummary[] | null | undefined,
  reviews: BranchReviewList | null,
  hive: LiveHive | null | undefined,
  now: number,
): LiveGroupIn[] {
  const ours = (workspaces ?? []).filter((w) => w.hive && !w.finished);
  const groups = hiveGroups(ours, reviews, now);
  const flight = new Set(groups.flight.map((row) => row.workspace.branch));
  const landed = groups.today.filter((row) => now - Date.parse(row.at) < LANDED_MS);
  const leaves = new Map(
    landed.map((row) => [
      row.workspace.branch,
      new Date(Date.parse(row.at) + LANDED_MS).toISOString(),
    ]),
  );
  const out: LiveGroupIn[] = [...groups.flight, ...groups.stopped, ...landed]
    .map((row) => row.workspace)
    .sort((a, b) => a.created.localeCompare(b.created) || a.branch.localeCompare(b.branch))
    .map((w) => ({
      key: w.branch,
      branch: w.branch,
      ...(w.issue ? { issue: w.issue.number } : {}),
      ...(w.hive?.request ? { request: true as const } : {}),
      // Hive off says nothing to a group: no tether (V112e, decision 1182).
      ...(flight.has(w.branch) && !w.hive?.off ? { tether: true as const } : {}),
      ...(leaves.has(w.branch) ? { landed: true as const, leaves: leaves.get(w.branch)! } : {}),
      ...(YOURS.has(hiveRowWords(w, now).tone) ? { waits: true as const } : {}),
    }));
  // An issue whose workspace is made is that workspace's group, whatever the queue still says.
  const made = new Set((workspaces ?? []).flatMap((w) => (w.issue ? [w.issue.number] : [])));
  const forming = (hive?.queue?.entries ?? [])
    .filter((entry) => FORMING.has(entry.state) && !made.has(entry.number))
    .sort((a, b) => a.place - b.place);
  for (const entry of forming)
    out.push({
      key: `#${entry.number}`,
      issue: entry.number,
      forming: true,
      ...(entry.state === 'held' ? { waits: true as const } : {}),
    });
  return out;
}

/** The steps after which a Hive workspace is no longer a working group. */
const OVER = new Set(['landed', 'answered']);

/**
 * Whether the sidenav lists Live (V112e, decision 1178): in Hive mode, and in normal mode while a
 * Hive workspace is open (paused by Hive off, proof 12). `/live` and `l` work either way.
 */
export function liveListed(hiveMode: boolean, workspaces: readonly WorkspaceSummary[]): boolean {
  return hiveMode || workspaces.some((w) => w.hive && !w.finished && !OVER.has(w.hive.step));
}
