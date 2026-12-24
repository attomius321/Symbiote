import type { MergeEntry, ThreadEntry, WorkspaceSummary } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { capsuleAt, capsuleOf, capsuleTicks, promptKey } from '../src/workspaces/capsule-words.js';
import { workspaceNext } from '../src/workspaces/workspace-next.js';

// V89 (decisions 828, 829), in the toolbar's middle since V119 (decision 1263): what waits, in the
// agent's own words, and only keys measured to answer it; or what it does, or who drives.
const summary = (over: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  branch: 'feature/cart',
  base: 'a'.repeat(40),
  from: 'main',
  created: '2026-10-15T09:00:00.000Z',
  planFirst: false,
  brief: 'Save a cart',
  worktree: { path: '/work/app.worktrees/feature-cart', exists: true, changed: 0 },
  tip: 'b'.repeat(40),
  ahead: 0,
  merged: false,
  agent: { state: 'working', kind: 'claude', id: 's1' },
  ...over,
});
const SINCE = '2026-10-15T09:10:00.000Z';
const NOW = Date.parse(SINCE) + 254_000;
const rowOf = (workspace: WorkspaceSummary) => ({ workspace, next: workspaceNext(workspace) });
const capsule = (workspace: WorkspaceSummary, entries: ThreadEntry[] = [], merge?: MergeEntry) =>
  capsuleOf({
    row: rowOf(workspace),
    entries,
    now: NOW,
    ...(merge ? { merge } : {}),
  });

const ASKS: Extract<ThreadEntry, { kind: 'asks' }> = {
  at: SINCE,
  session: 's',
  kind: 'asks',
  tool: 'Bash',
  input: JSON.stringify({ command: 'npm install pg' }),
};
const waiting = (over: Partial<WorkspaceSummary> = {}) =>
  summary({
    agent: { state: 'needs-you', kind: 'claude', id: 's1', waitingFor: 'permission prompt' },
    activity: { since: SINCE, asks: ASKS },
    ...over,
  });
const notice = (at: string, message: string): ThreadEntry => ({
  at,
  session: 's',
  kind: 'notice',
  type: 'permission_prompt',
  message,
});

describe("the toolbar's middle in a workspace (V119)", () => {
  it('a permission: what it asks to run, since when, and Enter and Esc', () => {
    const model = capsule(waiting());
    expect(model).toMatchObject({
      tone: 'you',
      word: 'Asks permission',
      detail: 'npm install pg',
      since: SINCE,
      title: 'Claude Code asks permission',
      says: 'npm install pg',
      code: true,
    });
    expect(model.keys).toEqual([
      { keys: ['Enter'], what: 'allows it' },
      { keys: ['Esc'], what: 'says no and ends its turn' },
    ]);
  });

  it('a permission to edit names the file, one to use a tool the tool', () => {
    const edit = {
      ...ASKS,
      tool: 'Edit',
      input: '{"file_path":"/work/app.worktrees/feature-cart/src/a.ts"}',
    };
    expect(capsule(waiting({ activity: { since: SINCE, asks: edit } }))).toMatchObject({
      detail: 'edit src/a.ts',
      says: 'Edit src/a.ts',
    });
    const tool = { ...ASKS, tool: 'WebFetch', input: '{}' };
    expect(capsule(waiting({ activity: { since: SINCE, asks: tool } }))).toMatchObject({
      detail: 'use WebFetch',
      says: 'Use WebFetch',
    });
  });

  it("nothing recorded of what it asks: Claude Code's own notice since the wait began, else what it waits for", () => {
    const bare = waiting({ activity: { since: SINCE } });
    const read = capsule(bare, [
      notice('2026-10-15T09:00:00.000Z', 'Claude needs your permission to use Read'),
      notice('2026-10-15T09:10:01.000Z', 'Claude needs your permission to use Bash'),
    ]);
    expect(read).toMatchObject({
      word: 'Waiting',
      title: 'Claude Code waits for you',
      says: 'Claude needs your permission to use Bash',
      keys: [],
    });
    const old = [notice('2026-10-15T09:00:00.000Z', 'Claude needs your permission to use Read')];
    expect(capsule(bare, old).says).toBe('Permission prompt');
  });

  it('a question: it and its options, no keys (not measured)', () => {
    const question = waiting({
      agent: { state: 'needs-you', kind: 'claude', id: 's1', waitingFor: 'question' },
      activity: {
        since: SINCE,
        asks: {
          at: SINCE,
          session: 's',
          kind: 'asks',
          tool: 'AskUserQuestion',
          questions: [{ question: 'Which store?', options: ['Postgres', 'SQLite'] }],
        },
      },
    });
    const model = capsule(question);
    expect(model).toMatchObject({
      tone: 'you',
      word: 'Asks a question',
      detail: 'Which store?',
      title: 'Claude Code asks',
      questions: [{ question: 'Which store?', options: ['Postgres', 'SQLite'] }],
      note: 'Answer in its terminal.',
    });
    expect(model.keys).toEqual([]);
  });

  it('Codex waiting: its words, no keys', () => {
    const codex = waiting({
      agent: { state: 'needs-you', kind: 'codex', id: 't1', waitingFor: 'approval prompt' },
      activity: { since: SINCE },
    });
    expect(capsule(codex)).toMatchObject({
      word: 'Waiting',
      detail: 'approval prompt',
      title: 'Codex waits for you',
      keys: [],
    });
  });

  it('interrupted: it waits at its prompt, no keys', () => {
    const model = capsule(
      summary({ agent: { state: 'needs-you', kind: 'claude', id: 's1', interrupted: true } }),
    );
    expect(model).toMatchObject({
      tone: 'you',
      word: 'Interrupted',
      title: 'Claude Code was interrupted',
      says: 'It waits at its prompt.',
    });
    expect(model.keys).toEqual([]);
  });

  it("a plan ready: it waits for the person's OK", () => {
    const model = capsule(
      summary({ planFirst: true, agent: { state: 'plan-ready', kind: 'claude', id: 's1' } }),
    );
    expect(model).toMatchObject({
      tone: 'you',
      word: 'Plan ready',
      detail: 'Read it and answer',
      title: 'The plan waits for your OK',
      plan: true,
    });
  });

  it("working: what it does, and Symbiote's own keys", () => {
    const model = capsule(
      summary({ activity: { since: SINCE, doing: { tool: 'Bash', subject: 'npm test' } } }),
    );
    expect(model).toMatchObject({
      tone: 'run',
      word: 'Running',
      detail: 'npm test',
      title: 'Claude Code is working',
      says: 'Running npm test',
      since: SINCE,
      keys: [],
      terminalKeys: true,
    });
    const thinking = capsule(summary({ activity: { since: SINCE, doing: { thinking: true } } }));
    expect(thinking).toMatchObject({ word: 'Thinking', title: 'Claude Code is working' });
    expect(thinking.detail).toBeUndefined();
    expect(capsule(summary())).toMatchObject({ word: 'Working' });
  });

  it('failed: an error, its words, and where to read why', () => {
    const model = capsule(
      summary({ agent: { state: 'failed', kind: 'claude', id: 's1', error: 'Out of credit' } }),
    );
    expect(model).toMatchObject({
      tone: 'error',
      word: 'Failed',
      detail: 'Out of credit',
      title: 'Its agent failed',
      says: 'Out of credit',
      thread: true,
    });
    expect(
      capsule(
        summary({ agent: { state: 'not-started', kind: 'claude', error: 'no login\nmore' } }),
      ),
    ).toMatchObject({
      word: 'Not started',
      detail: 'no login',
      title: 'Its agent did not start',
      says: 'no login\nmore',
    });
    expect(capsule(summary({ tip: null }))).toMatchObject({ tone: 'error', word: 'Branch gone' });
  });

  it('stopped, to review, merged: what the sidebar says, and what comes next', () => {
    expect(
      capsule(summary({ agent: { state: 'stopped', kind: 'claude', id: 's1' } })),
    ).toMatchObject({ tone: 'idle', word: 'Stopped' });
    expect(
      capsule(summary({ ahead: 2, agent: { state: 'ready', kind: 'claude', id: 's1' } })),
    ).toMatchObject({ tone: 'you', word: 'Ready for review', detail: '2 commits' });
    const checked = (left: number) =>
      capsule(
        summary({
          ahead: 2,
          agent: { state: 'ready', kind: 'claude', id: 's1' },
          check: { state: 'done', left },
        }),
      );
    expect(checked(5)).toMatchObject({ word: 'Ready for review', detail: '5 to check' });
    expect(checked(0)).toMatchObject({ word: 'Ready for review', detail: 'nothing to check' });
    expect(capsule(summary({ agent: { state: 'ready', kind: 'claude', id: 's1' } }))).toMatchObject(
      { tone: 'you', word: 'Finished', detail: 'without commits' },
    );
    expect(capsule(summary({ merged: true }))).toMatchObject({
      tone: 'ok',
      word: 'Merged',
      detail: 'into main',
    });
  });

  it('its change being checked (V120): who checks, how, and since when', () => {
    const agent = { state: 'checking', kind: 'claude', id: 's1' } as const;
    expect(
      capsule(
        summary({
          ahead: 2,
          agent,
          activity: { since: '2026-10-15T09:00:00.000Z' },
          check: { state: 'running', since: SINCE },
        }),
      ),
    ).toMatchObject({
      tone: 'run',
      word: 'Checking',
      detail: 'the change',
      since: SINCE,
      title: 'Symbiote checks the change',
      says:
        'It breaks each changed line on purpose and runs the tests. What no test notices is yours ' +
        'to look at.',
      keys: [],
    });
    const waits = capsule(summary({ ahead: 2, agent, check: { state: 'waiting', since: SINCE } }));
    expect(waits).toMatchObject({
      tone: 'run',
      word: 'Check queued',
      says: 'Its check is queued.',
    });
    // Nothing goes on yet: no clock.
    expect(waits).not.toHaveProperty('since');
  });

  it('Hive drives the writer: who drives, and that typing reaches it too', () => {
    const model = capsule(summary({ hive: { step: 'writing', round: 2, rounds: 3 } }));
    expect(model).toMatchObject({
      tone: 'run',
      word: 'Writing',
      detail: 'round 2 of 3',
      title: 'Hive drives this writer',
      says: 'It answers the writer’s questions and sends it what the check and the reviewer found.',
      note: 'What you type reaches the writer too, recorded as yours.',
      keys: [],
    });
    const checking = capsule(
      summary({
        hive: {
          step: 'checking',
          round: 1,
          rounds: 3,
          live: {
            kind: 'check',
            started: SINCE,
            commands: ['pnpm check', 'pnpm test:e2e'],
            step: 1,
            since: SINCE,
            done: [{ ok: true, ms: 100 }],
            expected: { ms: 420_000, steps: [100, 400_000] },
          },
        },
      }),
    );
    expect(checking).toMatchObject({
      tone: 'run',
      word: 'Checking 2 of 2',
      detail: 'pnpm test:e2e',
      at: '4:14 of ~7 min',
    });
    expect(checking.progress).toBeCloseTo(254 / 420, 3);
  });

  it('Hive held for usage, stopped, landed', () => {
    // HV5: its next start held for usage: the pause in Hive's words, not who drives.
    const paused = capsule(
      summary({
        agent: { state: 'done', kind: 'claude', id: 's1' },
        hive: {
          step: 'writing',
          round: 1,
          rounds: 3,
          pause: { reason: 'usage', pauseAt: 90, percent: 95, minutes: 300, since: SINCE },
        },
      }),
    );
    expect(paused).toMatchObject({ tone: 'info', word: 'Paused', title: 'Hive waits' });
    expect(paused.detail).toMatch(/^usage 95 %/);
    const stuck = capsule(
      summary({ hive: { step: 'stuck', round: 3, rounds: 3, note: '3 rounds failed the check' } }),
    );
    expect(stuck).toMatchObject({
      tone: 'stop',
      word: 'Stopped',
      detail: '3 of 3 rounds',
      title: 'Hive stopped',
      says: '3 rounds failed the check',
      thread: true,
    });
    expect(capsule(summary({ hive: { step: 'answered', round: 1, rounds: 3 } }))).toMatchObject({
      tone: 'ok',
      word: 'Answered',
      detail: 'read its report',
    });
  });
});

describe('its merge, in the same place (V119)', () => {
  const entry = (over: Partial<MergeEntry> = {}): MergeEntry => ({
    id: 'm1',
    branch: 'feature/cart',
    head: 'b'.repeat(40),
    into: 'main',
    title: 'Merge feature/cart: Save a cart',
    state: 'checking',
    queued: SINCE,
    updated: SINCE,
    check: { commands: ['pnpm check', 'pnpm build'], source: 'config', started: SINCE },
    ...over,
  });
  const reviewed = (over: Partial<WorkspaceSummary> = {}) =>
    summary({ ahead: 2, agent: { state: 'ready', kind: 'claude', id: 's1' }, ...over });

  it('says how it goes, its clock running, and leads to it', () => {
    const checking = capsule(reviewed(), [], entry());
    expect(checking).toMatchObject({
      tone: 'run',
      word: 'Checking the merge',
      detail: 'pnpm check',
      title: 'Checking the merge',
      note: 'main moves only if it passes.',
      merge: true,
    });
    expect(capsuleTicks(checking, NOW)).toBe(true);
    expect(capsule(reviewed(), [], entry({ state: 'queued', check: undefined }))).toMatchObject({
      tone: 'idle',
      word: 'Queued',
      detail: 'into main',
    });
    const failed = capsule(
      reviewed(),
      [],
      entry({
        state: 'failed',
        check: { commands: ['pnpm check'], source: 'config', ok: false, failed: 'pnpm check' },
      }),
    );
    expect(failed).toMatchObject({ tone: 'error', word: 'Check failed', merge: true });
    expect(failed.since).toBeUndefined();
  });

  it('says how far its check is, by the last that passed', () => {
    const passed = entry({
      id: 'm0',
      state: 'landed',
      check: {
        commands: ['pnpm check', 'pnpm build'],
        source: 'config',
        ok: true,
        steps: [
          { command: 'pnpm check', ms: 2 * (NOW - Date.parse(SINCE)), ok: true },
          { command: 'pnpm build', ms: 2 * (NOW - Date.parse(SINCE)), ok: true },
        ],
      },
    });
    const now = entry();
    const model = capsuleOf({
      row: rowOf(reviewed()),
      entries: [],
      merge: now,
      merges: [passed, now],
      now: NOW,
    });
    expect(model.progress).toBeCloseTo(0.25);
    expect(capsule(reviewed(), [], entry()).progress).toBeUndefined();
  });

  it('waits behind an agent that asks, and is gone once landed', () => {
    expect(capsule(waiting(), [], entry())).toMatchObject({ word: 'Asks permission' });
    expect(capsule(reviewed(), [], entry({ state: 'landed' }))).toMatchObject({
      word: 'Ready for review',
    });
  });
});

describe('how long, at its end', () => {
  const since = (ms: number) => new Date(NOW - ms).toISOString();

  it('counts what works by the second, what waits by the second for a minute, then by its age', () => {
    expect(capsuleAt({ tone: 'run', since: since(254_000) }, NOW)).toBe('4:14');
    expect(capsuleAt({ tone: 'you', since: since(2_000) }, NOW)).toBe('0:02');
    expect(capsuleAt({ tone: 'you', since: since(254_000) }, NOW)).toBe('4m');
    expect(capsuleAt({ tone: 'you', since: since(7_300_000) }, NOW)).toBe('2h');
  });

  it("says Hive's own time as it is, and nothing where no time was recorded", () => {
    expect(capsuleAt({ tone: 'run', at: '4:14 of ~7 min', since: since(1) }, NOW)).toBe(
      '4:14 of ~7 min',
    );
    expect(capsuleAt({ tone: 'ok' }, NOW)).toBeUndefined();
  });
});

describe('promptKey', () => {
  it("names each agent's own way on from its empty prompt", () => {
    expect(promptKey('claude')).toEqual({
      keys: ['←'],
      what: 'in an empty prompt lists all your agents',
    });
    expect(promptKey('codex')).toEqual({
      keys: ['?'],
      what: 'in an empty prompt lists Codex’s keys',
    });
  });
});
