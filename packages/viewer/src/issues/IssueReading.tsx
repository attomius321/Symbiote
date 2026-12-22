import { useEffect, useState, type ReactNode } from 'react';
import type {
  Issue,
  IssueAnswer,
  IssueComment,
  IssueQueueAnswer,
  IssueRecord,
  IssueWatchVerdict,
} from '@symbiote/core';
import { longDate } from '../history/commits.js';
import { useHive } from '../shell/hive.js';
import { useShell } from '../shell/shell-context.js';
import { getJson } from '../ui/http.js';
import { ExternalIcon, IssuesIcon } from '../ui/icons.js';
import { markdownNodes, useMarkdown } from '../ui/markdown.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { whenWords } from '../ui/when-words.js';
import { workspaceName } from '../workspaces/workspaces.js';
import { startOffer } from './classification.js';
import { HiveCard } from './HiveCard.js';
import { issueTokens } from './issue-text.js';
import { Labels, type IssueWork } from './IssueRows.js';
import {
  afterName,
  authorName,
  commentsWords,
  FORGE_NAMES,
  issueAddress,
  roleWord,
} from './issues.js';
import { queueLine } from './queue.js';
import { readClassification, type ClassifierState } from './useClassifier.js';
import { verdictChip, verdictLine } from './watch.js';

/** The issue picked as the page read it: whole, or why not; null before the answer. */
export interface ReadIssue {
  number: number;
  read?: IssueAnswer;
  error?: string;
  /** Being read again: its text stays, its hash may be an older text's. */
  again?: true;
}

/**
 * The picked issue, read whole: again on Refresh and after a Classify, which read it as it was then
 * (its hash is the record's).
 */
export function useIssue(
  number: number | undefined,
  round: number,
  fresh: IssueRecord | undefined,
): ReadIssue | null {
  const [answer, setAnswer] = useState<ReadIssue | null>(null);
  useEffect(() => {
    if (!number) return;
    let live = true;
    setAnswer((was) =>
      was?.number === number && was.read?.issue ? { ...was, again: true } : null,
    );
    getJson<IssueAnswer>(issueAddress(number))
      .then((read) => live && setAnswer({ number, read }))
      .catch((failed: unknown) => live && setAnswer({ number, error: (failed as Error).message }));
    return () => {
      live = false;
    };
  }, [number, round, fresh]);
  return answer?.number === number ? answer : null;
}

/** "Yesterday." for a time that ends a sentence of its own. */
const sentence = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}.`;

/** The issue picked (IS1): its title, who opened it and when, Hive's part, its text, its comments. */
export function IssueReading({
  number,
  answer,
  round,
  classifier,
  queue,
  watched,
  work,
}: {
  number: number;
  answer: ReadIssue | null;
  round: number;
  classifier: ClassifierState;
  /** The queue (HV13b): the issue's place and why it waits. */
  queue: IssueQueueAnswer | null;
  /** The label watch's verdict on it (HV13a). */
  watched: IssueWatchVerdict | undefined;
  /** The issue's open workspace (HV10b, V119). */
  work: IssueWork | undefined;
}) {
  const [kept, setKept] = useState<{ number: number; record: IssueRecord | null }>();
  const hive = useHive();
  const lexer = useMarkdown();

  useEffect(() => {
    let live = true;
    readClassification(number)
      .then((record) => live && setKept({ number, record }))
      .catch(() => live && setKept({ number, record: null }));
    return () => {
      live = false;
    };
  }, [number, round]);

  const text = (body: string) =>
    lexer ? (
      <div className="markdown doc issues-text">{markdownNodes(issueTokens(lexer(body)))}</div>
    ) : (
      <div className="issues-text issues-plain">{body}</div>
    );

  const issue: Issue | undefined = answer?.read?.issue;
  const problem = answer?.read?.problem?.message ?? answer?.error;
  if (problem) {
    return (
      <div className="issues-failed" role="alert">
        <Nothing icon={<IssuesIcon />} title={`#${number} was not read`}>
          <p>{problem}</p>
        </Nothing>
      </div>
    );
  }
  if (!issue) return <Reading>Reading #{number}…</Reading>;

  const now = Date.now();
  const role = roleWord(issue.author.role);
  // The record: this page's mark's, else its Classify's, else the one read; undefined until read.
  const record =
    classifier.marked[number] ??
    classifier.fresh[number] ??
    (kept?.number === number ? kept.record : undefined);
  // Nothing is offered on an older text's hash.
  const snapshot = answer?.again ? undefined : answer?.read?.snapshot;
  const ending = commentsWords(issue);

  return (
    <div className="issues-issue-body">
      <article className="issues-article">
        <h2 className="issues-title">{issue.title}</h2>
        <p className="issues-byline">
          <span>
            #{number}, opened{' '}
            <span {...tip(longDate(issue.created))}>{whenWords(issue.created, now)}</span> by{' '}
            {authorName(issue.author)}
            {role && (
              <>
                , <span className="issues-role">{role}</span>
              </>
            )}
          </span>
          {issue.state === 'closed' && (
            <StatusLabel tone="ok" className="issues-state-word">
              Closed
            </StatusLabel>
          )}
          <a className="link issues-open" href={issue.url} target="_blank" rel="noreferrer">
            Open on {FORGE_NAMES[issue.forge]}
            <ExternalIcon />
          </a>
        </p>
        {issue.labels.length > 0 && <Labels labels={issue.labels} />}
        {watched && (
          <p className="issues-watched">
            <StatusLabel tone={verdictChip(watched).tone}>
              {verdictLine(watched)}{' '}
              <span {...tip(longDate(watched.at))}>{sentence(whenWords(watched.at, now))}</span>
            </StatusLabel>
          </p>
        )}
        {hive || record
          ? record !== undefined &&
            classifier.read && (
              <HiveCard
                number={number}
                record={record}
                hive={hive}
                about={classifier.read.about}
                identity={classifier.read.identity}
                snapshot={snapshot}
                running={classifier.running.has(number)}
                refused={classifier.refused[number]}
                text={text}
                now={now}
                onClassify={() => classifier.classify(number)}
                offer={startOffer({
                  hive,
                  record,
                  snapshot,
                  workspace: work?.row.workspace,
                  state: issue.state,
                })}
                starting={classifier.starting.has(number)}
                startRefused={classifier.startRefused[number]}
                onStart={() => classifier.start(number)}
                queued={queue ? queueLine(queue, number, now) : null}
                marking={classifier.marking.has(number)}
                markRefused={classifier.markRefused[number]}
                onMark={(right) => classifier.mark(number, right)}
              />
            )
          : work && <WorkLine work={work} />}
        {issue.body.trim() ? text(issue.body) : <p className="issues-muted">No description.</p>}
        <h3 className="issues-comments-head">
          Comments <span className="count">{issue.comments}</span>
        </h3>
        {issue.thread.length > 0 && (
          <ol className="issues-comments">
            {issue.thread.map((comment, i) => (
              <Comment key={comment.url ?? i} comment={comment} text={text} now={now} />
            ))}
          </ol>
        )}
        {ending && <p className="issues-muted issues-comments-end">{ending}</p>}
      </article>
    </div>
  );
}

/** The issue's open workspace (V119), linked; with Hive's part on the issue, that says it. */
function WorkLine({ work }: { work: IssueWork }) {
  const shell = useShell();
  const { workspace } = work.row;
  return (
    <p className="issues-work">
      <StatusLabel tone={work.tone}>
        <a
          href={`/?branch=${encodeURIComponent(workspace.branch)}`}
          {...tip(workspace.branch, { code: true })}
          onClick={(event) => {
            if (!shell) return;
            event.preventDefault();
            shell.navigate({ page: 'workspace', branch: workspace.branch });
          }}
        >
          {workspaceName(workspace)}
        </a>{' '}
        {work.words}
      </StatusLabel>
    </p>
  );
}

function Comment({
  comment,
  text,
  now,
}: {
  comment: IssueComment;
  text: (body: string) => ReactNode;
  now: number;
}) {
  const role = roleWord(comment.author.role);
  return (
    <li className="issues-comment">
      <p className="issues-comment-head">
        <span className="issues-comment-author">{authorName(comment.author)}</span>{' '}
        {role && (
          <>
            <span className="issues-role">{role}</span>,{' '}
          </>
        )}
        <span {...tip(longDate(comment.created))}>{afterName(comment.created, now)}</span>
      </p>
      {comment.body.trim() ? text(comment.body) : <p className="issues-muted">No text.</p>}
    </li>
  );
}
