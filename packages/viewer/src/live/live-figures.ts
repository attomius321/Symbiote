// Hive's figures in Live (V112e, decision 1180; words since V119): the toolbar's line — what is in
// flight, what waits for the person, what stopped, the issues waiting and the day's spend, each only
// when it says something — and how Hive is set, for its own details. Pure.
import { timeOfDay } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import { costWords } from '../workspaces/hive-rounds.js';

export interface HiveLineInput {
  /** Hive on, paused for usage, or off. */
  hive: 'on' | 'paused' | 'off';
  /** The groups in flight; with Hive off, those it left at their step. */
  inFlight: number;
  yourTurn: number;
  stopped: number;
  issuesWaiting: number;
  /** US dollars since midnight. */
  spentToday: number;
}

/** The toolbar's line: see the file's head. */
export function hiveLine(input: HiveLineInput): string {
  const { hive, inFlight, yourTurn, stopped, issuesWaiting, spentToday } = input;
  const flight =
    hive === 'off'
      ? inFlight > 0 &&
        `${plural(inFlight, 'workspace')} ${inFlight === 1 ? 'keeps its' : 'keep their'} step`
      : inFlight > 0
        ? `${inFlight} in flight`
        : 'nothing in flight';
  const line = [
    hive === 'off' && 'Hive is off',
    hive === 'paused' && 'paused for usage',
    flight,
    yourTurn > 0 && `${yourTurn} ${yourTurn === 1 ? 'waits' : 'wait'} for you`,
    stopped > 0 && `${stopped} stopped`,
    issuesWaiting > 0 && `${plural(issuesWaiting, 'issue')} waiting`,
    spentToday > 0 && `${costWords(spentToday)} spent today`,
  ]
    .filter((part) => part !== false)
    .join(', ');
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}`;
}

export interface HiveSet {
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
export const moneyWords = (dollars: number) =>
  Number.isInteger(dollars) ? `$${dollars}` : costWords(dollars);

/** How Hive is set, while it is on: since when, where it lands, its budget, what it watches. */
export function hiveSetFacts(set: HiveSet): { name: string; value: string }[] {
  if (!set.on) return [];
  const { since, into = 'its start branch', by, budget, watch } = set;
  return [
    ...(since ? [{ name: 'On since', value: timeOfDay(since) }] : []),
    {
      name: 'Lands in',
      value: `${into}, by ${by === 'request' ? 'a pull request' : 'the merge queue'}`,
    },
    {
      name: 'Budget',
      value: typeof budget === 'number' ? `${moneyWords(budget)} a workspace` : 'None',
    },
    ...(watch ? [{ name: 'Watches', value: `${watch.label}, every ${watch.every} s` }] : []),
  ];
}
