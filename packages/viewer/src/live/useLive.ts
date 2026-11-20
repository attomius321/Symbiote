// What Live reads (V112c): the stream's `hive` part (V112a). Without a stream (`?poll`, a `symbiote
// view` before V112a) there is no `hive` part: the canvas draws the groups and their tethers, no
// wire. The page's clock its chips count their ages by is the engine's, `useSecond.ts` (V117a).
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
