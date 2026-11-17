// What Live reads (V112c): the stream's `hive` part (V112a), and the page's clock its chips count
// their ages by. Without a stream (`?poll`, a `symbiote view` before V112a) there is no `hive`
// part: the canvas draws the groups and their tethers, no wire.
import { useSyncExternalStore } from 'react';
import type { LiveHive } from '@symbiote/core';
import { pushed } from '../shell/events.js';

/** The `hive` part as the stream last sent it; null before it, or with no stream. */
export function useLiveHive(): LiveHive | null {
  return useSyncExternalStore(
    (changed) =>
      pushed().subscribe((parts) => {
        if ('hive' in parts) changed();
      }),
    () => pushed().parts().hive ?? null,
  );
}

/** The page has no stream (`?poll`, an older `symbiote view`): no `hive` part will come. */
export function useStreamless(): boolean {
  return useSyncExternalStore(
    (changed) => pushed().subscribe(() => changed()),
    () => pushed().status() === 'unavailable',
  );
}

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
