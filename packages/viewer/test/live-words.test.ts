// V112c (decision 1171), V119: what Live's nodes say, from what the stream's parts carry and
// nothing else. A group: its title and state (the sidebar's words), its round, each step's state
// (the stage track's) and fact, what goes on at its foot, its last steps. A participant on the
// spine: its name and a line from the `hive`, `merges` and `nucleus` parts.
import type {
  HiveRequest,
  IssueQueueAnswer,
  IssueQueueEntry,
  LiveHive,
  LiveShared,
  LiveWire,
  MergeEntry,
  MergeList,
  WorkspaceHive,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  endNames,
  groupWords,
  liveParticipants,
  participantWords,
  whyWords,
  wireSaid,
  type LiveGroupWords,
} from '../src/live/live-words.js';
import { offWords } from '../src/settings/hive-switch.js';

const NOW = Date.parse('2026-11-15T15:17:24.000Z');
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const TIP = 'c'.repeat(40);

const summary = (
  branch: string,
  hive: Partial<WorkspaceHive>,
  over: Partial<WorkspaceSummary> = {},
): WorkspaceSummary => ({
  branch,
  title: 'clock() of a negative span prints -1:-1:-1',
  base: 'a'.repeat(40),
  from: 'main',
  created: '2026-11-15T15:16:48.000Z',
  planFirst: false,
  brief: 'A goal',
  worktree: { path: `/w/${branch}`, exists: true, changed: 0 },
  tip: TIP,
  ahead: 1,
  merged: false,
  agent: { state: 'working', kind: 'claude', id: 's1', model: 'claude-haiku-4-5', effort: 'low' },
  hive: { step: 'writing', round: 1, rounds: 3, ...hive },
  ...over,
});
const group = (w: WorkspaceSummary) => ({ key: w.branch, branch: w.branch, tether: true as const });
const words = (w: WorkspaceSummary, merges: MergeList | null = null): LiveGroupWords =>
  groupWords({ group: group(w), workspace: w, merges, now: NOW });
const states = (g: LiveGroupWords) =>
  Object.fromEntries(Object.entries(g.stations).map(([name, s]) => [name, s.state]));

const entry = (branch: string, state: MergeEntry['state'], queued: string): MergeEntry =>
  ({
    id: `m-${branch}`,
    branch,
    head: TIP,
    into: 'main',
    title: `Merge ${branch}`,
    by: 'hive',
    state,
    queued,
    updated: queued,
  }) as unknown as MergeEntry;
const request = (over: Partial<HiveRequest> = {}): HiveRequest => ({
  forge: 'github',
  number: 9,
  url: 'https://github.com/o/loc/pull/9',
  into: 'main',
  at: TIP,
  opened: ago(300),
  state: 'open',
  ...over,
});

describe('a group in flight', () => {
  it('writing: Write acts, what the writer does at its foot', () => {
    const w = summary(
      'fix/13',
      {},
      {
        activity: { since: ago(20), doing: { tool: 'Bash', subject: 'npm test' } },
      },
    );
    const g = words(w);
    expect(g.title).toBe('clock() of a negative span prints -1:-1:-1');
    expect(g.status).toEqual({ word: 'Writing', tone: 'run' });
    expect(g.round).toBe('Round 1 of 3');
    expect(states(g)).toEqual({ write: 'now', check: 'todo', review: 'todo', land: 'todo' });
    expect(g.acting).toBe('write');
    expect(g.stations.write?.fact).toBe('Haiku 4.5, low effort');
    expect(g.live).toEqual({
      words: 'Running npm test',
      tone: 'run',
      since: ago(20),
    });
  });

  it('checking the second of four commands: Check acts, the command at its foot', () => {
    const w = summary('fix/13', {
      step: 'checking',
      pushed: { at: ago(80), sha: '97ea058'.padEnd(40, '0'), ok: true },
      live: {
        kind: 'check',
        started: ago(75),
        commands: ['pnpm install', 'pnpm lint', 'pnpm test', 'pnpm build'],
        step: 1,
        since: ago(30),
        done: [{ ok: true, ms: 45_000 }],
      },
    });
    const g = words(w);
    expect(g.status).toEqual({ word: 'Checking 2 of 4', tone: 'run' });
    expect(states(g)).toEqual({ write: 'done', check: 'now', review: 'todo', land: 'todo' });
    expect(g.acting).toBe('check');
    expect(g.stations.write?.fact).toBe('Pushed 97ea058');
    expect(g.stations.check).toEqual({ state: 'now', fact: '2 of 4', since: ago(75) });
    expect(g.live).toEqual({ words: 'Running pnpm lint', tone: 'run', since: ago(75) });
  });

  it('reviewing its second round: the reviewer’s call at its foot', () => {
    const w = summary('feature/hive-pull-requests', {
      step: 'reviewing',
      round: 2,
      check: { round: 2, at: TIP, ok: true, ms: 7_210 },
      live: { kind: 'review', started: ago(132), phase: 'review', doing: 'Bash: pnpm vitest run' },
    });
    const g = words(w);
    expect(g.round).toBe('Round 2 of 3');
    expect(states(g)).toEqual({ write: 'done', check: 'done', review: 'now', land: 'todo' });
    expect(g.stations.check?.fact).toBe('Passed in 7 s');
    expect(g.stations.review).toEqual({ state: 'now', since: ago(132) });
    expect(g.live).toEqual({
      words: 'Running pnpm vitest run',
      tone: 'run',
      since: ago(132),
    });
  });

  it('a review with no call yet reads the change; one that installs or reruns says which', () => {
    const foot = (live: NonNullable<WorkspaceHive['live']>) =>
      words(summary('fix/13', { step: 'reviewing', live })).live?.words;
    const started = ago(5);
    expect(foot({ kind: 'review', started })).toBe('Reviewing the change');
    expect(foot({ kind: 'review', started, phase: 'review' })).toBe('Reviewing the change');
    expect(foot({ kind: 'review', started, phase: 'install', title: 'pnpm install' })).toBe(
      'Running pnpm install',
    );
    expect(foot({ kind: 'review', started, phase: 'rerun', title: 'a > b > sorts' })).toBe(
      'Rerunning sorts',
    );
  });

  it('queued to land: its place in the merge queue', () => {
    const w = summary('feature/hv5', {
      step: 'landing',
      review: { round: 1, at: TIP, verdict: 'approved', kept: 0 },
      landing: { round: 1, at: TIP, into: 'main', entry: 'm-feature/hv5', queued: ago(41) },
    });
    const merges: MergeList = {
      merges: [
        entry('docs-merged-hive', 'merging', ago(60)),
        entry('feature/hv5', 'queued', ago(41)),
      ],
    };
    const g = words(w, merges);
    expect(states(g)).toEqual({ write: 'done', check: 'done', review: 'done', land: 'now' });
    expect(g.stations.review?.fact).toBe('Passed');
    expect(g.stations.land).toEqual({ state: 'now', fact: '2nd in the queue', since: ago(41) });
    expect(g.live).toEqual({ words: 'Waiting in the queue, 2nd', tone: 'run', since: ago(41) });
    const merging = words(w, { merges: [entry('feature/hv5', 'merging', ago(41))] });
    expect(merging.stations.land?.fact).toBe('Merging');
    expect(merging.live?.words).toBe('Merging into main');
  });

  it('waiting for your merge: its request is the person’s turn, and acts', () => {
    const w = summary(
      'fix/1-parse',
      {
        step: 'landing',
        request: request(),
        landing: {
          round: 1,
          at: TIP,
          into: 'main',
          entry: '#9',
          via: 'request',
          queued: ago(60),
        },
      },
      { agent: { state: 'done', kind: 'claude', id: 's1' } },
    );
    const g = words(w);
    expect(g.status).toEqual({ word: 'Waiting for your merge', tone: 'you' });
    expect(states(g)).toEqual({
      write: 'done',
      check: 'done',
      review: 'done',
      land: 'done',
      request: 'you',
    });
    expect(g.acting).toBe('request');
    expect(g.stations.request).toEqual({ state: 'you', fact: '#9', since: ago(60) });
    expect(g.live).toEqual({
      words: 'Merge pull request #9',
      tone: 'you',
      since: ago(60),
    });
  });

  it('paused for usage: its step paused, nothing turns, until when at its foot', () => {
    const pause = {
      reason: 'usage' as const,
      minutes: 300,
      percent: 31,
      pauseAt: 30,
      since: ago(60),
    };
    const paused = (over: Partial<NonNullable<WorkspaceHive['pause']>> = {}) =>
      summary(
        'fix/8-dur',
        { pause: { ...pause, ...over } },
        { agent: { state: 'done', kind: 'claude', id: 's1' } },
      );
    const w = paused({ until: new Date(2026, 10, 15, 23, 10).toISOString() });
    const g = words(w);
    expect(g.status.tone).toBe('info');
    expect(states(g)).toEqual({ write: 'info', check: 'todo', review: 'todo', land: 'todo' });
    expect(g.acting).toBeUndefined();
    expect(g.live?.tone).toBe('info');
    expect(g.live?.words).toMatch(/^Paused, goes on .*23:10$/);
    // How much is used is the details'.
    expect(whyWords(w, NOW)).toMatch(/^Paused: usage 31 % of the 5-hour window, goes on .*23:10$/);
    expect(words(paused()).live?.words).toBe('Paused for usage');
    const unknown = paused({ reason: 'unknown', why: 'Claude’s usage answered 429' });
    expect(words(unknown).live?.words).toBe('Paused, usage not known');
    const trust = paused({ reason: 'trust', folder: '/tmp/loc' });
    expect(words(trust).live?.words).toBe('Paused, its folder is not trusted');
    expect(whyWords(trust, NOW)).toBe('Paused: Claude Code does not trust /tmp/loc');
  });

  it('a landing that conflicted, sent back to the writer: Land red, Write acts', () => {
    const w = summary('fix/1-parse-2', {
      step: 'writing',
      check: { round: 1, at: TIP, ok: true, ms: 210 },
      review: { round: 1, at: TIP, verdict: 'approved', kept: 0 },
      landing: {
        round: 1,
        at: TIP,
        into: 'main',
        entry: 'm1',
        queued: ago(4),
        ended: ago(2),
        outcome: 'conflict',
      },
    });
    const g = words(w);
    expect(states(g)).toEqual({ write: 'now', check: 'todo', review: 'todo', land: 'bad' });
    expect(g.stations.land?.fact).toBe('Conflict');
  });

  it('stopped after its rounds: red where it stopped, nothing turns', () => {
    const w = summary(
      'feature/hive-pull-requests',
      {
        step: 'stuck',
        round: 3,
        note: 'stopped after 3 rounds',
        review: { round: 3, at: TIP, verdict: 'changes', kept: 1 },
      },
      { agent: { state: 'done', kind: 'claude', id: 's1' } },
    );
    const g = words(w);
    expect(g.status).toEqual({ word: 'Stopped', tone: 'fail' });
    expect(g.round).toBe('Round 3 of 3');
    expect(g.acting).toBeUndefined();
    expect(Object.values(g.stations).some((s) => s.state === 'bad')).toBe(true);
    expect(g.stations.review?.fact).toBe('1 defect');
    const reviewed = (review: Partial<NonNullable<WorkspaceHive['review']>>) =>
      words(
        summary('fix/x', {
          step: 'writing',
          review: { round: 1, at: TIP, verdict: 'changes', kept: 0, ...review },
        }),
      ).stations.review?.fact;
    expect(reviewed({ unproven: 2 })).toBe('2 not proven');
    expect(reviewed({ kept: 2, unproven: 1 })).toBe('2 defects');
  });
});

describe('how a group looks (V112e, decision 1181)', () => {
  it('in flight: as any group', () => {
    expect(words(summary('fix/13', {})).look).toBeUndefined();
  });

  it('landed: its foot counts down to when it leaves', () => {
    const w = summary(
      'fix/13',
      {
        step: 'landed',
        landing: {
          round: 1,
          at: TIP,
          into: 'main',
          entry: 'e',
          queued: ago(20),
          ended: ago(12),
          outcome: 'landed',
        },
      },
      { merged: true, agent: { state: 'done', kind: 'claude', id: 's1' } },
    );
    const g = groupWords({
      group: { key: 'fix/13', branch: 'fix/13', landed: true, leaves: ago(-18) },
      workspace: w,
      merges: null,
      now: NOW,
    });
    expect(g.look).toBe('landed');
    expect(g.live).toEqual({ words: 'Landed in main', tone: 'ok', leaves: ago(-18) });
  });

  it('stopped: why, at its foot', () => {
    const stuck = (note: string, over: Partial<WorkspaceHive> = {}) =>
      words(
        summary(
          'feature/x',
          { step: 'stuck', note, ...over },
          { agent: { state: 'done', kind: 'claude', id: 's1' } },
        ),
      );
    const rounds = stuck('the reviewer proved defects in 3 rounds', {
      round: 3,
      review: { round: 3, at: TIP, verdict: 'changes', kept: 1 },
    });
    expect(rounds.look).toBe('stopped');
    expect(rounds.live).toEqual({
      words: 'The reviewer proved defects in 3 rounds',
      tone: 'fail',
    });
    expect(stuck('its spend reached its budget: $25.02 of $25.00').live?.words).toBe(
      'Its spend reached its budget: $25.02 of $25.00',
    );
  });

  it('your turn', () => {
    const w = summary('fix/1', {
      step: 'landing',
      landing: { round: 1, at: TIP, into: 'main', entry: 'e', queued: ago(60), via: 'request' },
      request: request(),
    });
    expect(words(w).look).toBe('you');
  });

  it('forming, whatever it waits for', () => {
    const g = groupWords({
      group: { key: '#14', issue: 14, forming: true },
      merges: null,
      now: NOW,
    });
    expect(g.look).toBe('forming');
  });

  it('Hive off: paused at its step, what Hive off did to it at its foot', () => {
    const writing = words(summary('feature/redesign', { off: true, round: 1 }));
    expect(writing.look).toBe('off');
    expect(writing.status).toEqual({ word: 'Hive off', tone: 'idle' });
    expect(writing.stations.write?.state).toBe('off');
    expect(writing.acting).toBeUndefined();
    expect(writing.live).toEqual({ words: 'Its agent is stopped', tone: 'idle' });
    const b = summary('feature/b', { off: true, step: 'checking', round: 2 });
    const checking = words(b);
    expect(checking.stations.write?.state).toBe('done');
    expect(checking.stations.check?.state).toBe('off');
    expect(checking.live?.words).toBe('Its check is stopped');
    // What turning Hive on does to it: the details', in the question's own words.
    const said = offWords('checking');
    expect(whyWords(b, NOW)).toBe(`${said.charAt(0).toUpperCase()}${said.slice(1)}`);
  });
});

describe('its last steps (V119)', () => {
  const steps = (w: WorkspaceSummary) => words(w).last!.map((s) => [s.at, s.words]);

  it('its start, the writer’s calls, its push, its check and its landing, three in all', () => {
    const issue = { number: 13 } as unknown as WorkspaceSummary['issue'];
    const started = summary('fix/13', {}, issue ? { issue } : {});
    expect(steps(started)).toEqual([['2026-11-15T15:16:48.000Z', 'Started from issue #13']]);
    const writing = summary(
      'fix/13',
      {},
      {
        activity: {
          since: ago(20),
          doing: { tool: 'Bash', subject: 'npm test' },
          recent: [{ at: ago(10), tool: 'Edit', subject: 'src/index.js', added: 6, removed: 1 }],
        },
      },
    );
    expect(steps(writing)).toEqual([
      ['2026-11-15T15:16:48.000Z', 'Started from your goal'],
      [ago(10), 'Edited src/index.js, +6 −1'],
    ]);
    const landing = summary('fix/13', {
      step: 'landing',
      pushed: { at: ago(30), sha: '97ea058'.padEnd(40, '0'), ok: true },
      check: { round: 1, at: TIP, ok: true, ms: 4_000, started: ago(28) },
      landing: { round: 1, at: TIP, into: 'main', entry: 'e', queued: ago(6) },
    });
    expect(steps(landing)).toEqual([
      [ago(30), 'Pushed 97ea058'],
      [ago(24), 'Its check passed'],
      [ago(6), 'Joined the merge queue'],
    ]);
  });

  it('a check that failed names its command; a landing that did not, how it ended', () => {
    const back = summary('fix/13', {
      check: { round: 1, at: TIP, ok: false, ms: 4_000, started: ago(28), failed: 'npm test' },
      landing: {
        round: 1,
        at: TIP,
        into: 'main',
        entry: 'e',
        queued: ago(20),
        ended: ago(12),
        outcome: 'conflict',
      },
    });
    expect(steps(back)).toEqual([
      [ago(24), 'Its check failed: npm test'],
      [ago(20), 'Joined the merge queue'],
      [ago(12), 'Did not land: conflict'],
    ]);
  });
});

describe('a forming group', () => {
  const queued = (over: Partial<IssueQueueEntry>): IssueQueueEntry => ({
    number: 14,
    title: 'format() drops milliseconds',
    place: 2,
    labelledAt: '2026-11-15T15:16:23.000Z',
    by: 'attomius321',
    state: 'take',
    classifications: 1,
    cost: 0.027,
    ...over,
  });

  it('is named by its issue, its steps to come, why it waits at its foot', () => {
    const g = groupWords({
      group: { key: '#14', issue: 14, forming: true },
      entry: queued({
        wait: { kind: 'at-once', atOnce: 1, open: [{ branch: 'fix/13', number: 13 }] },
      }),
      merges: null,
      now: NOW,
    });
    expect(g.title).toBe('#14 format() drops milliseconds');
    expect(g.status).toEqual({ word: 'Waits for a place', tone: 'idle' });
    expect(g.last).toEqual([{ at: '2026-11-15T15:16:23.000Z', words: 'Labelled by attomius321' }]);
    expect(Object.values(g.stations).every((s) => s.state === 'todo')).toBe(true);
    expect(g.acting).toBeUndefined();
    expect(g.live).toEqual({ words: 'Waits for #13: 1 at once', tone: 'idle' });
  });

  it('held for your Start is your turn', () => {
    const g = groupWords({
      group: { key: '#3', issue: 3, forming: true },
      entry: queued({ number: 3, state: 'held' }),
      merges: null,
      now: NOW,
    });
    expect(g.status).toEqual({ word: 'Held for your start', tone: 'you' });
    expect(g.live).toEqual({ words: 'Start it, or not', tone: 'you' });
  });
});

describe('the spine’s participants', () => {
  const queue = (
    entries: IssueQueueEntry[],
    over: Partial<IssueQueueAnswer> = {},
  ): IssueQueueAnswer => ({
    watch: true,
    hive: true,
    label: 'symbiote',
    atOnce: 1,
    startBelowBar: false,
    meets: null,
    entries,
    today: { classifications: 2, cost: 0.074 },
    ...over,
  });
  const part = (over: Partial<LiveHive> = {}): LiveHive => ({
    on: true,
    wires: [],
    watch: { on: true, every: 30, at: ago(19) },
    queue: queue([]),
    limits: { pauseAt: 90, budget: 10, rounds: 3, restarts: 1, read: true },
    ...over,
  });
  const say = (
    name: Parameters<typeof participantWords>[0],
    over: Partial<Parameters<typeof participantWords>[1]> = {},
  ) =>
    participantWords(name, {
      hive: part(),
      merges: { merges: [] },
      nucleus: null,
      inFlight: 1,
      now: NOW,
      ...over,
    });

  it('the label watch: when it reads next; off when off', () => {
    expect(say('watch')).toEqual({ name: 'Label watch', line: 'Reads in', next: ago(-11) });
    expect(say('watch', { hive: part({ watch: { on: false, every: 30 } }) })).toEqual({
      name: 'Label watch',
      line: 'Off',
      quiet: true,
    });
  });

  it('the issue queue and the classifier: who waits, what was read today', () => {
    const waiting = queue([
      {
        number: 14,
        place: 1,
        labelledAt: ago(60),
        by: 'a',
        state: 'take',
        classifications: 1,
        cost: 0.027,
        wait: { kind: 'at-once', atOnce: 1, open: [] },
      },
    ]);
    expect(say('issues', { hive: part({ queue: waiting }) }).line).toBe('#14 waits');
    expect(say('issues').line).toBe('Empty');
    const two = queue([waiting.entries[0]!, { ...waiting.entries[0]!, number: 15, place: 2 }]);
    expect(say('issues', { hive: part({ queue: two }) }).line).toBe('2 wait');
    const starting = queue([{ ...waiting.entries[0]!, state: 'starting' }]);
    expect(say('issues', { hive: part({ queue: starting }) }).line).toBe('#14 starts');
    expect(say('classifier').line).toBe('2 read today');
    const classifying = queue([
      {
        number: 15,
        place: 1,
        labelledAt: ago(5),
        by: 'a',
        state: 'classifying',
        classifications: 0,
        cost: 0,
      },
    ]);
    expect(say('classifier', { hive: part({ queue: classifying }) }).line).toBe('Reads #15');
    expect(say('issues', { hive: part({ queue: null }) })).toEqual({
      name: 'Issue queue',
      line: 'Off',
      quiet: true,
    });
  });

  it('Hive: filled while on, how many are in flight, as the toolbar counts them (V119)', () => {
    expect(say('hive', { inFlight: 2 })).toEqual({ name: 'Hive', line: '2 in flight', lit: true });
    expect(say('hive', { inFlight: 0 })).toEqual({
      name: 'Hive',
      line: 'Nothing in flight',
      lit: true,
    });
    expect(say('hive', { hive: part({ on: false }), inFlight: 2 })).toEqual({
      name: 'Hive',
      line: 'Off',
      quiet: true,
    });
  });

  it('Limits: the 5-hour window, a pause, else the budget; the merge queue', () => {
    const limits = (over: Partial<LiveHive['limits']>) =>
      part({ limits: { pauseAt: 90, budget: 25, rounds: 3, restarts: 1, read: true, ...over } });
    const usage: NonNullable<LiveHive['limits']['usage']> = {
      agent: 'claude',
      windows: [
        { minutes: 300, usedPercent: 41 },
        { minutes: 10_080, usedPercent: 63 },
      ],
      at: ago(30),
      source: 'cached',
    };
    expect(say('limits', { hive: limits({ usage }) }).line).toBe('Usage 41 %');
    expect(say('limits', { hive: limits({}) }).line).toBe('$25 a workspace');
    expect(say('limits', { hive: limits({ budget: null }) }).line).toBe('No budget');
    const pause = {
      reason: 'usage' as const,
      minutes: 300,
      percent: 93,
      pauseAt: 90,
      since: ago(60),
    };
    expect(say('limits', { hive: limits({ pause }) }).line).toBe('Paused');
    expect(say('merge-queue').line).toBe('Empty');
    const busy: MergeList = {
      merges: [
        entry('docs-merged-hive', 'merging', ago(60)),
        entry('feature/hv5', 'queued', ago(41)),
      ],
    };
    expect(say('merge-queue', { merges: busy }).line).toBe('2 merging');
  });

  it('Hive off (V112e, decision 1182): Nucleus by its name, Limits and the forge quiet', () => {
    const off = part({ on: false, watch: { on: false, every: 30 }, queue: null });
    expect(say('alpha', { hive: off }).name).toBe('Nucleus');
    expect(say('limits', { hive: off })).toEqual({ name: 'Limits', line: 'Off', quiet: true });
    expect(say('forge', { hive: off, forge: 'github' })).toEqual({
      name: 'GitHub',
      line: 'Not read',
      quiet: true,
    });
    expect(say('merge-queue', { hive: off }).quiet).toBeUndefined();
  });

  it('main: its landings today (V112e, decision 1181)', () => {
    expect(say('main', { landedToday: 3 })).toEqual({ name: 'main', line: '3 landed today' });
    expect(say('main', { landedToday: 0 })).toEqual({ name: 'main', line: '0 landed today' });
  });

  it('Alpha Ceph by its conversation; main and the forge by name', () => {
    expect(say('alpha')).toEqual({ name: 'Alpha Ceph', line: 'Not started', quiet: true });
    expect(say('main').name).toBe('main');
    expect(say('main', { main: 'trunk' }).name).toBe('trunk');
    expect(say('forge', { forge: 'github', requests: 0 })).toEqual({
      name: 'GitHub',
      line: 'No requests',
    });
    expect(say('forge', { forge: 'gitlab', requests: 2 })).toEqual({
      name: 'GitLab',
      line: '2 requests',
    });
    expect(say('forge').name).toBe('Forge');
  });
});

describe('the ends of a hand-off (V119)', () => {
  it('are named in a sentence, the forge and the branch by their own names', () => {
    const spine = liveParticipants({
      workspaces: [
        summary('fix/9', {
          step: 'landing',
          landing: {
            round: 1,
            at: TIP,
            into: 'trunk',
            entry: 'e',
            queued: ago(60),
            via: 'request',
          },
          request: request(),
        }),
      ],
      hive: null,
      merges: null,
      nucleus: null,
      inFlight: 1,
      now: NOW,
    });
    const names = endNames(spine);
    expect([names.request, names.forge, names.main, names['merge-queue']]).toEqual([
      'Request',
      'GitHub',
      'trunk',
      'the merge queue',
    ]);
    // Neither known: the forge by what it is.
    const unknown = Object.fromEntries(
      Object.keys(spine).map((name) => [name, participantWords(name as LiveShared, at())]),
    ) as typeof spine;
    expect(endNames(unknown).forge).toBe('the forge');
  });
  const at = () => ({ hive: null, merges: null, nucleus: null, inFlight: 0, now: NOW });
});

describe('what was said on a wire (V119)', () => {
  const said = (kind: string, words: string) => {
    const wire: LiveWire = {
      id: 'w',
      kind,
      from: 'hive',
      to: 'write',
      tone: 'run',
      icon: 'send',
      words,
      at: ago(1),
    };
    const { words: whole, short } = wireSaid(wire);
    return [whole, short ?? whole];
  };

  it('its commit and its reason in a sentence, and on the line only what was said', () => {
    expect(said('review-started', 'Review started · 97ea058')).toEqual([
      'Review of 97ea058 started',
      'Review started',
    ]);
    expect(said('check-started', 'Check started · 97ea058')).toEqual([
      'Check of 97ea058 started',
      'Check started',
    ]);
    expect(said('pushed', 'Pushed · 97ea058')).toEqual(['Pushed 97ea058', 'Pushed']);
    expect(said('pushed', 'Push refused · 97ea058')).toEqual([
      'Push of 97ea058 refused',
      'Push refused',
    ]);
    expect(said('stuck', 'Stopped · 3 of 3 rounds')).toEqual(['Stopped, 3 of 3 rounds', 'Stopped']);
    expect(said('spend', 'Spent $18.49 of $25.00')).toEqual([
      'Spent $18.49 of $25.00',
      'Spent $18.49',
    ]);
  });

  it('is short at its participant, whose name says where', () => {
    const short = (kind: string, words: string) => {
      const [whole, line] = said(kind, words);
      expect(whole).toBe(words);
      return line;
    };
    expect(short('started', 'Started from its brief')).toBe('Started it');
    expect(short('writer-started', 'Started its writer')).toBe('Started it');
    expect(short('restarted', 'Started its writer again')).toBe('Started it again');
    expect(short('rounds-again', 'Started its rounds again')).toBe('Started it again');
    expect(short('review', 'Review passed: no defect proven')).toBe('Review passed');
    expect(short('review', '2 defects proven by failing tests')).toBe('2 defects proven');
    expect(short('review', '1 defect proven by a failing test')).toBe('1 defect proven');
    expect(short('review', '1 defect not proven: its test gave no answer')).toBe(
      '1 defect not proven',
    );
    expect(short('check', 'Check failed: pnpm test')).toBe('Check failed');
    expect(short('land-queued', 'Queued to land in main')).toBe('Queued');
    expect(short('landed', 'Landed in main, pushed')).toBe('Landed');
    expect(short('landed', 'Landed in main')).toBe('Landed');
    expect(short('land-failed', 'Landing failed: conflict')).toBe('Landing failed');
    expect(short('request-opened', 'Opened its request')).toBe('Request opened');
    expect(short('request-reviewed', 'Review posted: 0 findings')).toBe('Review posted');
    expect(short('request-merged', 'Its request was merged')).toBe('Request merged');
    expect(short('answered', 'Answered with a report')).toBe('Answered');
    expect(short('paused', 'Paused for usage')).toBe('Paused it');
    expect(short('paused', 'Paused: usage not known')).toBe('Paused it');
    expect(short('paused', 'Start held: folder not trusted')).toBe('Start held');
    // Several let in at one read: how many.
    expect(short('let-in', 'Let in #13')).toBe('Let in #13');
    expect(short('let-in', 'Let in #13, #14')).toBe('2 let in');
    // An issue's number is what it is about, not a head.
    expect(short('failed', '#14: classification failed')).toBe('#14: classification failed');
    expect(short('message', 'Asked to merge main in')).toBe('Asked to merge main in');
  });
});
