// A Hive workspace's Run view (V92, decisions 860–867; V119, as drawn): why Hive stopped or waits, then each
// round's steps — Write, Check, Review, Land — the round Hive is on first, an older one as the one step it
// came to until it is opened; each earlier run (decision 1142) after them the same way. A log opened from a
// step stands in its place. Its spend and facts are the inspector's.
import { useRef, useState, type ReactNode } from 'react';
import type { WorkspaceCommit, WorkspaceHiveDetail, WorkspaceSummary } from '@symbiote/core';
import { ChevronIcon } from '../ui/icons.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { useSeconds } from './clock.js';
import { pauseWords, stepWords } from './hive-rounds.js';
import { hiveLog } from './log-stream.js';
import { LogPane } from './LogPane.js';
import { CheckItem, LandItems, ReviewItem, WriteItem, type OpenedLog } from './RoundItems.js';
import { landSteps, runTimeline, stopWords, type Came, type RunRound } from './run-timeline.js';
import { hm } from './run-words.js';
import { Item } from './RunItem.js';

/** What a round or a run came to, as one step. */
function CameItem({ came }: { came: Came }) {
  return (
    <Item name={came.name} state={came.state} words={came.words} end={came.end}>
      {came.says && <p className="run-says">{came.says}</p>}
    </Item>
  );
}

/** A round's or a run's heading: its time beside it; an older one's folds and unfolds it. */
function Heading({
  name,
  when,
  open,
  onToggle,
  small = false,
}: {
  name: string;
  when: string;
  open?: boolean;
  onToggle?: () => void;
  /** A round inside an earlier run. */
  small?: boolean;
}) {
  const words = (
    <>
      {name}
      {when && <span className="run-when">{when}</span>}
    </>
  );
  const Tag = small ? 'h3' : 'h2';
  return (
    <Tag className="run-heading">
      {onToggle ? (
        <button type="button" aria-expanded={open} onClick={onToggle}>
          {words}
          <ChevronIcon open={open === true} />
        </button>
      ) : (
        words
      )}
    </Tag>
  );
}

/** "12:34 – 12:39"; the round Hive is on, "Since 12:34". */
function whenOf(round: RunRound): string {
  if (round.from === undefined) return '';
  if (round.came.state === 'run') return `Since ${hm(round.from)}`;
  return round.to === undefined ? '' : `${hm(round.from)} – ${hm(round.to)}`;
}

/** The Run view of a workspace Hive drives. */
export function HiveRunTab({
  workspace,
  detail,
  error,
  commits,
  onMessage,
}: {
  workspace: Pick<WorkspaceSummary, 'branch' | 'created' | 'from'>;
  detail: WorkspaceHiveDetail | null;
  error: string | null;
  /** The branch's commits, newest first, from the changes read the inspector shares. */
  commits: readonly WorkspaceCommit[];
  /** Message the writer: the Thread's box, the one way to send it a message. */
  onMessage: () => void;
}) {
  // Keys of what is opened: an earlier round's "<run>.<round>", an earlier run's "run <n>".
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [log, setLog] = useState<OpenedLog | null>(null);
  /** What the log was opened from: the focus goes back to it. */
  const from = useRef<Element | null>(null);
  const now = useSeconds();
  const { branch } = workspace;
  if (error) {
    return (
      <Nothing title="Its rounds could not be read">
        <p role="alert">{error}</p>
      </Nothing>
    );
  }
  if (!detail) return <Reading>Reading Hive’s rounds…</Reading>;
  const { current, earlier } = runTimeline(detail, commits, workspace.created);
  const run = detail.run ?? 1;
  const stop = stopWords(detail);
  const into = workspace.from ?? 'main';
  const ended = detail.step === 'landed' || detail.step === 'answered';
  const toggle = (key: string) =>
    setOpened((all) => {
      const next = new Set(all);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const onLog = (next: OpenedLog) => {
    from.current = document.activeElement;
    setLog(next);
  };
  const steps = (round: RunRound, land: ReactNode) => {
    const live = round.current ? detail.live : undefined;
    return (
      <ol className="run-items" aria-label={`The steps of round ${round.round}`}>
        <WriteItem
          round={round}
          running={round.current && detail.step === 'writing'}
          held={detail.pause !== undefined || !detail.on}
          into={into}
        />
        <CheckItem
          branch={branch}
          round={round}
          live={live?.kind === 'check' ? live : undefined}
          onLog={onLog}
        />
        <ReviewItem
          branch={branch}
          round={round}
          live={live?.kind === 'review' ? live : undefined}
          onLog={onLog}
        />
        {land}
      </ol>
    );
  };
  const roundOf = (inRun: number, round: RunRound, small = false) => {
    const key = `${inRun}.${round.round}`;
    const open = round.current || opened.has(key);
    return (
      <section key={key} className="run-round" aria-label={`Round ${round.round}`}>
        <Heading
          name={`Round ${round.round}`}
          when={whenOf(round)}
          small={small}
          {...(round.current ? {} : { open, onToggle: () => toggle(key) })}
        />
        {open ? (
          steps(round, round.current && <LandItems detail={detail} onLog={onLog} />)
        ) : (
          <ol className="run-items">
            <CameItem came={round.came} />
          </ol>
        )}
      </section>
    );
  };
  return (
    <>
      <div className="run-steps run-tab" hidden={log !== null}>
        {(stop || detail.pause || (!detail.on && !ended)) && (
          <ol className="run-items run-now" aria-label="Where Hive is">
            {stop && (
              <Item name={stop.title} state="stop">
                <p className="run-says" role="alert">
                  {stop.why}
                </p>
                <p className="run-actions">
                  <button type="button" className="button" onClick={onMessage}>
                    Message the Writer
                  </button>
                  <span className="muted">It starts its rounds again</span>
                </p>
              </Item>
            )}
            {detail.pause && (
              <Item
                name="Paused"
                state="paused"
                words={sentence(pauseWords(detail.pause, now).replace(/^Paused: /, ''))}
              />
            )}
            {!detail.on && !ended && (
              <Item
                name="Hive is off"
                state="paused"
                words={sentence(stepWords(detail, now).replace(/^Hive is off: /, ''))}
              />
            )}
          </ol>
        )}
        {current.map((round) => roundOf(run, round))}
        {earlier.map((group) => {
          const key = `run ${group.run}`;
          const open = opened.has(key);
          return (
            <section key={key} className="run-earlier" aria-label={`Run ${group.run}`}>
              <Heading
                name={`Run ${group.run}`}
                when={group.at === undefined ? '' : `Ended at ${hm(group.at)}`}
                open={open}
                onToggle={() => toggle(key)}
              />
              <ol className="run-items">
                <CameItem came={group.came} />
                {open &&
                  landSteps({
                    step: detail.step,
                    run: group.run,
                    landings: group.landings,
                    runs: detail.runs ?? [],
                  })
                    .filter((step) => step.landing)
                    .map((step, i) => (
                      <Item
                        key={i}
                        name="Land"
                        state={step.state}
                        words={step.words}
                        end={step.at && hm(step.at)}
                      />
                    ))}
              </ol>
              {open && group.rounds.map((round) => roundOf(group.run, round, true))}
            </section>
          );
        })}
      </div>
      {log && (
        <LogPane
          key={log.log}
          id={log.log}
          source={hiveLog(branch, log.log)}
          state={log.state}
          label={log.label}
          at={log.at}
          back={{
            label: 'Back to the run',
            onBack: () => {
              setLog(null);
              const back = from.current;
              requestAnimationFrame(() => back instanceof HTMLElement && back.focus());
            },
          }}
        />
      )}
    </>
  );
}

const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
