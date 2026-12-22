// History (V77): the finished workspaces as the page lists them — by the day they finished,
// searched, what became of each branch and how long each ran, in words — and the picked one's tab
// in the address. Pure: `WorkspaceHistory.tsx` draws what these say.
import type { FinishedHiveCost, FinishedWorkspace, WorkKind } from '@symbiote/core';
import { dollars } from '@symbiote/core/hive-words';
import { dayStarts, median } from '../overview/day.js';
import type { MergedRow } from '../overview/normal-overview.js';
import { timeOfDay } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import { dateWords, whenAt } from '../ui/when-words.js';

/** The kinds in the start page's order (core's `WORK_KINDS`, which the viewer cannot import). */
const KINDS: readonly WorkKind[] = ['feature', 'fix', 'refactor', 'chore', 'spike'];

/**
 * A finished workspace's merge among the week's (V119): into the branch it ended in, the last one
 * before it was cleaned up; none for one merged before the week, whose time is not known.
 */
export function mergedAs(
  workspace: FinishedWorkspace,
  merged: readonly MergedRow[],
): MergedRow | undefined {
  if (workspace.outcome !== 'merged') return undefined;
  const finished = Date.parse(workspace.finished);
  return merged
    .filter(({ branch, into }) => branch === workspace.branch && into === workspace.into)
    .filter(({ at }) => Date.parse(at) <= finished)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .at(-1);
}

const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * What became of a finished workspace's branch (decision 565), for its row: "Merged 13:14" while its
 * merge is known, with that day's date when it was cleaned up on a later one, its row's.
 */
export function outcomeWord(workspace: FinishedWorkspace, merge: MergedRow | undefined): string {
  const { outcome, finished } = workspace;
  if (outcome !== 'merged') return outcome === 'kept' ? 'Branch kept' : 'Not merged';
  if (!merge) return 'Merged';
  const { at } = merge;
  return `Merged ${sameDay(at, finished) ? timeOfDay(at) : dateWords(at, Date.parse(finished))}`;
}

/** The same in a sentence: into what, when and as which commit; else when it was cleaned up. */
export function outcomeText(
  workspace: FinishedWorkspace,
  merge: MergedRow | undefined,
  now: number,
): string {
  const { outcome, into, finished } = workspace;
  const words =
    outcome === 'merged'
      ? `Merged${into ? ` into ${into}` : ''}`
      : outcome === 'kept'
        ? 'Its branch is kept'
        : 'Not merged';
  return merge
    ? `${words} ${whenAt(merge.at, now)} as ${merge.sha.slice(0, 7)}`
    : `${words}. Finished ${whenAt(finished, now)}`;
}

/**
 * How long something took: "48 minutes", "2 hours 10 minutes", "1 day 2 hours", "3 days"; empty for
 * a time that cannot be read, or one before its start.
 */
export function spanWords(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return plural(minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  const rest = (n: number, unit: string) => (n === 0 ? '' : ` ${plural(n, unit)}`);
  if (hours < 24) return `${plural(hours, 'hour')}${rest(minutes % 60, 'minute')}`;
  const days = Math.floor(hours / 24);
  return days > 1 ? plural(days, 'day') : `1 day${rest(hours % 24, 'hour')}`;
}

/** What was merged this week, by any workspace and by hand, and how long after its start (V119). */
export interface MergedWeek {
  count: number;
  /** The median, of the merges whose workspace's start is known; null for none. */
  medianMs: number | null;
}

/** The week's merges: today's and the six days' before it, as the Overview counted them (V91). */
export function mergedWeek(
  merged: readonly MergedRow[],
  started: Readonly<Record<string, string>>,
  now: number,
): MergedWeek {
  const first = dayStarts(now)[0] ?? now;
  const week = merged.filter(({ at }) => Date.parse(at) >= first);
  const took = week.flatMap(({ at, branch }) => {
    const start = branch ? started[branch] : undefined;
    return start ? [Date.parse(at) - Date.parse(start)] : [];
  });
  return { count: week.length, medianMs: median(took) };
}

/** The toolbar's line (decision 1267): how many are here, then the week's merges once known. */
export function historyLine(count: number, week: MergedWeek | null): string {
  const finished = `${count.toLocaleString('en-US')} finished ${count === 1 ? 'workspace' : 'workspaces'}`;
  if (!week || week.count === 0) return finished;
  const took = week.medianMs === null ? '' : spanWords(week.medianMs);
  const after = !took
    ? ''
    : week.count === 1
      ? `, ${took} after its start`
      : `, typically ${took} after their start`;
  return `${finished}. ${plural(week.count, 'branch', 'branches')} merged this week${after}`;
}

/**
 * The rows a search keeps: each of its words in a row's title, branch or brief (case ignored),
 * and of `kind` when one is picked — a row without a kind is in none.
 */
export function matching(
  rows: readonly FinishedWorkspace[],
  query: string,
  kind: WorkKind | null,
): FinishedWorkspace[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (kind && row.kind !== kind) return false;
    if (words.length === 0) return true;
    const text = `${row.title ?? ''}\n${row.branch}\n${row.brief}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The kinds the rows have, in the start page's order: the kind filter's choices. */
export function kindsOf(rows: readonly FinishedWorkspace[]): WorkKind[] {
  const had = new Set(rows.map((row) => row.kind));
  return KINDS.filter((kind) => had.has(kind));
}

/**
 * A Hive workspace's cost in words (V113): `total`, the figure its row and its card's facts show,
 * and their tooltip, a head and a line per part.
 */
export interface CostWords {
  total: string;
  tip: string;
}

/** Why a writer's spend is not known, as the tooltip says it. */
const WRITER_UNKNOWN: Record<NonNullable<FinishedHiveCost['writerUnknown']>, string> = {
  codex: 'Codex counts no dollars',
  unread: 'its transcripts could not be read',
};

/**
 * A Hive workspace's cost (V113, decision 1200): the total when every part is known, else `≥` the
 * known parts, else not known; never $0 for a part not known. The tooltip says which part is not
 * known and why. `agent`, the writer's agent by name: the row shows the cost in its place.
 */
export function costWords(cost: FinishedHiveCost, agent?: string): CostWords {
  const { writer, reviews, reviewed, unpriced } = cost;
  const who = agent ? `Writer (${agent})` : 'Writer';
  const writerLine =
    writer !== undefined
      ? `${who} ${dollars(writer)}`
      : `${who} not known: ${WRITER_UNKNOWN[cost.writerUnknown ?? 'unread']}`;
  let reviewsLine: string;
  if (reviewed > 0) {
    reviewsLine = `${plural(reviewed, 'review')} ${dollars(reviews)}`;
    if (unpriced > 0) reviewsLine += `, ${unpriced} more not known`;
  } else {
    reviewsLine = unpriced > 0 ? `${plural(unpriced, 'review')} not known` : 'No review';
  }
  const parts = `${writerLine}\n${reviewsLine}\nAt list prices`;
  if (writer === undefined && reviewed === 0) {
    return { total: 'cost ?', tip: `Cost not known\n${parts}` };
  }
  const known = dollars((writer ?? 0) + reviews);
  if (writer !== undefined && unpriced === 0) {
    return { total: known, tip: `Cost ${known}\n${parts}` };
  }
  return { total: `≥ ${known}`, tip: `Cost ≥ ${known}\n${parts}` };
}

/** A day of History's list: its rows in their order, under its label. */
export interface HistoryDay {
  key: string;
  label: string;
  rows: FinishedWorkspace[];
}

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

/**
 * The rows by the local day they finished, in their order (the newest first): "Today",
 * "Yesterday", then the date, with its year when not `now`'s.
 */
export function byDay(rows: readonly FinishedWorkspace[], now: Date): HistoryDay[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const days: HistoryDay[] = [];
  for (const row of rows) {
    const at = new Date(row.finished);
    const key = dayKey(at);
    const last = days.at(-1);
    if (last?.key === key) {
      last.rows.push(row);
      continue;
    }
    const label =
      key === today
        ? 'Today'
        : key === yesterday
          ? 'Yesterday'
          : at.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}),
            });
    days.push({ key, label, rows: [row] });
  }
  return days;
}

/**
 * The picked workspace's tabs (V77, decision 562), Thread first since V111 (decision 1132): its
 * conversation and the work between, Activity's tab until then.
 */
export type HistoryView = 'thread' | 'brief' | 'changes';
export const HISTORY_VIEWS: readonly HistoryView[] = ['thread', 'brief', 'changes'];

/** The tab an address names (`&brief`, as a workspace's); Thread without one, or `&activity`. */
export function historyView(search: string): HistoryView {
  const params = new URLSearchParams(search);
  return HISTORY_VIEWS.find((view) => params.has(view)) ?? 'thread';
}

/** `href` showing `view`: its name after the rest of the address, none for Thread. */
export function withHistoryView(href: string, view: HistoryView): string {
  const url = new URL(href, 'http://symbiote');
  for (const each of [...HISTORY_VIEWS, 'activity']) url.searchParams.delete(each);
  const search = url.searchParams.toString();
  const tab = view === 'thread' ? '' : view;
  const query = [search, tab].filter(Boolean).join('&');
  return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
}
