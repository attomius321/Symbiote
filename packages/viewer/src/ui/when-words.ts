// When something was, in words (V119): at a list row's end, and inside a sentence. Each gives the day
// as a mail list does: the time today, "Yesterday", a day of the last week by its name, then a date.
// Pure; the time zone is the browser's.
import { dayStarts, isToday } from '../overview/day.js';
import { timeOfDay } from './clock-words.js';

/** A date without its time: "12 Dec", its year when not `now`'s. */
export function dateWords(at: string | number, now: number): string {
  const day = new Date(at);
  return day.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(day.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** A time's day before today. */
function dayWords(at: string, now: number): string {
  const time = Date.parse(at);
  const [weekAgo = 0, , , , , , yesterday = 0] = dayStarts(now, 8);
  if (time >= yesterday) return 'Yesterday';
  // The day a week ago has today's name: its date says which.
  const lastWeek = new Date(weekAgo);
  lastWeek.setDate(lastWeek.getDate() + 1);
  return time >= lastWeek.getTime()
    ? new Date(at).toLocaleDateString('en-GB', { weekday: 'long' })
    : dateWords(at, now);
}

/** Today, or a clock of another machine ahead of this one. */
const isNow = (at: string, now: number) => isToday(at, now) || Date.parse(at) > now;

/** At a row's end: "10:12", "Yesterday", "Friday", "12 Dec". */
export function listTime(at: string, now: number): string {
  return isNow(at, now) ? timeOfDay(at) : dayWords(at, now);
}

/** Inside a sentence: "opened today at 10:12", "opened yesterday", "opened on Friday". */
export function whenWords(at: string, now: number): string {
  if (isNow(at, now)) return `today at ${timeOfDay(at)}`;
  const day = dayWords(at, now);
  return day === 'Yesterday' ? 'yesterday' : `on ${day}`;
}

/** The same with its time of day: "merged at 13:14", "merged on Friday at 13:14". */
export function whenAt(at: string, now: number): string {
  const time = `at ${timeOfDay(at)}`;
  return isNow(at, now) ? time : `${whenWords(at, now)} ${time}`;
}
