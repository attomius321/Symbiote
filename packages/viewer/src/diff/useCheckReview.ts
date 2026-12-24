// To Check on a branch's review (V120): the items of its check, the one shown and the person's
// answers to them, which are marks of the review (decision 1305).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ToCheckResult, ToCheckState } from '@symbiote/core';
import {
  answersOf,
  checkItems,
  itemAt,
  nextToCheck,
  sentMarks,
  stepItem,
  testsToAsk,
  toggleAnswer,
  waiting,
  withAnswers,
  type CheckAnswer,
  type CheckItem,
} from './to-check.js';
import type { useReview } from './useReview.js';
import { useToCheck, type ToCheckRead } from './useToCheck.js';

export interface CheckReview extends ToCheckRead {
  /** Once it is done. */
  result: ToCheckResult | undefined;
  items: readonly CheckItem[];
  answers: ReadonlyMap<string, CheckAnswer>;
  /** The item shown; null until the answers given before are read. */
  at: string | null;
  /** How many wait for an answer. */
  left: number;
  /** How many of them are places. */
  unseen: number;
  /** The places, by id, where a test is asked for and no review sent it yet. */
  tests: string[];
  show: (key: string) => void;
  /** Goes to the item before or after; undefined where there is none. */
  step: (by: 1 | -1) => (() => void) | undefined;
  /** Answers the item shown, or takes that answer back; then the next that waits. */
  give: (answer: 'right' | 'test') => void;
  /** The item shown has a comment now: the next that waits. */
  said: () => void;
  /** Asks for a test at each place that waits. */
  askForAll: () => void;
  /** The review was sent, with these tests. */
  sent: (tests: readonly string[]) => void;
}

/** `state`: where the check was as the page opened; undefined where the review has none. */
export function useCheckReview(
  state: ToCheckState | undefined,
  { marks, updateMarks, given }: ReturnType<typeof useReview>,
): CheckReview {
  const check = useToCheck(state);
  const result = check.answer?.state === 'done' ? check.answer.result : undefined;
  const { read, drafts } = given;
  const [at, show] = useState<string | null>(null);
  const items = useMemo(() => (result ? checkItems(result) : []), [result]);
  const answers = useMemo(
    () => (result ? answersOf(result, marks, drafts) : new Map<string, CheckAnswer>()),
    [result, marks, drafts],
  );
  // Opened at the first that waits; where the person goes from there is theirs.
  useEffect(() => {
    if (result && read) show((now) => now ?? nextToCheck(items, answers, null));
  }, [result, read, items, answers]);

  const step = useCallback(
    (by: 1 | -1) => {
      const next = at === null ? null : stepItem(items, at, by);
      return next === null ? undefined : () => show(next);
    },
    [items, at],
  );
  const give = useCallback(
    (answer: 'right' | 'test') => {
      const item = at === null ? undefined : itemAt(items, at);
      if (!result || !item || item.kind === 'new') return;
      if (answer === 'test' && item.kind !== 'place') return;
      updateMarks((current) => toggleAnswer(result, current, item.key, answer));
      const now = answersOf(result, toggleAnswer(result, marks, item.key, answer), drafts);
      if (now.get(item.key) === answer) show(nextToCheck(items, now, item.key));
    },
    [result, items, at, marks, drafts, updateMarks],
  );
  const said = useCallback(() => {
    if (at !== null) show(nextToCheck(items, new Map(answers).set(at, 'said'), at));
  }, [items, answers, at]);
  const askForAll = useCallback(() => {
    if (!result) return;
    const places = waiting(items, answers).filter((item) => item.kind === 'place');
    const keys = places.map((item) => item.key);
    updateMarks((current) => withAnswers(result, current, keys, 'test'));
  }, [result, items, answers, updateMarks]);
  const sent = useCallback(
    (tests: readonly string[]) => {
      if (result) updateMarks((current) => sentMarks(result, current, { drafts, tests }));
    },
    [result, drafts, updateMarks],
  );
  const wait = useMemo(() => waiting(items, answers), [items, answers]);
  return {
    ...check,
    result,
    items,
    answers,
    at,
    left: wait.length,
    unseen: wait.filter((item) => item.kind === 'place').length,
    tests: useMemo(() => (result ? testsToAsk(result, marks) : []), [result, marks]),
    show,
    step,
    give,
    said,
    askForAll,
    sent,
  };
}
