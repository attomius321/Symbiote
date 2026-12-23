// Where the person's checkout is (V119; the status bar's until then, decision 879): read as the page
// opens, when its window is back and each minute; git's own files, nothing fetched.
import { useEffect, useState } from 'react';
import type { RefList, RepoStatus } from '@symbiote/core';
import { getJson } from '../ui/http.js';
import { checkoutWords } from './checkout-words.js';

const EVERY = 60_000;

/** "main b0e738e, up to date with origin/main"; null until read, undefined when it cannot be. */
export function useCheckoutWords(): string | null | undefined {
  const [words, setWords] = useState<string | null | undefined>(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      if (document.visibilityState === 'hidden') return;
      Promise.all([getJson<RepoStatus>('/api/status'), getJson<RefList>('/api/refs')])
        .then(([status, refs]) => live && setWords(checkoutWords(status, refs.branches)))
        // A server without git's pages, or git busy: the line says what it last knew.
        .catch(() => live && setWords((known) => known ?? undefined));
    };
    read();
    const timer = setInterval(read, EVERY);
    window.addEventListener('focus', read);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('focus', read);
    };
  }, []);
  return words;
}
