// Live's wires (V112a, decisions 1145–1151): who talked to whom in Hive in the last minute, and
// what holds now, from what Hive, the issues and the merge queue record. One case per kind of
// source; the real records are `live-wires-real.test.ts`.
import { describe, expect, it } from 'vitest';
import type { IssueQueueAnswer, IssueQueueEntry, LiveHive, MergeEntry } from '@symbiote/core';
import { firstRecord, type HiveFile } from '../src/hive-record.js';
import { liveWires, WIRE_MS, type LiveInput, type LiveLine } from '../src/live-wires.js';

const NOW = Date.parse('2026-11-15T15:17:24.000Z');
/** `s` seconds before now. */
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const line = (s: number, kind: string, data: Record<string, unknown> = {}): LiveLine => ({
  at: ago(s),
  kind,
  data,
});
const record = (branch: string, over: Partial<HiveFile> = {}): HiveFile => ({
  ...firstRecord(branch, ago(600)),
  ...over,
});
const input = (over: Partial<LiveInput> = {}): LiveInput => ({
  on: true,
  groups: [],
  issues: [],
  merges: [],
  watch: { on: false, every: 30 },
  queue: null,
  limits: { pauseAt: 90, budget: null, rounds: 3, restarts: 1, read: true },
  ...over,
});
/** Each wire as a row: its ends, tone, words, and whether it holds. */
const rows = (hive: LiveHive) =>
  hive.wires.map((w) => [w.from, w.to, w.tone, w.words, ...(w.holds ? ['holds'] : [])]);
const group = (events: LiveLine[], over: Partial<HiveFile> = {}, more = {}) => ({
  record: record('fix/a', over),
  events,
  ...more,
});

describe("Hive's events as wires", () => {
  it('draws each kind between the group’s station and the participant it concerns', () => {
    const events = [
      line(58, 'started'),
      line(57, 'writer-started'),
      line(56, 'turn-ended', { round: 1 }),
      line(55, 'pushed', { commit: '97ea058976bc1fd11592b4882151222ab0c013d6', ok: true }),
      line(54, 'check-started', { round: 1, commit: '97ea058976bc1fd1' }),
      line(53, 'check', { round: 1, ok: false, failed: 'npm test' }),
      line(52, 'message', { key: 'hive.check', round: 2 }),
      line(51, 'check', { round: 2, ok: true }),
      line(50, 'review-started', { round: 2, commit: '97ea058976bc1fd1', model: 'opus' }),
      line(49, 'review', { round: 2, verdict: 'changes', kept: 2 }),
      line(48, 'message', { key: 'hive.review', round: 3 }),
      line(47, 'review', { round: 3, verdict: 'approved', kept: 0 }),
      line(46, 'land-queued', { into: 'main', entry: 'e1', commit: '97ea058976bc1fd1' }),
      line(45, 'land-failed', { outcome: 'conflict', into: 'main' }),
      line(44, 'message', { key: 'hive.land', round: 1 }),
      line(43, 'land-queued', { into: 'main', entry: 'e2', commit: '97ea058976bc1fd1' }),
      line(42, 'landed', { into: 'main', merge: 'fbf190ab', pushed: true }),
      line(41, 'send-failed', { error: 'no session' }),
      line(40, 'restarted'),
      line(39, 'rounds-again', { prompt: ago(39) }),
      line(38, 'answered', { commits: 0 }),
      line(37, 'check-stopped', { why: 'off' }),
      line(36, 'review-stopped', { why: 'off' }),
      line(35, 'goes-on', { reason: 'usage' }),
    ];
    const hive = liveWires(
      input({
        groups: [
          group(events, {
            landings: [{ round: 1, at: ago(45), into: 'main', entry: 'e1', queued: ago(46) }],
          }),
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([
      ['hive', 'write', 'idle', 'Started from its brief'],
      ['hive', 'write', 'run', 'Started its writer'],
      ['write', 'hive', 'idle', 'Turn ended'],
      ['write', 'forge', 'idle', 'Pushed · 97ea058'],
      ['hive', 'check', 'run', 'Check started · 97ea058'],
      ['check', 'hive', 'fail', 'Check failed: npm test'],
      ['hive', 'write', 'run', "Sent the check's failure"],
      ['check', 'hive', 'ok', 'Check passed'],
      ['hive', 'review', 'run', 'Review started · 97ea058'],
      ['review', 'hive', 'fail', '2 defects proven by failing tests'],
      ['hive', 'write', 'run', "Sent the review's defects"],
      ['review', 'hive', 'ok', 'Review passed: no defect proven'],
      ['land', 'merge-queue', 'run', 'Queued to land in main'],
      ['merge-queue', 'hive', 'fail', 'Landing failed: conflict'],
      ['hive', 'write', 'fail', 'Asked to merge main in'],
      ['land', 'merge-queue', 'run', 'Queued to land in main'],
      ['land', 'main', 'ok', 'Landed in main, pushed'],
      ['hive', 'write', 'fail', 'Message not delivered'],
      ['hive', 'write', 'run', 'Started its writer again'],
      ['hive', 'write', 'run', 'Started its rounds again'],
      ['write', 'hive', 'ok', 'Answered with a report'],
      ['check', 'hive', 'fail', 'Check stopped'],
      ['review', 'hive', 'fail', 'Review stopped'],
      ['limits', 'write', 'info', 'Goes on'],
    ]);
    expect(hive.wires.every((w) => w.group?.branch === 'fix/a')).toBe(true);
    expect(hive.wires.map((w) => w.kind).slice(0, 3)).toEqual([
      'started',
      'writer-started',
      'turn-ended',
    ]);
  });

  it('draws a request’s steps between its request and the forge', () => {
    const hive = liveWires(
      input({
        groups: [
          group([
            line(30, 'request-opened', { into: 'main', number: 9 }),
            line(29, 'request-reviewed', { posted: 3 }),
            line(28, 'request-review-failed', { error: 'x' }),
            line(27, 'request-updated', { number: 9 }),
            line(26, 'request-merged', { number: 9 }),
            line(25, 'request-closed', { number: 9 }),
          ]),
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([
      ['request', 'forge', 'run', 'Opened its request'],
      ['hive', 'forge', 'idle', 'Review posted: 3 findings'],
      ['hive', 'forge', 'fail', 'Review not posted'],
      ['request', 'forge', 'run', 'Updated its request'],
      ['forge', 'request', 'ok', 'Its request was merged'],
      ['forge', 'request', 'fail', 'Its request was closed'],
    ]);
  });

  it('draws a stop from what stopped it, in its kind’s words, never its note', () => {
    const note = "Claude Code's sandbox refused registry.npmjs.org:443";
    const at = (s: number, data: Record<string, unknown>) => line(s, 'stuck', { note, ...data });
    const hive = liveWires(
      input({
        groups: [
          group([
            at(30, { stop: 'budget', spent: 25.02, budget: 25 }),
            at(29, { stop: 'sandbox' }),
            at(28, { stop: 'rounds' }),
            at(27, { stop: 'unseen', unseen: true }),
            at(26, {}),
          ]),
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([
      ['limits', 'write', 'fail', 'Stopped · $25.02 of $25.00'],
      ['write', 'limits', 'fail', 'Stopped · a host refused'],
      ['hive', 'write', 'fail', 'Stopped · 3 of 3 rounds'],
      ['hive', 'write', 'fail', 'Stopped · its message was not seen'],
      ['hive', 'write', 'fail', 'Stopped'],
    ]);
  });

  it('draws a pause from Limits, and a folder to trust from Hive in the person’s colour', () => {
    const hive = liveWires(
      input({
        groups: [
          group([
            line(20, 'paused', { reason: 'usage', minutes: 10080, percent: 39, pauseAt: 30 }),
            line(19, 'paused', { reason: 'trust', folder: '/work/loc' }),
            line(18, 'paused', { reason: 'check', why: 'npm test' }),
            line(8, 'goes-on', { reason: 'check' }),
            line(7, 'goes-on'),
          ]),
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([
      ['limits', 'write', 'info', 'Paused for usage'],
      ['hive', 'write', 'you', 'Start held: folder not trusted'],
      ['hive', 'check', 'info', 'Paused: its check fails with nothing changed'],
      ['hive', 'check', 'info', 'Goes on'],
      ['limits', 'write', 'info', 'Goes on'],
    ]);
  });

  it('leaves out what Hive writes for its own bookkeeping', () => {
    const kinds = [
      'reviewing',
      'landing',
      'checking',
      'taken',
      'sent',
      'off',
      'on',
      'stopped',
      'orphan-killed',
      'processes-stopped',
      'something-new',
    ];
    const hive = liveWires(
      input({
        groups: [group(kinds.map((kind, i) => line(30 - i, kind, { key: 'hive.review' })))],
      }),
      NOW,
    );
    expect(hive.wires).toEqual([]);
  });

  it('keeps the last minute only', () => {
    const hive = liveWires(
      input({
        groups: [
          group([line(61, 'turn-ended'), line(60, 'check', { ok: true }), line(5, 'started')]),
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([
      ['check', 'hive', 'ok', 'Check passed'],
      ['hive', 'write', 'idle', 'Started from its brief'],
    ]);
    expect(WIRE_MS).toBe(60_000);
  });

  it('starts a group from who started it: the issue queue, Alpha Ceph, or Hive', () => {
    const start = (branch: string, more: Record<string, unknown>) => ({
      record: record(branch),
      events: [line(10, 'started')],
      ...more,
    });
    const hive = liveWires(
      input({
        groups: [
          start('fix/13-clock', { issue: 13 }),
          start('feature/goal', { via: 'nucleus' }),
          start('feature/mcp', { via: 'mcp' }),
          start('feature/page', {}),
        ],
        // The issue's own `started` is the same start: one wire.
        issues: [{ number: 13, events: [line(10, 'started', { branch: 'fix/13-clock' })] }],
      }),
      NOW,
    );
    expect(hive.wires.map((w) => [w.group, w.from, w.to, w.words])).toEqual([
      [{ branch: 'feature/goal' }, 'alpha', 'write', 'Started from its brief'],
      [{ branch: 'feature/mcp' }, 'hive', 'write', 'Started from its brief'],
      [{ branch: 'feature/page' }, 'hive', 'write', 'Started from its brief'],
      [{ branch: 'fix/13-clock', issue: 13 }, 'issues', 'write', 'Started from its brief'],
    ]);
  });

  it('gives a message the same id at every read', () => {
    const one = input({ groups: [group([line(10, 'message', { key: 'hive.review' })])] });
    const first = liveWires(one, NOW);
    const later = liveWires(one, NOW + 20_000);
    expect(later.wires.map((w) => w.id)).toEqual(first.wires.map((w) => w.id));
    expect(
      new Set(
        liveWires(
          input({ groups: [group([line(10, 'started'), line(10, 'writer-started')])] }),
          NOW,
        ).wires.map((w) => w.id),
      ).size,
    ).toBe(2);
  });
});

describe('what holds now', () => {
  it('keeps a running check’s and review’s start as long as they run, from the record', () => {
    const check = { pid: 7, started: ago(300), at: 'de223c3aa1', commands: ['pnpm check'] };
    const running = liveWires(
      input({
        groups: [
          group([line(20, 'check-started', { commit: 'de223c3aa1' })], {
            step: 'checking',
            check,
          }),
          {
            record: record('fix/b', {
              step: 'reviewing',
              review: { pid: 8, started: ago(130), at: '97ea058976' },
            }),
            events: [],
          },
        ],
      }),
      NOW,
    );
    expect(
      running.wires.map((w) => [w.group?.branch, w.from, w.to, w.words, w.at, w.holds]),
    ).toEqual([
      ['fix/a', 'hive', 'check', 'Check started · de223c3', ago(300), true],
      ['fix/b', 'hive', 'review', 'Review started · 97ea058', ago(130), true],
    ]);
    // Hive off: nothing runs, and the page draws Hive off.
    const off = liveWires(
      input({ on: false, groups: [group([], { step: 'checking', check })] }),
      NOW,
    );
    expect(off.wires).toEqual([]);
  });

  it('holds a pause while its step waits to start an agent', () => {
    const paused = (
      branch: string,
      reason: 'usage' | 'unknown' | 'trust' | 'check',
      step: HiveFile['step'],
    ) => ({
      record: record(branch, { step, paused: { reason, pauseAt: 90, since: ago(14) } }),
      events: [],
    });
    const hive = liveWires(
      input({
        groups: [
          paused('fix/a', 'usage', 'writing'),
          paused('fix/b', 'unknown', 'reviewing'),
          paused('fix/c', 'trust', 'writing'),
          paused('fix/d', 'usage', 'checking'),
          paused('fix/e', 'check', 'checking'),
          paused('fix/f', 'check', 'landing'),
        ],
      }),
      NOW,
    );
    expect(
      hive.wires.map((w) => [w.group?.branch, w.from, w.to, w.tone, w.words, w.holds]),
    ).toEqual([
      ['fix/a', 'limits', 'write', 'info', 'Paused for usage', true],
      ['fix/b', 'limits', 'review', 'info', 'Paused: usage not known', true],
      ['fix/c', 'hive', 'write', 'you', 'Start held: folder not trusted', true],
      ['fix/e', 'hive', 'check', 'info', 'Paused: its check fails with nothing changed', true],
      ['fix/f', 'hive', 'land', 'info', 'Paused: its check fails with nothing changed', true],
    ]);
  });

  it('holds an open request, waiting for the person’s merge, from its last read', () => {
    const request = (number: number, over: Partial<NonNullable<HiveFile['request']>>) => ({
      record: record(`fix/${number}`, {
        step: 'landing',
        request: {
          forge: 'github' as const,
          number,
          url: `https://github.com/o/r/pull/${number}`,
          into: 'main',
          at: 'abc',
          opened: ago(64),
          state: 'open' as const,
          ...over,
        },
      }),
      events: [],
    });
    const hive = liveWires(
      input({
        groups: [
          request(9, { read: ago(4) }),
          request(10, { conflict: true }),
          request(11, { state: 'merged' }),
        ],
      }),
      NOW,
    );
    expect(hive.wires.map((w) => [w.group?.branch, w.from, w.to, w.tone, w.words, w.at])).toEqual([
      ['fix/10', 'request', 'forge', 'you', '#10: conflicts with main', ago(64)],
      ['fix/9', 'request', 'forge', 'you', '#9: waits for your merge', ago(4)],
    ]);
    // Its id does not move with each read.
    const again = liveWires(input({ groups: [request(9, { read: ago(1) })] }), NOW);
    expect(again.wires[0]?.id).toBe(hive.wires[1]?.id);
  });

  it('draws the writer’s spend read when it changed in the last minute', () => {
    const spent = (s: number) => ({ writer: 9.37, at: ago(s) });
    const hive = liveWires(
      input({
        limits: { pauseAt: 90, budget: 25, rounds: 3, restarts: 1, read: true },
        groups: [
          group([], { spent: spent(4) }),
          { record: record('fix/b', { spent: spent(90) }), events: [] },
        ],
      }),
      NOW,
    );
    expect(rows(hive)).toEqual([['write', 'limits', 'idle', 'Spent $9.37 of $25.00']]);
    const noBudget = liveWires(input({ groups: [group([], { spent: spent(4) })] }), NOW);
    expect(rows(noBudget)).toEqual([['write', 'limits', 'idle', 'Spent $9.37']]);
  });

  it('holds Hive’s landings in the merge queue: its place, then merging into main', () => {
    const entry = (
      id: string,
      branch: string,
      state: MergeEntry['state'],
      s: number,
      by?: 'hive',
    ): MergeEntry => ({
      id,
      branch,
      head: 'cf1bbab',
      into: 'main',
      title: `Merge ${branch}: x`,
      state,
      queued: ago(s),
      updated: ago(s - 1),
      ...(by ? { by } : {}),
    });
    const hive = liveWires(
      input({
        groups: [group([]), { record: record('fix/b'), events: [], issue: 14 }],
        merges: [
          entry('m1', 'fix/c', 'merging', 50, 'hive'),
          entry('m2', 'fix/a', 'queued', 41, 'hive'),
          entry('m3', 'feature/normal', 'queued', 45),
          entry('m4', 'fix/b', 'queued', 30, 'hive'),
          entry('m5', 'fix/d', 'landed', 300, 'hive'),
        ],
      }),
      NOW,
    );
    // Places count the queue as it merges: the one merging first, then the person's too.
    expect(hive.wires.map((w) => [w.group, w.from, w.to, w.words, w.holds])).toEqual([
      [{ branch: 'fix/c' }, 'merge-queue', 'main', 'Merging into main', true],
      [{ branch: 'fix/a' }, 'land', 'merge-queue', 'Queued 3rd', true],
      [{ branch: 'fix/b', issue: 14 }, 'land', 'merge-queue', 'Queued 4th', true],
    ]);
  });
});

describe('the issues', () => {
  const issueLine = (s: number, event: string, data: Record<string, unknown> = {}) =>
    line(s, event, data);

  it('draws one wire for the issues one watch read let in, and one for each other step', () => {
    const hive = liveWires(
      input({
        issues: [
          {
            number: 13,
            events: [
              issueLine(49, 'let-in', { label: 'symbiote' }),
              issueLine(47, 'classified', { decision: 'take' }),
              // Its answers on the forge, and the classifier's judgement: none.
              issueLine(46, 'due', { key: 'taken:x' }),
              issueLine(45, 'answered', { key: 'taken:x' }),
              issueLine(44, 'labelled', { key: 'taken:x' }),
              issueLine(43, 'judged', { right: true }),
            ],
          },
          {
            number: 14,
            events: [
              issueLine(48.3, 'let-in', { label: 'symbiote' }),
              issueLine(32, 'classified', { decision: 'ask' }),
              issueLine(31, 'paused', { step: 'start', pause: { reason: 'usage' } }),
              issueLine(30, 'goes-on', { step: 'start' }),
            ],
          },
          {
            number: 15,
            events: [
              issueLine(20, 'left-out', { why: 'not a member' }),
              issueLine(10, 'classified-again', { decision: 'refuse' }),
              issueLine(9, 'failed', {}),
              issueLine(8, 'out', { why: 'closed' }),
            ],
          },
        ],
      }),
      NOW,
    );
    expect(hive.wires.map((w) => [w.group, w.from, w.to, w.tone, w.words])).toEqual([
      [undefined, 'watch', 'issues', 'ok', 'Let in #13, #14'],
      [{ issue: 13 }, 'classifier', 'issues', 'ok', '#13 taken'],
      [{ issue: 14 }, 'classifier', 'issues', 'info', '#14 asked its author'],
      [{ issue: 14 }, 'limits', 'issues', 'info', '#14: start held'],
      [{ issue: 14 }, 'limits', 'issues', 'info', '#14 goes on'],
      [{ issue: 15 }, 'watch', 'issues', 'idle', 'Left out #15'],
      [{ issue: 15 }, 'classifier', 'issues', 'idle', '#15 refused'],
      [{ issue: 15 }, 'classifier', 'issues', 'fail', '#15: classification failed'],
      [{ issue: 15 }, 'watch', 'issues', 'idle', '#15 left the queue'],
    ]);
  });

  it('names an issue’s group by its branch once its workspace is made', () => {
    const hive = liveWires(
      input({
        groups: [{ record: record('fix/13-clock'), events: [], issue: 13 }],
        issues: [
          {
            number: 13,
            events: [line(30, 'let-in'), line(20, 'classified', { decision: 'take' })],
          },
        ],
      }),
      NOW,
    );
    expect(hive.wires.map((w) => w.group)).toEqual([
      { branch: 'fix/13-clock', issue: 13 },
      { branch: 'fix/13-clock', issue: 13 },
    ]);
  });

  it('holds each issue’s step and wait in the queue', () => {
    const entry = (number: number, over: Partial<IssueQueueEntry>): IssueQueueEntry => ({
      number,
      place: number,
      labelledAt: ago(60 + number),
      by: 'attomius321',
      state: 'take',
      classifications: 1,
      cost: 0.03,
      ...over,
    });
    const queue: IssueQueueAnswer = {
      watch: true,
      hive: true,
      label: 'symbiote',
      atOnce: 1,
      startBelowBar: true,
      meets: true,
      today: { classifications: 2, cost: 0.07 },
      entries: [
        entry(1, { state: 'classifying' }),
        entry(2, { state: 'starting' }),
        entry(3, { state: 'held' }),
        entry(4, {
          wait: { kind: 'at-once', atOnce: 1, open: [{ branch: 'fix/13', number: 13 }] },
        }),
        entry(5, {
          wait: { kind: 'pause', pause: { reason: 'usage', pauseAt: 90, since: ago(5) } },
        }),
        entry(6, { wait: { kind: 'bar', judged: 2, needed: 5 } }),
        entry(7, { state: 'classify', wait: { kind: 'turn', number: 1 } }),
        entry(8, { state: 'classify', wait: { kind: 'hive-off' } }),
        entry(9, { state: 'classify', wait: { kind: 'cannot', why: 'no Claude Code' } }),
        // Asked its author, and a take about to start: their messages said it.
        entry(10, { state: 'ask' }),
        entry(11, { state: 'take' }),
      ],
    };
    const hive = liveWires(input({ queue }), NOW);
    expect(hive.wires.map((w) => [w.group, w.from, w.to, w.tone, w.words, w.holds])).toEqual([
      [{ issue: 9 }, 'classifier', 'issues', 'fail', 'Cannot classify', true],
      [{ issue: 7 }, 'issues', 'write', 'idle', 'Waits its turn', true],
      [{ issue: 6 }, 'issues', 'write', 'idle', 'Waits: 2 of 5 takes judged', true],
      [{ issue: 5 }, 'limits', 'issues', 'info', 'Start held for usage', true],
      [{ issue: 4 }, 'issues', 'write', 'idle', 'Waits: 1 at once', true],
      [{ issue: 3 }, 'issues', 'write', 'you', 'Held for your Start in Hive', true],
      [{ issue: 2 }, 'issues', 'write', 'run', 'Starting', true],
      [{ issue: 1 }, 'issues', 'classifier', 'run', 'Classifying', true],
    ]);
    expect(hive.queue).toBe(queue);
  });
});

describe('the part', () => {
  it('carries Hive’s switch, the watch, the queue and the limits as read, oldest wire first', () => {
    const limits = {
      pauseAt: 90 as const,
      budget: 10,
      rounds: 3,
      restarts: 1,
      read: true,
      usage: {
        agent: 'claude' as const,
        windows: [{ minutes: 300, usedPercent: 40 }],
        at: ago(100),
        source: 'live' as const,
      },
    };
    const watch = { on: true, every: 30, at: ago(11) };
    const hive = liveWires(
      input({
        on: false,
        watch,
        limits,
        groups: [
          { record: record('fix/b'), events: [line(5, 'turn-ended')] },
          group([line(20, 'turn-ended')]),
        ],
      }),
      NOW,
    );
    expect(hive.on).toBe(false);
    expect(hive.watch).toBe(watch);
    expect(hive.limits).toBe(limits);
    expect(hive.wires.map((w) => w.group?.branch)).toEqual(['fix/a', 'fix/b']);
  });
});
