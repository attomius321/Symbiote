// V112e (decision 1180), V119: Hive's figures as the toolbar's line — what is in flight, what waits
// for the person, what stopped, the issues waiting, the day's spend, each only when it says
// something — and what Hive's own details say of how it is set. The moments are the proofs'
// (`spikes/hive-constellation/src/states.js`).
import { describe, expect, it } from 'vitest';
import { hiveLine, hiveSetFacts, type HiveLineInput } from '../src/live/live-figures.js';

const base: HiveLineInput = {
  hive: 'on',
  inFlight: 0,
  yourTurn: 0,
  stopped: 0,
  issuesWaiting: 0,
  spentToday: 0,
};
const line = (over: Partial<HiveLineInput>) => hiveLine({ ...base, ...over });

describe('the toolbar’s line', () => {
  it('nothing in flight, nothing spent (proof 01)', () => {
    expect(line({})).toBe('Nothing in flight');
  });

  it('an issue coming in (proof 04)', () => {
    expect(line({ inFlight: 1, issuesWaiting: 1, spentToday: 0.08 })).toBe(
      '1 in flight, 1 issue waiting, $0.08 spent today',
    );
  });

  it('paused for usage (proof 05): said first', () => {
    expect(line({ hive: 'paused', inFlight: 3, yourTurn: 2, spentToday: 1.04 })).toBe(
      'Paused for usage, 3 in flight, 2 wait for you, $1.04 spent today',
    );
  });

  it('stopped, and your other turns (proofs 06, 08)', () => {
    expect(line({ stopped: 2, spentToday: 162.1 })).toBe(
      'Nothing in flight, 2 stopped, $162.10 spent today',
    );
    expect(line({ yourTurn: 1, stopped: 2, spentToday: 0.39 })).toBe(
      'Nothing in flight, 1 waits for you, 2 stopped, $0.39 spent today',
    );
  });

  it('Hive off (proof 12): what it left at its step', () => {
    expect(line({ hive: 'off', inFlight: 3, spentToday: 139.53 })).toBe(
      'Hive is off, 3 workspaces keep their step, $139.53 spent today',
    );
    expect(line({ hive: 'off', inFlight: 1 })).toBe('Hive is off, 1 workspace keeps its step');
    expect(line({ hive: 'off' })).toBe('Hive is off');
  });
});

describe('how Hive is set', () => {
  const since = new Date(2026, 10, 15, 15, 13, 29).toISOString();

  it('since when, where it lands and how, the budget, the label watch', () => {
    expect(
      hiveSetFacts({
        on: true,
        since,
        into: 'main',
        by: 'queue',
        budget: 10,
        watch: { label: 'symbiote', every: 30 },
      }),
    ).toEqual([
      { name: 'On since', value: '15:13' },
      { name: 'Lands in', value: 'main, by the merge queue' },
      { name: 'Budget', value: '$10 a workspace' },
      { name: 'Watches', value: 'symbiote, every 30 s' },
    ]);
  });

  it('by a pull request, no budget, no watch, since not read yet', () => {
    expect(hiveSetFacts({ on: true, into: 'main', by: 'request', budget: null })).toEqual([
      { name: 'Lands in', value: 'main, by a pull request' },
      { name: 'Budget', value: 'None' },
    ]);
  });

  it('Hive off: it lands, watches and holds nothing', () => {
    expect(hiveSetFacts({ on: false, into: 'main', by: 'queue', budget: 25 })).toEqual([]);
  });
});
