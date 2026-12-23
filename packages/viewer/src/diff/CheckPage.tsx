// The first page of a branch's review (V120, decision 1303): the code that no test holds, one place at
// a time with the person's answer; then what older tests expect now, and the new tests. Before that,
// the check itself: how far it is, why it failed, or the button that starts it.
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { ToCheckAnswer, ToCheckResult } from '@symbiote/core';
import { DoneIcon } from '../ui/icons.js';
import { Nothing, Reading, Unread } from '../ui/Nothing.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { useSecondsWhile } from '../workspaces/clock.js';
import { clockTime } from './analysis-steps.js';
import { CheckAnswers } from './CheckAnswers.js';
import { checkingWords } from './check-facts.js';
import { PlaceView, type CodeReading } from './CheckPlace.js';
import { NewTests, OlderTests } from './CheckTests.js';
import type { FileComments } from './FilesPage.js';
import { Keys } from './Sidebar.js';
import {
  firstBroken,
  itemAt,
  linesToCheck,
  MANY_PLACES,
  type CheckAnswer,
  type CheckItem,
} from './to-check.js';
import type { CheckReview } from './useCheckReview.js';
import { useOpenNote } from './useOpenNote.js';

export function CheckPage({
  check,
  reading,
  canOpen,
  opener,
  comments,
  onAskForAll,
  onFinish,
  onReadFiles,
  onOpenNew,
}: {
  check: CheckReview;
  reading: Omit<CodeReading, 'open'>;
  /** The server opens files in VS Code. */
  canOpen: boolean;
  /** Takes what opens the place shown: the toolbar's button and `o` do. */
  opener: RefObject<(() => void) | null>;
  comments: FileComments | undefined;
  /** Asks for a test at each place that waits; absent until the review can be sent. */
  onAskForAll: (() => void) | undefined;
  onFinish: (() => void) | undefined;
  onReadFiles: () => void;
  /** Opens the review anew, of the branch as it is now. */
  onOpenNew: () => void;
}) {
  const { result, items, at } = check;
  const { open, note } = useOpenNote();
  const item = at === null ? undefined : itemAt(items, at);
  const place = item?.kind === 'place' ? item.place : undefined;
  useEffect(() => {
    opener.current =
      canOpen && place
        ? () => open({ side: 'head', file: place.path, line: firstBroken(place), column: 1 })
        : null;
    return () => {
      opener.current = null;
    };
  }, [opener, canOpen, open, place]);
  // Another item is read from its top.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [at]);
  if (!result) return <Checking check={check} onReadFiles={onReadFiles} />;
  return (
    <section className="pane check-page" aria-label="To check">
      <Counts result={result} check={check} onAskForAll={onAskForAll}>
        {canOpen && note && (
          <span className={`open-note${note.error ? ' open-error' : ''}`} role="status">
            {note.text}
          </span>
        )}
      </Counts>
      <div className="check-scroll" ref={scroller}>
        <AgentLine agent={check.answer?.agent} onOpenNew={onOpenNew} />
        {at === null ? (
          <Reading>Reading your answers…</Reading>
        ) : (
          <Item
            check={check}
            result={result}
            item={item}
            reading={{ ...reading, open: canOpen ? open : undefined }}
            comments={comments}
            onFinish={onFinish}
          />
        )}
      </div>
    </section>
  );
}

/** Where the list is with its agent (decision 1308): until it is done, or once it went on. */
function AgentLine({ agent, onOpenNew }: { agent: ToCheckAnswer['agent']; onOpenNew: () => void }) {
  if (!agent) return null;
  return (
    <p className="check-many check-agent" role="status">
      {agent === 'working' ? (
        'The agent has this list now. What it leaves comes back to you.'
      ) : (
        <>
          The agent has other commits since.{' '}
          <button type="button" className="link" onClick={onOpenNew}>
            Open Them
          </button>
        </>
      )}
    </p>
  );
}

/** The whole change in three numbers: what waits goes down with each answer. */
function Counts({
  result,
  check,
  onAskForAll,
  children,
}: {
  result: ToCheckResult;
  check: CheckReview;
  onAskForAll: (() => void) | undefined;
  children: ReactNode;
}) {
  const { held, quiet } = result.lines;
  const left = linesToCheck(result, check.answers);
  const count = (n: number, words: string, says: string) => (
    <span {...tip(says, { side: 'bottom' })}>
      <b>{n.toLocaleString('en-US')}</b> {words}
    </span>
  );
  return (
    <header className="card-head check-counts">
      {count(
        left,
        `${left === 1 ? 'line' : 'lines'} to check`,
        'Symbiote broke them on purpose, and no test failed',
      )}
      {count(held, 'held by tests', 'Broken, and a test failed or the types did not fit')}
      {count(quiet, 'words, types and looks', 'Nothing in them can break')}
      <span className="end">
        {children}
        {check.unseen > 1 && onAskForAll && (
          <button
            type="button"
            className="link"
            {...tip('Request changes: a test for each place you have not looked at', {
              side: 'bottom',
            })}
            onClick={onAskForAll}
          >
            Ask for All Tests
          </button>
        )}
      </span>
      <span className="unseen" role="status">
        {plural(check.left, 'item')} left to check
      </span>
    </header>
  );
}

function Item({
  check,
  result,
  item,
  reading,
  comments,
  onFinish,
}: {
  check: CheckReview;
  result: ToCheckResult;
  /** Absent behind the last. */
  item: CheckItem | undefined;
  reading: CodeReading;
  comments: FileComments | undefined;
  onFinish: (() => void) | undefined;
}) {
  const { places, tests, expectations } = result;
  if (!item) return <End check={check} result={result} onFinish={onFinish} />;
  if (item.kind === 'new') return <NewTests tests={tests} onShow={reading.onShow} />;
  const answer = (
    <CheckAnswers
      key={item.key}
      check={check}
      item={item}
      result={result}
      files={reading.files}
      comments={comments}
    />
  );
  if (item.kind === 'older')
    return (
      <OlderTests expectations={expectations} onShow={reading.onShow}>
        {answer}
      </OlderTests>
    );
  const { place } = item;
  const many = places.length > MANY_PLACES;
  // It had its turn, or has it now: `AgentLine` says so.
  const toAsk = !check.answer?.agent && !places.every((other) => other.asked);
  const near = places.filter((other) => other.path === place.path);
  return (
    <>
      {many && toAsk && places[0] === place && (
        <p className="check-many">
          {places.length} places are a lot to read. Let the agent add tests first: only what is left
          comes back to you.
        </p>
      )}
      <PlaceView
        place={place}
        result={result}
        position={many && near.length > 1 ? `${near.indexOf(place) + 1} of ${near.length}` : null}
        reading={reading}
      >
        {answer}
      </PlaceView>
    </>
  );
}

/** Behind the last item: what was answered, or that nothing waited from the start. */
function End({
  check,
  result,
  onFinish,
}: {
  check: CheckReview;
  result: ToCheckResult;
  onFinish: (() => void) | undefined;
}) {
  const given = [...check.answers.values()];
  const all = (is: CheckAnswer) => given.filter((answer) => answer === is).length;
  const said = [
    ...(all('right') > 0 ? [`${all('right')} right`] : []),
    ...(all('test') > 0 ? [`${plural(all('test'), 'test')} asked for`] : []),
    ...(all('said') > 0 ? [plural(all('said'), 'comment')] : []),
  ];
  return (
    <Nothing
      icon={<DoneIcon />}
      title={given.length > 0 ? 'Nothing Left to Check' : 'Nothing to Check'}
      action={
        <div className="check-answers">
          {onFinish && (
            <button type="button" className="button secondary" onClick={onFinish}>
              Finish Review…
            </button>
          )}
          {result.tests.length > 0 && (
            <button type="button" className="button secondary" onClick={() => check.show('new')}>
              Read the New Tests
            </button>
          )}
        </div>
      }
    >
      <p>
        {given.length > 0
          ? `${said.join(', ')}.`
          : result.lines.held > 0
            ? 'A test fails for everything Symbiote broke in this change.'
            : 'Symbiote found nothing to break in this change.'}
      </p>
    </Nothing>
  );
}

/** No answer yet: the check goes on, failed, or nobody asked for it. */
function Checking({ check, onReadFiles }: { check: CheckReview; onReadFiles: () => void }) {
  const { answer, error, start, stop } = check;
  const goes = answer?.state === 'waiting' || answer?.state === 'running';
  const now = useSecondsWhile(goes);
  if (!answer)
    return (
      <section className="pane">
        {error ? (
          <Unread title="The check cannot be read" why={error} onAgain={start} />
        ) : (
          <Reading>Reading the check…</Reading>
        )}
      </section>
    );
  if (goes)
    return (
      <section className="pane opening running" aria-labelledby="checking-title">
        <div className="opening-scroll">
          <div className="opening-column">
            <header className="opening-head">
              <h2 id="checking-title">Checking the change</h2>
              {answer.since && (
                <span className="opening-clock" aria-label="Time so far">
                  {clockTime(Math.max(0, now - Date.parse(answer.since)))}
                </span>
              )}
            </header>
            <p className="opening-now" role="status">
              {checkingWords(answer)}
            </p>
            <p className="group-note opening-note">
              Symbiote breaks the changed code on purpose, in a copy. What no test notices is what
              you look at.
            </p>
            <div className="check-answers">
              <button type="button" className="button" onClick={onReadFiles}>
                Read the Files
              </button>
              <button type="button" className="button secondary" onClick={stop}>
                Stop
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  if (answer.state === 'failed' || answer.state === 'off')
    return (
      <section className="pane">
        <Unread
          title={answer.state === 'failed' ? 'The check failed' : 'This change cannot be checked'}
          why={<span className="as-said">{answer.why}</span>}
          {...(answer.state === 'failed' ? { onAgain: start } : {})}
        />
      </section>
    );
  return (
    <section className="pane">
      <Nothing
        title="Not Checked Yet"
        action={
          <button type="button" className="button" onClick={start}>
            Check This Change
          </button>
        }
      >
        <p>
          Symbiote breaks the changed code on purpose, in a copy, and shows you what no test
          notices.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </Nothing>
    </section>
  );
}

/** To Check's keys, in the toolbar's help. */
export function CheckKeys({ canOpen }: { canOpen: boolean }) {
  return (
    <Keys
      keys={[
        [['j', 'k'], 'next/previous place'],
        [['y'], 'it is right'],
        [['t'], 'ask for a test'],
        [['c'], 'comment'],
        ...(canOpen ? ([[['o'], 'open in VS Code']] as [string[], string][]) : []),
        [['1', '2', '3'], 'To Check, Files, Graph'],
        [['g'], 'its lines on Files'],
      ]}
    />
  );
}
