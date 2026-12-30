// Times in words, each written one way in all of Symbiote (V117a, V119): a running time on a clock
// (from `workspaces/hive-live.ts`, which re-exports it: Live's engine imports nothing of Hive's), and
// a time of day. Pure.

/** A running time on a clock: "0:42", "4:12", "1:02:03". */
export function clockWords(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const s = String(total % 60).padStart(2, '0');
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}:${s}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}`;
}

/**
 * The class of a time at a line's end, `clock` where it is one ("0:42", "12:04"): its digits have one
 * width there, so that it stands still as it counts. Every other number has the words' own digits.
 */
export const clockClass = (name: string, words: unknown): string =>
  typeof words === 'string' && /\d:\d\d/.test(words) ? `${name} clock` : name;

const two = (n: number) => String(n).padStart(2, '0');

/**
 * A time of day: "14:10", or "14:10:07" with its seconds. 24 hours in every place (V119): half of
 * them followed the browser's language, and one page said both "14:10" and "02:10 PM".
 */
export function timeOfDay(at: number | string, seconds = false): string {
  const date = new Date(at);
  const minutes = `${two(date.getHours())}:${two(date.getMinutes())}`;
  return seconds ? `${minutes}:${two(date.getSeconds())}` : minutes;
}
