// The queue on the Issues page (HV13b, decisions 1106–1115), pure: each issue's state and why it
// waits, when it was labelled and by whom, what the classifier spent, the tab's note and the
// card's line, from `/api/issues/queue`.
import type { IssueQueueAnswer, IssueQueueEntry, IssueRecord } from '@symbiote/core';
import { relativeDate } from '../history/commits.js';
import { plural } from '../ui/plural.js';
import type { StatusTone } from '../ui/StatusLabel.js';
import { pauseWords } from '../workspaces/hive-rounds.js';
import { costWords } from './classification.js';

/** `GET /api/issues/queue`: the queue in order, its settings, the classifier's spend. */
export const QUEUE_ADDRESS = '/api/issues/queue';

/** The queue with today's spend counted from `since`, the browser's local midnight. */
export function queueAddress(since: string): string {
  return `${QUEUE_ADDRESS}?${new URLSearchParams({ since }).toString()}`;
}

/** `POST /api/issues/<n>/mark` (decision 1113): `{ right }`, true, false or null. */
export function markAddress(number: number): string {
  return `/api/issues/${number}/mark`;
}

const STATE_CHIPS: Record<IssueQueueEntry['state'], { word: string; tone: StatusTone }> = {
  classify: { word: 'Waits', tone: 'idle' },
  classifying: { word: 'Classifying', tone: 'run' },
  take: { word: 'Taken', tone: 'ok' },
  starting: { word: 'Starting', tone: 'run' },
  held: { word: 'Held', tone: 'you' },
  ask: { word: 'Asked', tone: 'idle' },
  failed: { word: 'Failed', tone: 'error' },
  spent: { word: 'Your turn', tone: 'you' },
};

/** A queued issue's chip: its state, or Paused while HV5's gate holds it. */
export function queueChip(entry: IssueQueueEntry): { word: string; tone: StatusTone } {
  if (entry.wait?.kind === 'pause') return { word: 'Paused', tone: 'info' };
  return STATE_CHIPS[entry.state];
}

const STATE_WORDS: Record<IssueQueueEntry['state'], string> = {
  classify: 'Waits to be classified.',
  classifying: 'Being classified: 10 to 20 seconds.',
  take: 'Starts next.',
  starting: 'Its workspace is being started.',
  held: 'Held for your click: Start in Hive, on the issue.',
  ask: 'Waits for its author’s answer: an answer by them or a member classifies it again.',
  failed: 'The classifier failed: Classify Again, on the issue.',
  spent: 'Classified 5 times since it was labelled: Classify Again, on the issue, to go on.',
};

/** "#4’s", "#4’s and #5’s", "#4’s, #5’s and #6’s". */
function owners(numbers: number[]): string {
  const each = numbers.map((n) => `#${n}’s`);
  return each.length <= 1
    ? (each[0] ?? '')
    : `${each.slice(0, -1).join(', ')} and ${each[each.length - 1] ?? ''}`;
}

/** Why a queued issue waits, or what it waits for (decision 1115). */
export function waitWords(entry: IssueQueueEntry, now: number): string {
  const wait = entry.wait;
  if (!wait) return STATE_WORDS[entry.state];
  switch (wait.kind) {
    case 'at-once': {
      const many = `${plural(wait.atOnce, 'workspace')} from ${wait.atOnce === 1 ? 'an issue' : 'issues'} at once`;
      const open = wait.open.length === 1 ? 'is' : 'are';
      const which = wait.open.length === 1 ? ` (${wait.open[0]?.branch ?? ''})` : '';
      return `Waits for a place: ${many}, and ${owners(wait.open.map((w) => w.number))} ${open} open${which}.`;
    }
    case 'bar':
      return `Waits for your Start in Hive: the precision bar is not met (${wait.judged} of 20 takes judged, ${wait.needed} more right needed).`;
    case 'pause':
      return pauseWords(wait.pause, now);
    case 'turn':
      return `Waits for #${wait.number} first: one at a time.`;
    case 'hive-off':
      return 'Waits for Hive mode: it is off.';
    case 'cannot':
      return `Waits: ${wait.why.replace(/\.$/, '')}.`;
  }
}

/** "labelled 2 hours ago by ada", after its number. */
export function labelledWords(entry: IssueQueueEntry, now: number): string {
  return `labelled ${relativeDate(entry.labelledAt, now)} by ${entry.by}`;
}

/** What the classifier spent on the issue; null before its first classification. */
export function spentWords(entry: IssueQueueEntry): string | null {
  if (entry.classifications === 0) return null;
  const cost = costWords(entry.cost);
  return entry.classifications === 1
    ? cost
    : `${cost} over ${plural(entry.classifications, 'classification')}`;
}

/** Today's classifications and their cost (decision 1030): "Classified today: 3, $0.12". */
export function todayWords(today: IssueQueueAnswer['today']): string {
  if (today.classifications === 0) return 'Nothing classified today';
  return `Classified today: ${today.classifications}, ${costWords(today.cost)}`;
}

/** The Queue tab's note: what holds the whole queue, or how work starts from it. */
export function queueNote(answer: IssueQueueAnswer): string {
  if (!answer.watch) {
    return 'The label watch is off: turn it on in Settings, Hive Mode, for labelled issues to come in.';
  }
  if (!answer.hive)
    return 'Hive mode is off: nothing is classified or started until it is on again.';
  const many = `${plural(answer.atOnce, 'workspace')} from ${answer.atOnce === 1 ? 'an issue' : 'issues'} at once`;
  if (answer.meets) return `Hive starts a take with no click: ${many}.`;
  if (answer.startBelowBar) {
    return `Hive starts a take with no click, below the precision bar (Settings, Start below the bar): ${many}.`;
  }
  return 'Below the precision bar, Hive classifies each issue and you start the work: Start in Hive, on the issue.';
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${end}`;
}

/** The card's line for issue `number`: its place and why it waits; null out of the queue. */
export function queueLine(answer: IssueQueueAnswer, number: number, now: number): string | null {
  const entry = answer.entries.find((e) => e.number === number);
  if (!entry) return null;
  return `${ordinal(entry.place)} in the queue. ${waitWords(entry, now)}`;
}

/** What an empty queue says: what comes into it. */
export function emptyQueueWords(answer: IssueQueueAnswer): string {
  return `No issue waits. An open issue that someone with write access labels ${answer.label} comes in here.`;
}

/** What the person's mark of a decision counts toward (decision 1113). */
export function markHelp(decision: IssueRecord['decision']): string {
  return decision === 'take'
    ? 'Your marks of takes count toward the precision bar.'
    : 'Shown in Settings; only takes count toward the bar.';
}
