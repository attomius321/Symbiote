// Live (V112): who talks to whom in Hive now, as `/api/events` sends it in its `hive` part
// (V112a, decisions 1145–1151). Each message of the last minute and each relation that holds is a
// wire between a working group's station and a participant on the spine, or two participants; the
// page draws them (V112b–c), and ages them by its own clock: the part is read on a trigger, so a
// message may stay in it past its minute until the next read.
import type { HivePacingSetting } from './hive.js';
import type { HiveIcon, HiveTone } from './hive-words.js';
import type { IssueQueueAnswer } from './issues.js';
import type { UsageSubscription } from './usage.js';

/** The participants on the spine, in its order: Issues, Hive, Landing (the design's take B). */
export const LIVE_SHARED = [
  'watch',
  'issues',
  'classifier',
  'alpha',
  'hive',
  'limits',
  'merge-queue',
  'main',
  'forge',
] as const;
export type LiveShared = (typeof LIVE_SHARED)[number];

/** A group's stations: its loop, and its request when it lands by one. */
export const LIVE_STATIONS = ['write', 'check', 'review', 'land', 'request'] as const;
export type LiveStation = (typeof LIVE_STATIONS)[number];

/** An end of a wire: a station of the wire's group, or a participant on the spine. */
export type LiveEnd = LiveStation | LiveShared;

/**
 * A working group: a Hive workspace by its branch, and its issue when it came from one; before its
 * branch is made, an issue let in (a forming group).
 */
export interface LiveGroup {
  branch?: string;
  issue?: number;
}

/** A message, or a relation that holds (decision 1146). */
export interface LiveWire {
  /** Stable across reads: the page pulses a message once. */
  id: string;
  /** What it came from: Hive's event kind, an issue's event, or the relation (`queued`, `paused`…). */
  kind: string;
  /**
   * Whose station `from` or `to` is; on a wire between two participants, the group it concerns,
   * when one.
   */
  group?: LiveGroup;
  from: LiveEnd;
  to: LiveEnd;
  tone: HiveTone;
  icon: HiveIcon;
  /** In Hive's words (decision 1147). */
  words: string;
  /** When it was said; for a relation, since when it holds (ISO). */
  at: string;
  /** A relation that holds now (queued, merging, held, waiting for your merge, a check running). */
  holds?: true;
}

/** `hive` on `/api/events` (V112a, decision 1145). */
export interface LiveHive {
  /** Hive mode is on. With it off the part still says what holds; the page draws Hive off. */
  on: boolean;
  /** The last minute's messages and the relations that hold, oldest first. */
  wires: LiveWire[];
  /** The label watch (HV13a): on, how often it reads, its last read. */
  watch: { on: boolean; every: number; at?: string };
  /** The issue queue as `GET /api/issues/queue` answers it; null with the label watch off. */
  queue: IssueQueueAnswer | null;
  /**
   * Hive's limits as `GET /api/hive/pacing` answers them, with Claude's usage as last read: the
   * copy the status bar's reads keep, never read for this part (decision 1151).
   */
  limits: HivePacingSetting & { usage?: UsageSubscription };
}
