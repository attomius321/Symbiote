// What a mode gives Live's engine (V117a, decision 1226): the participants on the spine and the
// stations of a group's loop, and the shapes of what the engine draws them from. The engine — the
// layout, the nodes and edges, the picks, the keys, the canvas — holds no mode's names: Hive's are
// `hive-live-spec.tsx`, and `test/live-modes.test.ts` fails on an engine file that imports a Hive
// module or holds one of Hive's names. Each shape is generic in the mode's participant names `P`
// and station names `S`, so Hive's code keeps Hive's types. Types only.
import type { ReactNode } from 'react';
import type { HiveIcon, LiveWire } from '@symbiote/core';

/** A region of the spine, under one of the three columns: its label and its participants. */
export interface LiveRegion<P extends string = string> {
  name: string;
  /** One to three, in order, spread evenly under the column (decision 1229). */
  participants: readonly P[];
}

/** A key of the card's jumps: `↵` its terminal, `r`, `o`, `⇧O` the mode's. */
export type LiveJumpKey = 'Enter' | 'r' | 'o' | 'O';

/** A key the canvas's foot names, and how narrow a canvas still shows it (decision 1183). */
export interface LiveHint {
  keys: readonly string[];
  words: string;
  shown: 'all' | 'some' | 'always';
}

export interface LiveSpec<P extends string = string, S extends string = string, C extends P = P> {
  /** The spine's three regions, left to right: the order work flows. */
  regions: readonly [LiveRegion<P>, LiveRegion<P>, LiveRegion<P>];
  /** A group's stations, in its loop's order. */
  stations: readonly S[];
  /**
   * The station drawn only when its group asks for it (`request` on its input) or a wire reaches
   * it, last, a round star rather than a hexagon: Hive's request.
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
  /** A group no wire reaches is tethered to the core (Hive: a group in flight, `tether`). */
  tether: boolean;
  /** The round's arc, from a station back to an earlier one; none drawn without it. */
  arc?: { from: S; to: S };
  /** Participants drawn only while a wire reaches them; their place is kept (decision 1228). */
  wired: readonly P[];
  /** A station's name under its hexagon, and its icon. */
  stationNames: Readonly<Record<S, string>>;
  stationIcons: Readonly<Record<S, () => ReactNode>>;
  /** A participant's icon: its words may change it (Hive off's Nucleus). */
  participantIcon(name: P, words: LiveParticipantWords): () => ReactNode;
  /** The jumps each key opens, by kind, the first found. */
  jumpKeys: Readonly<Record<LiveJumpKey, readonly string[]>>;
  /** The keys the canvas's foot names, and every key behind its `?`. */
  hints: readonly LiveHint[];
  everyKey: readonly (readonly [string, string])[];
}

/** A wire as the engine draws it: core's `LiveWire`, its ends the mode's. */
export type LiveWireIn<E extends string = string> = Omit<LiveWire, 'from' | 'to'> & {
  from: E;
  to: E;
};

/** A group to draw (V112b), in the order a layout with nothing kept gives slots. */
export interface LiveGroupIn {
  /** What keeps its slot: its branch, or `#<issue>` while it forms. */
  key: string;
  branch?: string;
  /** The issue it came from, or forms from. */
  issue?: number;
  /** Its issue is taken and it waits to start: no branch yet (a dashed outline). */
  forming?: true;
  /** It asks for the spec's `asked` station: Hive's group that lands by a pull or merge request. */
  request?: true;
  /** A dotted tether to the core while it has no wire (when the spec tethers). */
  tether?: true;
  /** It landed in the last 30 s (decision 1172): drawn until then, with no tether. */
  landed?: true;
  /** When a landed group leaves: 30 s after its landing ended (V112e, decision 1181). */
  leaves?: string;
}

/** A tone as the sidenav's words give it. */
export type LiveTone = 'run' | 'ok' | 'fail' | 'info' | 'idle' | 'you';

/**
 * A station's hexagon: to come, done, acting (amber), the person's (violet), failed, paused, and
 * the step Hive off left (grey, V112e).
 */
export type LiveStationState = 'todo' | 'done' | 'now' | 'you' | 'bad' | 'info' | 'off';

/** A round's pip. */
export type LivePip = 'todo' | 'bad' | 'now' | 'ok' | 'you' | 'info' | 'off';

/**
 * How a group looks (V112e, decision 1181): forming dashed, landed green for its 30 s, stopped
 * red, the person's turn violet, Hive off translucent; a group in flight has none.
 */
export type LiveLook = 'forming' | 'landed' | 'stopped' | 'you' | 'off';

export interface LiveStationWords {
  state: LiveStationState;
  fact?: string;
  /** While it runs: since when, a clock after its fact the station counts on (`1:15`). */
  since?: string;
}

export interface LiveGroupWords<S extends string = string> {
  title: string;
  status: { word: string; tone: LiveTone };
  /** Under the title: when it started, or its issue's label. */
  sub: string;
  round?: { words: string; pips: LivePip[] };
  stations: Partial<Record<S, LiveStationWords>>;
  /** The station whose ring breathes: the agent's turn or the person's. */
  acting?: S;
  /** Who acts now and what it does, since when; a landed group, when it leaves. */
  live?: { who: string; words: string; tone: LiveTone; since?: string; leaves?: string };
  look?: LiveLook;
}

/** A participant's words: its name, a line or two; `quiet` when it is off. */
export interface LiveParticipantWords {
  name: string;
  lines: string[];
  quiet?: true;
  /** `main`'s landings today, a star each (V112e, decision 1181). */
  stars?: number;
  /** The label watch's next read: its first line says in how long, counting down. */
  next?: string;
}

/** A line of what was said (`LiveSaid.tsx`): the details card's and the hover card's. */
export interface LiveSaid {
  /** A time of day with its seconds, local: "15:17:16". */
  at?: string;
  /** The tool, or the step of a review's log: "Bash", "Install", "Rerun". */
  tool?: string;
  words: string;
  /** Its own words, quoted: the reviewer's. */
  quote?: true;
  /** A check's command: how it ran. */
  mark?: 'passed' | 'failed' | 'running' | 'waiting';
  /** How it ended, at the line's end. */
  end?: { words: string; tone: LiveTone };
  /** A wire's: its icon, its tone, its ends ("Hive → Write") and the group it concerns. */
  icon?: HiveIcon;
  tone?: LiveTone;
  ends?: string;
  group?: string;
}

/** What the pointer is over: a group's station, or a route by its key. */
export type LiveHover<S extends string = string> =
  { kind: 'station'; key: string; station: S } | { kind: 'route'; key: string };

/** The hover card's words (V112d, decision 1176): the mode's, drawn by `LiveHover.tsx`. */
export interface LiveHoverCard<S extends string = string> {
  head: string;
  /** A station's icon; a route's newest wire's. */
  station?: S;
  icon?: HiveIcon;
  tone: LiveTone;
  /** What runs counts its clock from here. */
  since?: string;
  sub?: string;
  lines: LiveSaid[];
}

/** A jump of the details card, as the keys open it (`jumpOfKey`). */
export interface LiveJumpIn {
  kind: string;
  href: string;
  external?: true;
}
