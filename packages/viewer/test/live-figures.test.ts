// V112e (decision 1180): Live's head, its line and Hive's figures. Four figures: In flight first
// (Paused with Hive off), Spent today last; between them the first two of Your turn, Stopped,
// Issues waiting and Landed today that are not 0, else Your turn and Landed today; while Hive is
// paused or off, Hive's state first, in place of the second. Each case is a proof's head
// (`spikes/hive-constellation/src/states.js`).
import { describe, expect, it } from 'vitest';
import { liveFigures, liveHeadLine, type LiveFiguresInput } from '../src/live/live-figures.js';

const base: LiveFiguresInput = {
  hive: 'on',
  inFlight: 0,
  yourTurn: 0,
  stopped: 0,
  issuesWaiting: 0,
  landedToday: 0,
  spentToday: 0,
};
const shown = (over: Partial<LiveFiguresInput>) =>
  liveFigures({ ...base, ...over }).map((f) => [f.name, f.value, f.tone ?? '']);

describe('the head’s figures', () => {
  it('nothing in flight (proof 01): In flight, Your turn, Landed today, Spent today, all naught', () => {
    expect(shown({})).toEqual([
      ['In flight', '0', ''],
      ['Your turn', '0', ''],
      ['Landed today', '0', ''],
      ['Spent today', '$0.00', ''],
    ]);
  });

  it('an issue coming in (proof 04): the issues waiting take Landed today’s place', () => {
    expect(shown({ inFlight: 1, issuesWaiting: 1, spentToday: 0.08 })).toEqual([
      ['In flight', '1', ''],
      ['Your turn', '0', ''],
      ['Issues waiting', '1', ''],
      ['Spent today', '$0.08', ''],
    ]);
  });

  it('paused for usage (proof 05): Hive’s state first, cyan; your turn violet', () => {
    expect(shown({ hive: 'paused', inFlight: 3, yourTurn: 2, spentToday: 1.04 })).toEqual([
      ['Hive', 'Paused · usage', 'info'],
      ['In flight', '3', ''],
      ['Your turn', '2', 'you'],
      ['Spent today', '$1.04', ''],
    ]);
  });

  it('stopped (proof 06): Stopped red, then Landed today', () => {
    expect(shown({ stopped: 2, landedToday: 3, spentToday: 162.1 })).toEqual([
      ['In flight', '0', ''],
      ['Stopped', '2', 'error'],
      ['Landed today', '3', ''],
      ['Spent today', '$162.10', ''],
    ]);
  });

  it('your other turns (proof 08): Your turn and Stopped, in that order', () => {
    expect(shown({ yourTurn: 3, stopped: 2, spentToday: 0.39 })).toEqual([
      ['In flight', '0', ''],
      ['Your turn', '3', 'you'],
      ['Stopped', '2', 'error'],
      ['Spent today', '$0.39', ''],
    ]);
  });

  it('a group landing (proof 10): Your turn 0 kept beside Landed today', () => {
    expect(shown({ inFlight: 1, landedToday: 1, spentToday: 0.25 })).toEqual([
      ['In flight', '1', ''],
      ['Your turn', '0', ''],
      ['Landed today', '1', ''],
      ['Spent today', '$0.25', ''],
    ]);
  });

  it('Hive off (proof 12): Hive Off first, the groups it paused, Landed today', () => {
    expect(shown({ hive: 'off', inFlight: 3, landedToday: 3, spentToday: 139.53 })).toEqual([
      ['Hive', 'Off', ''],
      ['Paused', '3', ''],
      ['Landed today', '3', ''],
      ['Spent today', '$139.53', ''],
    ]);
  });
});

describe('the head’s line', () => {
  const since = new Date(2026, 10, 15, 15, 13, 29).toISOString();

  it('Hive on: since when, where it lands and how, the budget, the label watch', () => {
    expect(
      liveHeadLine({
        on: true,
        since,
        into: 'main',
        by: 'queue',
        budget: 10,
        watch: { label: 'symbiote', every: 30 },
      }),
    ).toEqual([
      'Hive on since 15:13',
      'lands in main through the merge queue',
      'budget $10 a workspace',
      'watches the label symbiote every 30 s',
    ]);
  });

  it('by a pull request, no budget, no watch, since not read yet', () => {
    expect(liveHeadLine({ on: true, into: 'main', by: 'request', budget: null })).toEqual([
      'Hive on',
      'lands in main through a pull request',
    ]);
  });

  it('Hive off: what it keeps and what it no longer does', () => {
    expect(liveHeadLine({ on: false, into: 'main', by: 'queue', budget: 25 })).toEqual([
      'Hive off',
      'each workspace keeps its step',
      'nothing is read, classified or started',
    ]);
  });
});
