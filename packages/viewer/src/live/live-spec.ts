// What a mode gives Live's engine (V117a, decision 1226): the participants on the spine and the
// stations of a group's loop, and the shapes of what the engine draws them from. The engine — the
// layout, the nodes and edges, the picks, the keys, the canvas — holds no mode's names: Hive's are
// `hive-live-spec.ts`, and `test/live-modes.test.ts` fails on an engine file that imports a Hive
// module or holds one of Hive's names. Each shape is generic in the mode's participant names `P`
// and station names `S`, so Hive's code keeps Hive's types. Types only.
import type { ReactNode } from 'react';
import type { HiveIcon, LiveWire } from '@symbiote/core';

/** A participant's place on the spine (V119): how far along the map it stands, 0 to 1. */
export interface LivePlace<P extends string = string> {
  name: P;
  at: number;
}

/** A key of the card's jumps: `↵` its terminal, `r`, `o`, `⇧O` the mode's. */
export type LiveJumpKey = 'Enter' | 'r' | 'o' | 'O';

export interface LiveSpec<P extends string = string, S extends string = string, C extends P = P> {
  /** The spine's participants, left to right: the order work flows. */
  spine: readonly LivePlace<P>[];
  /** A group's stations, in its loop's order. */
  stations: readonly S[];
  /**
   * The station drawn only when its group asks for it (`request` on its input) or a wire reaches
   * it, last: Hive's request.
   */
  asked?: S;
  /** The core, one of `P`: the larger disc, and the pick when nothing else is (`CORE_PICK`). */
  core: C;
  /** The core's pick as the tab keeps it (`writeLiveView`): Hive's `hive`, kept since V112d. */
  storedCore: string;
  /**
   * The tab's keys (decision 1239): the pick and the view (`writeLiveView`), and the layout's
   * places (`writeKept`). Each mode its own, so neither reads the other's view.
   */
  stored: { view: string; kept: string };
  /** A quiet group has a faint line to the core (Hive: a group in flight, `tether`). */
  tether: boolean;
  /** Participants drawn only while a wire reaches them; their place is kept (decision 1228). */
  wired: readonly P[];
  /** A station's name, under its sign. */
  stationNames: Readonly<Record<S, string>>;
  /** A participant's icon, in its disc. */
  participantIcons: Readonly<Record<P, () => ReactNode>>;
  /** The jumps each key opens, by kind, the first found. */
  jumpKeys: Readonly<Record<LiveJumpKey, readonly string[]>>;
  /** Every key, behind the toolbar's `?`. */
  everyKey: readonly (readonly [string, string])[];
}

/**
 * A wire as the engine draws it: core's `LiveWire`, its ends the mode's; `short`, what its line says
 * of it, where that is less than its words (V119).
 */
export type LiveWireIn<E extends string = string> = Omit<LiveWire, 'from' | 'to'> & {
  from: E;
  to: E;
  short?: string;
};

/** A group to draw (V112b), in the order a layout with nothing kept gives places. */
export interface LiveGroupIn {
  /** What keeps its place: its branch, or `#<issue>` while it forms. */
  key: string;
  branch?: string;
  /** The issue it came from, or forms from. */
  issue?: number;
  /** Its issue is taken and it waits to start: no branch yet. */
  forming?: true;
  /** It asks for the spec's `asked` station: Hive's group that lands by a pull or merge request. */
  request?: true;
  /** A faint line to the core while no wire of its own reaches it (when the spec tethers). */
  tether?: true;
  /** It landed in the last 30 s (decision 1172): drawn until then, with no tether. */
  landed?: true;
  /** When a landed group leaves: 30 s after its landing ended (V112e, decision 1181). */
  leaves?: string;
  /** It waits for the person (V119): under the spine; all others over it. */
  waits?: true;
}

/** A tone as the sidenav's words give it. */
export type LiveTone = 'run' | 'ok' | 'fail' | 'info' | 'idle' | 'you';

/**
 * A station's sign: to come, done, at work, the person's turn, failed, paused, and a step not taken
 * (no plan first) or left by Hive off (V112e).
 */
export type LiveStationState = 'todo' | 'done' | 'now' | 'you' | 'bad' | 'info' | 'off';

/**
 * What a group is, where its words alone would not say it (V112e, decision 1181): forming, landed
 * for its 30 s, stopped, the person's turn, Hive off; a group in flight has none.
 */
export type LiveLook = 'forming' | 'landed' | 'stopped' | 'you' | 'off';

export interface LiveStationWords {
  state: LiveStationState;
  fact?: string;
  /** While it runs: since when, a clock after its fact the station counts on (`1:15`). */
  since?: string;
}

/** A step a group took: when, and what in a few words. */
export interface LiveStep {
  /** ISO. */
  at: string;
  words: string;
}

export interface LiveGroupWords<S extends string = string> {
  title: string;
  /** Its state in a word or two: the details'. */
  status: { word: string; tone: LiveTone };
  /** At its branch's end: "Round 1 of 3". */
  round?: string;
  stations: Partial<Record<S, LiveStationWords>>;
  /** The station that acts: the agent's turn or the person's. */
  acting?: S;
  /**
   * What goes on now, at the card's foot, or what the person is to do; since when (a clock while it
   * runs, else how long ago); a landed group, when it leaves.
   */
  live?: { words: string; tone: LiveTone; since?: string; leaves?: string };
  /** Its last steps, the oldest first, three at most: on its card where the canvas has the height. */
  last?: readonly LiveStep[];
  look?: LiveLook;
}

/** A participant's words: its name and what it does now; `quiet` when it is off. */
export interface LiveParticipantWords {
  name: string;
  /** What it does now; none where nothing is known of it. */
  line?: string;
  quiet?: true;
  /** The core's disc is filled: you, while something waits for you; Hive, while it is on. */
  lit?: true;
  /** The label watch's next read: its line ends with how long until then, counting down. */
  next?: string;
}

/** What the pointer is over: a group's station, or a route by its key. */
export type LiveHover<S extends string = string> =
  { kind: 'station'; key: string; station: S } | { kind: 'route'; key: string };

/** A line of what was said (`LiveSaid.tsx`): the details' and the hover card's. */
export interface LiveSaid {
  /** ISO: when. */
  at?: string;
  words: string;
  /** A second line, muted: the hand-off's ends and its group ("Plan to You"), a call's result. */
  about?: string;
  /** Its own words, quoted: the reviewer's. */
  quote?: true;
  /** A check's command, and how it ran; else a wire's icon. */
  mark?: 'passed' | 'failed' | 'running' | 'waiting';
  icon?: HiveIcon;
  /** At its line's end: how it ended or how long it took. */
  end?: { words: string; tone: LiveTone };
}

/** The hover card's words (V112d, decision 1176): the mode's, drawn by `LiveHover.tsx`. */
export interface LiveHoverCard {
  head: string;
  /** A station's: its sign. */
  state?: LiveStationState;
  /** What runs counts its clock from here. */
  since?: string;
  sub?: string;
  lines: LiveSaid[];
}

/** A jump of the details, as the keys open it (`jumpOfKey`). */
export interface LiveJumpIn {
  kind: string;
  href: string;
  external?: true;
  /** A page outside the shell, loaded anew: a review's. */
  anew?: true;
}
/** A jump as the details draw it: a button. */
export interface LiveJumpWords extends LiveJumpIn {
  label: string;
  /** The key that opens it from the canvas, in its tooltip: `↵`, `r`, `⇧O`. */
  keys?: string;
  /** What the person is to do next: the filled button. */
  next?: true;
}

/** A section of the details: a name, what stands at its line's end, and what it holds. */
export type LiveSection<K = unknown> = {
  label: string;
  end?: string;
  /** What runs counts its clock from here, at its line's end. */
  since?: string;
} & (
  | {
      /** A group's steps; a click on one picks its station. */
      kind: 'steps';
      steps: {
        name: string;
        state: LiveStationState;
        end?: string;
        /** Its lines are the ones shown. */
        shown: boolean;
        pick: K;
      }[];
    }
  /** What was said: a text's first words, then its lines. */
  | { kind: 'said'; lead?: string; more?: string; lines: readonly LiveSaid[]; none?: string }
  | { kind: 'rows'; rows: LiveRow<K>[] }
  | { kind: 'facts'; facts: { name: string; value: string }[]; words?: string }
  /** A text as it is written: a brief. */
  | { kind: 'text'; text: string }
  | { kind: 'meters'; meters: LiveMeter[] }
);
/** A row that says one thing, and may pick what it names. */
export interface LiveRow<K = unknown> {
  tone: LiveTone;
  words: string;
  end?: string;
  /** Since when, at its end: a clock while it runs, else how long ago. */
  since?: string;
  pick?: K;
}
export interface LiveMeter {
  name: string;
  percent: number;
  value: string;
  /** Over its limit. */
  high?: true;
  /** Where the limit is, in percent. */
  mark?: number;
}

/** What the details say of what is picked (V112d, decision 1174), as `LivePicked.tsx` draws it. */
export interface LivePickedWords<K = unknown, J extends LiveJumpWords = LiveJumpWords> {
  title: string;
  branch?: string;
  /** Its state: a sign and its word, and since when; none where a section under it says it (V119). */
  state?: { word: string; tone: LiveTone; stopped?: true; since?: string };
  /** What it does here, in a sentence: a participant's. */
  about?: string;
  jumps: J[];
  sections: LiveSection<K>[];
}
