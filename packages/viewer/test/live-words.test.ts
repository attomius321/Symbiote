// V112c (decision 1171): what Live's nodes say, from what the stream's parts carry and nothing
// else. A group: its title and state (the sidenav's words), the round and its pips, each
// station's state (the stage track's) and fact, who acts now and what it does. A participant on
// the spine: its name and a line or two from the `hive`, `merges` and `nucleus` parts.
import type {
  HiveRequest,
  IssueQueueAnswer,
  IssueQueueEntry,
  LiveHive,
  MergeEntry,
  MergeList,
  WorkspaceHive,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { groupWords, participantWords, type LiveGroupWords } from '../src/live/live-words.js';
import { clockOf } from '../src/overview/day.js';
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
  it('writing: Write acts, its round’s first pip, the writer’s tool in its line', () => {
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
    expect(g.sub).toBe(`started ${clockOf(w.created)}`);
    expect(g.round).toEqual({ words: 'round 1 of 3', pips: ['now', 'todo', 'todo'] });
    expect(states(g)).toEqual({ write: 'now', check: 'todo', review: 'todo', land: 'todo' });
    expect(g.acting).toBe('write');
    expect(g.stations.write?.fact).toBe('Haiku 4.5 · low');
    expect(g.live).toEqual({
      who: 'Writer',
      words: 'Running npm test',
      tone: 'run',
      since: ago(20),
    });
  });

  it('checking the second of four commands: Check acts, the command in its line', () => {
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
    expect(g.status).toEqual({ word: 'Checking 2/4', tone: 'run' });
    expect(states(g)).toEqual({ write: 'done', check: 'now', review: 'todo', land: 'todo' });
    expect(g.acting).toBe('check');
    expect(g.stations.write?.fact).toBe('pushed 97ea058');
    expect(g.stations.check).toEqual({ state: 'now', fact: 'pnpm lint', since: ago(75) });
    expect(g.live).toEqual({ who: 'Check', words: 'pnpm lint', tone: 'run', since: ago(75) });
  });

  it('reviewing its second round: the first pip red, the reviewer’s call in its line', () => {
    const w = summary('feature/hive-pull-requests', {
      step: 'reviewing',
      round: 2,
      check: { round: 2, at: TIP, ok: true, ms: 7_210 },
      live: { kind: 'review', started: ago(132), phase: 'review', doing: 'Bash: pnpm vitest run' },
    });
    const g = words(w);
    expect(g.round?.pips).toEqual(['bad', 'now', 'todo']);
    expect(states(g)).toEqual({ write: 'done', check: 'done', review: 'now', land: 'todo' });
    expect(g.stations.check?.fact).toBe('passed · 7 s');
    expect(g.stations.review).toEqual({ state: 'now', fact: 'round 2', since: ago(132) });
    expect(g.live).toEqual({
      who: 'Reviewer',
      words: 'Bash: pnpm vitest run',
      tone: 'run',
      since: ago(132),
    });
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
    expect(g.stations.review?.fact).toBe('passed');
    expect(g.stations.land?.fact).toBe('queued 2nd');
    expect(g.live).toEqual({
      who: 'Merge queue',
      words: 'queued 2nd',
      tone: 'run',
      since: ago(41),
    });
    const merging = words(w, { merges: [entry('feature/hv5', 'merging', ago(41))] });
    expect(merging.stations.land?.fact).toBe('merging');
  });

  it('waiting for your merge: its request is the person’s turn, violet, and acts', () => {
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
    expect(g.stations.request?.fact).toBe('#9 waits for you');
    expect(g.live).toEqual({
      who: 'You',
      words: 'merge #9 on GitHub',
      tone: 'you',
      since: ago(60),
    });
  });

  it('paused for usage: its station cyan, nothing breathes, Limits says why', () => {
    const w = summary(
      'fix/8-dur',
      { pause: { reason: 'usage', minutes: 300, percent: 31, pauseAt: 30, since: ago(60) } },
      { agent: { state: 'done', kind: 'claude', id: 's1' } },
    );
    const g = words(w);
    expect(g.status.tone).toBe('info');
    expect(states(g)).toEqual({ write: 'info', check: 'todo', review: 'todo', land: 'todo' });
    expect(g.acting).toBeUndefined();
    expect(g.live?.who).toBe('Limits');
    expect(g.live?.tone).toBe('info');
    expect(g.live?.words).toMatch(/^usage 31 % of the 5-hour window/);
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
    expect(g.stations.land?.fact).toBe('conflict');
  });

  it('stopped after its rounds: red where it stopped, nothing breathes', () => {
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
    expect(g.round?.pips).toEqual(['bad', 'bad', 'bad']);
    expect(g.acting).toBeUndefined();
    expect(Object.values(g.stations).some((s) => s.state === 'bad')).toBe(true);
    expect(g.stations.review?.fact).toBe('1 defect');
  });
});

describe('how a group looks (V112e, decision 1181)', () => {
  it('in flight: as any group', () => {
    expect(words(summary('fix/13', {})).look).toBeUndefined();
  });

  it('landed: green, its line counts down to when it leaves', () => {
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
    expect(g.live).toEqual({
      who: 'Merge queue',
      words: 'landed in main',
      tone: 'ok',
      leaves: ago(-18),
    });
  });

  it('stopped: red, who stopped it and why in its line', () => {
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
      who: 'Reviewer',
      words: 'the reviewer proved defects in 3 rounds',
      tone: 'fail',
    });
    expect(stuck('its spend reached its budget: $25.02 of $25.00').live?.who).toBe('Budget');
    expect(stuck("Claude Code's sandbox refused registry.npmjs.org: add it to …").live?.who).toBe(
      'Sandbox',
    );
    expect(stuck('Hive cannot see the writer’s turn').live).toEqual({
      who: 'Hive',
      words: 'Hive cannot see the writer’s turn',
      tone: 'fail',
    });
  });

  it('your turn: violet', () => {
    const w = summary('fix/1', {
      step: 'landing',
      landing: { round: 1, at: TIP, into: 'main', entry: 'e', queued: ago(60), via: 'request' },
      request: request(),
    });
    expect(words(w).look).toBe('you');
  });

  it('forming: dashed, whatever it waits for', () => {
    const g = groupWords({
      group: { key: '#14', issue: 14, forming: true },
      merges: null,
      now: NOW,
    });
    expect(g.look).toBe('forming');
  });

  it('Hive off: paused at its step, its station grey, what Hive off did to it', () => {
    const writing = words(summary('feature/redesign', { off: true, round: 1 }));
    expect(writing.look).toBe('off');
    expect(writing.status).toEqual({ word: 'Hive off', tone: 'idle' });
    expect(writing.stations.write?.state).toBe('off');
    expect(writing.acting).toBeUndefined();
    expect(writing.round?.pips).toEqual(['off', 'todo', 'todo']);
    expect(writing.live).toEqual({ who: 'Hive off', words: offWords('writing'), tone: 'idle' });
    const checking = words(summary('feature/b', { off: true, step: 'checking', round: 2 }));
    expect(checking.stations.write?.state).toBe('done');
    expect(checking.stations.check?.state).toBe('off');
    expect(checking.round?.pips).toEqual(['bad', 'off', 'todo']);
    expect(checking.live?.words).toBe(offWords('checking'));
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

  it('is named by its issue, its stations to come, the queue’s wait in its line', () => {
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
    expect(g.sub).toBe(`labelled ${clockOf('2026-11-15T15:16:23.000Z')} by attomius321`);
    expect(Object.values(g.stations).every((s) => s.state === 'todo')).toBe(true);
    expect(g.acting).toBeUndefined();
    expect(g.live).toEqual({
      who: 'Issue queue',
      words: 'waits: 1 at once, #13 is open',
      tone: 'idle',
    });
  });

  it('held for your Start is your turn', () => {
    const g = groupWords({
      group: { key: '#3', issue: 3, forming: true },
      entry: queued({ number: 3, state: 'held' }),
      merges: null,
      now: NOW,
    });
    expect(g.status).toEqual({ word: 'Held for your Start', tone: 'you' });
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
    limits: { pauseAt: 90, budget: 10, read: true },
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
      groups: 1,
      forming: 0,
      now: NOW,
      ...over,
    });

  it('the label watch: how often, and when it reads next; off when off', () => {
    expect(say('watch')).toEqual({ name: 'Label watch', lines: ['every 30 s'], next: ago(-11) });
    expect(say('watch', { hive: part({ watch: { on: false, every: 30 } }) })).toEqual({
      name: 'Label watch',
      lines: ['off'],
      quiet: true,
    });
  });

  it('the issue queue and the classifier: who waits, what was classified today', () => {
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
    expect(say('issues', { hive: part({ queue: waiting }) }).lines).toEqual([
      '#14 waits · 1 at once',
    ]);
    expect(say('issues').lines).toEqual(['empty']);
    const starting = queue([{ ...waiting.entries[0]!, state: 'starting' }]);
    expect(say('issues', { hive: part({ queue: starting }) }).lines).toEqual([
      '#14 starts · 1 at once',
    ]);
    expect(say('classifier').lines).toEqual(['today 2 · $0.07']);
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
    expect(say('classifier', { hive: part({ queue: classifying }) }).lines).toEqual([
      'classifying #15',
    ]);
    expect(say('issues', { hive: part({ queue: null }) })).toEqual({
      name: 'Issue queue',
      lines: ['off'],
      quiet: true,
    });
  });

  it('Hive, Limits, the merge queue', () => {
    expect(say('hive', { groups: 1, forming: 1 })).toEqual({
      name: 'Hive',
      lines: ['on', '1 group · 1 forming'],
    });
    expect(say('hive', { groups: 0 })).toEqual({
      name: 'Hive',
      lines: ['on', 'nothing in flight'],
    });
    expect(say('hive', { hive: part({ on: false }), groups: 2 })).toEqual({
      name: 'Hive',
      lines: ['off', '2 groups'],
      quiet: true,
    });
    const limits = part({
      limits: {
        pauseAt: 90,
        budget: 25,
        read: true,
        usage: {
          agent: 'claude',
          windows: [
            { minutes: 300, usedPercent: 41 },
            { minutes: 10_080, usedPercent: 63 },
          ],
          at: ago(30),
          source: 'cached',
        },
      },
    });
    expect(say('limits', { hive: limits }).lines).toEqual([
      'usage 41 % · week 63 %',
      '$25 a workspace',
    ]);
    expect(say('merge-queue').lines).toEqual(['empty']);
    const busy: MergeList = {
      merges: [
        entry('docs-merged-hive', 'merging', ago(60)),
        entry('feature/hv5', 'queued', ago(41)),
      ],
    };
    expect(say('merge-queue', { merges: busy }).lines).toEqual([
      'merging docs-merged-hive',
      '1 queued',
    ]);
  });

  it('Hive off (V112e, decision 1182): Nucleus by its name, Limits and the forge quiet', () => {
    const off = part({ on: false, watch: { on: false, every: 30 }, queue: null });
    expect(say('alpha', { hive: off })).toEqual({ name: 'Nucleus', lines: ['idle'], quiet: true });
    expect(say('limits', { hive: off })).toEqual({
      name: 'Limits',
      lines: ['off', '$10 a workspace'],
      quiet: true,
    });
    expect(say('forge', { hive: off, forge: 'github' })).toEqual({
      name: 'GitHub',
      lines: ['not read'],
      quiet: true,
    });
    expect(say('merge-queue', { hive: off }).quiet).toBeUndefined();
  });

  it('main: its landings today, a star each (V112e, decision 1181)', () => {
    expect(say('main', { landedToday: 3 })).toEqual({
      name: 'main',
      lines: ['3 landed today'],
      stars: 3,
    });
    expect(say('main', { landedToday: 0 })).toEqual({ name: 'main', lines: ['0 landed today'] });
  });

  it('Alpha Ceph idle or at work; main and the forge by name', () => {
    expect(say('alpha')).toEqual({ name: 'Alpha Ceph', lines: ['idle'] });
    expect(say('main').name).toBe('main');
    expect(say('main', { main: 'trunk' }).name).toBe('trunk');
    expect(say('forge', { forge: 'github' }).name).toBe('GitHub');
    expect(say('forge', { forge: 'gitlab' }).name).toBe('GitLab');
    expect(say('forge').name).toBe('Forge');
  });
});
