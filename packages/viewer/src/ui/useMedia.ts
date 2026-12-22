import { useCallback, useSyncExternalStore } from 'react';

/** A window with no room for a list and what is picked in it (V119): one at a time, with a way back. */
export const ONE_PANE = '(max-width: 699px)';

/** Whether a media query holds, again as it changes. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
