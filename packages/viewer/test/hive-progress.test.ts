// V93 (decision 884), in the inspector since V119: a Hive workspace's Progress in Hive's words, each
// step's from what Hive recorded; when a stopped run ended.
import type { HiveCheck, HiveReview, WorkspaceHiveDetail } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { hiveEnded, hiveProgress } from '../src/workspaces/hive-progress.js';
import { hiveSteps } from '../src/workspaces/workspace-steps.js';

const T0 = Date.parse('2026-11-03T12:00:00.000Z');
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
const check = (round: number, ok: boolean, over: Partial<HiveCheck> = {}): HiveCheck => ({
  round,
  at: `c${round}`.padEnd(40, '0'),
  ok,
  ms: 38_000,
  ...(ok ? {} : { failed: 'pnpm test:e2e' }),
  ...over,
});
const review = (round: number, verdict: HiveReview['verdict'], cost = 0.42): HiveReview => ({
  round,
  at: `c${round}`.padEnd(40, '0'),
  verdict,
  ms: 60_000,
  cost,
  model: 'opus',
  effort: 'high',
  findings: [],
});
const detail = (over: Partial<WorkspaceHiveDetail>): WorkspaceHiveDetail => ({
  branch: 'fix/payment-webhook-retry',
  step: 'checking',
  round: 2,
  rounds: 3,
  on: true,
  checks: [],
  reviews: [],
  tests: '',
  ...over,
});
const rows = (d: WorkspaceHiveDetail, commits: number) =>
  hiveProgress(hiveSteps({ ...d, ...(d.checks.at(-1) ? { check: d.checks.at(-1) } : {}) }), d, {
    into: 'main',
    commits,
  }).map((row) => [row.name, row.state, row.end]);

describe('hiveProgress', () => {
  it('checking: which command of the check, who reviews next; no time, the toolbar has it', () => {
    const live = detail({
      checks: [check(1, true)],
      reviews: [review(1, 'changes')],
      live: {
        kind: 'check',
        started: at(0),
        step: 3,
        since: at(3),
        done: [],
        commands: ['pnpm install', 'pnpm check', 'pnpm build', 'pnpm test:e2e'],
        expected: { ms: 10 * 60_000, steps: [] },
      },
    });
    expect(rows(live, 2)).toEqual([
      ['Write', 'done', '2 commits'],
      ['Check', 'now', '4 of 4'],
      ['Review', 'todo', 'Opus, high'],
      ['Land in main', 'todo', undefined],
    ]);
  });

  it('landed: its commits, the check passed, the review and its cost, the merge', () => {
    const landed = detail({
      step: 'landed',
      checks: [check(1, true), check(2, true)],
      reviews: [review(1, 'changes'), review(2, 'approved')],
      landings: [
        {
          round: 2,
          at: 'c2'.padEnd(40, '0'),
          into: 'main',
          entry: 'm',
          queued: at(9),
          ended: at(10),
          outcome: 'landed',
          merge: '20c37bc'.padEnd(40, 'f'),
          pushed: { ok: true, remote: 'origin' },
        },
      ],
    });
    expect(rows(landed, 4)).toEqual([
      ['Write', 'done', '4 commits'],
      ['Check', 'done', 'Passed in 38 s'],
      ['Review', 'done', 'Approved, $0.42'],
      ['Land in main', 'done', '20c37bc, pushed'],
    ]);
  });

  it('stopped at its check: the failing command, what never ran', () => {
    const stopped = detail({
      step: 'stuck',
      round: 3,
      checks: [check(1, true), check(2, true), check(3, false)],
      reviews: [review(1, 'changes'), review(2, 'changes')],
    });
    expect(rows(stopped, 5)).toEqual([
      ['Write', 'done', '5 commits'],
      ['Check', 'bad', 'pnpm test:e2e failed'],
      ['Review', 'todo', 'Not run'],
      ['Land in main', 'todo', 'Nothing landed'],
    ]);
  });

  it("a stop read from Hive's record, the list's summary without its check; its time ends there", () => {
    const stopped = detail({
      step: 'stuck',
      round: 3,
      checks: [check(3, false, { started: at(40), ms: 9 * 60_000 })],
    });
    const read = hiveProgress(hiveSteps({ step: 'stuck', round: 3, rounds: 3 }), stopped, {
      into: 'main',
      commits: 5,
    });
    expect(read.map((s) => s.state)).toEqual(['done', 'bad', 'todo', 'todo']);
    expect(hiveEnded(stopped)).toBe(at(49));
    expect(hiveEnded(detail({ step: 'checking' }))).toBeUndefined();
  });

  it('held for usage, or with Hive off: its step says so, and does not spin', () => {
    const held = detail({
      step: 'writing',
      round: 1,
      pause: { reason: 'usage', until: at(60) } as never,
    });
    expect(rows(held, 0)[0]).toEqual(['Write', 'held', 'Paused']);
    const off = detail({ step: 'checking', round: 1, on: false });
    expect(rows(off, 1)[1]).toEqual(['Check', 'held', 'Hive is off']);
  });

  it('writing its first round: nothing reviewed yet, the reviewer not named', () => {
    expect(rows(detail({ step: 'writing', round: 1 }), 0)).toEqual([
      ['Write', 'now', undefined],
      ['Check', 'todo', undefined],
      ['Review', 'todo', undefined],
      ['Land in main', 'todo', undefined],
    ]);
  });
});
