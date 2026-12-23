// Normal mode's Live (V117c): each wire's words, tone and icon — the part carries none (decision
// 1230), what each end is called, and the hover card's words over a step (Hive's 1176 for this
// mode). The accent is the person's turn, grey the agent's or the queue's, green done. Pure.
import type { MergeEntry, NormalEnd, NormalStation, NormalWire } from '@symbiote/core';
import { ordinal } from '../live/live-shared-words.js';
import type { LiveGroupWords, LiveHoverCard, LiveTone, LiveWireIn } from '../live/live-spec.js';

/** A wire as the engine draws it. */
export type NormalWireIn = LiveWireIn<NormalEnd>;

type Icon = LiveWireIn['icon'];

/**
 * Each kind's tone, icon and words; a kind whose words depend on the merge takes it; `short`, what
 * its line says at its participant, where that is less.
 */
const KINDS: Record<
  NormalWire['kind'],
  {
    tone: LiveTone;
    icon: Icon;
    words: (wire: NormalWire, merge?: MergeEntry) => string;
    short?: string;
  }
> = {
  started: { tone: 'run', icon: 'start', words: () => 'Started it' },
  said: { tone: 'you', icon: 'send', words: () => 'You wrote' },
  ok: { tone: 'you', icon: 'answered', words: () => 'Your OK' },
  approve: { tone: 'ok', icon: 'review', words: () => 'Approved' },
  'request-changes': { tone: 'you', icon: 'review', words: () => 'Changes asked for' },
  comment: { tone: 'you', icon: 'review', words: () => 'Your comment' },
  resolved: { tone: 'ok', icon: 'merge', words: () => 'Conflict resolved' },
  landed: {
    tone: 'ok',
    icon: 'merge',
    words: (_, m) => `Merged into ${m?.into ?? 'main'}`,
    short: 'Merged',
  },
  confirm: { tone: 'you', icon: 'question', words: () => 'Asks you to confirm a start' },
  plan: { tone: 'you', icon: 'plan', words: () => 'Its plan is ready' },
  question: { tone: 'you', icon: 'question', words: () => 'Asks a question' },
  permission: { tone: 'you', icon: 'permission', words: () => 'Asks permission' },
  report: { tone: 'you', icon: 'review', words: () => 'Ready for your review' },
  queued: {
    tone: 'run',
    icon: 'queued',
    words: (w) => (w.place ? `${ordinal(w.place)} in the queue` : 'Queued'),
  },
  merging: { tone: 'run', icon: 'merge', words: () => 'Merging' },
  resolving: { tone: 'run', icon: 'merge', words: () => 'Resolving its conflict' },
  checking: {
    tone: 'run',
    icon: 'check',
    words: (_, m) => {
      const command = m?.check?.commands[m.check.steps?.length ?? 0];
      return command ? `Runs ${command}` : 'Checking the merge';
    },
  },
  landing: { tone: 'run', icon: 'merge', words: (_, m) => `Merging into ${m?.into ?? 'main'}` },
  conflict: { tone: 'info', icon: 'held', words: () => 'A conflict' },
  'needs-you': { tone: 'you', icon: 'held', words: () => 'A conflict needs you' },
  ready: { tone: 'you', icon: 'merge', words: () => 'Ready to land' },
};

/** A wire with its words, as the engine draws it. */
export function wireIn(wire: NormalWire, merges: readonly MergeEntry[]): NormalWireIn {
  const kind = KINDS[wire.kind];
  const merge = wire.group ? merges.findLast((m) => m.branch === wire.group) : undefined;
  return {
    id: wire.id,
    kind: wire.kind,
    ...(wire.group ? { group: { branch: wire.group } } : {}),
    from: wire.from,
    to: wire.to,
    tone: kind.tone,
    icon: kind.icon,
    words: kind.words(wire, merge),
    ...(kind.short ? { short: kind.short } : {}),
    at: wire.at,
    ...(wire.holds ? { holds: true as const } : {}),
  };
}

export const STATION_NAMES: Record<NormalStation, string> = {
  plan: 'Plan',
  work: 'Work',
  review: 'Review',
  merge: 'Merge',
};
/** What each end of a wire is called, in a sentence. */
export const END_NAMES: Record<NormalEnd, string> = {
  ...STATION_NAMES,
  nucleus: 'Nucleus',
  you: 'You',
  'merge-queue': 'the merge queue',
  merger: 'the merger',
  main: 'main',
};
/** The same, with the branch it lands in by its own name. */
export const endNames = (spine: { main: { name: string } }): Record<NormalEnd, string> => ({
  ...END_NAMES,
  main: spine.main.name,
});

/** A step's hover card: its sign, what it says, and its clock while it runs. */
export function stationHover(
  words: LiveGroupWords<NormalStation> | undefined,
  station: NormalStation,
): LiveHoverCard {
  const said = words?.stations[station];
  const state = said?.state ?? 'todo';
  const live = words?.acting === station ? words.live : undefined;
  // At work it says what it does and how much it did; another acting step its card's foot.
  const now =
    live &&
    (station === 'work' && state === 'now' && said?.fact
      ? `${live.words}, ${said.fact} this turn`
      : live.words);
  return {
    head: STATION_NAMES[station],
    state,
    ...(live?.since && state === 'now' ? { since: live.since } : {}),
    sub: now ?? said?.fact ?? (state === 'done' ? 'Done' : 'To come'),
    lines: [],
  };
}
