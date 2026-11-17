// Live's head (V112e, decision 1180): the line under its title and Hive's figures. Four figures:
// In flight first (Paused, with Hive off), Spent today last; between them the first two of Your
// turn, Stopped, Issues waiting and Landed today that are not 0, else Your turn and Landed today;
// while Hive is paused or off, Hive's state first, in place of the second. Every proof's head
// follows (`spikes/hive-constellation/src/states.js`). Pure.
import { clockOf } from '../overview/day.js';

/** A figure in the head: its name, its value, its tone when it says a state. */
export interface LiveFigure {
  name: string;
  value: string;
  tone?: 'you' | 'error' | 'info';
}

export interface LiveFiguresInput {
  /** Hive on, paused for usage, or off. */
  hive: 'on' | 'paused' | 'off';
  /** The groups in flight; with Hive off, those it paused. */
  inFlight: number;
  yourTurn: number;
  stopped: number;
  issuesWaiting: number;
  landedToday: number;
  /** US dollars since midnight. */
  spentToday: number;
}

type Between = 'yourTurn' | 'stopped' | 'issuesWaiting' | 'landedToday';
const BETWEEN: readonly Between[] = ['yourTurn', 'stopped', 'issuesWaiting', 'landedToday'];
const NAMES: Record<Between, string> = {
  yourTurn: 'Your turn',
  stopped: 'Stopped',
  issuesWaiting: 'Issues waiting',
  landedToday: 'Landed today',
};
const TONES: Partial<Record<Between, LiveFigure['tone']>> = { yourTurn: 'you', stopped: 'error' };
/** What the head says when nothing between has happened. */
const QUIET: readonly Between[] = ['yourTurn', 'landedToday'];

/** The head's figures: see the file's head. */
export function liveFigures(input: LiveFiguresInput): LiveFigure[] {
  const room = input.hive === 'on' ? 2 : 1;
  const said = BETWEEN.filter((name) => input[name] > 0).slice(0, room);
  for (const name of QUIET) if (said.length < room && !said.includes(name)) said.push(name);
  const between = BETWEEN.filter((name) => said.includes(name)).map((name): LiveFigure => {
    const tone = input[name] > 0 ? TONES[name] : undefined;
    return { name: NAMES[name], value: String(input[name]), ...(tone ? { tone } : {}) };
  });
  return [
    ...(input.hive === 'paused'
      ? [{ name: 'Hive', value: 'Paused · usage', tone: 'info' as const }]
      : input.hive === 'off'
        ? [{ name: 'Hive', value: 'Off' }]
        : []),
    { name: input.hive === 'off' ? 'Paused' : 'In flight', value: String(input.inFlight) },
    ...between,
    { name: 'Spent today', value: `$${input.spentToday.toFixed(2)}` },
  ];
}

export interface LiveHeadLineInput {
  on: boolean;
  /** When Hive was turned on, while it is on. */
  since?: string;
  /** The branch Hive lands in, and how. */
  into?: string;
  by?: 'queue' | 'request';
  /** A workspace's budget, in US dollars. */
  budget?: number | null;
  /** The label watch, while it is on. */
  watch?: { label: string; every: number };
}

/** A budget in dollars: whole ones as they are set, else with cents. */
const money = (dollars: number) =>
  Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;

/** The line under Live's title: what Hive does here, or what it no longer does. */
export function liveHeadLine(input: LiveHeadLineInput): string[] {
  if (!input.on)
    return ['Hive off', 'each workspace keeps its step', 'nothing is read, classified or started'];
  const into = input.into ?? 'its start branch';
  return [
    input.since ? `Hive on since ${clockOf(input.since)}` : 'Hive on',
    input.by === 'request'
      ? `lands in ${into} through a pull request`
      : `lands in ${into} through the merge queue`,
    ...(typeof input.budget === 'number' ? [`budget ${money(input.budget)} a workspace`] : []),
    ...(input.watch ? [`watches the label ${input.watch.label} every ${input.watch.every} s`] : []),
  ];
}
