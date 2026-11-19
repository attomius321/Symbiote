// When an agent moves on while the person looks elsewhere (V48): one line in the status bar, never
// a dialog; and how a card moves to its new place in the sidenav. Both pure.
import type { Notice } from '../shell/shell-context.js';
import { workspaceHref, workspaceName } from './workspaces.js';
import type { WorkspaceRow } from './workspace-groups.js';

/** The longest a transition's line is, its "…" included: about half a 1280 px window's bar. */
export const NOTICE_LENGTH = 120;

/**
 * One line of at most `NOTICE_LENGTH` characters: the first line said, spaces folded, cut with
 * "…". An ask can be a whole command (a 2 KB heredoc made the status bar 11 lines high,
 * fix/bottom-bar-fix); the full text stays on the workspace's page and its card's tip.
 */
function oneLine(text: string): string {
  const [first = ''] = text.split(/\r?\n/);
  const line = first.replace(/\s+/g, ' ').trim();
  const cut = line !== text.trim();
  if (line.length <= NOTICE_LENGTH && !cut) return line;
  return `${line.slice(0, NOTICE_LENGTH - 1).trimEnd()}…`;
}

/** What one transition says: "Pick a store waits for you: Asks: Which store?". */
function said(row: WorkspaceRow, before: WorkspaceRow): string | null {
  const name = workspaceName(row.workspace);
  const { next } = row;
  if (next.group === 'waiting') return `${name} waits for you: ${next.blocked ?? next.text}`;
  if (
    next.group === 'review' &&
    (before.next.group === 'working' || before.next.group === 'hive')
  ) {
    return `${name} finished: ${next.text}`;
  }
  // A failure; a stop the person asked for needs no word.
  if (next.group === 'stopped' && next.chip.tone === 'failed')
    return `${name} stopped: ${next.text}`;
  // Hive mode (HV4): a card stays Hive's until it lands, or Hive stops it.
  if (next.group === 'done' && before.next.group === 'hive') return `${name}: ${next.text}`;
  if (next.group === 'hive' && next.chip.tone === 'failed') {
    return `${name} ${next.text.replace(/^Stopped:/, 'stopped:')}`;
  }
  // HV5: Hive held its next start for usage, or goes on.
  if (next.paused && !before.next.paused)
    return `${name} ${next.text.replace(/^Paused:/, 'paused:')}`;
  if (before.next.paused && !next.paused && next.group === 'hive') return `${name} goes on`;
  return null;
}

/**
 * What the status bar says after a read (V48): a workspace newly waiting for the person, finished
 * or failed, with a link to it — the first, and how many more. Nothing on the first read
 * (`before` null), for the workspace on screen (`shown`), for one new to the list, or for one in
 * the same group as before: a read that says the same again says nothing.
 */
export function transitionNotice(
  before: readonly WorkspaceRow[] | null,
  after: readonly WorkspaceRow[],
  shown: string | null,
): (Notice & { href: string }) | null {
  if (!before) return null;
  const was = new Map(before.map((row) => [row.workspace.branch, row]));
  const told: { text: string; branch: string }[] = [];
  for (const row of after) {
    const { branch } = row.workspace;
    const prior = was.get(branch);
    // In Hive's group, a stop is news though the group stays (HV4); a pause and its end too (HV5).
    const stops =
      row.next.group === 'hive' &&
      row.next.chip.tone === 'failed' &&
      prior?.next.chip.tone !== 'failed';
    const paces = prior !== undefined && Boolean(prior.next.paused) !== Boolean(row.next.paused);
    if (branch === shown || !prior || (prior.next.group === row.next.group && !stops && !paces)) {
      continue;
    }
    const text = said(row, prior);
    if (text) told.push({ text, branch });
  }
  const [first] = told;
  if (!first) return null;
  const more = told.length > 1 ? ` (and ${told.length - 1} more)` : '';
  return { text: `${oneLine(first.text)}${more}`, href: workspaceHref(first.branch) };
}

/** A card's move (FLIP): how far up or down it was before, or that it is new. */
export type Move = { key: string; dy: number } | { key: string; enter: true };

/** A card's place in the list: its top, and the group it is drawn in. */
export interface Place {
  top: number;
  group: string;
}

/**
 * How each card moved between two layouts (V48), by key, each listed in the cards' order: its
 * old place less its new one, for a card in both that moved; `enter` for one new. None on the
 * first layout (`before` null), and none when the same cards are in the same groups in the same
 * order: then only their tops differ (a resize, the text size, a card a line longer), and nothing
 * moved among them (fix/card-moves-hidden-frame).
 */
export function moves(
  before: ReadonlyMap<string, Place> | null,
  after: ReadonlyMap<string, Place>,
): Move[] {
  if (!before || sameOrder(before, after)) return [];
  const found: Move[] = [];
  for (const [key, { top }] of after) {
    const old = before.get(key);
    if (old === undefined) found.push({ key, enter: true });
    else if (old.top !== top) found.push({ key, dy: old.top - top });
  }
  return found;
}

/** The same keys, in the same order and the same groups. */
function sameOrder(a: ReadonlyMap<string, Place>, b: ReadonlyMap<string, Place>): boolean {
  if (a.size !== b.size) return false;
  const others = b.entries();
  for (const [key, { group }] of a) {
    const next = others.next();
    if (next.done || next.value[0] !== key || next.value[1].group !== group) return false;
  }
  return true;
}
