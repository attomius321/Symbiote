import type {
  IssueDecision,
  IssueFilter,
  IssueSource,
  IssueSummary,
  IssueWatchVerdict,
} from '@symbiote/core';
import { longDate } from '../history/commits.js';
import { Loading } from '../ui/Loading.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { listTime } from '../ui/when-words.js';
import { workspaceName } from '../workspaces/workspaces.js';
import type { WorkspaceRow } from '../workspaces/workspace-groups.js';
import { DecisionChip } from './HiveCard.js';
import type { WorkspaceWords } from './issue-workspace.js';
import {
  authorName,
  commentCount,
  emptyWords,
  labelColour,
  problemTitle,
  rowLabels,
} from './issues.js';
import { verdictChip } from './watch.js';

/** What the list has read: a page of issues or more, and what it was asked. */
export interface IssueList {
  source: IssueSource | null;
  issues: IssueSummary[];
  /** The state and the search the rows are of: the ones asked now may still be read. */
  of: { state: IssueFilter; search: string };
  next?: string;
  /** Reading the first page (`first`) or the next (`more`). */
  reading: 'first' | 'more' | null;
  /** The server's own refusal or no answer; the forge's are `source.problem`. */
  error?: string;
}

/** An issue's open workspace and what the row says of it (V119). */
export interface IssueWork extends WorkspaceWords {
  row: WorkspaceRow;
}

/** The list's rows, its state (reading, empty, a problem) and its end. */
export function IssueRows({
  list,
  picked,
  now,
  decided,
  running,
  watched,
  work,
  onPick,
  onMore,
  onRetry,
}: {
  list: IssueList;
  picked: number | undefined;
  now: number;
  /** Each classified issue's decision (decision 1055). */
  decided: ReadonlyMap<number, IssueDecision>;
  running: ReadonlySet<number>;
  /** Each labelled issue's verdict (HV13a, decision 1105). */
  watched: ReadonlyMap<number, IssueWatchVerdict>;
  /** Each issue's open workspace (HV10b, decision 1013; V119). */
  work: ReadonlyMap<number, IssueWork>;
  onPick: (number: number) => void;
  onMore: () => void;
  onRetry: () => void;
}) {
  const problem = list.source?.problem;
  if (list.reading === 'first' && list.issues.length === 0) {
    return <Reading>Reading the issues…</Reading>;
  }
  if (problem || (list.error && list.issues.length === 0)) {
    return (
      <div className="issues-failed" role="alert">
        <Nothing
          title={
            problem ? problemTitle(problem, list.source?.forge?.kind) : 'The issues were not read'
          }
          action={
            <button type="button" className="button secondary" onClick={onRetry}>
              Retry
            </button>
          }
        >
          <p>{problem?.message ?? list.error}</p>
        </Nothing>
      </div>
    );
  }
  if (list.issues.length === 0) {
    const { state, search } = list.of;
    return search ? (
      <Nothing title="Nothing found">
        <p>{emptyWords(state, search)}</p>
      </Nothing>
    ) : (
      <Nothing title={emptyWords(state, '').replace(/\.$/, '')} />
    );
  }
  return (
    <div className="list-rows issues-scroll" aria-busy={list.reading === 'first'}>
      <ul className="issues-rows">
        {list.issues.map((issue) => (
          <li key={issue.number}>
            <button
              type="button"
              className="list-row tall issues-row"
              aria-current={issue.number === picked ? 'true' : undefined}
              onClick={() => onPick(issue.number)}
            >
              <span className="list-line">
                <span className="list-name issues-row-title" {...tip(issue.title)}>
                  {issue.title}
                </span>
                <span
                  className="list-end"
                  {...tip(`Updated ${longDate(issue.updated)}\nOpened ${longDate(issue.created)}`)}
                >
                  {listTime(issue.updated, now)}
                </span>
              </span>
              <span className="list-more">
                <span className="issues-row-by">
                  <span className="issues-row-number">#{issue.number}</span> by{' '}
                  {authorName(issue.author)}
                </span>
                {issue.labels.length > 0 && <RowLabels labels={issue.labels} />}
              </span>
              <span className="list-more">
                <RowState work={work.get(issue.number)} comments={issue.comments} />
                <span className="issues-row-ends">
                  {list.of.state === 'all' && issue.state === 'closed' && (
                    <StatusLabel tone="ok" className="issues-row-closed">
                      Closed
                    </StatusLabel>
                  )}
                  <WatchChip verdict={watched.get(issue.number)} />
                  <DecisionChip
                    decision={decided.get(issue.number)}
                    running={running.has(issue.number)}
                  />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {(list.next || list.error) && (
        <div className="issues-end">
          {list.error && <p className="error">{list.error}</p>}
          {list.next &&
            (list.reading === 'more' ? (
              <Loading>Reading more…</Loading>
            ) : (
              <button type="button" className="button secondary" onClick={onMore}>
                Load More
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/** A row's last line: its workspace and how it is, else how many comments. */
function RowState({ work, comments }: { work: IssueWork | undefined; comments: number }) {
  if (!work) return <span className="issues-row-state">{commentCount(comments)}</span>;
  const { workspace } = work.row;
  return (
    <span
      className="issues-row-state issues-row-workspace"
      {...tip(workspace.branch, { code: true })}
    >
      <StatusLabel tone={work.tone}>
        {workspaceName(workspace)} {work.words}
      </StatusLabel>
    </span>
  );
}

/** A label: the forge's colour as a dot, and its name. */
function Label({ label }: { label: IssueSummary['labels'][number] }) {
  const colour = labelColour(label.color);
  return (
    <span className="issues-label">
      {colour && (
        <span className="issues-label-dot" aria-hidden="true" style={{ background: colour }} />
      )}
      {label.name}
    </span>
  );
}

/** A row's labels: the first few that fit whole on its line; all of them in the tip. */
function RowLabels({ labels }: { labels: IssueSummary['labels'] }) {
  const { shown, more } = rowLabels(labels);
  return (
    <span className="issues-labels" {...tip(labels.map((label) => label.name).join('\n'))}>
      {shown.map((label) => (
        <Label key={label.name} label={label} />
      ))}
      {more > 0 && (
        <span className="issues-label" aria-label={`${more} more labels`}>
          +{more}
        </span>
      )}
    </span>
  );
}

/** An issue's labels, all of them. */
export function Labels({ labels }: { labels: IssueSummary['labels'] }) {
  return (
    <p className="issues-labels">
      {labels.map((label) => (
        <Label key={label.name} label={label} />
      ))}
    </p>
  );
}

/** A row's verdict of the label watch (HV13a): Let in or Left out, why in its tip. */
function WatchChip({ verdict }: { verdict: IssueWatchVerdict | undefined }) {
  if (!verdict) return null;
  const chip = verdictChip(verdict);
  return (
    <span className="issues-watch" {...tip(chip.tip)}>
      <StatusLabel tone={chip.tone}>{chip.word}</StatusLabel>
    </span>
  );
}
