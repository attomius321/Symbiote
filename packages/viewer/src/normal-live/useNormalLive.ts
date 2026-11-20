// What normal mode's Live reads (V117c): the stream's `normal` part (V117b). Without a stream
// (`?poll`, a `symbiote view` before V117b) there is no part: the canvas draws the groups from the
// workspace list, no wire.
import { useSyncExternalStore } from 'react';
import type { NormalLive } from '@symbiote/core';
import { pushed } from '../shell/events.js';

/** The `normal` part as the stream last sent it; null before it, or with no stream. */
export function useNormalLive(): NormalLive | null {
  return useSyncExternalStore(
    (changed) =>
      pushed().subscribe((parts) => {
        if ('normal' in parts) changed();
      }),
    () => pushed().parts().normal ?? null,
  );
}

/** The page has no stream (`?poll`, an older `symbiote view`): no `normal` part will come. */
export function useStreamless(): boolean {
  return useSyncExternalStore(
    (changed) => pushed().subscribe(() => changed()),
    () => pushed().status() === 'unavailable',
  );
}
