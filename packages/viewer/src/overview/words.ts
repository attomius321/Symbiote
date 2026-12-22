// The Overview's numbers in words (V91). Pure.
import type { UsageWindow } from '@symbiote/core';
import { windowLabel } from '../shell/usage.js';
import { plural } from '../ui/plural.js';

/** Dollars to the cent: "$11.66". */
export const dollars = (n: number) => `$${n.toFixed(2)}`;

/** A median time in words: "18 minutes", "2.4 hours". */
export function medianWords(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return plural(Math.round(minutes), 'minute');
  const hours = minutes / 60;
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hours`;
}

/** A usage window's name as the cards say it: "5-hour window", "Week", "30 days". */
export function windowName(minutes: number): string {
  if (minutes === 300) return '5-hour window';
  if (minutes === 10_080) return 'Week';
  const label = windowLabel(minutes);
  return label.endsWith('d') ? `${label.slice(0, -1)} days` : label;
}

/** When a window starts again: "resets at 15:00" within a day, else its day, "resets on Friday". */
export function resetsWords(window: Pick<UsageWindow, 'resetsAt'>, now: number): string | null {
  if (!window.resetsAt) return null;
  const at = new Date(window.resetsAt);
  const hours = (at.getTime() - now) / 3_600_000;
  if (hours <= 0) return 'has reset';
  if (hours < 24) {
    const two = (n: number) => String(n).padStart(2, '0');
    return `resets at ${two(at.getHours())}:${two(at.getMinutes())}`;
  }
  return `resets on ${at.toLocaleDateString('en-GB', { weekday: 'long' })}`;
}
