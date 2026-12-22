// Normal mode's Live (V117c, decisions 1218–1225, 1238–1246): what it gives Live's engine
// (`live/live-spec.ts`), as `hive-live-spec.ts` gives Hive's. The spine is Nucleus · You (the core,
// the larger disc) · the merger's agent while it acts, the merge queue, `main`; a workspace's loop is
// Plan · Work · Review · Merge. No tether. The tab keeps this page's view under keys of its own, so
// neither mode reads the other's (1239).
import type { NormalShared, NormalStation } from '@symbiote/core';
import { BranchIcon, MergeIcon, NucleusIcon, PersonIcon, SparklesIcon } from '../ui/icons.js';
import type { LivePick } from '../live/live-pick.js';
import type { LiveSpec } from '../live/live-spec.js';

/** What a click picks on normal mode's Live: You's pick is the core's, never a participant's. */
export type NormalPick = LivePick<Exclude<NormalShared, 'you'>, NormalStation>;

/** Every key, behind the toolbar's "?" (and `?`). */
const EVERY_KEY: [string, string][] = [
  ['j k', 'the next or previous workspace'],
  ['← →', "the picked workspace's steps, then the line across"],
  ['↵', "the picked workspace's terminal"],
  ['r', 'its review'],
  ['o', 'its thread: its plan or report'],
  ['y', 'the next thing that waits for you'],
  ['f', 'everything in view'],
  ['+ −', 'zoom'],
  [']', 'the details beside the map, or away'],
  ['Esc', 'You picked again'],
  ['l', 'Live, from any page'],
  ['?', 'this list'],
];

/** Normal mode's Live: what `NormalLivePage` gives the engine. */
export const NORMAL_LIVE: LiveSpec<NormalShared, NormalStation, 'you'> = {
  // As drawn, the queue and `main` a little further right: the merger's agent, which the drawing
  // has not, stands between you and them (decision 1244), and your words have their room at 1,440 px.
  spine: [
    { name: 'nucleus', at: 0.161 },
    { name: 'you', at: 0.5 },
    { name: 'merger', at: 0.685 },
    { name: 'merge-queue', at: 0.79 },
    { name: 'main', at: 0.915 },
  ],
  stations: ['plan', 'work', 'review', 'merge'],
  core: 'you',
  storedCore: 'you',
  stored: { view: 'symbiote-normal-live-view', kept: 'symbiote-normal-live-kept' },
  tether: false,
  wired: ['merger'],
  stationNames: { plan: 'Plan', work: 'Work', review: 'Review', merge: 'Merge' },
  participantIcons: {
    nucleus: NucleusIcon,
    you: PersonIcon,
    merger: SparklesIcon,
    'merge-queue': MergeIcon,
    main: BranchIcon,
  },
  jumpKeys: { Enter: ['terminal'], r: ['review'], o: ['thread'], O: [] },
  everyKey: EVERY_KEY,
};

/** You: picked when nothing else is. */
export const YOU_PICK: NormalPick = { kind: 'core' };
