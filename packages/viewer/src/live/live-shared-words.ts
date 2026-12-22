// What Live says in both modes of what both have (V119): the merge queue — which merges are not
// over, a merge's place among them, what goes on with it, the queue's details — and Nucleus. Pure.
import type { MergeEntry, PageAgentState } from '@symbiote/core';
import { plural } from '../ui/plural.js';
import type {
  LiveJumpWords,
  LiveParticipantWords,
  LivePickedWords,
  LiveSection,
  LiveTone,
} from './live-spec.js';

/** "1st", "2nd", "11th". */
export const ordinal = (n: number) =>
  n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** The merges not over yet: the one merging first, then by when they were queued. */
export const activeMerges = (merges: readonly MergeEntry[]): MergeEntry[] =>
  merges
    .filter((m) => m.state !== 'landed' && m.state !== 'failed')
    .sort(
      (a, b) =>
        Number(a.state === 'queued') - Number(b.state === 'queued') ||
        a.queued.localeCompare(b.queued),
    );

/** The merges that wait for the person: a conflict no agent settled, one ready to land. */
const YOURS = new Set<MergeEntry['state']>(['needs-you', 'ready']);

export interface MergeWords {
  /** In its step's hover and in the details: "2nd in the queue". */
  fact: string;
  /** At its card's foot: "Waiting in the queue, 2nd". */
  foot: string;
  since: string;
  /** It waits for the person. */
  yours?: true;
}

/** What goes on with a merge of `active`: see the file's head. */
export function mergeWords(merge: MergeEntry, active: readonly MergeEntry[]): MergeWords {
  const said = (fact: string, foot: string, since = merge.updated): MergeWords => ({
    fact,
    foot,
    since,
    ...(YOURS.has(merge.state) ? { yours: true as const } : {}),
  });
  switch (merge.state) {
    case 'queued': {
      const place = active.findIndex((m) => m.id === merge.id) + 1;
      return place > 1
        ? said(
            `${ordinal(place)} in the queue`,
            `Waiting in the queue, ${ordinal(place)}`,
            merge.queued,
          )
        : said('Next to merge', 'Next to merge', merge.queued);
    }
    case 'checking':
      return said('Checking', 'Checking the merge', merge.check?.started);
    case 'resolving':
      return said('Resolving', `Resolving ${plural(merge.conflicts?.length ?? 1, 'conflict')}`);
    case 'needs-you':
      return said('Needs you', 'Settle its conflict');
    case 'ready':
      return said('Ready to land', 'Land its merge');
    default:
      return said('Merging', `Merging into ${merge.into}`);
  }
}

/** A merge's state as the queue's row says it. */
const MERGE_STATES: Record<MergeEntry['state'], { word: string; tone: LiveTone }> = {
  queued: { word: 'Queued', tone: 'idle' },
  merging: { word: 'Merging', tone: 'run' },
  resolving: { word: 'Resolving', tone: 'run' },
  'needs-you': { word: 'Needs you', tone: 'you' },
  checking: { word: 'Checking', tone: 'run' },
  ready: { word: 'Ready to land', tone: 'you' },
  landed: { word: 'Landed', tone: 'ok' },
  failed: { word: 'Failed', tone: 'fail' },
};

/** The merge queue's details: what is in it, each picking its group where it is drawn. */
export function queueCard<K>({
  merges,
  empty = 'Empty',
  pick,
  said,
}: {
  merges: readonly MergeEntry[];
  /** Its state with nothing in it. */
  empty?: string;
  /** What a branch's row picks; undefined for one not drawn. */
  pick: (branch: string) => K | undefined;
  said: LiveSection<K>;
}): LivePickedWords<K, LiveJumpWords & { kind: 'page' }> {
  const active = activeMerges(merges);
  const merging = active.find((m) => m.state !== 'queued');
  return {
    title: 'Merge queue',
    ...(active.length ? {} : { state: { word: empty, tone: 'idle' as const } }),
    jumps: merging
      ? [
          {
            kind: 'page',
            label: 'Open the Merge',
            href: `/?merge=${encodeURIComponent(merging.branch)}`,
          },
        ]
      : [],
    sections: [
      ...(active.length
        ? [
            {
              kind: 'rows' as const,
              label: 'In the queue',
              rows: active.map((m) => {
                const { word, tone } = MERGE_STATES[m.state];
                const picks = pick(m.branch);
                return {
                  tone,
                  words: m.branch,
                  end: word,
                  ...(picks !== undefined ? { pick: picks } : {}),
                };
              }),
            },
          ]
        : []),
      said,
    ],
  };
}

const NUCLEUS: Partial<Record<string, string>> = {
  working: 'Working',
  'needs-you': 'Waits for you',
  answered: 'Answered',
  ready: 'Ready',
  interrupted: 'Interrupted',
};
/** Nucleus's line: its conversation's state; quiet with none. */
export function nucleusLine(
  nucleus: PageAgentState | null,
): Pick<LiveParticipantWords, 'line' | 'quiet'> {
  const state = nucleus?.conversation?.state;
  if (state === undefined) return { line: 'Not started', quiet: true };
  const line = NUCLEUS[state];
  return line ? { line } : { line: 'Not running', quiet: true };
}
