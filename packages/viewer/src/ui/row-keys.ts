import type { KeyboardEvent } from 'react';

/**
 * The arrows in a list of rows (V119), as the Mac's lists take them: moves the focus to the row above
 * or below (`rows`, a selector) and gives that row, for the list to pick it; null when the key is
 * another or no row has the focus.
 */
export function moveToRow(event: KeyboardEvent<HTMLElement>, rows: string): HTMLElement | null {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return null;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>(rows)];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return null;
  event.preventDefault();
  const next = all[at + (event.key === 'ArrowDown' ? 1 : -1)] ?? all[at] ?? null;
  next?.focus();
  return next;
}
