// The Run tab's small words (V92): a commit's short SHA, a time of day, and an address's parts.
import { timeOfDay } from '../ui/clock-words.js';

export const short = (sha: string) => sha.slice(0, 7);

export const enc = encodeURIComponent;

/** A time of day: "12:44". */
export const hm = (at: number | string) => timeOfDay(at);
