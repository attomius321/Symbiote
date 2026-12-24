// A merge's page in words (V119, as drawn; V93's decisions 880, 881): its steps, where it is in the queue
// or how it landed, its check's commands, and what the toolbar's middle says of it.
import type { MergeEntry } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { mergeCapsule } from '../src/workspaces/merge-capsule.js';
import {
  checkProgress,
  expectedCheck,
  ifItFails,
  mergePage,
  type MergeStep,
} from '../src/workspaces/merge-steps.js';

// 3 November 2026, 12:50:14 local time.
const OK = new Date(2026, 10, 3, 12, 50, 0).getTime();
const NOW = OK + 14_000;
const iso = (t: number) => new Date(t).toISOString();
const sha = (c: string) => c.repeat(40);

const entry = (over: Partial<MergeEntry> = {}): MergeEntry => ({
  id: 'm1',
  branch: 'fix/order-total-rounding',
  head: 'c54655f'.padEnd(40, '0'),
  into: 'main',
  title: 'Merge fix/order-total-rounding: Fix order total rounding',
  state: 'queued',
  queued: iso(OK + 1000),
  updated: iso(OK + 2000),
  ...over,
});
const verdict = {
  at: iso(OK),
  number: 2,
  summary: 'The rounding now matches the receipt. Ship it.',
};

const checking = (over: Partial<MergeEntry> = {}) =>
  entry({
    state: 'checking',
    base: '7017d22'.padEnd(40, '0'),
    merge: '7aeb0ad'.padEnd(40, '0'),
    mergeMs: 400,
    check: {
      commands: ['npm test'],
      source: 'symbiote/config.json (merge.checks)',
      started: iso(NOW - 12_000),
      steps: [],
    },
    ...over,
  });
/** A step as its line reads: its name, its sign, what it did, its time, the words under it. */
const lines = (steps: readonly MergeStep[]) =>
  steps.map((s) => [s.name, s.state, s.words, s.at ?? '', ...(s.says ? [s.says] : [])]);

describe("a merge's page (V119)", () => {
  it('checking: approved and merged, the check against its last pass, what landing will do', () => {
    const page = mergePage(checking(), {
      queue: [checking()],
      verdict,
      expected: [20_000],
      push: true,
      now: NOW,
    });
    expect(page.title).toBe('Fix order total rounding');
    expect(lines(page.steps)).toEqual([
      [
        'Approved',
        'ok',
        'By you, on the second review',
        '12:50',
        'The rounding now matches the receipt. Ship it.',
      ],
      ['Merge', 'ok', 'Into main at 7017d22, no conflicts', '0.4 s'],
      ['Check', 'run', 'In a worktree of its own', '0:12 of ~0:20'],
      ['Land', 'todo', 'main moves to 7aeb0ad, then it is pushed', ''],
    ]);
    expect(page.commands).toEqual([{ command: 'npm test', mark: 'running', time: '0:12' }]);
  });

  it('says where it is in the queue', () => {
    const first = checking();
    const second = entry({ id: 'm2', queued: iso(OK + 5000) });
    const at = (e: MergeEntry) => mergePage(e, { queue: [first, second], verdict, now: NOW }).facts;
    expect(at(first)).toEqual({
      title: 'Queue',
      rows: [
        { name: 'Place', value: '1 of 2' },
        { name: 'Behind it', value: '1 merge' },
        { name: 'Approved', value: '0:14 ago' },
      ],
    });
    expect(at(second).rows.slice(0, 2)).toEqual([
      { name: 'Place', value: '2 of 2' },
      { name: 'Behind it', value: 'Nothing' },
    ]);
    // On a clock while it is fresh, then in minutes; waiting for hours, the time of day.
    const said = (ms: number) =>
      mergePage(first, { queue: [first], verdict, now: OK + ms }).facts.rows[2]?.value;
    expect(said(9 * 60_000 + 5000)).toBe('9 min ago');
    expect(said(2 * 3_600_000)).toBe('12:50');
  });

  it('queued: nothing merged yet, not pushed unless it is set', () => {
    const page = mergePage(entry(), { queue: [entry()], now: NOW });
    expect(lines(page.steps)).toEqual([
      // No review record: when it was queued.
      ['Approved', 'ok', 'By you', '12:50'],
      ['Merge', 'todo', 'Into main', ''],
      ['Check', 'todo', 'In a worktree of its own', ''],
      ['Land', 'todo', 'main moves once the check passes', ''],
    ]);
    expect(page.commands).toEqual([]);
  });

  it('a check that failed: which command, those after it not run, main where it was', () => {
    const failed = entry({
      state: 'failed',
      merge: sha('e'),
      check: {
        commands: ['pnpm install', 'pnpm test', 'pnpm build'],
        source: 's',
        started: iso(NOW - 60_000),
        ok: false,
        ms: 46_000,
        failed: 'pnpm test',
        steps: [
          { command: 'pnpm install', ms: 5_000, ok: true },
          { command: 'pnpm test', ms: 41_000, ok: false },
        ],
      },
    });
    const page = mergePage(failed, { queue: [failed], now: NOW });
    expect(lines(page.steps).slice(2)).toEqual([
      ['Check', 'fail', 'pnpm test failed', '0:46'],
      ['Land', 'todo', 'main did not move', ''],
    ]);
    expect(page.commands).toEqual([
      { command: 'pnpm install', mark: 'passed', time: '0:05' },
      { command: 'pnpm test', mark: 'failed', time: '0:41' },
      { command: 'pnpm build', mark: 'skipped' },
    ]);
  });

  it('landed: every step done; when, how long it took from the approval, the commit, the push', () => {
    const landed = entry({
      state: 'landed',
      base: sha('1'),
      merge: '7aeb0ad'.padEnd(40, '0'),
      landed: iso(OK + 80_000),
      pushed: { ok: true, remote: 'origin' },
      check: { commands: ['npm test'], source: 's', ok: true, ms: 18_000 },
    });
    const page = mergePage(landed, { queue: [landed], verdict, now: NOW + 60_000 });
    expect(lines(page.steps).slice(2)).toEqual([
      ['Check', 'ok', 'In a worktree of its own', '0:18'],
      ['Land', 'ok', 'main is at 7aeb0ad, pushed to origin', '12:51'],
    ]);
    expect(page.facts).toEqual({
      title: 'Landed',
      rows: [
        { name: 'At', value: '12:51' },
        { name: 'Took', value: '1:20 from the approval' },
        { name: 'Commit', value: '7aeb0ad', about: landed.title },
        { name: 'Pushed', value: 'To origin' },
      ],
    });
    // A check from before V93 has no steps: its commands without their times.
    expect(page.commands).toEqual([{ command: 'npm test', mark: 'passed' }]);
  });

  it('landed and not pushed: said on its step, with why', () => {
    const landed = entry({
      state: 'landed',
      merge: '7aeb0ad'.padEnd(40, '0'),
      landed: iso(OK + 80_000),
      pushed: { ok: false, remote: 'origin', error: 'rejected (non-fast-forward)' },
    });
    const page = mergePage(landed, { queue: [landed], now: NOW + 60_000 });
    expect(lines(page.steps).slice(2)).toEqual([
      ['Check', 'todo', 'None is set', ''],
      [
        'Land',
        'warning',
        'main is at 7aeb0ad, not pushed to origin',
        '12:51',
        'rejected (non-fast-forward)',
      ],
    ]);
    expect(page.facts.rows.at(-1)).toEqual({ name: 'Pushed', value: 'No' });
  });

  it('ready to land without a check: it is yours to land', () => {
    const page = mergePage(entry({ state: 'ready', merge: '7aeb0ad'.padEnd(40, '0') }), {
      queue: [],
      now: NOW,
    });
    expect(lines(page.steps).slice(2)).toEqual([
      ['Check', 'todo', 'None is set', ''],
      ['Land', 'you', 'main moves to 7aeb0ad when you land it', ''],
    ]);
  });

  it('conflicts nobody resolves, and a merge git refused, stop at Merge', () => {
    const conflicts = mergePage(entry({ state: 'needs-you', conflicts: ['a.ts', 'b.ts'] }), {
      queue: [],
      now: NOW,
    });
    expect(lines(conflicts.steps).slice(1)).toEqual([
      ['Merge', 'fail', 'Into main, 2 files conflict', ''],
      ['Check', 'todo', 'Not run', ''],
      ['Land', 'todo', 'main did not move', ''],
    ]);
    // What to do about it, as the merger says it.
    const says = 'merge main into agent, resolve it there, and review it again';
    const asked = entry({ state: 'needs-you', conflicts: ['a.ts'], message: says });
    expect(lines(mergePage(asked, { queue: [], now: NOW }).steps)[1]).toEqual([
      'Merge',
      'fail',
      'Into main, 1 file conflicts',
      '',
      says,
    ]);
    const refused = mergePage(
      entry({ state: 'failed', message: 'fatal: bad object\nabc is not a commit' }),
      { queue: [], now: NOW },
    );
    expect(lines(refused.steps)[1]).toEqual([
      'Merge',
      'fail',
      'Into main',
      '',
      'fatal: bad object\nabc is not a commit',
    ]);
  });

  it("the merger agent's answer is a step of its own, while it works and after", () => {
    const region = { path: 'a.ts', line: 1, ours: ['a'], base: null, theirs: ['b'], text: 'c' };
    const resolving = entry({
      state: 'resolving',
      base: '7017d22'.padEnd(40, '0'),
      conflicts: ['a.ts'],
      updated: iso(NOW - 32_000),
    });
    expect(lines(mergePage(resolving, { queue: [], now: NOW }).steps).slice(1)).toEqual([
      ['Merge', 'warning', 'Into main at 7017d22, 1 file conflicts', ''],
      ['Merger agent', 'run', 'Answers each region that conflicts', '0:32'],
      ['Check', 'todo', 'In a worktree of its own', ''],
      ['Land', 'todo', 'main moves once you approve what it wrote', ''],
    ]);
    const resolved = {
      ...resolving,
      state: 'needs-you' as const,
      merge: '7aeb0ad'.padEnd(40, '0'),
      resolution: {
        agent: 'claude' as const,
        model: 'sonnet',
        regions: [region, region],
        ms: 41_000,
        usage: { input: 3000, output: 120 },
      },
      check: { commands: ['npm test'], source: 's', ok: true, ms: 18_000 },
    };
    expect(lines(mergePage(resolved, { queue: [], now: NOW }).steps).slice(1)).toEqual([
      ['Merge', 'ok', 'Into main at 7017d22, 1 file conflicted', ''],
      ['Merger agent', 'ok', 'Sonnet wrote 2 regions, with 3.1K tokens', '0:41'],
      ['Check', 'ok', 'In a worktree of its own', '0:18'],
      ['Land', 'you', 'main moves to 7aeb0ad once you approve', ''],
    ]);
  });

  it("the merger agent's question is under its step", () => {
    const asks = entry({
      state: 'needs-you',
      conflicts: ['a.ts'],
      message: 'the merger agent: a: two values',
      resolution: { agent: 'claude', regions: [], needsYou: 'a: two values', ms: 4_000 },
    });
    expect(lines(mergePage(asks, { queue: [], now: NOW }).steps).slice(1, 3)).toEqual([
      ['Merge', 'warning', 'Into main, 1 file conflicts', ''],
      ['Merger agent', 'you', 'Asks you', '4.0 s', 'a: two values'],
    ]);
  });

  it('a fast-forward says so, and why its target can no longer take it', () => {
    const forward = (over: Partial<MergeEntry>) =>
      lines(
        mergePage(entry({ strategy: 'fast-forward', ...over }), { queue: [], now: NOW }).steps,
      )[1];
    expect(forward({})).toEqual(['Merge', 'todo', 'Into main, by fast-forward', '']);
    expect(forward({ state: 'landed', merge: sha('c'), mergeMs: 60 })).toEqual([
      'Merge',
      'ok',
      'Into main, by fast-forward',
      '0.1 s',
    ]);
    expect(forward({ state: 'needs-you', behind: 2 })).toEqual([
      'Merge',
      'fail',
      'main has 2 commits the branch does not',
      '',
      'Make a merge commit, or bring main into the branch and review it again.',
    ]);
  });

  it("Hive's: approved by its reviewer; what a failed check or a conflict does", () => {
    const hive = mergePage(entry({ by: 'hive' }), { queue: [], verdict, now: NOW });
    expect(lines(hive.steps)[0]?.slice(0, 3)).toEqual(['Approved', 'ok', 'By Hive’s reviewer']);
    expect(hive.steps[3]?.words).toBe('main moves once the check passes, then it is pushed');
    expect(ifItFails(entry({ by: 'hive' }), false)).toBe(
      'It goes back to Hive’s writer, with the output. main does not move.',
    );
    expect(ifItFails(entry(), true)).toBe(
      'The merge waits here for you, with the output, and you can send it to the agent. main does not move.',
    );
    expect(ifItFails(entry(), false)).toBe(
      'The merge waits here for you, with the output. main does not move.',
    );
    // Said only while a check is still to come or runs.
    expect(ifItFails(entry({ state: 'landed' }), false)).toBeNull();
    expect(ifItFails(checking({ state: 'ready' }), false)).toBeNull();
  });
});

describe("a merge in the toolbar's middle (V119)", () => {
  const says = (e: MergeEntry, queue: MergeEntry[] = [e]) => mergeCapsule(e, queue, NOW);

  it('queued: how many go first, or the stopped merge that holds it', () => {
    const waiting = entry({ id: 'm2' });
    expect(says(waiting, [checking(), waiting])).toMatchObject({
      detail: 'second in the queue',
      title: 'It waits its turn',
      says: '1 merge goes first.',
    });
    const stopped = entry({ branch: 'feature/csv', state: 'failed' });
    expect(says(waiting, [stopped, waiting])).toMatchObject({
      word: 'Queued',
      detail: 'second in the queue',
      title: 'Another merge holds main',
      says: 'Held by feature/csv: it failed. Nothing else merges into main until that merge lands or is removed.',
    });
  });

  it('checking: the command, its time of the last pass, how far it is, what it will do', () => {
    const passed = entry({
      id: 'm0',
      state: 'landed',
      check: {
        commands: ['npm test'],
        source: 's',
        ok: true,
        steps: [{ command: 'npm test', ms: 20_000, ok: true }],
      },
    });
    const now = checking();
    expect(says(now, [passed, now])).toEqual({
      tone: 'run',
      word: 'Checking the merge',
      detail: 'npm test',
      at: '0:12 of ~0:20',
      progress: 0.6,
      title: 'Checking the merge',
      says: 'It runs npm test, for 0:12 of about 0:20.',
      note: 'main moves only if it passes.',
      keys: [],
      merge: true,
    });
    // Nothing passed before to measure by: its clock alone.
    expect(says(now)).toMatchObject({ at: '0:12', says: 'It runs npm test, for 0:12.' });
    expect(says(now).progress).toBeUndefined();
  });

  it('waits its turn, merges, resolves', () => {
    const behind = entry({ id: 'm2' });
    expect(says(behind, [checking(), behind])).toMatchObject({
      tone: 'idle',
      word: 'Queued',
      detail: 'second in the queue',
      title: 'It waits its turn',
      says: '1 merge goes first.',
    });
    expect(says(entry())).toMatchObject({ detail: 'into main', says: 'It starts in a moment.' });
    expect(says(entry({ state: 'merging' }))).toMatchObject({
      tone: 'run',
      word: 'Merging',
      detail: 'into main',
    });
    expect(says(entry({ state: 'resolving', conflicts: ['a.ts', 'b.ts'] }))).toMatchObject({
      tone: 'run',
      word: 'Resolving conflicts',
      detail: '2 files',
      says: 'The merger agent answers each region that conflicts in a.ts and b.ts.',
      note: 'You review what it wrote before main moves.',
    });
  });

  it('is yours: to review, to answer, to land', () => {
    const region = { path: 'a.ts', line: 1, ours: ['a'], base: null, theirs: ['b'], text: 'c' };
    const resolution = { agent: 'claude' as const, model: 'sonnet', regions: [region], ms: 4000 };
    expect(
      says(entry({ state: 'needs-you', merge: sha('e'), resolution, conflicts: ['a.ts'] })),
    ).toMatchObject({
      tone: 'you',
      word: 'Review the resolution',
      detail: '1 region',
      says: 'Resolved 1 region (sonnet): review it',
      note: 'main moves once you approve.',
    });
    expect(
      says(
        entry({
          state: 'needs-you',
          message: 'the merger agent: a: two values',
          resolution: { ...resolution, regions: [], needsYou: 'a: two values' },
        }),
      ),
    ).toMatchObject({
      tone: 'you',
      word: 'Asks you',
      detail: 'a: two values',
      title: 'The merger agent asks you',
      says: 'a: two values',
    });
    expect(says(entry({ state: 'ready', merge: sha('e') }))).toMatchObject({
      tone: 'you',
      word: 'Ready to land',
      detail: 'into main',
      note: 'main moves when you land it.',
    });
    expect(says(entry({ state: 'needs-you', conflicts: ['a.ts', 'b.ts'] }))).toMatchObject({
      tone: 'you',
      word: 'Conflicts',
      detail: 'with main in 2 files',
      says: 'a.ts and b.ts',
    });
    expect(says(entry({ state: 'needs-you', strategy: 'fast-forward', behind: 2 }))).toMatchObject({
      tone: 'you',
      word: 'Cannot fast-forward',
      detail: 'main has 2 more commits',
    });
  });

  it('failed or landed: what, and where main is', () => {
    const failed = entry({
      state: 'failed',
      check: {
        commands: ['a', 'b', 'c'],
        source: 's',
        ok: false,
        failed: 'b',
        ms: 40_000,
      },
    });
    expect(says(failed)).toMatchObject({
      tone: 'error',
      word: 'Check failed',
      detail: 'b',
      says: 'a passed; b failed after 40.0 s; c did not run',
      note: 'main did not move.',
    });
    expect(says(entry({ state: 'failed', message: 'fatal: bad object\nabc' }))).toMatchObject({
      tone: 'error',
      word: 'Failed',
      detail: 'fatal: bad object',
      says: 'fatal: bad object\nabc',
    });
    const landed = entry({
      state: 'landed',
      merge: '7aeb0ad'.padEnd(40, '0'),
      landed: iso(OK + 80_000),
      pushed: { ok: true, remote: 'origin' },
    });
    expect(says(landed)).toMatchObject({
      tone: 'ok',
      word: 'Landed',
      detail: 'in main',
      at: '12:51',
      says: 'main is at 7aeb0ad, pushed to origin',
    });
  });
});

describe('expectedCheck', () => {
  it("is the newest passing check's times with the same commands", () => {
    const pass = (at: number, ms: number[]) =>
      entry({
        id: `p${at}`,
        state: 'landed',
        landed: iso(at),
        check: {
          commands: ['a', 'b'],
          source: 's',
          ok: true,
          steps: ms.map((m, i) => ({ command: i ? 'b' : 'a', ms: m, ok: true })),
        },
      });
    const other = entry({
      id: 'x',
      state: 'landed',
      landed: iso(OK + 9),
      check: { commands: ['c'], source: 's', ok: true, steps: [{ command: 'c', ms: 1, ok: true }] },
    });
    expect(expectedCheck([pass(OK, [1, 2]), pass(OK + 5, [3, 4]), other], ['a', 'b'])).toEqual([
      3, 4,
    ]);
    expect(expectedCheck([other], ['a', 'b'])).toBeUndefined();
  });
});

describe('checkProgress (V119)', () => {
  const check = (over: Partial<NonNullable<MergeEntry['check']>>) => ({
    commands: ['npm test', 'npm run build'],
    source: 'symbiote/config.json (merge.checks)',
    ...over,
  });
  const passed = entry({
    id: 'm0',
    state: 'landed',
    check: check({
      ok: true,
      ms: 40_000,
      steps: [
        { command: 'npm test', ms: 30_000, ok: true },
        { command: 'npm run build', ms: 10_000, ok: true },
      ],
    }),
  });
  const running = entry({ state: 'checking', check: check({ started: iso(NOW - 12_000) }) });

  it('is how far a running check is, by the last one of the same commands that passed', () => {
    expect(checkProgress(running, [passed, running], NOW)).toBeCloseTo(0.3);
    expect(checkProgress(running, [passed, running], NOW + 60_000)).toBe(1);
  });

  it('is none where nothing passed to measure by, or no check runs', () => {
    expect(checkProgress(running, [running], NOW)).toBeUndefined();
    expect(checkProgress(passed, [passed], NOW)).toBeUndefined();
    expect(checkProgress(entry(), [passed], NOW)).toBeUndefined();
  });
});
