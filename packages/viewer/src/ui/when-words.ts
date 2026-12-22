// When something was, in words (V119): at a list row's end, inside a sentence, over the rows of a day,
// written out in a tooltip. Each gives the day as a mail list does: the time today, "Yesterday", a day
// of the last week by its name, then a date. A date has its day first in every browser's language, as
// a clock has 24 hours: one page said both "12 Dec" and "Dec 12". Pure; the time zone is the browser's.
import { dayStarts, isToday } from '../overview/day.js';
import { timeOfDay } from './clock-words.js';

/** One date's words: its format is made once, as a new one for each date is slow in a long list. */
const written = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', options);
  return (at: string | number | Date): string => {
    const date = new Date(at);
    return Number.isNaN(date.getTime()) ? 'Invalid Date' : format.format(date);
  };
};

const shortDay = written({ day: 'numeric', month: 'short' });
const weekday = written({ weekday: 'long' });
const longDay = written({ weekday: 'long', day: 'numeric', month: 'long' });

/** A date with its year, in a table: "6 Oct 2026". */
export const datedDay = written({ day: 'numeric', month: 'short', year: 'numeric' });

/** A date written out with its day and time, for a tooltip (V54): "Sun, 25 Oct 2026, 17:02". */
export const longDate = written({
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const sameYear = (at: string | number, now: number): boolean =>
  new Date(at).getFullYear() === new Date(now).getFullYear();

/** A date without its time: "12 Dec", its year when not `now`'s. */
export function dateWords(at: string | number, now: number): string {
  return sameYear(at, now) ? shortDay(at) : datedDay(at);
}

/** The start of yesterday, and of the first day a day's name alone says. */
function lastDays(now: number): { yesterday: number; named: number } {
  const [weekAgo = 0, , , , , , yesterday = 0] = dayStarts(now, 8);
  // The day a week ago has today's name: its date says which.
  const named = new Date(weekAgo);
  named.setDate(named.getDate() + 1);
  return { yesterday, named: named.getTime() };
}

/** A time's day before today. */
function dayWords(at: string, now: number): string {
  const time = Date.parse(at);
  const { yesterday, named } = lastDays(now);
  if (time >= yesterday) return 'Yesterday';
  return time >= named ? weekday(at) : dateWords(at, now);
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

/** Over the rows of a day: "Today", "Yesterday", "Friday 11 December", its year when not `now`'s. */
export function dayHeading(at: string, now: number): string {
  if (isNow(at, now)) return 'Today';
  if (Date.parse(at) >= lastDays(now).yesterday) return 'Yesterday';
  return sameYear(at, now) ? longDay(at) : `${longDay(at)} ${new Date(at).getFullYear()}`;
}
