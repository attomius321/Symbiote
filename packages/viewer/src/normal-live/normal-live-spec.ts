// Normal mode's Live (V117c, decisions 1218–1225, 1238–1246): what it gives Live's engine
// (`live/live-spec.ts`), as `hive-live-spec.tsx` gives Hive's. The spine is Start (Nucleus) · You
// (the core, the larger disc) · Landing (the merger's agent while it acts, the merge queue, `main`);
// a workspace's loop is Plan · Work · Review · Merge. No tether, no round's arc. The tab keeps this
// page's view under keys of its own, so neither mode reads the other's (1239).
import type { NormalShared, NormalStation } from '@symbiote/core';
import {
  BranchIcon,
  ListOrderedIcon,
  MergeIcon,
  NucleusIcon,
  PencilIcon,
  PersonIcon,
  ReviewIcon,
  SparklesIcon,
} from '../ui/icons.js';
import type { LivePick } from '../live/live-pick.js';
import type { LiveHint, LiveSpec } from '../live/live-spec.js';

/** What a click picks on normal mode's Live: You's pick is the core's, never a participant's. */
export type NormalPick = LivePick<Exclude<NormalShared, 'you'>, NormalStation>;

/** The keys the canvas's foot names (decision 1179's rule), the narrowest canvas first to lose them. */
const HINTS: LiveHint[] = [
  { keys: ['j', 'k'], words: 'a workspace', shown: 'some' },
  { keys: ['←', '→'], words: 'its stations', shown: 'all' },
  { keys: ['↵'], words: 'its terminal', shown: 'some' },
  { keys: ['r'], words: 'its review', shown: 'all' },
  { keys: ['o'], words: 'its thread', shown: 'all' },
  { keys: ['y'], words: 'what waits for you', shown: 'some' },
];

/** Every key, behind the foot's "?" (and `?`). */
const EVERY_KEY: [string, string][] = [
  ['j k', 'the next or previous workspace'],
  ['← →', "the picked workspace's stations, then the spine"],
  ['↵', "the picked workspace's terminal"],
  ['r', 'its review'],
  ['o', 'its thread: its plan or report'],
  ['y', 'the next thing that waits for you'],
  ['f', 'both rows and the spine in view'],
  ['+ −', 'zoom'],
  ['Esc', 'You picked again'],
  ['l', 'Live, from any page'],
  ['?', 'this list'],
];

const PARTICIPANT_ICONS = {
  nucleus: NucleusIcon,
  you: PersonIcon,
  merger: SparklesIcon,
  'merge-queue': MergeIcon,
  main: BranchIcon,
} satisfies Record<NormalShared, () => unknown>;

/** Normal mode's Live: what `NormalLivePage` gives the engine. */
export const NORMAL_LIVE: LiveSpec<NormalShared, NormalStation, 'you'> = {
  regions: [
    { name: 'Start', participants: ['nucleus'] },
    { name: 'You', participants: ['you'] },
    // The merger's agent first: it acts on the queue, between you and it (decision 1244).
    { name: 'Landing', participants: ['merger', 'merge-queue', 'main'] },
  ],
  stations: ['plan', 'work', 'review', 'merge'],
  core: 'you',
  storedCore: 'you',
  stored: { view: 'symbiote-normal-live-view', kept: 'symbiote-normal-live-kept' },
  tether: false,
  wired: ['merger'],
  stationNames: { plan: 'Plan', work: 'Work', review: 'Review', merge: 'Merge' },
  stationIcons: {
    plan: ListOrderedIcon,
    work: PencilIcon,
    review: ReviewIcon,
    merge: MergeIcon,
  },
  participantIcon: (name) => PARTICIPANT_ICONS[name],
  // `r`, its review, is the page's own key: a review's page loads anew, outside the shell.
  jumpKeys: { Enter: ['terminal'], r: [], o: ['thread'], O: [] },
  hints: HINTS,
  everyKey: EVERY_KEY,
};

/** You: picked when nothing else is. */
export const YOU_PICK: NormalPick = { kind: 'core' };
