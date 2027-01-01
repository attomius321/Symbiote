// A round's steps on Hive's Run tab (V92, decisions 862–864; V119): the writer's commits, the check's
// commands and what the running one writes, the review and the defects it reported, the landing.
import { useState, type ReactNode } from 'react';
import type { HiveFinding, HiveLive, WorkspaceHiveDetail } from '@symbiote/core';
import { getJson } from '../ui/http.js';
import {
  ChevronIcon,
  DoneIcon,
  ExternalIcon,
  FailedIcon,
  IdleIcon,
  WaitingIcon,
  WarningIcon,
} from '../ui/icons.js';
import { Loading } from '../ui/Loading.js';
import { plural } from '../ui/plural.js';
import { useSeconds } from './clock.js';
import { Lines } from './FileRow.js';
import { checkSteps, clockWords, liveWords, timeWords } from './hive-live.js';
import { findingWords } from './hive-rounds.js';
import { hiveLog, useLogTail } from './log-stream.js';
import type { LogState } from './merge-log.js';
import { lastLines } from './merge-log.js';
import { EndedReviewActivity, LiveReviewActivity } from './ReviewActivity.js';
import {
  checkRows,
  landSteps,
  mergeWords,
  requestRow,
  reviewStep,
  type LandStep,
  type RunRound,
} from './run-timeline.js';
import { enc, hm, short } from './run-words.js';
import { Item, RunCommands, type RunCommand } from './RunItem.js';

/** A log of the run, as it is opened: a check's at a command, a review's, a landing's. */
export interface OpenedLog {
  log: string;
  label: string;
  /** The check's command it opens at. */
  at?: number;
  state: LogState;
}

const ENDED: LogState = { running: false, checking: false };

/** At most this many commits of a round are listed. */
const COMMITS_SHOWN = 6;
/** The lines of a failed command shown under it. */
const FAILED_LINES = 12;

/** A row that shows a step's log in its place. */
function LogRow({ children, onOpen }: { children: ReactNode; onOpen: () => void }) {
  return (
    <button type="button" className="group-row run-log-row" onClick={onOpen}>
      {children}
      <ChevronIcon open={false} />
    </button>
  );
}

/** The writer's commits in a round, its lines and its time. */
export function WriteItem({
  round,
  running,
  held,
  into,
}: {
  round: RunRound;
  running: boolean;
  /** Paused, or Hive is off: it goes on later. */
  held: boolean;
  /** The start branch: a merge of it in is one line (decision 1144). */
  into: string;
}) {
  const { writer } = round;
  const merged = mergeWords(into, writer);
  const more = writer.commits.length - COMMITS_SHOWN;
  return (
    <Item
      name="Write"
      state={!running ? 'ok' : held ? 'paused' : 'run'}
      words={writer.words}
      end={
        <>
          {writer.commits.length > 0 && <Lines added={writer.added} removed={writer.removed} />}
          {writer.ms !== undefined && <span>{clockWords(writer.ms)}</span>}
        </>
      }
    >
      {(writer.commits.length > 0 || merged) && (
        <ul className="group run-group" aria-label="Its commits">
          {merged && (
            <li className="group-row">
              <code>{short(writer.merges[0]?.sha ?? '')}</code>
              <span className="run-subject">{merged}</span>
            </li>
          )}
          {writer.commits.slice(0, COMMITS_SHOWN).map((commit) => (
            <li key={commit.sha} className="group-row">
              <code>{short(commit.sha)}</code>
              <span className="run-subject">{commit.subject}</span>
            </li>
          ))}
          {more > 0 && <li className="group-row muted">And {plural(more, 'more commit')}</li>}
        </ul>
      )}
    </Item>
  );
}

/** The check of a round: on its commit, its commands, what the running one writes. */
export function CheckItem({
  branch,
  round,
  live,
  onLog,
}: {
  branch: string;
  round: RunRound;
  live: Extract<HiveLive, { kind: 'check' }> | undefined;
  onLog: (log: OpenedLog) => void;
}) {
  const now = useSeconds();
  const tail = useLogTail(live?.log, hiveLog(branch, live?.log ?? ''));
  const { check } = round;
  const label = `The check of round ${round.round}`;
  if (live) {
    const { log, expected } = live;
    const at = round.writer.commits[0]?.sha;
    const commands = checkSteps(live, now).map(({ command, mark, time }, i): RunCommand => ({
      command,
      mark,
      // The running one's own clock: how long it takes in all is the toolbar's to say.
      time: i === live.step ? clockWords(now - Date.parse(live.since)) : time,
    }));
    return (
      <Item
        name="Check"
        state="run"
        words={at ? `On ${short(at)}` : undefined}
        end={timeWords(now - Date.parse(live.started), expected?.ms)}
      >
        <RunCommands
          commands={commands}
          wrote={tail}
          {...(log
            ? {
                onOpen: (i: number) =>
                  onLog({
                    log,
                    label,
                    at: i,
                    state: { running: true, checking: true, commands: live.commands },
                  }),
              }
            : {})}
        />
      </Item>
    );
  }
  if (!check) {
    return <Item name="Check" state="todo" words="Runs on the writer’s next commit" />;
  }
  const { log } = check;
  return (
    <Item
      name="Check"
      state={check.ok ? 'ok' : 'fail'}
      words={
        check.ok
          ? `On ${short(check.at)}`
          : `${check.failed ?? 'A command'} failed on ${short(check.at)}`
      }
      end={clockWords(check.ms)}
    >
      <RunCommands
        commands={checkRows(check)}
        wrote={check.output ? lastLines(check.output, FAILED_LINES) : undefined}
        {...(log ? { onOpen: (i: number) => onLog({ log, label, at: i, state: ENDED }) } : {})}
      />
    </Item>
  );
}

/** A kept test's file: its text read when it is opened. */
function TestFile({ branch, round, path }: { branch: string; round: number; path: string }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <details
      onToggle={(event) => {
        if (!event.currentTarget.open || text !== null) return;
        getJson<{ text: string }>(
          `/api/workspaces/hive/test?branch=${enc(branch)}&round=${round}&path=${enc(path)}`,
        )
          .then((read) => setText(read.text))
          .catch((failed: unknown) => setError((failed as Error).message));
      }}
    >
      <summary className="group-row">
        <code>{path}</code>
      </summary>
      {error ? (
        <p className="run-wrote error">{error}</p>
      ) : text === null ? (
        <Loading className="run-wrote">Reading…</Loading>
      ) : (
        <pre className="run-wrote run-whole">{text}</pre>
      )}
    </details>
  );
}

/**
 * A defect the reviewer reported (decision 864): what is wrong, its test's command as Symbiote ran it
 * again, the test's file and what it printed; one not proven (1357) has all of that and why, for it may
 * be true all the same. One whose test passed is a line.
 */
function Defect({
  branch,
  round,
  finding,
}: {
  branch: string;
  round: number;
  finding: HiveFinding;
}) {
  const { text, why } = findingWords(finding);
  if (!finding.kept && !finding.unproven) {
    return (
      <div className="group run-group">
        <div className="group-row run-defect" aria-label="Dropped">
          <IdleIcon />
          <span className="run-subject">
            {finding.defect}
            <span className="run-about">
              {text}: {why}
            </span>
          </span>
        </div>
      </div>
    );
  }
  return (
    <div
      className="group run-group"
      role="group"
      aria-label={finding.kept ? 'Proven defect' : 'Defect not proven'}
    >
      <div className="group-row run-defect">
        {finding.kept ? <FailedIcon /> : <WarningIcon />}
        <span className="run-subject">
          {finding.defect}
          {finding.test && <span className="run-about">{finding.test}</span>}
          {why && (
            <span className="run-about">
              {text}: {why}
            </span>
          )}
        </span>
      </div>
      {finding.files.map((path) => (
        <TestFile key={path} branch={branch} round={round} path={path} />
      ))}
      {finding.code === undefined ? (
        finding.command && (
          <div className="group-row">
            <code>{finding.command}</code>
            <span className="run-time">Not run again</span>
          </div>
        )
      ) : (
        <details>
          <summary className="group-row">
            <code>{finding.command}</code>
            <span className="run-time">
              Run again by Symbiote{finding.code !== null ? `, exit ${finding.code}` : ''}
            </span>
          </summary>
          {finding.output ? (
            <pre className="run-wrote run-whole">{finding.output}</pre>
          ) : (
            <p className="run-wrote">It printed nothing.</p>
          )}
        </details>
      )}
    </div>
  );
}

/** The running review of a round: what it does or came to, its model, time and cost, what it proved. */
export function ReviewItem({
  branch,
  round,
  live,
  onLog,
}: {
  branch: string;
  round: RunRound;
  live: Extract<HiveLive, { kind: 'review' }> | undefined;
  onLog: (log: OpenedLog) => void;
}) {
  const now = useSeconds();
  const { review, check } = round;
  const label = `The review of round ${round.round}`;
  if (live) {
    const words = liveWords({ live }, now);
    const { log } = live;
    return (
      <Item
        name="Review"
        state="run"
        words={words?.detail ?? 'The reviewer reads the change'}
        end={words?.time}
      >
        {log && (
          <LiveReviewActivity branch={branch} log={log} round={round.round}>
            <LogRow onOpen={() => onLog({ log, label, state: { running: true, checking: false } })}>
              Its log
            </LogRow>
          </LiveReviewActivity>
        )}
      </Item>
    );
  }
  const { state, words, end } = reviewStep(review, check);
  if (!review) return <Item name="Review" state={state} words={words} />;
  const { log } = review;
  return (
    <Item name="Review" state={state} words={words} end={end}>
      {review.summary && <p className="run-says">“{review.summary}”</p>}
      {review.error && <p className="run-says">{review.error}</p>}
      {review.findings.map((finding, i) => (
        <Defect key={i} branch={branch} round={review.round} finding={finding} />
      ))}
      {review.minor && (
        <ul className="group run-group" aria-label="Small defects, left as they are">
          {review.minor.map((line) => (
            <li key={line} className="group-row run-defect">
              <IdleIcon />
              <span className="run-subject">
                {line}
                <span className="run-about">Small, not sent to the agent</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {(log || review.ran) && (
        <ul className="group run-group" aria-label="What it did">
          {log && (
            <li>
              <EndedReviewActivity branch={branch} review={{ ...review, log }} />
            </li>
          )}
          {review.ran && (
            <li>
              <details>
                <summary className="group-row">What it ran</summary>
                <p className="run-wrote run-ran">{review.ran}</p>
              </details>
            </li>
          )}
          {log && (
            <li>
              <LogRow onOpen={() => onLog({ log, label, state: ENDED })}>Its log</LogRow>
            </li>
          )}
        </ul>
      )}
    </Item>
  );
}

const REQUEST_SIGNS = { ok: DoneIcon, fail: FailedIcon, you: WaitingIcon } as const;

/** A landing, on its way, ended or to come; its request and its log under it. */
function LandItem({
  step,
  request,
  onLog,
}: {
  step: LandStep;
  request: (ReturnType<typeof requestRow> & { url: string }) | undefined;
  onLog: (log: OpenedLog) => void;
}) {
  const { landing } = step;
  const log = landing?.log;
  const output = landing?.output && landing.outcome !== 'landed' ? landing.output : undefined;
  const Sign = request && REQUEST_SIGNS[request.state as keyof typeof REQUEST_SIGNS];
  return (
    <Item name="Land" state={step.state} words={step.words} end={step.at && hm(step.at)}>
      {step.says && <p className="run-says">{step.says}</p>}
      {(request || log || output) && (
        <ul className="group run-group" aria-label="Its landing">
          {request && Sign && (
            <li>
              <a
                className="group-row run-log-row"
                href={request.url}
                target="_blank"
                rel="noreferrer"
              >
                <Sign />
                <span className="run-subject">
                  {request.name}
                  <span className="run-about">{request.about}</span>
                </span>
                <span className="run-time">{request.words}</span>
                <ExternalIcon />
              </a>
            </li>
          )}
          {log && (
            <li>
              <LogRow
                onOpen={() => onLog({ log, label: `The merge into ${landing.into}`, state: ENDED })}
              >
                The merge’s log
              </LogRow>
            </li>
          )}
          {output && (
            <li className="is-failed">
              <pre className="run-wrote">{lastLines(output, FAILED_LINES).join('\n')}</pre>
            </li>
          )}
        </ul>
      )}
    </Item>
  );
}

/** The landings of the run Hive is on, and its request beside the last of them. */
export function LandItems({
  detail,
  onLog,
}: {
  detail: WorkspaceHiveDetail;
  onLog: (log: OpenedLog) => void;
}) {
  const steps = landSteps(detail);
  const { request } = detail;
  return steps.map((step, i) => (
    <LandItem
      key={i}
      step={step}
      request={
        request && i === steps.length - 1 ? { ...requestRow(request), url: request.url } : undefined
      }
      onLog={onLog}
    />
  ));
}
