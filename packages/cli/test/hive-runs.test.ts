// Decision 1141: a Hive record's runs — the rounds started again by the person's message or a
// landing sent back — and a record written before it, split by its events.
import { describe, expect, it } from 'vitest';
import type { HiveCheck, HiveReview } from '@symbiote/core';
import { firstRecord, type HiveFile } from '../src/hive-record.js';
import { splitRuns } from '../src/hive-runs.js';

const check = (round: number, at: string, over: Partial<HiveCheck> = {}): HiveCheck => ({
  round,
  at: at.repeat(40),
  ok: true,
  ms: 1000,
  ...over,
});
const review = (round: number, at: string, verdict: HiveReview['verdict']): HiveReview => ({
  round,
  at: at.repeat(40),
  verdict,
  ms: 1000,
  findings: [],
});
/** A record before 1141: no run anywhere. */
const old = (over: Partial<HiveFile>): HiveFile => {
  const record: HiveFile = { ...firstRecord('feature/x', '2026-11-02T08:00:00.000Z'), ...over };
  delete record.run;
  return record;
};
const lines = (...events: object[]) => events.map((e) => JSON.stringify(e)).join('\n') + '\n';

describe('a record before decision 1141, split by its events', () => {
  // As feature/hive-pull-requests' events (with a message before any check, as
  // feature/hv3-running-reviewer's): it stays in run 1; three rounds and a stop; the person's
  // message; two rounds and a stop (events without `after`, before 1084); the person's message,
  // and the run it started.
  const events = lines(
    { at: '2026-11-02T08:05:00.000Z', kind: 'rounds-again', prompt: '2026-11-02T08:04:59.000Z' },
    { at: '2026-11-02T08:14:24.000Z', kind: 'check', round: 1, ok: true },
    { at: '2026-11-02T08:22:50.000Z', kind: 'review', round: 1, verdict: 'changes' },
    { at: '2026-11-02T08:31:58.000Z', kind: 'check', round: 2, ok: true },
    { at: '2026-11-02T08:35:37.000Z', kind: 'review', round: 2, verdict: 'changes' },
    { at: '2026-11-02T08:44:32.000Z', kind: 'check', round: 3, ok: true },
    { at: '2026-11-02T08:48:19.000Z', kind: 'review', round: 3, verdict: 'changes' },
    {
      at: '2026-11-02T08:48:19.100Z',
      kind: 'stuck',
      note: 'the reviewer proved defects in 3 rounds',
    },
    { at: '2026-11-02T09:04:49.000Z', kind: 'rounds-again', prompt: '2026-11-02T09:04:48.000Z' },
    { at: '2026-11-02T09:16:18.000Z', kind: 'check', round: 1, ok: true },
    { at: '2026-11-02T09:24:10.000Z', kind: 'review', round: 1, verdict: 'changes' },
    { at: '2026-11-02T09:32:15.000Z', kind: 'check', round: 2, ok: false },
    { at: '2026-11-02T09:32:15.100Z', kind: 'stuck', note: 'the check failed' },
    { at: '2026-11-02T09:57:19.000Z', kind: 'rounds-again', prompt: '2026-11-02T09:57:18.000Z' },
    { at: '2026-11-02T10:08:11.000Z', kind: 'check', round: 1, ok: true },
  );
  const record = old({
    round: 1,
    step: 'reviewing',
    checks: [
      check(1, 'a'),
      check(2, 'b'),
      // Since 693 a check has its start: placed by it.
      check(3, 'c', { started: '2026-11-02T08:37:00.000Z' }),
      check(1, 'd'),
      check(2, 'e', { ok: false }),
      check(1, 'f', { started: '2026-11-02T10:00:00.000Z' }),
    ],
    reviews: [
      review(1, 'a', 'changes'),
      review(2, 'b', 'changes'),
      review(3, 'c', 'changes'),
      review(1, 'd', 'changes'),
    ],
  });

  it('numbers each check and review by the restarts before it, and the run Hive is on', () => {
    const runs = splitRuns(record, events);
    expect(runs.checks.map((c) => [c.round, c.run])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
      [2, 2],
      [1, 3],
    ]);
    expect(runs.reviews.map((r) => [r.round, r.run])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
    ]);
    expect(runs.run).toBe(3);
  });

  it("says how each earlier run ended: the person's message after a stop, with its note", () => {
    expect(splitRuns(record, events).runs).toEqual([
      {
        run: 1,
        at: '2026-11-02T09:04:48.000Z',
        by: 'message',
        after: 'stuck',
        note: 'the reviewer proved defects in 3 rounds',
      },
      {
        run: 2,
        at: '2026-11-02T09:57:18.000Z',
        by: 'message',
        after: 'stuck',
        note: 'the check failed',
      },
    ]);
  });

  it('a landing sent back starts a run, with its outcome; a restart with nothing run is no run', () => {
    const landing = lines(
      { at: '2026-11-02T08:10:00.000Z', kind: 'check', round: 1, ok: true },
      { at: '2026-11-02T08:20:00.000Z', kind: 'review', round: 1, verdict: 'approved' },
      { at: '2026-11-02T08:21:00.000Z', kind: 'land-failed', outcome: 'conflict', into: 'main' },
      { at: '2026-11-02T08:21:00.100Z', kind: 'message', key: 'hive.land', round: 1 },
      { at: '2026-11-02T08:22:00.000Z', kind: 'rounds-again', prompt: '2026-11-02T08:21:59.000Z' },
    );
    const sent = old({
      checks: [check(1, 'a')],
      reviews: [review(1, 'a', 'approved')],
    });
    expect(splitRuns(sent, landing)).toMatchObject({
      checks: [{ run: 1 }],
      reviews: [{ run: 1 }],
      run: 2,
      runs: [{ run: 1, at: '2026-11-02T08:21:00.100Z', by: 'landing', outcome: 'conflict' }],
    });
  });

  it('no events: one run, as the record drew before', () => {
    const runs = splitRuns(old({ checks: [check(1, 'a'), check(2, 'b')] }), '');
    expect(runs.checks.map((c) => c.run)).toEqual([1, 1]);
    expect(runs.run).toBe(1);
    expect(runs.runs).toBeUndefined();
  });
});
