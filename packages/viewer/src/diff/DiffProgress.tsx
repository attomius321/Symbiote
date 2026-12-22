// A diff's page while its analysis runs, failed or was stopped (V9): how far it is in the toolbar's
// middle with Stop beside it (V119, decision 1254); on the page the six steps with their times (V90,
// decision 846) and, for a workspace's branch, what needs no graph: its agent's report, its commits
// and its brief. The files are in the review's own list meanwhile.
import { useEffect, useState, type ReactNode } from 'react';
import type {
  BranchReviewInfo,
  WorkspaceChanges,
  WorkspaceCommit,
  WorkspaceThread,
} from '@symbiote/core';
import { stopDiff } from '../history/api.js';
import { shortSha, type Loaded, type Pair } from '../history/commits.js';
import { backLink } from '../shell/pages.js';
import { Capsule } from '../ui/Capsule.js';
import { timeOfDay } from '../ui/clock-words.js';
import { DoneIcon, FailedIcon, IdleIcon, SpinIcon, StoppedIcon } from '../ui/icons.js';
import { markdownNodes, useMarkdown } from '../ui/markdown.js';
import { plural } from '../ui/plural.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { AGENT_NAMES } from '../workspaces/workspaces.js';
import {
  analysisSteps,
  clockTime,
  endedSteps,
  stepTime,
  type AnalysisStep,
  type Seen,
  type StepMark,
} from './analysis-steps.js';

/** What a branch review covers, after its branch: the review page's words (V15). */
export function reviewSince(since: number | null): string {
  if (since === null) return 'first review';
  if (since === 0) return 'no commits since your last review';
  return `${plural(since, 'commit')} since your last review`;
}

export const pairLabel = ({ base, head }: Pair) => `${shortSha(base)} → ${shortSha(head)}`;

type Analyzing = Exclude<Loaded, { kind: 'graph' }>;

/** The steps the page shows for `loaded`: running, ended where it was last seen, or none. */
export function stepsOf(loaded: Analyzing, seen: Seen, now: number): AnalysisStep[] {
  const pair = loaded.pair;
  if (loaded.kind === 'progress') {
    return analysisSteps(loaded.phase, loaded.queued, { seen, now, ...(pair ? { pair } : {}) });
  }
  return endedSteps(seen, loaded.kind === 'failed' ? 'failed' : 'stopped', pair);
}

/** A step's sign. */
const SIGNS: Record<StepMark, () => ReactNode> = {
  done: DoneIcon,
  running: SpinIcon,
  next: IdleIcon,
  failed: FailedIcon,
  stopped: StoppedIcon,
};

/** The analysis in the toolbar's middle (V90; V119): which step runs, or where it ended. */
export function AnalysisActivity({ loaded, seen }: { loaded: Analyzing; seen: Seen }) {
  const steps = stepsOf(loaded, seen, 0);
  const at = steps.findIndex((step) => step.mark !== 'done');
  const ended = steps[at];
  const waits = loaded.kind === 'progress' && loaded.queued > 0;
  const [mark, word, detail] =
    loaded.kind === 'progress'
      ? waits
        ? (['next', 'Waiting to analyze', undefined] as const)
        : (['running', 'Analyzing', `step ${at + 1} of ${steps.length}`] as const)
      : loaded.kind === 'failed'
        ? (['failed', ended ? `Failed at ${ended.name}` : 'Failed', undefined] as const)
        : (['stopped', ended ? `Stopped at ${ended.name}` : 'Stopped', undefined] as const);
  const Sign = SIGNS[mark];
  return (
    <Capsule
      className={`analysis-state mark-${mark}`}
      label="The analysis"
      sign={<Sign />}
      word={word}
      detail={detail}
      progress={mark === 'running' ? at / steps.length : undefined}
    />
  );
}

/** Stop while it runs; once it ended, Analyze Again. */
export function AnalysisCommands({
  loaded,
  pair,
  onRetry,
}: {
  loaded: Analyzing;
  pair: Pair;
  onRetry: (pair: Pair) => void;
}) {
  const [stopping, setStopping] = useState(false);
  if (loaded.kind !== 'progress') {
    return (
      <button type="button" className="button" onClick={() => onRetry(pair)}>
        Analyze Again
      </button>
    );
  }
  return (
    <button
      type="button"
      className="button secondary"
      disabled={stopping}
      onClick={() => {
        setStopping(true);
        void stopDiff(pair).finally(() =>
          window.location.assign(backLink(document.referrer, window.location.origin).href),
        );
      }}
    >
      Stop
    </button>
  );
}

/** A workspace's branch: what it records that needs no graph (V90, decision 847). */
interface FromWorkspace {
  title?: string;
  brief: string;
  agent?: string;
  report?: { at: string; text: string };
  /** Its commits, when they are the review's range. */
  commits?: { count: number; listed: WorkspaceCommit[] };
}

/**
 * The workspace whose branch this review is, read once: its brief from the list, its newest
 * report in full from its thread, its commits when they start where the review does.
 */
function useFromWorkspace(review: BranchReviewInfo | undefined): FromWorkspace | null {
  const summary = useWorkspaces().list?.workspaces.find((w) => w.branch === review?.branch);
  const branch = summary?.branch;
  const [thread, setThread] = useState<WorkspaceThread | null>(null);
  const [changes, setChanges] = useState<WorkspaceChanges | null>(null);
  useEffect(() => {
    if (!branch) return;
    let live = true;
    const read = <T,>(path: string, set: (value: T) => void) =>
      fetch(`/api/workspaces/${path}?branch=${encodeURIComponent(branch)}`)
        .then((response) => (response.ok ? (response.json() as Promise<T>) : null))
        .then((value) => live && value && set(value))
        .catch(() => {});
    void read<WorkspaceThread>('thread', setThread);
    void read<WorkspaceChanges>('changes', setChanges);
    return () => {
      live = false;
    };
  }, [branch]);
  if (!summary || !review) return null;
  const report = thread?.entries.findLast((entry) => entry.kind === 'report');
  return {
    ...(summary.title ? { title: summary.title } : {}),
    brief: summary.brief,
    ...(summary.agent.kind ? { agent: AGENT_NAMES[summary.agent.kind] } : {}),
    ...(report?.kind === 'report' ? { report: { at: report.at, text: report.text } } : {}),
    ...(changes && changes.base === review.base ? { commits: changes.commits } : {}),
  };
}

/** "The files, the commits and the agent's report". */
function named(things: readonly string[]): string {
  const last = things.at(-1) ?? '';
  return things.length > 1 ? `${things.slice(0, -1).join(', ')} and ${last}` : last;
}

/**
 * A diff being analyzed, failed or stopped (V90; V119): what runs and since when, the steps with their
 * times, what can be read meanwhile, and a workspace's report, commits and brief.
 */
export function DiffProgress({
  loaded,
  seen,
  review,
  files,
  onReadFiles,
}: {
  loaded: Analyzing;
  seen: Seen;
  /** A branch review's page (V15). */
  review?: BranchReviewInfo | undefined;
  /** How many files are listed meanwhile; none while they are read or where none is served. */
  files: number;
  /** Opens the Files page. */
  onReadFiles: () => void;
}) {
  const from = useFromWorkspace(review);
  const running = loaded.kind === 'progress';
  const steps = stepsOf(loaded, seen, performance.now());
  const now = steps.find((step) => step.mark === 'running');
  const count = (mark: StepMark) => steps.filter((step) => step.mark === mark).length;
  const meanwhile = [
    ...(files > 0 ? ['the files'] : []),
    ...(from?.commits ? ['the commits'] : []),
    ...(from?.report ? ["the agent's report"] : []),
  ];
  return (
    <section className={`pane opening${running ? ' running' : ''}`} aria-labelledby="opening-title">
      <div className="opening-scroll">
        <div className="opening-column">
          <header className="opening-head">
            <h2 id="opening-title">
              {running
                ? 'Reading the change'
                : loaded.kind === 'failed'
                  ? 'The analysis failed'
                  : 'The analysis was stopped'}
            </h2>
            {running && (
              <span className="opening-clock" aria-label="Time so far">
                {clockTime(loaded.elapsedMs)}
              </span>
            )}
          </header>
          {/* The live region: the running step and how far it is; the clock stays out of it. */}
          <p className="opening-now" {...(running ? { role: 'status' } : {})}>
            {now
              ? now.key === 'queue'
                ? now.name
                : `${now.name}, ${count('done')} done, ${count('next')} to come`
              : loaded.kind === 'failed'
                ? 'It ended with an error. Analyze it again, or go back.'
                : 'Its analysis was stopped. Analyze it again, or go back.'}
          </p>
          {steps.length > 0 && <Steps steps={steps} />}
          {loaded.kind === 'failed' && <pre className="opening-error">{loaded.error}</pre>}
          {running && (
            <p className="group-note opening-note">
              The graph and the findings wait for it. Both sides are read as whole TypeScript
              programs, so a larger repository takes longer.
              {meanwhile.length > 0 &&
                ` ${named(meanwhile).replace(/^./, (c) => c.toUpperCase())} do not wait for it.`}
            </p>
          )}
          {files > 0 && (
            <button type="button" className="button opening-read" onClick={onReadFiles}>
              Read the Files
            </button>
          )}
          {from && <FromTheAgent from={from} />}
        </div>
      </div>
    </section>
  );
}

function Steps({ steps }: { steps: readonly AnalysisStep[] }) {
  return (
    <ol className="group opening-steps" aria-label="Its steps">
      {steps.map((step) => {
        const Sign = SIGNS[step.mark];
        return (
          <li
            key={step.key}
            className={`opening-step mark-${step.mark}`}
            {...(step.mark === 'running' ? { 'aria-current': 'step' as const } : {})}
          >
            <Sign />
            <span className="opening-step-name">{step.name}</span>
            <span className="opening-step-detail">{step.detail}</span>
            <span className="opening-step-time">
              {step.ms === undefined
                ? ''
                : step.mark === 'running'
                  ? clockTime(step.ms)
                  : stepTime(step.ms)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** What a workspace records that needs no graph: its report, its commits, its brief. */
function FromTheAgent({ from }: { from: FromWorkspace }) {
  const lexer = useMarkdown();
  const text = (words: string) => (lexer ? markdownNodes(lexer(words)) : <p>{words}</p>);
  const { report, commits, brief, agent } = from;
  return (
    <>
      {report && (
        <section className="opening-agent">
          <h2 className="opening-section-head">
            The agent’s report
            <span className="end">{[agent, timeOfDay(report.at)].filter(Boolean).join(', ')}</span>
          </h2>
          <div className="markdown doc opening-report">{text(report.text)}</div>
        </section>
      )}
      {commits && commits.count > 0 && (
        <section className="opening-commits">
          <h2 className="opening-section-head">
            Commits <span className="count">{commits.count}</span>
          </h2>
          <ul>
            {commits.listed.map((commit) => (
              <li key={commit.sha} className="commit-line">
                <code>{commit.sha.slice(0, 7)}</code>
                <span className="commit-line-subject">{commit.subject}</span>
                <time dateTime={commit.date}>{timeOfDay(commit.date)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
      {brief && (
        <section>
          <h2 className="opening-section-head">The brief</h2>
          <div className="markdown doc opening-brief">{text(brief)}</div>
        </section>
      )}
    </>
  );
}
