// A branch review's check (`./api/check`, V120): read as the page opens, again while it goes on, and
// what starts and stops it.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToCheckAnswer, ToCheckState } from '@symbiote/core';
import { getJson, postJson } from '../ui/http.js';

/** How often it is read: while it goes on; while one may begin, by itself or in another window. */
const EVERY: Partial<Record<ToCheckState, number>> = {
  waiting: 1_500,
  running: 1_500,
  idle: 10_000,
  failed: 10_000,
};

/** How often while its agent has the list: the check is done, and what it says of it is not. */
const EVERY_WORD = 10_000;

export interface ToCheckRead {
  /** Null until it is read. */
  answer: ToCheckAnswer | null;
  /** Why the last read or press failed. */
  error: string | null;
  start: () => void;
  stop: () => void;
}

const read = () => getJson<ToCheckAnswer>('./api/check');
const press = (action: 'start' | 'stop') => () =>
  postJson<ToCheckAnswer>('./api/check', { action });

/** `state`: where the check was as the page opened; undefined where the review has none. */
export function useToCheck(state: ToCheckState | undefined): ToCheckRead {
  const [known, setKnown] = useState<Pick<ToCheckRead, 'answer' | 'error'>>({
    answer: null,
    error: null,
  });
  const asked = useRef(0);
  const ask = useCallback((request: () => Promise<ToCheckAnswer>) => {
    // An answer still on its way is older than what is asked now.
    const turn = ++asked.current;
    request().then(
      (answer) => turn === asked.current && setKnown({ answer, error: null }),
      (error: unknown) =>
        turn === asked.current &&
        setKnown(({ answer }) => ({ answer, error: (error as Error).message })),
    );
  }, []);
  useEffect(() => {
    if (state) ask(read);
    return () => {
      asked.current++;
    };
  }, [state, ask]);
  useEffect(() => {
    const { answer } = known;
    const every =
      state && (answer?.agent === 'working' ? EVERY_WORD : EVERY[answer?.state ?? state]);
    if (!every) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') ask(read);
    }, every);
    return () => clearInterval(timer);
  }, [state, known, ask]);
  const start = useCallback(() => ask(press('start')), [ask]);
  const stop = useCallback(() => ask(press('stop')), [ask]);
  return { ...known, start, stop };
}
