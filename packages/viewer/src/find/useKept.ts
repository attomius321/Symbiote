import { useEffect, useState } from 'react';
import { getJson } from '../ui/http.js';

/** What was last read at each address, and when: the panel opens with it at once. */
const kept = new Map<string, { value: unknown; at: number }>();

/** How long what was read is new enough: an issue's title changes rarely, and the forge counts reads. */
const FRESH_MS = 60_000;

/**
 * What is at `address`, read once it is wanted and at most once a minute; until then, and when it
 * cannot be read, what was there before, or null.
 */
export function useKept<T>(address: string, wanted = true): T | null {
  const [value, setValue] = useState(() => (kept.get(address)?.value ?? null) as T | null);
  useEffect(() => {
    if (!wanted || Date.now() - (kept.get(address)?.at ?? 0) < FRESH_MS) return;
    let gone = false;
    getJson<T>(address).then(
      (read) => {
        kept.set(address, { value: read, at: Date.now() });
        if (!gone) setValue(read);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [address, wanted]);
  return value;
}
