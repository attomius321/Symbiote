// Hive's Live (V112; its own file since V117a, decision 1226): the spine's regions and
// participants, a working group's stations, Hive the core, and Hive's icons, as Live's engine
// takes them (`live-spec.ts`). Moved as they were out of `live-layout.ts`, `live-flow.ts`,
// `LiveNodes.tsx`, `live-pick.ts`, `live-keys.ts` and `LiveCanvas.tsx`.
//
// The engine's functions take the spec first; Hive's modules and tests call them without it, so
// they are here bound to `HIVE_LIVE` under the names they had, with Hive's types: `LivePick`, whose
// participant is never Hive (Hive's pick is the core's), `LiveLayout` and `LiveRoute` at Hive's
// names.
import type { ReactNode } from 'react';
import type { LiveEnd, LiveShared, LiveStation, LiveWire } from '@symbiote/core';
import {
  BranchIcon,
  GaugeIcon,
  HiveMindIcon,
  ListChecksIcon,
  ListOrderedIcon,
  MergeIcon,
  NucleusIcon,
  PencilIcon,
  PullRequestIcon,
  ReviewIcon,
  ScaleIcon,
  TagIcon,
} from '../ui/icons.js';
import * as flow from './live-flow.js';
import * as keys from './live-keys.js';
import * as layout from './live-layout.js';
import * as picks from './live-pick.js';
import type { LiveHint, LiveJumpIn, LiveSpec } from './live-spec.js';
import * as views from './live-view.js';

/** The spine's three regions under the three columns, in the order work flows (core's order). */
export const LIVE_REGIONS = [
  { name: 'Issues', participants: ['watch', 'issues', 'classifier'] },
  { name: 'Hive', participants: ['alpha', 'hive', 'limits'] },
  { name: 'Landing', participants: ['merge-queue', 'main', 'forge'] },
] as const satisfies readonly { name: string; participants: readonly LiveShared[] }[];

/** A group's stations in its loop's order, the request last (core's `LIVE_STATIONS`). */
export const LIVE_STATION_ORDER = [
  'write',
  'check',
  'review',
  'land',
  'request',
] as const satisfies readonly LiveStation[];

/** Hive's mark on the spine: its crimson hexagon, the identity (never a state). */
const HiveMark = () => (
  <svg className="live-hive-mark" viewBox="0 0 52 52" aria-hidden="true">
    <polygon className="outer" points="26,2 47,14 47,38 26,50 5,38 5,14" />
    <polygon className="core" points="26,17 33.8,21.5 33.8,30.5 26,35 18.2,30.5 18.2,21.5" />
  </svg>
);

const PARTICIPANT_ICONS = {
  watch: TagIcon,
  issues: ListOrderedIcon,
  classifier: ScaleIcon,
  alpha: () => <HiveMindIcon />,
  hive: HiveMark,
  limits: GaugeIcon,
  'merge-queue': MergeIcon,
  main: BranchIcon,
  forge: PullRequestIcon,
} satisfies Record<LiveShared, () => ReactNode>;

/**
 * The keys the canvas's foot names (decision 1179), each with how narrow a canvas still shows it:
 * `all` from 1,300 px, `some` from 900 (proof 16b's three), `?` always.
 */
const HINTS: LiveHint[] = [
  { keys: ['j', 'k'], words: 'a group', shown: 'some' },
  { keys: ['←', '→'], words: 'its stations', shown: 'all' },
  { keys: ['↵'], words: 'its terminal', shown: 'some' },
  { keys: ['r'], words: 'Run tab', shown: 'all' },
  { keys: ['o'], words: 'issue', shown: 'all' },
  { keys: ['y'], words: 'your turn', shown: 'all' },
];

/** Every key, behind the foot's "?" (and `?`). */
const EVERY_KEY: [string, string][] = [
  ['j k', 'the next or previous group'],
  ['← →', "the picked group's stations, then the spine"],
  ['↵', "the picked group's terminal"],
  ['r', 'its Run tab'],
  ['o', 'its issue on the Issues page'],
  ['⇧O', 'its request, or its issue, on the forge'],
  ['y', 'the next thing that waits for you'],
  ['f', 'both rows and the spine in view'],
  ['+ −', 'zoom'],
  ['Esc', 'Hive picked again'],
  ['l', 'Live, from any page'],
  ['?', 'this list'],
];

/** Hive's Live: what `LivePage` gives the engine. */
export const HIVE_LIVE: LiveSpec<LiveShared, LiveStation, 'hive'> = {
  regions: LIVE_REGIONS,
  stations: LIVE_STATION_ORDER,
  asked: 'request',
  core: 'hive',
  // Kept in the tab as V112d kept it: a view kept before V117a reads back (decision 1227).
  storedCore: 'hive',
  // The tab's keys as V112d named them: a view kept before V117c reads back (decision 1239).
  stored: { view: 'symbiote-live-view', kept: 'symbiote-live-kept' },
  tether: true,
  arc: { from: 'review', to: 'write' },
  wired: [],
  stationNames: {
    write: 'Write',
    check: 'Check',
    review: 'Review',
    land: 'Land',
    request: 'Request',
  },
  stationIcons: {
    write: PencilIcon,
    check: ListChecksIcon,
    review: ReviewIcon,
    land: MergeIcon,
    request: PullRequestIcon,
  },
  // Hive off: Alpha Ceph is Nucleus again, by its own mark (V112e, decision 1182).
  participantIcon: (name, words) =>
    name === 'alpha' && words.name === 'Nucleus' ? NucleusIcon : PARTICIPANT_ICONS[name],
  jumpKeys: { Enter: ['terminal'], r: ['run'], o: ['issue'], O: ['request', 'forge'] },
  hints: HINTS,
  everyKey: EVERY_KEY,
};

/** What a click picks on Hive's Live: Hive's pick is the core's, never a participant's. */
export type LivePick = picks.LivePick<Exclude<LiveShared, 'hive'>, LiveStation>;
export type LiveKeptView = picks.LiveKeptView<Exclude<LiveShared, 'hive'>, LiveStation>;
/** Hive's layout: each group has its round's arc, as `HIVE_LIVE` draws one. */
export type LiveLayout = Omit<layout.LiveLayout<LiveShared, LiveStation>, 'groups'> & {
  groups: (layout.LiveGroupBox<LiveStation> &
    Required<Pick<layout.LiveGroupBox<LiveStation>, 'arc'>>)[];
};
export type LiveRoute = layout.LiveRoute<LiveShared, LiveStation>;

/** Hive: picked when nothing else is. */
export const HIVE_PICK: LivePick = picks.CORE_PICK;

export const liveLayout = (
  input: layout.LiveLayoutInput<LiveEnd>,
  kept?: layout.LiveKept,
): LiveLayout => layout.liveLayout(HIVE_LIVE, input, kept) as LiveLayout;

export const liveFrame = (width: number) => views.liveFrame(HIVE_LIVE, width);

export const readKept = (scale: layout.LiveLayout['scale']) => views.readKept(HIVE_LIVE, scale);

export const writeKept = (scale: layout.LiveLayout['scale'], kept: layout.LiveKept) =>
  views.writeKept(HIVE_LIVE, scale, kept);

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
