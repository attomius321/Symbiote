// Hive's Live (V112; its own file since V117a, decision 1226): the spine's participants, a working
// group's stations, Hive the core, and Hive's icons, as Live's engine takes them (`live-spec.ts`).
//
// The engine's functions take the spec first; Hive's modules and tests call them without it, so
// they are here bound to `HIVE_LIVE` under the names they had, with Hive's types: `LivePick`, whose
// participant is never Hive (Hive's pick is the core's), `LiveLayout` and `LiveRoute` at Hive's
// names.
import type { LiveEnd, LiveShared, LiveStation, LiveWire } from '@symbiote/core';
import {
  BranchIcon,
  GaugeIcon,
  HexagonIcon,
  ListOrderedIcon,
  MergeIcon,
  NucleusIcon,
  PullRequestIcon,
  ScaleIcon,
  TagIcon,
} from '../ui/icons.js';
import * as flow from './live-flow.js';
import * as keys from './live-keys.js';
import * as layout from './live-layout.js';
import * as picks from './live-pick.js';
import type { LiveJumpIn, LiveSpec } from './live-spec.js';
import * as views from './live-view.js';

/** The spine, in the order work flows (core's order): the issues, Hive, the landing. */
const SPINE = [
  'watch',
  'issues',
  'classifier',
  'alpha',
  'hive',
  'limits',
  'merge-queue',
  'main',
  'forge',
] as const satisfies readonly LiveShared[];

/** A group's stations in its loop's order, the request last (core's `LIVE_STATIONS`). */
export const LIVE_STATION_ORDER = [
  'write',
  'check',
  'review',
  'land',
  'request',
] as const satisfies readonly LiveStation[];

/** Every key, behind the toolbar's "?" (and `?`). */
const EVERY_KEY: [string, string][] = [
  ['j k', 'the next or previous workspace'],
  ['← →', "the picked workspace's steps, then the line across"],
  ['↵', "the picked workspace's terminal"],
  ['r', 'its Run tab'],
  ['o', 'its issue on the Issues page'],
  ['⇧O', 'its request, or its issue, on the forge'],
  ['y', 'the next thing that waits for you'],
  ['f', 'everything in view'],
  ['+ −', 'zoom'],
  [']', 'the details beside the map, or away'],
  ['Esc', 'Hive picked again'],
  ['l', 'Live, from any page'],
  ['?', 'this list'],
];

/** Hive's Live: what `LivePage` gives the engine. */
export const HIVE_LIVE: LiveSpec<LiveShared, LiveStation, 'hive'> = {
  // Side by side, each in a ninth of the map: Hive, the core, in its middle.
  spine: SPINE.map((name, i) => ({ name, at: (2 * i + 1) / (2 * SPINE.length) })),
  stations: LIVE_STATION_ORDER,
  asked: 'request',
  core: 'hive',
  // Kept in the tab as V112d kept it: a view kept before V117a reads back (decision 1227).
  storedCore: 'hive',
  // The tab's keys as V112d named them: a view kept before V117c reads back (decision 1239).
  stored: { view: 'symbiote-live-view', kept: 'symbiote-live-kept' },
  tether: true,
  wired: [],
  stationNames: {
    write: 'Write',
    check: 'Check',
    review: 'Review',
    land: 'Land',
    request: 'Request',
  },
  participantIcons: {
    watch: TagIcon,
    issues: ListOrderedIcon,
    classifier: ScaleIcon,
    // Nucleus and Alpha Ceph have one mark (decision 1266).
    alpha: NucleusIcon,
    hive: HexagonIcon,
    limits: GaugeIcon,
    'merge-queue': MergeIcon,
    main: BranchIcon,
    forge: PullRequestIcon,
  },
  jumpKeys: { Enter: ['terminal'], r: ['run'], o: ['issue'], O: ['request', 'forge'] },
  everyKey: EVERY_KEY,
};

/** What a click picks on Hive's Live: Hive's pick is the core's, never a participant's. */
export type LivePick = picks.LivePick<Exclude<LiveShared, 'hive'>, LiveStation>;
export type LiveKeptView = picks.LiveKeptView<Exclude<LiveShared, 'hive'>, LiveStation>;
export type LiveLayout = layout.LiveLayout<LiveShared, LiveStation>;
export type LiveRoute = layout.LiveRoute<LiveShared, LiveStation>;

/** Hive: picked when nothing else is. */
export const HIVE_PICK: LivePick = picks.CORE_PICK;

export const liveLayout = (
  input: layout.LiveLayoutInput<LiveEnd>,
  kept?: layout.LiveKept,
): LiveLayout => layout.liveLayout(HIVE_LIVE, input, kept);

export const readKept = () => views.readKept(HIVE_LIVE);

export const writeKept = (kept: layout.LiveKept) => views.writeKept(HIVE_LIVE, kept);

export const participantTones = (wires: readonly LiveWire[], now: number) =>
  flow.participantTones(HIVE_LIVE, wires, now);

export const participantPick = (name: LiveShared): LivePick =>
  picks.participantPick(HIVE_LIVE, name);

export const pickOfNode = (id: string): LivePick => picks.pickOfNode(HIVE_LIVE, id);

export const pickOfRoute = (
  route: Pick<LiveRoute, 'kind' | 'group' | 'station' | 'ends'>,
): LivePick => picks.pickOfRoute(HIVE_LIVE, route);

export const decorateLive = <
  N extends { id: string; className?: string },
  E extends { id: string; className?: string; data?: object },
>(
  nodes: readonly N[],
  edges: readonly E[],
  picked: LivePick | null,
  lit: string | null,
) => picks.decorateLive(HIVE_LIVE, nodes, edges, picked, lit);

export const readLiveView = (): LiveKeptView | null =>
  picks.readLiveView<Exclude<LiveShared, 'hive'>, LiveStation>(HIVE_LIVE);

export const writeLiveView = (kept: LiveKeptView) => picks.writeLiveView(HIVE_LIVE, kept);

export const stepAlong = (
  pick: LivePick,
  stations: readonly LiveStation[],
  spine: readonly LiveShared[],
  step: 1 | -1,
  from?: LivePick,
): LivePick | null => keys.stepAlong(HIVE_LIVE, pick, stations, spine, step, from);

export const jumpOfKey = <J extends LiveJumpIn>(key: string, jumps: readonly J[]) =>
  keys.jumpOfKey(HIVE_LIVE, key, jumps);

export const keyOfJump = <J extends LiveJumpIn>(jump: J, jumps: readonly J[]) =>
  keys.keyOfJump(HIVE_LIVE, jump, jumps);
