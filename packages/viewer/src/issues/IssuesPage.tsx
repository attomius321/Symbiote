import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { IssueFilter, IssueListAnswer } from '@symbiote/core';
import { useHive } from '../shell/hive.js';
import { hrefOf } from '../shell/pages.js';
import { useShell } from '../shell/shell-context.js';
import { Help } from '../ui/Help.js';
import { getJson } from '../ui/http.js';
import { ExternalIcon, IssuesIcon, RefreshIcon } from '../ui/icons.js';
import { FindField, Nothing } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { Resizer } from '../ui/Resizer.js';
import { tip } from '../ui/tip.js';
import { ONE_PANE, useMedia } from '../ui/useMedia.js';
import { loadWidths, saveWidth } from '../ui/widths.js';
import { SetUpLink } from '../setup/NoCommits.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { workspaceNext } from '../workspaces/workspace-next.js';
import { mergeOf } from '../workspaces/workspace-words.js';
import { issueWorkspaces } from './classification.js';
import { workspaceWords } from './issue-workspace.js';
import { IssueReading, useIssue } from './IssueReading.js';
import { IssueRows, type IssueList, type IssueWork } from './IssueRows.js';
import {
  FORGE_NAMES,
  forgeIssuesUrl,
  listAddress,
  pageLine,
  problemTitle,
  problemWords,
  projectWords,
  STATES,
  tokenNote,
} from './issues.js';
import { QueueRows, useQueue } from './QueueRows.js';
import { todayWords } from './queue.js';
import { StartFromIssue } from './StartFromIssue.js';
import { useClassifier, useWatched } from './useClassifier.js';

/** How long the search waits after a key before it asks the forge (decision 947). */
const SEARCH_WAIT_MS = 400;

/**
 * The Issues page (IS1; V119): origin's GitHub or GitLab issues, read only. The list (a state, a
 * search on titles, 30 a page and Load More) beside the issue picked (its text and comments, a link
 * to it); the issue in the address (`?number=`). Nothing is polled: a read on opening, on Refresh,
 * on a state or a search (decision 950). HV13b: the queue is one of the lists while the label watch
 * is on or an issue waits, in order with why each waits; the person's marks are on Hive's part.
 */
export function IssuesPage({
  number,
  asked: words,
  visit,
}: {
  number?: number | undefined;
  /** The words its address hands to the search (⌘K's): over all the issues, open and closed. */
  asked?: string | undefined;
  /** Counts the ways here: the same words may be asked for again. */
  visit: number;
}) {
  const shell = useShell();
  const hive = useHive();
  const onePane = useMedia(ONE_PANE);
  const [state, setState] = useState<IssueFilter>(words ? 'all' : 'open');
  const [typed, setTyped] = useState(words ?? '');
  const [search, setSearch] = useState(words ?? '');
  const [round, setRound] = useState(0);
  const [list, setList] = useState<IssueList>({
    source: null,
    issues: [],
    of: { state: 'open', search: '' },
    reading: 'first',
  });
  const [width, setWidth] = useState(() => loadWidths().issues);
  const asked = useRef(0);
  const classifier = useClassifier(round);
  const watched = useWatched(round);
  // HV13b: the queue, read again after this page's Classify, Start in Hive or mark.
  const queue = useQueue(round, classifier.changes);
  const [queuePicked, setQueuePicked] = useState(false);
  const queueShown = queue !== null && (queue.watch || queue.entries.length > 0);
  const onQueue = queuePicked && queueShown;
  const { list: listed, reviews, merges } = useWorkspaces();
  const answer = useIssue(number, round, number ? classifier.fresh[number] : undefined);

  // Words handed over while the page is open.
  const shownAt = useRef(visit);
  useEffect(() => {
    if (visit === shownAt.current) return;
    shownAt.current = visit;
    if (!words) return;
    setState('all');
    setTyped(words);
    setSearch(words);
  }, [visit, words]);

  // The search asks once typing rests.
  useEffect(() => {
    const wait = setTimeout(() => setSearch(typed.trim()), SEARCH_WAIT_MS);
    return () => clearTimeout(wait);
  }, [typed]);

  // The first page, again on a state, a search or Refresh; an answer to an older ask is dropped.
  useEffect(() => {
    const ask = ++asked.current;
    const of = { state, search };
    setList((was) => ({ ...was, reading: 'first' }));
    getJson<IssueListAnswer>(listAddress(state, search))
      .then((answer) => {
        if (ask !== asked.current) return;
        const { issues = [], next, ...source } = answer;
        setList({ source, issues, of, ...(next ? { next } : {}), reading: null });
      })
      .catch((failed: unknown) => {
        if (ask !== asked.current) return;
        const error = (failed as Error).message;
        setList({ source: null, issues: [], of, reading: null, error });
      });
  }, [state, search, round]);

  const more = () => {
    if (!list.next || list.reading) return;
    const ask = ++asked.current;
    const failed = (error: string) => {
      if (ask === asked.current) setList((was) => ({ ...was, reading: null, error }));
    };
    setList((was) => {
      const rest: IssueList = { ...was, reading: 'more' };
      delete rest.error;
      return rest;
    });
    getJson<IssueListAnswer>(listAddress(state, search, list.next))
      .then((answer) => {
        if (answer.problem) return failed(answer.problem.message);
        if (ask !== asked.current) return;
        setList((was) => {
          const rest: IssueList = {
            ...was,
            issues: [...was.issues, ...(answer.issues ?? [])],
            reading: null,
          };
          delete rest.next;
          return answer.next ? { ...rest, next: answer.next } : rest;
        });
      })
      .catch((error: unknown) => failed((error as Error).message));
  };

  const pick = useCallback(
    (picked: number) => shell?.navigate({ page: 'issues', number: picked }),
    [shell],
  );
  const resize = useCallback((next: number | null) => {
    setWidth(next ?? undefined);
    saveWidth('issues', next);
  }, []);

  const { source } = list;
  const forge = source?.forge;
  const problem = source?.problem;
  const now = Date.now();
  const note = source ? tokenNote(source) : undefined;
  const again = () => setRound((n) => n + 1);

  // Each issue's open workspace (HV10b, V119), this page's starts first until the list has them.
  const work = new Map<number, IssueWork>();
  const started = Object.values(classifier.started);
  for (const [issue, workspace] of issueWorkspaces(
    [...(listed?.workspaces ?? []), ...started],
    forge,
  )) {
    const review = reviews?.reviews.find((r) => r.branch === workspace.branch);
    const row = { workspace, next: workspaceNext(workspace, review, now) };
    const { merge } = mergeOf(merges?.merges ?? [], workspace.branch);
    work.set(issue, { row, ...workspaceWords(row, merge) });
  }

  const head = (line: string | null | undefined, commands: boolean) => (
    <PageHead
      className="issues-head"
      title="Issues"
      beside={
        <Help label="About Issues">
          <p>
            The issues of the repository origin names, on GitHub or GitLab, read only: nothing is
            written to the forge.
          </p>
          <p>
            Anyone can open an issue on a public repository: its text is shown without its HTML, and
            its images as links, never loaded.
          </p>
          <p>
            Without a token, public issues are still read: GitHub allows 60 requests an hour then,
            and GitLab shows comments only with one.
          </p>
        </Help>
      }
      line={line && <span {...tip(forge && projectWords(forge))}>{line}</span>}
      back={
        onePane && number ? { label: 'All issues', href: hrefOf({ page: 'issues' }) } : undefined
      }
      actions={
        <>
          {commands && (
            <select
              aria-label="Which issues"
              value={onQueue ? 'queue' : state}
              onChange={(event) => {
                const { value } = event.target;
                setQueuePicked(value === 'queue');
                if (value !== 'queue') setState(value as IssueFilter);
              }}
            >
              {STATES.map(({ state: each, label }) => (
                <option key={each} value={each}>
                  {label}
                </option>
              ))}
              {queueShown && (
                <option value="queue">
                  Queue{queue.entries.length > 0 && ` (${queue.entries.length})`}
                </option>
              )}
            </select>
          )}
          <span className="tools">
            <button
              type="button"
              className="icon-button"
              aria-label="Refresh"
              {...tip('Read them again', { side: 'bottom' })}
              onClick={again}
              disabled={list.reading === 'first'}
            >
              <RefreshIcon />
            </button>
            {forge && (
              <a
                className="icon-button"
                href={forgeIssuesUrl(forge)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Issues on ${FORGE_NAMES[forge.kind]}`}
                {...tip(`Issues on ${FORGE_NAMES[forge.kind]}`, { side: 'bottom' })}
              >
                <ExternalIcon />
              </a>
            )}
          </span>
          {commands && !hive && (
            <StartFromIssue
              issue={answer?.read?.issue}
              work={number ? work.get(number) : undefined}
            />
          )}
        </>
      }
    />
  );

  if (problem && problem.kind !== 'forge') {
    const why = problemWords(problem);
    return (
      <div className="page issues">
        {head(undefined, false)}
        <div className="panes">
          <section className="pane issues-problem" aria-label="Issues">
            <Nothing
              icon={<IssuesIcon />}
              title={problemTitle(problem)}
              {...(problem.kind === 'no-origin' ? { action: <SetUpLink /> } : {})}
            >
              {why && <p>{why}</p>}
              <p>
                The Issues page reads the issues of the GitHub or GitLab repository that origin
                points to.
              </p>
            </Nothing>
          </section>
        </div>
      </div>
    );
  }

  /** The list was not read: it says why, once for the issue beside it. */
  const unread = list.issues.length === 0 && (problem !== undefined || list.error !== undefined);
  const saidBeside = unread && !onePane && (answer?.error ?? answer?.read?.problem) !== undefined;
  const line = pageLine({
    source,
    shown: unread ? null : list.issues.length,
    more: list.next !== undefined,
    ...list.of,
    queue: onQueue ? queue.entries.length : null,
  });
  return (
    <div className="page under issues">
      {head(line ?? (list.reading === 'first' ? null : undefined), true)}
      <div
        className={onePane ? 'panes one-pane' : 'panes'}
        style={width ? ({ '--list-width': `${width}px` } as CSSProperties) : undefined}
      >
        <section
          className="pane list-pane issues-list"
          aria-label="Issues"
          hidden={onePane && number !== undefined}
        >
          {onQueue ? (
            <QueueRows queue={queue} picked={number} now={now} onPick={pick} />
          ) : (
            <IssueRows
              list={list}
              picked={number}
              now={now}
              decided={classifier.decided}
              running={classifier.running}
              watched={watched}
              work={work}
              onPick={pick}
              onMore={more}
              onAgain={again}
            />
          )}
          {!onQueue && note && (
            <p className="list-note" role="note">
              {note}
            </p>
          )}
          <div className="list-foot">
            {onQueue ? (
              <span className="issues-queue-today">{todayWords(queue.today)}</span>
            ) : (
              <FindField>
                <input
                  type="search"
                  className="search-input"
                  aria-label="Search issue titles"
                  placeholder="Search titles"
                  value={typed}
                  maxLength={200}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setTyped(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') setSearch(typed.trim());
                    if (event.key !== 'Escape' || typed === '') return;
                    event.preventDefault();
                    setTyped('');
                    setSearch('');
                  }}
                />
              </FindField>
            )}
          </div>
        </section>
        <Resizer
          label="Resize the list of issues"
          side="before"
          variable="--list-width"
          min={280}
          room={320}
          onResize={resize}
          onDrag={(on) => document.documentElement.classList.toggle('resizing-panes', on)}
        />
        <section
          className="pane"
          aria-label={number ? `Issue #${number}` : 'Issue'}
          hidden={onePane && number === undefined}
        >
          {number && !saidBeside && (
            <IssueReading
              number={number}
              answer={answer}
              round={round}
              classifier={classifier}
              queue={queue}
              watched={watched.get(number)}
              work={work.get(number)}
            />
          )}
          {!number && (onQueue ? queue.entries.length : list.issues.length) > 0 && (
            <Nothing icon={<IssuesIcon />} title="No Issue Picked">
              <p>Pick an issue to read it.</p>
            </Nothing>
          )}
        </section>
      </div>
    </div>
  );
}
