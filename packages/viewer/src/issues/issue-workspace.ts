// An issue and its workspace (V119), pure: the brief a workspace started from an issue begins with,
// what links the two, and what the issue's row says of its workspace.
import type { IssueSource, MergeEntry, WorkspaceSummary } from '@symbiote/core';
import type { StatusTone } from '../ui/StatusLabel.js';
import type { BriefForm } from '../workspaces/brief.js';
import type { WorkspaceRow } from '../workspaces/workspace-groups.js';
import { shownMarkdown } from './issue-text.js';

type Forge = NonNullable<IssueSource['forge']>;

/** What of an issue its brief and the link between the two need. */
export interface IssueSubject {
  number: number;
  url: string;
  title: string;
  body: string;
  labels: readonly { name: string }[];
}

/**
 * Where a brief came from, in its Notes: the line the server writes first in the brief of a
 * workspace Hive starts from an issue (HV10, `workspace-brief.ts`), so both read back the same.
 */
export const issueOrigin = (issue: Pick<IssueSubject, 'number' | 'url'>): string =>
  `From issue #${issue.number} (${issue.url}).`;

const ORIGIN = /^From issue #(\d+) \((https?:\/\/[^\s()]+)\)[.,]/m;

/** The issue a brief says it is from; null when no line of it says so. */
export function briefOrigin(brief: string): { number: number; url: string } | null {
  const found = ORIGIN.exec(brief);
  return found ? { number: Number(found[1]), url: found[2]! } : null;
}

/** The addresses a project's issue has on its forge: GitLab reads two. */
function isOn(forge: Forge, number: number, url: string): boolean {
  const at = `https://${forge.host}/${forge.project}`;
  return forge.kind === 'github'
    ? url === `${at}/issues/${number}`
    : url === `${at}/-/issues/${number}` || url === `${at}/-/work_items/${number}`;
}

/**
 * The number of the issue a workspace was started from, on `forge`: what Hive's start recorded
 * (HV10), else what its brief says (V119: a person's start keeps no other record, decision 1061).
 */
export function issueNumberOf(
  workspace: Pick<WorkspaceSummary, 'issue' | 'brief'>,
  forge: Forge,
): number | undefined {
  const { issue } = workspace;
  if (issue) {
    const same =
      issue.forge === forge.kind && issue.host === forge.host && issue.project === forge.project;
    return same ? issue.number : undefined;
  }
  const from = briefOrigin(workspace.brief ?? '');
  return from && isOn(forge, from.number, from.url) ? from.number : undefined;
}

/** What the Start page is given: its form without a check, which it writes itself. */
export type IssueDraft = Pick<BriefForm, 'kind' | 'title' | 'main' | 'more' | 'branch'> & {
  documents: [];
  /** The last start's choices of agent, model and effort, kept as they were. */
  run?: unknown;
};

const field = (draft: unknown, name: string): unknown =>
  draft && typeof draft === 'object' ? (draft as Record<string, unknown>)[name] : undefined;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The brief a workspace from `issue` begins with, for the person to read and change before it
 * starts: its title, its text as the forge shows it, and where it came from. `kept` is the draft
 * it replaces, whose choices of agent and model stay.
 */
export function issueDraft(issue: IssueSubject, kept: unknown): IssueDraft {
  const run = field(kept, 'run');
  return {
    kind: issue.labels.some(({ name }) => /\bbug\b/i.test(name)) ? 'fix' : 'feature',
    title: issue.title,
    main: shownMarkdown(issue.body),
    more: { notes: issueOrigin(issue) },
    branch: null,
    documents: [],
    ...(run === undefined ? {} : { run }),
  };
}

/** The title of a brief begun and not started ('' when it has none yet); null when none is. */
export function begunDraft(draft: unknown): string | null {
  const title = text(field(draft, 'title'));
  if (title) return title;
  const more = field(draft, 'more');
  const documents = field(draft, 'documents');
  const begun =
    text(field(draft, 'main')) !== '' ||
    Object.values(more && typeof more === 'object' ? more : {}).some((part) => text(part)) ||
    (Array.isArray(documents) && documents.length > 0);
  return begun ? '' : null;
}

/** Whether a draft is `issue`'s already: opened again as the person left it. */
export function draftIsFrom(draft: unknown, issue: Pick<IssueSubject, 'number' | 'url'>): boolean {
  return text(field(field(draft, 'more'), 'notes')).includes(issueOrigin(issue));
}

/** What a row says of its issue's workspace, after its name: "is merging", "has a plan". */
export interface WorkspaceWords {
  words: string;
  tone: StatusTone;
}

const said = (tone: StatusTone, words: string): WorkspaceWords => ({ tone, words });

type Step = NonNullable<WorkspaceSummary['hive']>['step'];

const STEPS: Record<Step, WorkspaceWords> = {
  writing: said('run', 'is at work'),
  checking: said('run', 'is being checked'),
  reviewing: said('run', 'is being reviewed'),
  landing: said('run', 'is landing'),
  stuck: said('error', 'stopped'),
  landed: said('ok', 'landed'),
  answered: said('ok', 'has its answer'),
};

const MERGES: Record<Exclude<MergeEntry['state'], 'landed'>, WorkspaceWords> = {
  queued: said('run', 'waits to merge'),
  merging: said('run', 'is merging'),
  resolving: said('run', 'is merging'),
  checking: said('run', 'is merging'),
  'needs-you': said('you', 'needs you to merge'),
  ready: said('you', 'is ready to land'),
  failed: said('error', 'did not merge'),
};

/**
 * How an issue's workspace is, in the words after its name: its merge first, unless the work went on
 * after it (one that landed with more to come, one that failed and is being fixed).
 */
export function workspaceWords(row: WorkspaceRow, merge: MergeEntry | undefined): WorkspaceWords {
  const { workspace, next } = row;
  const { agent, hive } = workspace;
  if (hive && !hive.off) return STEPS[hive.step];
  if (next.group === 'done') return said('ok', 'is merged');
  if (merge && merge.state !== 'landed') {
    if (merge.state !== 'failed' || next.group !== 'working') return MERGES[merge.state];
  }
  switch (next.group) {
    case 'working':
    case 'hive':
      return said('run', agent.state === 'checking' ? 'is being checked' : 'is at work');
    case 'waiting':
      if (agent.state === 'plan-ready') return said('you', 'has a plan');
      return workspace.activity?.asks?.questions
        ? said('you', 'asks a question')
        : said('you', 'waits for you');
    case 'review':
      return said('you', 'is ready to review');
    case 'stopped':
      return next.chip.tone === 'failed' ? said('error', 'failed') : said('idle', 'stopped');
  }
}
