import type { ReactNode } from 'react';

/** A line of a menu ("⋯"). */
export interface MenuAction {
  label: string;
  /** Its name away from its menu, where the page around it does not say of what (⌘K). */
  findAs?: string;
  /** What stands before it there: its button's own icon; menus have none. */
  icon?: () => ReactNode;
  /** What it does, where its name cannot say it all. */
  title?: string | undefined;
  disabled?: boolean;
  /** Its key, or what it counts, at the line's end: "⌘T". */
  keys?: string;
  /** On or off: a check mark before it. */
  checked?: boolean;
  /** It takes something away: red words, last in its menu. */
  danger?: boolean;
  /** A file it downloads, in place of `onSelect`. */
  download?: string;
  onSelect?: () => void;
}

/**
 * A menu's lines, a null for the line between two groups: none at its ends and never two together, as
 * the actions between them come and go with the state. The ⋯ menu's (`MenuAction`) and a row's (Git's
 * `RowMenu`).
 */
export function menuLines<Item = MenuAction>(actions: readonly (Item | null)[]): (Item | null)[] {
  const lines: (Item | null)[] = [];
  for (const action of actions) {
    if (action !== null) lines.push(action);
    else if (lines.length > 0 && lines.at(-1) !== null) lines.push(null);
  }
  if (lines.at(-1) === null) lines.pop();
  return lines;
}
