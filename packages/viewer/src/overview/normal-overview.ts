// Normal mode's Overview (V91, decisions 854, 855; V119, decision 1268): what waits for the person, each
// with what it takes to decide it there, and what was merged this week, from the list's read and the day
// read. Pure: what Symbiote and git record, never a guess.
import type {
  BranchReviewList,
  MergeEntry,
  ThreadQuestion,
  WorkspaceDay,
  WorkspaceFindings,
  WorkspaceSummary,
} from '@symbiote/core';
import { plural } from '../ui/plural.js';
import { mergeState } from '../workspaces/merges.js';
import { mergeRowWords, rowWords } from '../workspaces/row-words.js';
import { modelOf } from '../workspaces/run-choices.js';
import { asksToDo } from '../workspaces/thread-items.js';
import type { WorkspaceGroups, WorkspaceRow } from '../workspaces/workspace-groups.js';
import { leftWords } from '../workspaces/workspace-next.js';
import { briefFirst } from '../workspaces/workspace-words.js';
import { AGENT_NAMES, workspaceName } from '../workspaces/workspaces.js';

/** What an inbox row asks of the person. */
export type InboxKind = 'plan' | 'asks' | 'review' | 'approved' | 'answered' | 'merge';

/**
 * The one action of a row (decision 854), each the way the workspace page or the sidebar already does
 * it: Respond (`respondTo`), Review (`openReview`), Merge into (`MergeButton`), Open (the merge's page),
 * Read (the workspace's thread).
 */
export type InboxAction = 'respond' | 'review' | 'merge' | 'open' | 'read';

export interface InboxRow {
  /** The workspace's branch, or `merge:<id>`. */
  key: string;
  branch: string;
  title: string;
  kind: InboxKind;
  /** Its state, in the sidebar's words: "Plan ready", "Asks a question", "Ready to review". */
  words: string;
  /** How much there is, after its branch: "3 commits", "no commits". */
  detail?: string;
  /** What it takes to decide it: a report's or a plan's first words, what it asks, what stops a merge. */
  says?: string;
  /** What it says is a command. */
  code?: true;
  /** What it asks, with the answers it offers. */
  questions?: ThreadQuestion[];
  /** Since when it waits; absent when not recorded. */
  since?: string;
  action: InboxAction;
  /** Its change was checked (V120): of its findings, its errors alone are said. */
  checked?: true;
  /** A merge's row: the entry. */
  entry?: MergeEntry;
}

/** A merge into the default branch (decision 855). */
export interface MergedRow {
  sha: string;
  at: string;
  title: string;
  branch?: string;
  into: string;
  pushed?: boolean;
  /** Who approved it, when recorded: the person or Hive. */
  by?: 'you' | 'hive';
}

/** When a workspace's current state began, as recorded; else when it last acted or started. */
const sinceOf = (workspace: WorkspaceSummary) =>
  workspace.activity?.since ?? workspace.lastAction ?? workspace.created;

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** The first words of its newest report; without one, of its brief. */
function firstWords({ activity, brief }: WorkspaceSummary): string | undefined {
  const report = activity?.report;
  return report ? (report.about ?? report.text.replace(/^#+\s*/, '')) : briefFirst(brief);
}

/** What every row of a workspace has; its state's word is its row's in the sidebar. */
const baseOf = (row: WorkspaceRow) => ({
  key: row.workspace.branch,
  branch: row.workspace.branch,
  title: workspaceName(row.workspace),
  words: rowWords(row, Date.now()).word,
  since: sinceOf(row.workspace),
});

/** A waiting row: its plan, its question or permission, its interruption, Hive stopped. */
function waitingRow(row: WorkspaceRow): InboxRow {
  const { workspace, next } = row;
  const { agent, activity, hive } = workspace;
  const base = { ...baseOf(row), kind: 'asks' as const, action: 'respond' as const };
  const says = (text: string | undefined) => (text ? { ...base, says: capital(text) } : base);
  if (agent.state === 'plan-ready') {
    const about = firstWords(workspace);
    return { ...base, kind: 'plan', ...(about ? { says: about } : {}) };
  }
  if (agent.interrupted) return says('Its turn was stopped. It waits at its prompt.');
  const asks = activity?.asks;
  if (asks?.questions) return { ...base, questions: asks.questions };
  if (asks) {
    const { verb, subject } = asksToDo(asks, workspace.worktree.path);
    return verb === 'run'
      ? { ...base, says: subject, code: true }
      : says(verb === 'use' ? `use ${subject}` : `${verb} ${subject}`);
  }
  if (hive?.step === 'stuck') return says(hive.note);
  return says(next.blocked ?? agent.waitingFor);
}

/** A review group's row: to review, approved, or a report without commits. */
function reviewRow(row: WorkspaceRow, reviews: BranchReviewList | null): InboxRow {
  const { workspace, next } = row;
  const about = firstWords(workspace);
  const base = { ...baseOf(row), ...(about ? { says: about } : {}) };
  if (next.text === 'Finished without commits') {
    return { ...base, kind: 'answered', detail: 'no commits', action: 'read' };
  }
  const commits = plural(workspace.ahead, 'commit');
  // As the sidebar says it (`workspaceNext`): an approval of its tip is the merge's to take.
  if (next.text.startsWith('Approved')) {
    return { ...base, kind: 'approved', detail: commits, action: 'merge' };
  }
  const review = reviews?.reviews.find((r) => r.branch === workspace.branch);
  const since = review?.refs.find((r) => r.name === workspace.branch)?.since ?? 0;
  const left = leftWords(workspace.check)?.toLowerCase();
  const news = left && `${plural(since, 'commit')} since your review, ${left}`;
  return {
    ...base,
    kind: 'review',
    // The sidebar's row has its commits for a word there.
    ...(next.text === 'Ready for review' ? { words: 'Ready to review' } : {}),
    detail: since > 0 ? (news ?? `${commits}, ${since} since your review`) : (left ?? commits),
    ...(left ? { checked: true as const } : {}),
    action: 'review',
  };
}

/** What goes on in a workspace at work, and since when: its agent, or Symbiote's check of what it
 * made (V120). */
export function atWork({ workspace, next }: WorkspaceRow): { words: string; since?: string } {
  const { agent, activity, check } = workspace;
  const since = agent.state === 'checking' ? check?.since : activity?.since;
  const on = [agent.kind && AGENT_NAMES[agent.kind], modelOf(agent)].filter(Boolean).join(', ');
  return {
    words:
      agent.state === 'checking'
        ? next.text
        : [next.doing ?? 'Working', on].filter(Boolean).join('. '),
    ...(since ? { since } : {}),
  };
}

/** The states of a merge that wait for the person, and what its row says of each. */
const MERGE_WAITS: Partial<Record<MergeEntry['state'], string>> = {
  'needs-you': 'Its merge needs you',
  ready: 'Ready to land',
  failed: 'Its merge failed',
};

/** A merge that waits for the person: its page answers it. */
function mergeRow(entry: MergeEntry): InboxRow[] {
  const words = MERGE_WAITS[entry.state];
  if (!words) return [];
  return [
    {
      key: `merge:${entry.id}`,
      branch: entry.branch,
      title: mergeRowWords(entry, undefined, Date.now()).title,
      kind: 'merge',
      words,
      detail: `into ${entry.into}`,
      says: mergeState(entry).text.replace(': ready to land', ''),
      since: entry.updated,
      action: 'open',
      entry,
    },
  ];
}

/** The inbox: each workspace that waits for the person and each merge that does, oldest first. */
export function inbox(
  groups: WorkspaceGroups,
  merges: readonly MergeEntry[],
  reviews: BranchReviewList | null,
): InboxRow[] {
  const queued = new Set(merges.flatMap((e) => (e.state === 'landed' ? [] : [e.branch])));
  const rows: InboxRow[] = [
    ...groups.waiting.map(waitingRow),
    // Approved and in the queue: the merge's row says it, when it needs the person.
    ...groups.review
      .map((row) => reviewRow(row, reviews))
      .filter((row) => row.kind !== 'approved' || !queued.has(row.branch)),
    ...merges.flatMap(mergeRow),
  ];
  const time = (row: InboxRow) => (row.since ? Date.parse(row.since) : Number.POSITIVE_INFINITY);
  return rows.sort((a, b) => time(a) - time(b));
}

/** The merger's subject, `Merge <branch>: <title>`: the title; else the subject as git has it. */
const titleOf = (subject: string, branch: string | undefined) =>
  branch && subject.startsWith(`Merge ${branch}: `)
    ? subject.slice(`Merge ${branch}: `.length)
    : subject;

/**
 * Merges into the default branch in the day read's week (decision 855): git's first-parent merges,
 * and the queue's fast-forwards, which make no merge commit; oldest first. Who approved it, when
 * recorded: the queue's entry (Hive's or the person's), else the branch's approving verdict.
 */
export function mergedRows(
  day: WorkspaceDay | null,
  merges: readonly MergeEntry[],
  list: readonly WorkspaceSummary[],
  reviews: BranchReviewList | null,
): MergedRow[] {
  const named = (branch: string | undefined) => {
    const workspace = branch ? list.find((w) => w.branch === branch) : undefined;
    return workspace ? workspaceName(workspace) : undefined;
  };
  const approver = (branch: string | undefined, sha: string): MergedRow['by'] => {
    if (!branch) return undefined;
    const entry = merges.find((e) => e.branch === branch && e.merge === sha);
    if (entry) return entry.by === 'hive' ? 'hive' : 'you';
    const verdict = reviews?.reviews.find((r) => r.branch === branch)?.verdict;
    if (verdict?.event !== 'approve') return undefined;
    return verdict.via === 'hive' ? 'hive' : 'you';
  };
  // A workspace Symbiote knows, listed or in the day's starts: the merger's subject names it. A
  // person's "Merge V90: …" names no branch, and is said whole.
  const known = (branch: string | undefined) =>
    branch !== undefined && day?.started[branch] !== undefined ? branch : undefined;
  const rows: MergedRow[] = (day?.merges ?? []).map((merge) => {
    const by = approver(merge.branch, merge.sha);
    return {
      sha: merge.sha,
      at: merge.at,
      title: named(merge.branch) ?? titleOf(merge.subject, known(merge.branch)),
      into: merge.into,
      ...(merge.branch ? { branch: merge.branch } : {}),
      ...(merge.pushed !== undefined ? { pushed: merge.pushed } : {}),
      ...(by ? { by } : {}),
    };
  });
  const since = day ? Date.parse(day.since) : Number.POSITIVE_INFINITY;
  for (const entry of merges) {
    if (entry.state !== 'landed' || entry.strategy !== 'fast-forward') continue;
    if (!entry.merge || !entry.landed || Date.parse(entry.landed) < since) continue;
    if (rows.some((row) => row.sha === entry.merge)) continue;
    rows.push({
      sha: entry.merge,
      at: entry.landed,
      title: named(entry.branch) ?? titleOf(entry.title, entry.branch),
      branch: entry.branch,
      into: entry.into,
      ...(entry.pushed ? { pushed: entry.pushed.ok } : {}),
      by: entry.by === 'hive' ? 'hive' : 'you',
    });
  }
  return rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** A workspace's change's findings, by its tip: when its graph was analyzed (V93, decision 892). */
export const findingsOf = (
  tip: string | null,
  graphs: WorkspaceFindings['graphs'],
): WorkspaceFindings['graphs'][number] | undefined =>
  tip ? graphs.find((graph) => graph.head === tip) : undefined;
