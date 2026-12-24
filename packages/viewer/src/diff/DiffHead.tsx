// A review's toolbar (V60, V72; V119, decision 1254): what is reviewed, its pages, a step before and
// after, what opens the file, and what is rare.
import type { ReactNode } from 'react';
import type { BranchReviewInfo, Graph, ReviewFile } from '@symbiote/core';
import { pairLabel } from './DiffProgress.js';
import { FileTotals } from './FileTotals.js';
import { MoreActions, type MenuAction } from '../ui/MoreActions.js';
import { diffName, revisionsLabel, type DiffView } from '../shell/pages.js';
import { briefTip, workspaceHref, workspaceName } from '../workspaces/workspaces.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { ArrowDownIcon, ArrowUpIcon, EditorIcon, SpinIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';

/** To Check's tab (V120): how many places wait for the person, or that the check goes on. */
export interface CheckTab {
  /** Undefined until it is known. */
  left: number | undefined;
  running: boolean;
}

/**
 * The diff's pages (V60, decision 431): Files and Graph, `g` between them; on a branch's review with
 * a check To Check before them (V120, decision 1303), a number each. While the change is analyzed
 * (`building`, V90) Graph is its steps, a spinner beside its name.
 */
export function PageSwitch({
  page,
  onPage,
  building = false,
  check,
}: {
  page: DiffView;
  onPage: (page: DiffView) => void;
  building?: boolean;
  check?: CheckTab | undefined;
}) {
  const views: [DiffView, string, string][] = [
    ...(check
      ? [['check', 'To Check', 'The code no test holds'] as [DiffView, string, string]]
      : []),
    ['files', 'Files', 'The changed files and their diffs'],
    ['graph', 'Graph', 'The changed symbols and the calls between them'],
  ];
  return (
    <div className="scopes page-switch" role="tablist" aria-label="Page">
      {views.map(([view, name, words], i) => (
        <button
          key={view}
          type="button"
          role="tab"
          aria-selected={page === view}
          className={`scope${page === view ? ' active' : ''}`}
          {...tip(words, { keys: check ? String(i + 1) : 'g', side: 'bottom' })}
          onClick={() => onPage(view)}
        >
          {(view === 'graph' ? building : view === 'check' && check?.running) && <SpinIcon />}
          {name}
          {view === 'check' && !!check?.left && <span className="count">{check.left}</span>}
        </button>
      ))}
    </div>
  );
}

/** One of the toolbar's two arrows: what it goes to, its key, and what it does. */
export interface Step {
  label: string;
  keys: string;
  /** Absent: nothing that way. */
  onStep: (() => void) | undefined;
}

/** The arrows before and after: the places on To Check, the files on Files, the changes on Graph. */
export function Steps({ before, after }: { before: Step; after: Step }) {
  const button = ({ label, keys, onStep }: Step, icon: ReactNode) => (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      disabled={!onStep}
      {...tip(label, { keys, side: 'bottom' })}
      onClick={onStep}
    >
      {icon}
    </button>
  );
  return (
    <div className="tools steps-track">
      {button(before, <ArrowUpIcon />)}
      {button(after, <ArrowDownIcon />)}
    </div>
  );
}

/** What the page shows, opened in VS Code (`o`), and the page's rarer commands. */
export function OpenAndMore({
  open,
  actions,
}: {
  /** Absent where the server opens no file; `onOpen` absent while nothing is picked. */
  open?: { what: string; onOpen: (() => void) | undefined } | undefined;
  actions: MenuAction[];
}) {
  if (!open && actions.length === 0) return null;
  return (
    <div className="tools">
      {open && (
        <button
          id="open-in-editor"
          type="button"
          className="icon-button"
          aria-label="Open in VS Code"
          disabled={!open.onOpen}
          {...tip(open.what, { keys: 'o', side: 'bottom' })}
          onClick={open.onOpen}
        >
          <EditorIcon />
        </button>
      )}
      <MoreActions actions={actions} />
    </div>
  );
}

/**
 * What the page reviews, its title: the workspace whose branch it is, a link to it (V18b); else the
 * pull or merge request; else "Review of wip" (V15), or the commits compared.
 */
export function DiffName({
  graph,
  review,
}: {
  /** Absent while it is analyzed. */
  graph?: Graph | undefined;
  review: BranchReviewInfo | undefined;
}) {
  const request = graph?.changeRequest;
  if (request) {
    return (
      <a className="request" href={request.url} target="_blank" rel="noreferrer">
        {diffName(graph)}
      </a>
    );
  }
  if (review) return <ReviewName review={review} />;
  return graph ? <span className="revisions">{diffName(graph)}</span> : null;
}

/** A pull request's state beside its title, where it is not simply open. */
export function RequestState({ graph }: { graph: Graph }) {
  const request = graph.changeRequest;
  if (!request) return null;
  return (
    <>
      {request.draft && <span className="chip">draft</span>}
      {request.state !== 'open' && <span className="chip">{request.state}</span>}
    </>
  );
}

/** Its own component: only a review reads the workspaces; a diff of two commits asks nothing more. */
function ReviewName({ review }: { review: BranchReviewInfo }) {
  const workspace = useWorkspaces().list?.workspaces.find((f) => f.branch === review.branch);
  if (!workspace) {
    return (
      <span className="review-of" {...tip(review.note, { side: 'bottom' })}>
        Review of {review.branch}
      </span>
    );
  }
  const name = workspaceName(workspace);
  return (
    <a
      className="review-workspace"
      href={workspaceHref(review.branch)}
      aria-label={`Workspace: ${name}`}
      {...tip(briefTip(workspace.brief), { side: 'bottom' })}
    >
      {name}
    </a>
  );
}

/** At most this many commits are named by `./api/about` (V118): that many may be more. */
const MOST_COMMITS = 20;

/** How many commits: "3", "20 or more"; none where they are not known. */
export function commitCount(commits: readonly string[] | undefined): string | null {
  if (!commits || commits.length === 0) return null;
  return commits.length < MOST_COMMITS ? String(commits.length) : `${MOST_COMMITS} or more`;
}

/** "3 commits". */
function commitWords(commits: readonly string[] | undefined): string | null {
  const count = commitCount(commits);
  return count && `${count} commit${count === '1' ? '' : 's'}`;
}

/**
 * The line under the title: for a review its branch, where it goes, its commits and those since the
 * last review (V15); else the commits compared, where they are not the title, and the lines changed.
 */
export function DiffLine({
  graph,
  review,
  commits,
  files,
}: {
  graph?: Graph | undefined;
  review: BranchReviewInfo | undefined;
  commits: readonly string[] | undefined;
  files: readonly ReviewFile[];
}) {
  if (review) {
    const { branch, into, since } = review;
    const words = [
      into ? `${branch} into ${into}` : branch,
      commitWords(commits),
      since
        ? `${since} since your last review`
        : since === 0
          ? 'none since your last review'
          : null,
    ];
    return (
      // The commits compared are in the facts, which wait for the graph: here at any time.
      <span className="diff-line" {...tip(pairLabel(review), { side: 'bottom', code: true })}>
        {words.filter(Boolean).join(', ')}
      </span>
    );
  }
  const count = graph?.stats.filesChanged ?? files.length;
  return (
    <span className="diff-line">
      {graph?.changeRequest && `${revisionsLabel(graph)}, `}
      {plural(count, 'file')}
      <FileTotals files={files} />
    </span>
  );
}
