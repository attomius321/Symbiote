// Which working groups Live draws (V112b, decision 1164), from the `workspaces` part and the
// `hive` part: the Hive workspaces the sidenav lists In flight and Stopped, and those landed in the
// last 30 s (V112c, decision 1172), then each issue the queue has taken, is starting or holds for
// the person, before its workspace is made. Their order is the order a layout with nothing kept
// gives slots in.
import type { BranchReviewList, IssueQueueState, LiveHive, WorkspaceSummary } from '@symbiote/core';
import { hiveGroups } from '../workspaces/workspace-groups.js';

/** A working group as the layout takes it. */
export interface LiveGroupIn {
  /** What keeps its slot: its branch, or `#<issue>` while it forms. */
  key: string;
  branch?: string;
  /** The issue it came from, or forms from. */
  issue?: number;
  /** Its issue is taken and it waits to start: no branch yet (a dashed outline). */
  forming?: true;
  /** It lands by a pull or merge request: a fifth station, beyond Land. */
  request?: true;
  /** A dotted tether to Hive while it has no wire: a group in flight (not forming, not stopped). */
  tether?: true;
  /** It landed in the last 30 s (decision 1172): drawn until then, with no tether. */
  landed?: true;
}

/** How long a landed group stays drawn after its landing ended (the design's 30 s). */
export const LANDED_MS = 30_000;

/** The queue's states in which an issue is a group on its way: taken, starting, held for a click. */
const FORMING: ReadonlySet<IssueQueueState> = new Set(['take', 'starting', 'held']);

/** The groups Live draws, in the order a layout with nothing kept gives them slots. */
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
  const justLanded = new Set(landed.map((row) => row.workspace.branch));
  const out: LiveGroupIn[] = [...groups.flight, ...groups.stopped, ...landed]
    .map((row) => row.workspace)
    .sort((a, b) => a.created.localeCompare(b.created) || a.branch.localeCompare(b.branch))
    .map((w) => ({
      key: w.branch,
      branch: w.branch,
      ...(w.issue ? { issue: w.issue.number } : {}),
      ...(w.hive?.request ? { request: true as const } : {}),
      ...(flight.has(w.branch) ? { tether: true as const } : {}),
      ...(justLanded.has(w.branch) ? { landed: true as const } : {}),
    }));
  // An issue whose workspace is made is that workspace's group, whatever the queue still says.
  const made = new Set((workspaces ?? []).flatMap((w) => (w.issue ? [w.issue.number] : [])));
  const forming = (hive?.queue?.entries ?? [])
    .filter((entry) => FORMING.has(entry.state) && !made.has(entry.number))
    .sort((a, b) => a.place - b.place);
  for (const entry of forming)
    out.push({ key: `#${entry.number}`, issue: entry.number, forming: true });
  return out;
}
