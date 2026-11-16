// The Overview's events of today (V91): normal mode's from the threads, the queue and git's merges;
// Hive's from its own log (`hive/<branch>.jsonl`, decision 695's kinds). In words, the newest
// first; an event Hive writes for itself (a turn's end, a message sent) is left out. Pure.
import type { DayEvent, MergeEntry, WorkspaceDay, WorkspaceSummary } from '@symbiote/core';
import { hiveWords, type HiveIcon, type HiveTone } from '@symbiote/core/hive-words';
import { workspaceName } from '../workspaces/workspaces.js';
import { modelName } from '../workspaces/run-choices.js';
import { isToday } from './day.js';
import type { MergedRow } from './normal-overview.js';

/** The feed's icons and tones are Hive's words' (decision 1147). */
export type FeedIcon = HiveIcon;
export type FeedTone = HiveTone;

export interface FeedItem {
  key: string;
  at: string;
  icon: FeedIcon;
  tone: FeedTone;
  what: string;
  /** Its workspace, and what else the record says. */
  about: string;
  branch?: string;
}

const short = (sha: unknown) => (typeof sha === 'string' ? sha.slice(0, 7) : undefined);
const joined = (...parts: (string | undefined | false)[]) =>
  parts.filter((part): part is string => !!part).join(' · ');
const newestFirst = (items: FeedItem[]) =>
  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.key.localeCompare(b.key));

/** A branch as the page names it: its workspace's name, its Hive record's title, else itself. */
function namer(list: readonly WorkspaceSummary[], day: WorkspaceDay | null) {
  return (branch: string) => {
    const listed = list.find((w) => w.branch === branch);
    if (listed) return workspaceName(listed);
    return day?.hive.find((r) => r.branch === branch)?.title ?? branch;
  };
}

/** Normal mode's events of today. */
export function normalFeed(
  day: WorkspaceDay | null,
  merges: readonly MergeEntry[],
  merged: readonly MergedRow[],
  list: readonly WorkspaceSummary[],
  now: number,
): FeedItem[] {
  const name = namer(list, day);
  const items: FeedItem[] = [];
  for (const [i, event] of (day?.events ?? []).entries()) {
    if (event.source !== 'thread' || !isToday(event.at, now)) continue;
    const base = { key: `e${i}`, at: event.at, branch: event.branch, about: name(event.branch) };
    if (event.kind === 'asks') {
      const question = event.data?.tool === 'AskUserQuestion';
      items.push({
        ...base,
        icon: question ? 'question' : 'permission',
        tone: 'you',
        what: question ? 'Asked you a question' : 'Asked for a permission',
      });
    } else if (event.kind === 'report') {
      const workspace = list.find((w) => w.branch === event.branch);
      // Plan first and nothing answered yet (V89's `planAnswered`): its report is the plan.
      const plan = workspace?.planFirst === true && event.data?.answered === false;
      items.push({
        ...base,
        tone: 'you',
        ...(plan
          ? { icon: 'plan' as const, what: 'Plan ready' }
          : (workspace?.ahead ?? 0) > 0
            ? { icon: 'review' as const, what: 'Ready for review' }
            : { icon: 'answered' as const, what: 'Answered with a report' }),
      });
    }
  }
  for (const [branch, at] of Object.entries(day?.started ?? {})) {
    if (!isToday(at, now)) continue;
    items.push({
      key: `s:${branch}`,
      at,
      branch,
      icon: 'start',
      tone: 'idle',
      what: 'Started',
      about: name(branch),
    });
  }
  for (const entry of merges) {
    if (!isToday(entry.queued, now)) continue;
    const listed = list.some((w) => w.branch === entry.branch);
    items.push({
      key: `q:${entry.id}`,
      at: entry.queued,
      branch: entry.branch,
      icon: 'merge',
      tone: 'run',
      what: `Queued to merge into ${entry.into}`,
      about: joined(
        listed ? name(entry.branch) : entry.title.replace(/^Merge [^:]+: /, ''),
        entry.by === 'hive' ? 'Hive approved' : 'you approved',
      ),
    });
  }
  for (const row of merged) {
    if (!isToday(row.at, now)) continue;
    items.push({
      key: `m:${row.sha}`,
      at: row.at,
      ...(row.branch ? { branch: row.branch } : {}),
      icon: 'merge',
      tone: 'ok',
      what: `Merged into ${row.into}${row.pushed ? ', pushed' : ''}`,
      about: joined(
        row.title,
        short(row.sha),
        row.by === 'you' ? 'you approved' : row.by === 'hive' && 'Hive approved',
      ),
    });
  }
  return newestFirst(items);
}

/**
 * Hive's events the feed shows, in Hive's words (decision 1147); the others (a turn's end, a
 * message sent, a push, a check's start) Hive writes for itself, and Live draws them.
 */
const FEED_KINDS: ReadonlySet<string> = new Set([
  'started',
  'check',
  'review-started',
  'review',
  'land-queued',
  'landed',
  'land-failed',
  'stuck',
  'answered',
  'paused',
  'goes-on',
  'restarted',
  'request-opened',
  'request-merged',
  'request-closed',
]);

/** What the feed says under an event's words: its workspace, and what else the record says. */
function aboutOf(event: DayEvent, name: string): string {
  const data = event.data ?? {};
  const round = typeof data.round === 'number' ? `round ${data.round}` : undefined;
  const text = (key: string) => (typeof data[key] === 'string' ? data[key] : undefined);
  switch (event.kind) {
    case 'check':
    case 'review':
      return joined(name, round);
    case 'review-started': {
      const model = text('model');
      return joined(name, model && modelName(model));
    }
    case 'land-queued':
      return joined(name, short(data.commit));
    case 'landed':
      return joined(name, short(data.merge));
    case 'stuck':
      return joined(name, text('note'));
    default:
      return name;
  }
}

/** One of Hive's events in words; null for those Hive writes for itself. */
function feedWords(
  event: DayEvent,
  name: string,
): Pick<FeedItem, 'icon' | 'tone' | 'what' | 'about'> | null {
  if (!FEED_KINDS.has(event.kind)) return null;
  const words = hiveWords(event.kind, event.data);
  if (!words) return null;
  return { icon: words.icon, tone: words.tone, what: words.what, about: aboutOf(event, name) };
}

/** Hive's events of today. */
export function hiveFeed(
  day: WorkspaceDay | null,
  list: readonly WorkspaceSummary[],
  now: number,
): FeedItem[] {
  const name = namer(list, day);
  const items: FeedItem[] = [];
  for (const [i, event] of (day?.events ?? []).entries()) {
    if (event.source !== 'hive' || !isToday(event.at, now)) continue;
    const words = feedWords(event, name(event.branch));
    if (words) items.push({ key: `e${i}`, at: event.at, branch: event.branch, ...words });
  }
  return newestFirst(items);
}
