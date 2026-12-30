// Normal mode's Overview (V91, decisions 854, 855; V119, decisions 1267, 1268): what waits for the person,
// each with what it takes to decide it there and one action, the workspace page's own; beside it what goes
// on without them: the agents at work, the merges under way, merged today, today's events.
import { useMemo } from 'react';
import type { MergeEntry, WorkspaceFindings } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import {
  BranchIcon,
  DoneIcon,
  FailedIcon,
  NucleusIcon,
  OverviewIcon,
  PlusIcon,
  SpinIcon,
  WaitingIcon,
  WarningIcon,
} from '../ui/icons.js';
import { timeOfDay } from '../ui/clock-words.js';
import { InlineWords } from '../ui/InlineWords.js';
import { Inspector, InspectorButton, useInspector } from '../ui/Inspector.js';
import { Loading } from '../ui/Loading.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { useNow, useSecondsWhile } from '../workspaces/clock.js';
import { checkProgress } from '../workspaces/merge-steps.js';
import { MergeButton } from '../workspaces/MergeButton.js';
import { approvePlan, respondTo } from '../workspaces/respond.js';
import { openReview } from '../workspaces/review-open.js';
import { mergeRowWords } from '../workspaces/row-words.js';
import { Since } from '../workspaces/Since.js';
import { tabHref } from '../workspaces/tab-address.js';
import { useFindings } from '../workspaces/useFindings.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { workspaceGroups, type WorkspaceRow } from '../workspaces/workspace-groups.js';
import { shortAge, workspaceName } from '../workspaces/workspaces.js';
import { isToday } from '../ui/day.js';
import { normalFeed } from './feed.js';
import { findingLines } from './finding-words.js';
import {
  atWork,
  findingsOf,
  inbox,
  mergedRows,
  type InboxRow,
  type MergedRow,
} from './normal-overview.js';
import { Feed } from './parts.js';
import { SideLine } from './SideLine.js';
import { useCheckoutWords } from './useCheckoutWords.js';
import { useDay } from './useDay.js';
import { NoCommits } from '../setup/NoCommits.js';
import { useUnborn } from '../setup/useUnborn.js';

const workspaceHref = (branch: string) => `/?branch=${encodeURIComponent(branch)}`;
const mergeHref = (branch: string) => `/?merge=${encodeURIComponent(branch)}`;

export function NormalOverview() {
  const shell = useShell();
  const state = useWorkspaces();
  const { list, reviews, merges } = state;
  const { day, today } = useDay(state);
  const workspaces = useMemo(() => list?.workspaces ?? [], [list]);
  const queue = useMemo(() => merges?.merges ?? [], [merges]);
  const groups = useMemo(() => workspaceGroups(workspaces, reviews), [workspaces, reviews]);
  const rows = useMemo(() => inbox(groups, queue, reviews), [groups, queue, reviews]);
  // The findings of the changes analyzed in this run (V93, decision 892), by each tip.
  const graphs = useFindings();
  const merged = useMemo(
    () => mergedRows(day, queue, workspaces, reviews),
    [day, queue, workspaces, reviews],
  );
  const line = useCheckoutWords();
  const side = useInspector('symbiote.viewer.overview', 'overview');
  const merging = queue.filter((entry) => entry.state !== 'landed');
  const mergedToday = merged.filter((row) => isToday(row.at, today)).reverse();
  const feed = normalFeed(day, queue, merged, workspaces, today);
  // Nothing was started here, or all of it is finished: how to begin; and beside it nothing, unless
  // something went on today.
  const none = list !== null && workspaces.length === 0 && merging.length === 0;
  const unborn = useUnborn();
  const quiet = none && mergedToday.length === 0 && feed.length === 0;

  return (
    <div className="page overview under" data-mode="normal">
      <PageHead
        className="overview-head"
        title="Overview"
        line={line}
        actions={
          <>
            <button
              type="button"
              className="button secondary"
              {...tip('Ask Nucleus', { keys: 'a' })}
              onClick={() => shell?.navigate({ page: 'nucleus' })}
            >
              <NucleusIcon />
              Ask Nucleus
            </button>
            {!none && (
              <button
                type="button"
                className="button secondary"
                {...tip('New Workspace', { keys: 'n' })}
                onClick={() => shell?.startWorkspace()}
              >
                <PlusIcon />
                New Workspace
              </button>
            )}
          </>
        }
        end={!quiet && <InspectorButton state={side} />}
      />
      <div className="panes">
        <section className="pane" aria-label="Waiting for you">
          {list === null ? (
            <Reading>Reading the workspaces…</Reading>
          ) : none && unborn ? (
            <NoCommits>A workspace starts from a commit, and there is none.</NoCommits>
          ) : none ? (
            <Nothing
              icon={<BranchIcon />}
              title="No Open Workspaces"
              action={
                <button
                  type="button"
                  className="button"
                  {...tip('New Workspace', { keys: 'n' })}
                  onClick={() => shell?.startWorkspace()}
                >
                  New Workspace
                </button>
              }
            >
              <p>A workspace gives an agent a branch of its own.</p>
              <p>What it needs from you shows up here.</p>
            </Nothing>
          ) : rows.length === 0 ? (
            <Nothing icon={<OverviewIcon />} title="Nothing waits for you">
              <p>Plans, questions and finished work show up here.</p>
            </Nothing>
          ) : (
            <Inbox
              rows={rows}
              graphs={graphs}
              tips={new Map(workspaces.map((w) => [w.branch, w.tip] as const))}
            />
          )}
        </section>
        {!quiet && (
          <Inspector state={side} label="What goes on" className="overview-side" min={300}>
            <Working rows={groups.working} read={list !== null} />
            {merging.length > 0 && <Merging entries={merging} queue={queue} />}
            <section className="inspector-section" aria-label="Merged today">
              <h2 className="section-head">
                Merged today
                {mergedToday.length > 0 && <span className="count">{mergedToday.length}</span>}
                <span className="end">
                  <a className="link" href="/workspace-history">
                    History
                  </a>
                </span>
              </h2>
              {mergedToday.length > 0 ? (
                <ul className="side-lines">
                  {mergedToday.map((row) => (
                    <SideLine
                      key={row.sha}
                      sign={<DoneIcon />}
                      title={row.title}
                      words={landed(row)}
                      at={timeOfDay(row.at)}
                    />
                  ))}
                </ul>
              ) : day ? (
                <p className="muted">Nothing merged yet today.</p>
              ) : (
                <Loading inline>Reading git’s merges…</Loading>
              )}
            </section>
            <section className="inspector-section" aria-label="Earlier today">
              <h2 className="section-head">Earlier today</h2>
              <Feed items={feed} read={day !== null} />
            </section>
          </Inspector>
        )}
      </div>
    </div>
  );
}

/** "3c1e0f2, pushed, approved by you". */
const landed = ({ sha, pushed, by, into }: MergedRow) =>
  [
    sha.slice(0, 7),
    pushed === undefined ? `into ${into}` : pushed ? 'pushed' : 'not pushed',
    by === 'you' ? 'approved by you' : by === 'hive' ? 'landed by Hive' : '',
  ]
    .filter(Boolean)
    .join(', ');

/** What waits for the person, the longest first; the first one's button is the page's next step. */
function Inbox({
  rows,
  graphs,
  tips,
}: {
  rows: readonly InboxRow[];
  /** The kept graphs' findings (decision 892): an item to review says its own. */
  graphs: WorkspaceFindings['graphs'];
  tips: ReadonlyMap<string, string | null>;
}) {
  const now = useNow();
  return (
    <div className="inbox-pane">
      <h2>Waiting for you</h2>
      <ul className="inbox">
        {rows.map((row, i) => (
          <li key={row.key} className="inbox-item" data-kind={row.kind}>
            <header>
              {row.entry?.state === 'failed' ? <FailedIcon /> : <WaitingIcon />}
              <h3>
                <a href={row.entry ? mergeHref(row.branch) : workspaceHref(row.branch)}>
                  {row.title}
                </a>
              </h3>
              <span className="inbox-at">{row.since ? shortAge(row.since, now) : ''}</span>
              <p className="inbox-what">
                <b>{row.words}</b>
                <span>{row.detail ? `${row.branch}, ${row.detail}` : row.branch}</span>
              </p>
            </header>
            <div className="inbox-body">
              {row.questions?.map(({ question, options }) => (
                <div key={question} className="inbox-question">
                  <p>{question}</p>
                  {options.length > 0 && (
                    <ul aria-label="Its answers">
                      {options.map((option) => (
                        <li key={option}>{option}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {row.says &&
                (row.code ? (
                  <pre>{row.says}</pre>
                ) : (
                  <p>
                    <InlineWords text={row.says} />
                  </p>
                ))}
              {row.kind === 'review' && (
                <Findings
                  found={findingsOf(tips.get(row.branch) ?? null, graphs)}
                  checked={row.checked}
                />
              )}
              <div className="inbox-acts">
                <Acts row={row} first={i === 0} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A review's first findings, its warnings summed (decision 1268). */
function Findings({
  found,
  checked,
}: {
  found: WorkspaceFindings['graphs'][number] | undefined;
  checked: boolean | undefined;
}) {
  const lines = findingLines(found, checked);
  if (lines.length === 0) return null;
  return (
    <ul className="inbox-findings" aria-label="Findings">
      {lines.map(({ tone, words, names }) => (
        <li key={words}>
          {tone === 'error' ? <FailedIcon /> : <WarningIcon />}
          <span>
            <InlineWords text={words} names={names} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** An item's one action, the way the workspace page or the sidebar already does it (decision 854). */
function Acts({ row, first }: { row: InboxRow; first: boolean }) {
  const shell = useShell();
  const go = (route: Parameters<NonNullable<typeof shell>['navigate']>[0]) =>
    shell?.navigate(route);
  const next = first ? 'button' : 'button secondary';
  const read = (label: string, about: string, className = next) => (
    <a className={className} href={tabHref(row.branch, 'thread', '')} {...tip(about)}>
      {label}
    </a>
  );
  switch (row.action) {
    case 'respond':
      if (row.kind === 'plan') {
        return (
          <>
            {read('Read the Plan', `${row.title}\nIts plan, in its thread`)}
            <button
              type="button"
              className="button secondary"
              {...tip(
                `Approve the plan of ${row.title}\nIts workspace opens, and its agent builds it`,
              )}
              onClick={() => approvePlan(row.branch, go)}
            >
              Approve Plan
            </button>
          </>
        );
      }
      return (
        <button
          type="button"
          className={next}
          {...tip(`Answer ${row.title}\nIn its terminal`)}
          onClick={() => respondTo(row.branch, go)}
        >
          Answer
        </button>
      );
    case 'review':
      return (
        <button
          type="button"
          className={next}
          {...tip(`Review ${row.title}\nIts change, as its workspace’s Review opens it`)}
          onClick={() =>
            void openReview(row.branch).catch((error: unknown) =>
              shell?.notify({ text: (error as Error).message, error: true }),
            )
          }
        >
          Review
        </button>
      );
    case 'merge':
      return <MergeButton branch={row.branch} primary={first} />;
    case 'open':
      return (
        <a className={next} href={mergeHref(row.branch)} {...tip(`The merge of ${row.branch}`)}>
          Show the Merge
        </a>
      );
    case 'read':
      return read('Read the Report', `${row.title}\nWhat it found, in its thread`);
  }
}

/** The agents at work: what each does now, what it runs on, how long its turn has run; and the
 * changes that Symbiote checks. */
function Working({ rows, read }: { rows: readonly WorkspaceRow[]; read: boolean }) {
  return (
    <section className="inspector-section" aria-label="Working">
      <h2 className="section-head">
        Working
        {rows.length > 0 && <span className="count">{rows.length}</span>}
      </h2>
      {!read ? (
        <Loading inline>Reading the agents…</Loading>
      ) : rows.length === 0 ? (
        <p className="muted">No agent is at work.</p>
      ) : (
        <ul className="side-lines">
          {rows.map((row) => {
            const { workspace } = row;
            const { words, since } = atWork(row);
            return (
              <SideLine
                key={workspace.branch}
                sign={<SpinIcon />}
                title={workspaceName(workspace)}
                href={workspaceHref(workspace.branch)}
                words={words}
                {...(since ? { at: <Since since={since} /> } : {})}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The merges in the queue: where each is, and how far a check is by the last that passed. */
function Merging({ entries, queue }: { entries: readonly MergeEntry[]; queue: MergeEntry[] }) {
  const now = useSecondsWhile(entries.some((entry) => entry.state === 'checking')) || Date.now();
  return (
    <section className="inspector-section" aria-label="Merging">
      <h2 className="section-head">
        Merging
        <span className="count">{entries.length}</span>
      </h2>
      <ul className="side-lines">
        {entries.map((entry) => {
          const { title, tone, word, detail } = mergeRowWords(entry, undefined, now);
          const { check } = entry;
          const running = check?.commands[check.steps?.length ?? 0];
          const progress = checkProgress(entry, queue, now);
          return (
            <SideLine
              key={entry.id}
              sign={
                tone === 'fail' ? <FailedIcon /> : tone === 'you' ? <WaitingIcon /> : <SpinIcon />
              }
              title={title}
              href={mergeHref(entry.branch)}
              words={
                entry.state === 'checking' && running
                  ? `Checking the merge: ${running}`
                  : [word, ...detail].join(' ')
              }
              at={<Since since={(entry.state === 'checking' && check?.started) || entry.queued} />}
            >
              {progress !== undefined && (
                <span
                  className="side-progress"
                  role="progressbar"
                  aria-label="The check, by the last one that passed"
                  aria-valuenow={Math.round(progress * 100)}
                >
                  <i style={{ width: `${progress * 100}%` }} />
                </span>
              )}
            </SideLine>
          );
        })}
      </ul>
    </section>
  );
}
