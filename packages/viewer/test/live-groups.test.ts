// V112b (decision 1164): which working groups Live draws — the sidenav's In flight and Stopped
// Hive workspaces in the order they started, then the issues taken, starting or held that have no
// workspace yet, in the queue's order. A layout with nothing kept gives places in this order; what
// waits for the person says so (V119): it stands under the spine.
import type {
  IssueQueueAnswer,
  IssueQueueEntry,
  LiveHive,
  WorkspaceHive,
  WorkspaceIssue,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { liveGroups, liveListed } from '../src/live/live-groups.js';

const TIP = 'c'.repeat(40);
const summary = (branch: string, over: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  branch,
  base: 'a'.repeat(40),
  from: 'main',
  created: '2026-11-15T15:00:00.000Z',
  planFirst: false,
  brief: 'A goal',
  worktree: { path: `/w/${branch}`, exists: true, changed: 0 },
  tip: TIP,
  ahead: 1,
  merged: false,
  agent: { state: 'working', kind: 'claude', id: 's1' },
  ...over,
});
const hive = (over: Partial<WorkspaceHive> = {}): WorkspaceHive => ({
  step: 'writing',
  round: 1,
  rounds: 3,
  ...over,
});
const issue = (number: number): WorkspaceIssue => ({
  forge: 'github',
  host: 'github.com',
  project: 'o/loc',
  number,
  url: `https://github.com/o/loc/issues/${number}`,
  title: `Issue ${number}`,
  hash: 'h',
  queue: true,
});
const entry = (number: number, over: Partial<IssueQueueEntry> = {}): IssueQueueEntry => ({
  number,
  place: 1,
  labelledAt: '2026-11-15T15:10:00.000Z',
  by: 'someone',
  state: 'take',
  classifications: 1,
  cost: 0.04,
  ...over,
});
const part = (entries: IssueQueueEntry[]): LiveHive => {
  const queue: IssueQueueAnswer = {
    watch: true,
    hive: true,
    label: 'symbiote',
    atOnce: 1,
    startBelowBar: true,
    meets: true,
    entries,
    today: { classifications: entries.length, cost: 0 },
  };
  return {
    on: true,
    wires: [],
    watch: { on: true, every: 30 },
    queue,
    limits: { pauseAt: 90, budget: null, rounds: 3, restarts: 1, read: true },
  };
};
const NOW = Date.parse('2026-11-15T16:00:00.000Z');

describe('the groups Live draws', () => {
  it('draws Hive’s workspaces in flight and stopped, in the order they started', () => {
    const groups = liveGroups(
      [
        summary('feature/b', { created: '2026-11-15T15:05:00.000Z', hive: hive() }),
        summary('feature/a', { created: '2026-11-15T15:01:00.000Z', hive: hive() }),
        summary('feature/stuck', {
          created: '2026-11-15T15:03:00.000Z',
          agent: { state: 'ready', kind: 'claude' },
          hive: hive({ step: 'stuck', round: 3, note: 'stopped after 3 rounds' }),
        }),
      ],
      null,
      null,
      NOW,
    );
    expect(groups).toEqual([
      { key: 'feature/a', branch: 'feature/a', tether: true },
      // Hive stopped it: the person's turn.
      { key: 'feature/stuck', branch: 'feature/stuck', waits: true },
      { key: 'feature/b', branch: 'feature/b', tether: true },
    ]);
  });

  it('leaves out normal mode’s workspaces, finished ones and those landed', () => {
    const groups = liveGroups(
      [
        summary('feature/normal'),
        summary('feature/finished', { hive: hive(), finished: '2026-11-15T15:30:00.000Z' }),
        summary('feature/landed', {
          merged: true,
          agent: { state: 'done', kind: 'claude' },
          hive: hive({ step: 'landed' }),
        }),
        summary('feature/live', { hive: hive() }),
      ],
      null,
      null,
      NOW,
    );
    expect(groups.map((g) => g.key)).toEqual(['feature/live']);
  });

  it('draws a group for 30 s after it landed, with no tether (V112c, decision 1172)', () => {
    const landed = (branch: string, ended: string, created: string) =>
      summary(branch, {
        created,
        merged: true,
        agent: { state: 'done', kind: 'claude' },
        hive: hive({
          step: 'landed',
          landing: {
            round: 1,
            at: TIP,
            into: 'main',
            entry: 'e',
            queued: '2026-11-15T15:59:20.000Z',
            ended,
            outcome: 'landed',
          },
        }),
      });
    const groups = liveGroups(
      [
        landed('fix/13', '2026-11-15T15:59:48.000Z', '2026-11-15T15:58:00.000Z'),
        landed('fix/12', '2026-11-15T15:59:29.000Z', '2026-11-15T15:57:00.000Z'),
        summary('fix/14', { created: '2026-11-15T15:59:00.000Z', hive: hive() }),
      ],
      null,
      null,
      NOW,
    );
    // fix/12 landed 31 s ago: gone; fix/13 12 s ago: drawn, in the order it started, until 30 s
    // after its landing ended (V112e: the page's clock moves then, decision 1181).
    expect(groups).toEqual([
      { key: 'fix/13', branch: 'fix/13', landed: true, leaves: '2026-11-15T16:00:18.000Z' },
      { key: 'fix/14', branch: 'fix/14', tether: true },
    ]);
  });

  it('gives a workspace with a request its fifth step, and its issue; its merge is yours', () => {
    const [group] = liveGroups(
      [
        summary('fix/9-x', {
          issue: issue(9),
          hive: hive({
            step: 'landing',
            landing: {
              round: 1,
              at: TIP,
              into: 'main',
              entry: '#12',
              via: 'request',
              queued: '2026-11-15T15:20:00.000Z',
            },
            request: {
              forge: 'github',
              number: 12,
              url: 'https://github.com/o/loc/pull/12',
              into: 'main',
              at: TIP,
              opened: '2026-11-15T15:20:00.000Z',
              state: 'open',
            },
          }),
        }),
      ],
      null,
      null,
      NOW,
    );
    expect(group).toEqual({
      key: 'fix/9-x',
      branch: 'fix/9-x',
      issue: 9,
      request: true,
      tether: true,
      waits: true,
    });
  });

  it('forms a group for each issue taken, starting or held, keyed by its issue, after the workspaces', () => {
    const groups = liveGroups(
      [summary('fix/13-clock', { issue: issue(13), hive: hive() })],
      null,
      part([
        // #13's workspace is made: its entry no longer forms a group.
        entry(13, { state: 'starting', labelledAt: '2026-11-15T14:00:00.000Z' }),
        entry(14, { place: 2, labelledAt: '2026-11-15T15:10:00.000Z' }),
        entry(15, { place: 3, state: 'held', labelledAt: '2026-11-15T14:50:00.000Z' }),
        entry(16, { place: 4, state: 'classify' }),
        entry(17, { place: 5, state: 'ask' }),
        entry(18, { place: 6, state: 'classifying' }),
        entry(19, { place: 7, state: 'failed' }),
        entry(20, { place: 8, state: 'spent' }),
      ]),
      NOW,
    );
    // In the queue's order, though #15 was labelled before #14: a forming group waits behind the
    // workspaces in flight, and the queue says which goes first.
    expect(groups).toEqual([
      { key: 'fix/13-clock', branch: 'fix/13-clock', issue: 13, tether: true },
      { key: '#14', issue: 14, forming: true },
      // Held for the person's Start.
      { key: '#15', issue: 15, forming: true, waits: true },
    ]);
  });

  it('draws nothing with no workspaces and no queue', () => {
    expect(liveGroups(null, null, null, NOW)).toEqual([]);
    expect(liveGroups([], null, part([]), NOW)).toEqual([]);
  });
});

describe('Hive off (V112e, decision 1182)', () => {
  it('draws its groups paused at their step, with no tether: nothing is said to them', () => {
    const groups = liveGroups(
      [summary('fix/13', { hive: hive({ off: true, paused: true }) })],
      null,
      null,
      NOW,
    );
    expect(groups).toEqual([{ key: 'fix/13', branch: 'fix/13' }]);
  });
});

describe('where Live is listed (V112e, decision 1178)', () => {
  it('in Hive mode, always', () => {
    expect(liveListed(true, [])).toBe(true);
  });

  it('in normal mode, while a Hive workspace is open: paused by Hive off', () => {
    const off = summary('fix/13', { hive: hive({ off: true }) });
    expect(liveListed(false, [off])).toBe(true);
  });

  it('in normal mode, not for normal mode’s workspaces, nor Hive’s landed or finished ones', () => {
    const normal = summary('feature/a');
    const landed = summary('fix/11', { hive: hive({ step: 'landed' }) });
    const finished = summary('fix/12', {
      hive: hive({ step: 'writing' }),
      finished: '2026-11-15T15:00:00.000Z',
    });
    expect(liveListed(false, [normal, landed, finished])).toBe(false);
    expect(liveListed(false, [])).toBe(false);
  });
});
