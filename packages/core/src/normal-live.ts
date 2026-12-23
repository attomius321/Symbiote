// Live in normal mode (V117b, decisions 1230–1237): who talks to whom in normal mode now, as
// `/api/events` sends it in its `normal` part — take A's wires (decisions 1218–1225) between a
// workspace's station and a participant on the spine, or two participants. Types only, and no
// words: the viewer writes them (V117c), so `hive-words.ts` stays the viewer's one runtime import
// from core (decision 1147). Apart from Hive's `live.ts`: neither imports the other
// (`packages/cli/test/live-modes.test.ts`).
import type { PromptFrom } from './workspace-activity.js';

/** A workspace's stations, in its loop's order (decision 1221). */
export type NormalStation = 'plan' | 'work' | 'review' | 'merge';

/**
 * The participants on the spine (decision 1220): Start (Nucleus), You (the core), Landing (the
 * merge queue, `main`, and the merger's agent while it acts, decision 1224).
 */
export type NormalShared = 'nucleus' | 'you' | 'merge-queue' | 'merger' | 'main';

/** An end of a wire: a station of the wire's group, or a participant on the spine. */
export type NormalEnd = NormalStation | NormalShared;

/** A message: in the part for two minutes after it was said (decision 1236). */
export type NormalMessageKind =
  /** Nucleus started the workspace (`start_workspace`). */
  | 'started'
  /** Your message to a workspace's agent, or to Nucleus (decision 1222: typed by you). */
  | 'said'
  /** Your first message to a plan-first workspace after its plan: the OK. */
  | 'ok'
  /** A review's verdict (`approve`, `request-changes`, `comment`). */
  | 'approve'
  | 'request-changes'
  | 'comment'
  /** The merger's agent resolved a merge's conflicts. */
  | 'resolved'
  /** A merge landed in its target. */
  | 'landed';

/** A relation: in the part while it holds (decision 1236). */
export type NormalRelationKind =
  /** Nucleus waits for your Confirm. */
  | 'confirm'
  /** A workspace waits for you: its plan, a question, a permission, its report to review. */
  | 'plan'
  | 'question'
  | 'permission'
  | 'report'
  /** An approved commit waits in the merge queue for its turn (`place`). */
  | 'queued'
  /** The merge under way, by its step: the merge, the merger's agent, the check. */
  | 'merging'
  | 'resolving'
  | 'checking'
  /** The merge queue merges into `main` (the target). */
  | 'landing'
  /** The merge queue gave the merger's agent a conflict. */
  | 'conflict'
  /** A merge waits for you: a resolution to review, a conflict, Land. */
  | 'needs-you'
  | 'ready';

export type NormalWireKind = NormalMessageKind | NormalRelationKind;

/** A message, or a relation that holds. */
export interface NormalWire {
  /** Stable across reads: the page pulses a message once. */
  id: string;
  kind: NormalWireKind;
  /** The workspace (its branch) whose station one end is; on a wire between participants, the one it concerns. */
  group?: string;
  from: NormalEnd;
  to: NormalEnd;
  /** When it was said; for a relation, since when it holds (ISO). */
  at: string;
  holds?: true;
  /** `queued`: its place in the queue, the merge under way first (2: next after it). */
  place?: number;
  /** `confirm`: the Symbiote tool Nucleus called (`start_workspace`…). */
  tool?: string;
}

/**
 * Who started a turn (decision 1222): you, the brief, one of Symbiote's senders, a background
 * task's notification, or a subagent's hand-back (AR2's labels, decision 741).
 */
export type NormalTurnBy = 'you' | Exclude<PromptFrom, 'person'>;

/**
 * An open workspace's agent in a turn (decision 1233): since its prompt, and who sent it. A turn
 * with no prompt or tool call for 20 minutes is quiet, and left out: its session ended unrecorded.
 */
export interface NormalTurn {
  branch: string;
  since: string;
  by: NormalTurnBy;
}

/** `normal` on `/api/events` (V117b, decision 1230). */
export interface NormalLive {
  /** The last two minutes' messages and the relations that hold, oldest first. */
  wires: NormalWire[];
  /** The open workspaces' live turns, by branch. */
  turns: NormalTurn[];
  /**
   * The merge queue's file keeps its last merges only (decision 1225): `keptFrom`, its oldest
   * kept merge's queueing; before it, or with none kept, merges are not known.
   */
  merges: { keptFrom?: string };
}
