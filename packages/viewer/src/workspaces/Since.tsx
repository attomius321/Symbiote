// How long since a moment, in a component of its own: a second's tick renders it alone.
import { clockWords } from '../ui/clock-words.js';
import { useSecondsWhile } from './clock.js';

/** "0:48", ticking each second from `since` (to `until`, once it ended). */
export function Since({ since, until }: { since: string; until?: string }) {
  const now = useSecondsWhile(until === undefined);
  const end = until === undefined ? now || Date.now() : Date.parse(until);
  return <span className="clock">{clockWords(end - Date.parse(since))}</span>;
}
