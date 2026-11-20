// The page's clock, to the second (V112c; its own file since V117a, from Hive's `useLive.ts`): one
// tick for every age and running clock Live's canvas draws, while any shows.
import { useSyncExternalStore } from 'react';

// One clock for every chip on the page: a second's tick while any chip shows an age.
let now = Date.now();
const ticking = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(changed: () => void): () => void {
  ticking.add(changed);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      for (const tell of ticking) tell();
    }, 1000);
  }
  return () => {
    ticking.delete(changed);
    if (ticking.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The page's time, to the second: what a chip's age counts from. */
export function useSecond(): number {
  return useSyncExternalStore(subscribe, () => now);
}
