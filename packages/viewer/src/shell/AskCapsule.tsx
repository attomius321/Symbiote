import { useCallback, useEffect, useState } from 'react';
import type { McpAsk, McpAskItem } from '@symbiote/core';
import { Capsule } from '../ui/Capsule.js';
import { ClockIcon, DoneIcon, FailedIcon, SpinIcon, WaitingIcon } from '../ui/icons.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import {
  askedAt,
  askedBy,
  askLeft,
  askTally,
  confirmWords,
  itemState,
  lapsedWords,
  shownAsk,
} from './asks.js';
import { useNucleusName } from './names.js';
import { answerAsk, useAsks } from './useAsks.js';

/** What the person has done with the asks: the rows they unticked, the answer on its way. */
export interface AskState {
  /** The ask shown, and how many stand after it; null while none is. */
  ask: McpAsk | null;
  more: number;
  now: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  busy: boolean;
  error: string | null;
  out: ReadonlySet<string>;
  toggle: (item: McpAskItem) => void;
  answer: (yes: boolean) => void;
}

const NONE: ReadonlySet<string> = new Set();

/**
 * The asks of Symbiote's MCP that wait for the person (MC1), kept by the shell: a page shown in
 * place of another draws a toolbar of its own, and the rows unticked and the pop-over's state stay.
 */
export function useAskState(): AskState {
  const asks = useAsks();
  const [now, setNow] = useState(Date.now);
  const [answering, setAnswering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unticked, setUnticked] = useState<{ ask: string; items: ReadonlySet<string> }>({
    ask: '',
    items: NONE,
  });
  // A new ask opens its pop-over by itself, once: the person sees what is asked whichever page they
  // are on. Closed, it stays in the toolbar's middle.
  const [closed, setClosed] = useState<string | null>(null);
  const ask = shownAsk(asks) ?? null;
  useEffect(() => {
    if (!ask) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, [ask]);
  const id = ask?.id;
  const items = ask?.items;
  const out = unticked.ask === id ? unticked.items : NONE;
  const setOpen = useCallback((open: boolean) => setClosed(open ? null : (id ?? null)), [id]);
  return {
    ask,
    more: asks.length - 1,
    now,
    open: id !== undefined && closed !== id,
    setOpen,
    busy: answering,
    error,
    out,
    toggle: (item) => {
      const next = new Set(out);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      setUnticked({ ask: id ?? '', items: next });
    },
    answer: (yes) => {
      if (id === undefined) return;
      setAnswering(true);
      setError(null);
      const ticked = items?.filter((item) => !item.cant && !out.has(item.id));
      answerAsk(id, yes, yes ? ticked?.map((item) => item.id) : undefined)
        .catch((failure: unknown) => setError((failure as Error).message))
        .finally(() => setAnswering(false));
    },
  };
}

/** What stands in the capsule after who asks: how long is left, how far it is, when it lapsed. */
function whenOf(ask: McpAsk, now: number): string {
  if (ask.stage === 'lapsed') return askedAt(ask);
  return ask.stage ? askTally(ask) : askLeft(ask, now);
}

/**
 * What an agent asks the person to confirm through Symbiote's MCP (MC1, decision 361; V119, decision
 * 1263): Nucleus's start of a workspace, a verdict, a merge, a clean-up; in the toolbar's middle on
 * every page, its words in full under it. Confirm does it, Decline does not. A batch (MC3, decisions
 * 987, 988) lists its items, each ticked, and shows each one's state as it is done; one that failed
 * stays until Close. Unanswered after 10 minutes it lapses (decision 994): kept, to Confirm late or
 * Dismiss.
 */
export function AskCapsule({ state }: { state: AskState }) {
  const nucleus = useNucleusName();
  const { ask, more, now, open, setOpen, busy, error, out, toggle, answer } = state;
  if (!ask) return null;
  const who = askedBy(ask, nucleus);
  const { stage, items } = ask;
  const lapsed = stage === 'lapsed';
  const answered = stage === 'doing' || stage === 'done';
  const failed =
    ask.failed !== undefined || (items?.some((item) => item.outcome === 'failed') ?? false);
  const ticked = (items ?? []).filter((item) => !item.cant && !out.has(item.id));
  const sign = lapsed ? (
    <ClockIcon />
  ) : stage === 'doing' ? (
    <SpinIcon />
  ) : stage === 'done' ? (
    failed ? (
      <FailedIcon />
    ) : (
      <DoneIcon />
    )
  ) : (
    <WaitingIcon />
  );
  const doing = stage === 'doing';
  const buttons =
    stage === 'done' ? (
      <button
        type="button"
        className="button secondary"
        disabled={busy}
        onClick={() => answer(false)}
      >
        Close
      </button>
    ) : doing && !items ? null : (
      <>
        <button
          type="button"
          className="button ghost"
          disabled={busy || doing}
          onClick={() => answer(false)}
        >
          {lapsed ? 'Dismiss' : items ? 'Decline all' : 'Decline'}
        </button>
        <button
          type="button"
          className="button"
          disabled={busy || doing || (items !== undefined && ticked.length === 0)}
          onClick={() => answer(true)}
        >
          {confirmWords(ask, ticked.length)}
        </button>
      </>
    );
  const label = `${who} ${stage ? 'asked' : 'asks'}`;
  return (
    <section className="asks" aria-label={label} aria-live="polite">
      <Capsule
        className={items ? 'ask-capsule batch' : 'ask-capsule'}
        sign={sign}
        word={label}
        detail={doing && !items ? 'Doing it' : ask.words}
        at={whenOf(ask, now)}
        label={label}
        buttons={buttons}
        open={open}
        onOpen={setOpen}
      >
        <h2 className="ask-words">{ask.words}</h2>
        {ask.because && <p className="muted">Asked because: {ask.because}</p>}
        {items && (
          <ul className="ask-items">
            {items.map((item) => (
              <AskRow
                key={item.id}
                tool={ask.tool}
                item={item}
                answered={answered}
                out={out.has(item.id)}
                busy={busy}
                onToggle={() => toggle(item)}
              />
            ))}
          </ul>
        )}
        {!answered && ticked.length < (items ?? []).filter((item) => !item.cant).length && (
          <p className="muted">Unticked ones are declined when you confirm.</p>
        )}
        {lapsed && (
          <p className="muted">
            {items
              ? `${lapsedWords(ask)}. Confirm now and Symbiote checks each one again, then does it.`
              : `${lapsedWords(ask)}. Confirm now and Symbiote checks it again, then does it.`}
          </p>
        )}
        {ask.failed && <p className="error">Failed: {ask.failed}</p>}
        {error && <p className="error">{error}</p>}
        <div className="capsule-buttons">
          <span className="muted">
            {doing && !items
              ? `Doing it${more > 0 ? ', ' : ''}`
              : !lapsed && (
                  <span className="ask-when">{`${whenOf(ask, now)}${more > 0 ? ', ' : ''}`}</span>
                )}
            {more > 0 && `${more} more after it`}
          </span>
          {buttons}
        </div>
      </Capsule>
    </section>
  );
}

/** A batch's row: its tick, or once confirmed its state; its branch and its words; why it can't. */
function AskRow({
  tool,
  item,
  answered,
  out,
  busy,
  onToggle,
}: {
  tool: string;
  item: McpAskItem;
  answered: boolean;
  out: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const state = answered ? itemState(tool, item) : null;
  const cant = item.cant !== undefined;
  const why = item.error ?? (answered && item.outcome !== 'cant' ? undefined : item.cant);
  return (
    <li
      className={`ask-item${!answered && out && !cant ? ' out' : ''}${cant && !answered ? ' cant' : ''}`}
    >
      <label>
        {state ? (
          <StatusLabel tone={state.tone} className="ask-item-state">
            {state.word}
          </StatusLabel>
        ) : answered ? (
          <span className="ask-item-state" />
        ) : (
          <input
            type="checkbox"
            checked={!out && !cant}
            disabled={busy || cant}
            onChange={onToggle}
          />
        )}
        <span className="ask-item-branch">{item.name}</span>
        <span className="ask-item-words">{item.words}</span>
        {why && (
          <span className="ask-item-why">{item.outcome === 'failed' ? why : `Can’t: ${why}`}</span>
        )}
      </label>
    </li>
  );
}
