import { rmSync } from 'node:fs';
import {
  openRepo,
  type WorkspaceHive,
  type WorkspaceHiveDetail,
  type WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { hiveWorkspace } from '../src/hive-workspace.js';
import type { McpServices } from '../src/mcp-context.js';
import { HEAD, NUCLEUS, call, entry, fakes, server, workspace } from './mcp-fakes.js';

// What Symbiote's tools say of the workspaces Hive drives (decisions 1371–1373, 1377–1379): a night
// of Hive showed that `wait` and the lists read the agents' states alone, so a stop of Hive's passed
// unseen, and that a review whose findings could not be proven read as a passed one.

const COMMIT = 'd'.repeat(40);
const STOPPED = '2026-12-30T05:20:10.000Z';

/** A workspace Hive drives, at `step`; its agent's state is what the agent says, not Hive. */
const driven = (
  branch: string,
  hive: Partial<WorkspaceHive> & Pick<WorkspaceHive, 'step'>,
  more: Partial<WorkspaceSummary> = {},
) => workspace(branch, 'ready', { ...more, hive: { round: 2, rounds: 5, ...hive } });

const stuck = (branch: string, more: Partial<WorkspaceHive> = {}) =>
  driven(branch, {
    step: 'stuck',
    round: 5,
    stop: 'rounds',
    stopped: STOPPED,
    note: 'after 5 rounds the check still fails',
    ...more,
  });

const rows = (value: Record<string, unknown>) =>
  value.workspaces as ({ branch: string } & Record<string, unknown>)[];

const HIVE_ON = { hive: () => Promise.resolve(true) };

describe("what the tools say of Hive's workspaces (decision 1371)", () => {
  it("lists Hive's step, its last check and review, and a stop's kind, note and time", async () => {
    const { services } = fakes({
      workspaces: [
        stuck('fix/a', {
          check: { round: 5, at: COMMIT, ok: false, ms: 9, failed: 'make test', output: 'long' },
        }),
        driven('fix/b', {
          step: 'reviewing',
          check: { round: 2, at: COMMIT, ok: true, ms: 9 },
          review: { round: 1, at: HEAD, verdict: 'changes', kept: 1, unproven: 3 },
          live: { kind: 'review', started: STOPPED },
        }),
        workspace('fix/c', 'working'),
      ],
    });
    const { value } = await call(server(services, HIVE_ON), 'workspaces');
    expect(rows(value)[0]?.hive).toEqual({
      step: 'stuck',
      round: 5,
      rounds: 5,
      stop: 'rounds',
      stopped: STOPPED,
      note: 'after 5 rounds the check still fails',
      check: { commit: COMMIT, ok: false, failed: 'make test' },
    });
    expect(rows(value)[1]?.hive).toEqual({
      step: 'reviewing',
      round: 2,
      rounds: 5,
      runs: { what: 'review', since: STOPPED },
      check: { commit: COMMIT, ok: true },
      // Not a pass: a finding proven, and three that Symbiote could prove neither way.
      review: { commit: HEAD, verdict: 'changes', proven: 1, unproven: 3 },
    });
    expect(rows(value)[2]).not.toHaveProperty('hive');
  });

  it('says what became of a landing, its request and a pause', async () => {
    const { services } = fakes({
      workspaces: [
        driven('fix/a', {
          step: 'landing',
          landing: {
            round: 2,
            at: COMMIT,
            into: 'release',
            entry: 'm1',
            queued: STOPPED,
            state: 'checking',
          },
        }),
        driven('fix/b', {
          step: 'landing',
          landing: {
            round: 2,
            at: COMMIT,
            into: 'main',
            entry: 'none',
            queued: STOPPED,
            via: 'request',
          },
          request: {
            forge: 'github',
            number: 7,
            url: 'https://github.com/acme/app/pull/7',
            into: 'main',
            at: COMMIT,
            opened: STOPPED,
            state: 'open',
          },
        }),
        driven('fix/c', {
          step: 'writing',
          pause: { reason: 'usage', pauseAt: 90, percent: 93, until: STOPPED, since: STOPPED },
        }),
      ],
    });
    const { value } = await call(server(services, HIVE_ON), 'workspaces');
    expect(rows(value).map((w) => w.hive)).toEqual([
      { step: 'landing', round: 2, rounds: 5, landing: { into: 'release', state: 'checking' } },
      {
        step: 'landing',
        round: 2,
        rounds: 5,
        landing: { into: 'main' },
        request: { number: 7, url: 'https://github.com/acme/app/pull/7', state: 'open' },
      },
      {
        step: 'writing',
        round: 2,
        rounds: 5,
        pause: { reason: 'usage', percent: 93, until: STOPPED },
      },
    ]);
  });

  it('puts a stopped workspace in what needs someone, with why; not one Hive works on', async () => {
    const { services } = fakes({
      workspaces: [
        stuck('fix/a'),
        // Its agent's turn is over and Hive runs the check: nobody's turn but Hive's.
        driven('fix/b', { step: 'checking' }),
        driven('fix/c', { step: 'writing' }, { agent: { state: 'needs-you', kind: 'claude' } }),
        driven('fix/d', { step: 'landed' }),
        driven('fix/e', {
          step: 'landing',
          landing: {
            round: 2,
            at: COMMIT,
            into: 'main',
            entry: 'none',
            queued: STOPPED,
            via: 'request',
          },
          request: {
            forge: 'gitlab',
            number: 9,
            url: 'https://gitlab.com/acme/app/-/merge_requests/9',
            into: 'main',
            at: COMMIT,
            opened: STOPPED,
            state: 'open',
          },
        }),
        stuck('fix/f', { stop: 'asked' }),
        workspace('fix/g', 'ready'),
      ],
      merges: [],
    });
    const { value } = await call(server(services, HIVE_ON), 'overview');
    expect(value.needsYou).toEqual([
      {
        workspace: 'fix/a',
        state: 'stuck',
        stop: 'rounds',
        stopped: STOPPED,
        note: 'after 5 rounds the check still fails',
      },
      {
        workspace: 'fix/e',
        state: 'landing',
        waitingFor:
          "the person's merge of its request into main: https://gitlab.com/acme/app/-/merge_requests/9",
      },
      {
        workspace: 'fix/f',
        state: 'stuck',
        stop: 'asked',
        stopped: STOPPED,
        note: 'after 5 rounds the check still fails',
      },
      { workspace: 'fix/g', state: 'ready' },
    ]);
    expect(value.workspaces).toEqual({
      stuck: 2,
      checking: 1,
      writing: 1,
      landed: 1,
      landing: 1,
      ready: 1,
    });
  });

  it('says of one workspace each review in counts, the last findings with why, and what was open', async () => {
    const finding = { test: 't', command: 'c', files: [] };
    const detail: WorkspaceHiveDetail = {
      branch: 'fix/a',
      step: 'stuck',
      round: 5,
      rounds: 5,
      on: true,
      stop: 'rounds',
      open: { key: 'hive.review', text: 'Fix the empty list.', at: STOPPED },
      checks: [],
      reviews: [
        {
          round: 1,
          at: HEAD,
          verdict: 'approved',
          ms: 1,
          findings: [
            {
              ...finding,
              defect: 'An old record held this back',
              kept: false,
              why: 'its command could not run',
            },
          ],
        },
        {
          round: 5,
          at: COMMIT,
          verdict: 'changes',
          ms: 1,
          findings: [
            { ...finding, defect: 'An empty list throws', kept: true },
            {
              ...finding,
              defect: 'A second save is lost',
              kept: false,
              unproven: true,
              why: 'its command could not run: exit 127',
            },
            {
              ...finding,
              defect: 'A wrong total',
              kept: false,
              why: "its test passed on Symbiote's rerun",
            },
          ],
        },
      ],
      tests: '/hive/fix/a',
    };
    const { services } = fakes({ workspaces: [stuck('fix/a')] });
    const mcp = server(
      { ...services, hiveWorkspace: { detail: () => Promise.resolve(detail) } },
      HIVE_ON,
    );
    const { value } = await call(mcp, 'workspace', { branch: 'fix/a' });
    expect(value.hive).toMatchObject({
      step: 'stuck',
      stop: 'rounds',
      stopped: STOPPED,
      open: { at: STOPPED, text: 'Fix the empty list.' },
      reviews: [
        { round: 1, commit: HEAD, verdict: 'approved', proven: 0, dropped: 1 },
        { round: 5, commit: COMMIT, verdict: 'changes', proven: 1, unproven: 1, dropped: 1 },
      ],
      findings: [
        { defect: 'An empty list throws', outcome: 'proven' },
        {
          defect: 'A second save is lost',
          outcome: 'unproven',
          why: 'its command could not run: exit 127',
        },
        {
          defect: 'A wrong total',
          outcome: 'dropped',
          why: "its test passed on Symbiote's rerun",
        },
      ],
    });
  });

  it("reads a stop's kind and what was open from Hive's record", async () => {
    const repo = createRepo();
    const cache = tempDir();
    try {
      const record = {
        branch: 'fix/a',
        step: 'stuck',
        round: 5,
        rounds: 5,
        since: STOPPED,
        started: STOPPED,
        checks: [],
        reviews: [],
        stop: 'rounds',
        open: { key: 'hive.check', text: 'The check failed.', at: STOPPED },
      };
      const write = (more: object) =>
        repo.write({ 'symbiote/hive/fix/a.json': JSON.stringify({ ...record, ...more }) });
      write({});
      const detail = async () =>
        hiveWorkspace(await openRepo(repo.root), cache, {
          hive: { on: () => Promise.resolve(true) },
        }).detail('fix/a');
      expect(await detail()).toMatchObject({
        stop: 'rounds',
        open: { key: 'hive.check', text: 'The check failed.', at: STOPPED },
      });
      // Started again: open until the writer's turn ends, no stop any more.
      write({ step: 'writing' });
      expect(await detail()).not.toHaveProperty('stop');
      expect(await detail()).toHaveProperty('open');
    } finally {
      repo.cleanup();
      rmSync(cache, { recursive: true, force: true });
    }
  });

  it('gives one workspace without its detail when that cannot be read', async () => {
    const { services } = fakes({ workspaces: [stuck('fix/a')] });
    for (const detail of [() => Promise.reject(new Error('no')), () => Promise.resolve(null)]) {
      const { value, isError } = await call(
        server({ ...services, hiveWorkspace: { detail } }, HIVE_ON),
        'workspace',
        { branch: 'fix/a' },
      );
      expect(isError).toBe(false);
      expect(value.hive).toMatchObject({ step: 'stuck', stop: 'rounds' });
    }
  });

  it('says nothing of Hive while it is off: each answer is the one before', async () => {
    const off = (branch: string, step: WorkspaceHive['step']) =>
      driven(branch, { step, off: true, note: 'why', stop: 'rounds', stopped: STOPPED });
    const list = [off('fix/a', 'stuck'), off('fix/b', 'checking')];
    const without = list.map((w) => {
      const bare = { ...w };
      delete bare.hive;
      return bare;
    });
    const answers = async (workspaces: WorkspaceSummary[]) => {
      const { services } = fakes({ workspaces });
      const asked: string[] = [];
      const mcp = server({
        ...services,
        hiveWorkspace: {
          detail: (branch) => {
            asked.push(branch);
            return Promise.resolve(null);
          },
        },
      });
      const texts = [
        await call(mcp, 'overview'),
        await call(mcp, 'workspaces'),
        await call(mcp, 'workspace', { branch: 'fix/a' }),
      ].map((a) => a.text);
      return { texts, asked };
    };
    const now = await answers(list);
    expect(now.texts).toEqual((await answers(without)).texts);
    expect(now.asked).toEqual([]);
  });
});

describe('every stop reaches who waits for it (decision 1372)', () => {
  const STARTED = '2026-12-30T00:10:00.000Z';
  /** Hive's landing of a branch, ended at `ended`. */
  const landed = (branch: string, ended: string) =>
    driven(branch, {
      step: 'landed',
      landing: {
        round: 2,
        at: COMMIT,
        into: 'main',
        entry: 'm9',
        queued: STARTED,
        ended,
        outcome: 'landed',
      },
    });

  /** Hive on, over workspaces a test sets, with Nucleus's conversation started at `STARTED`. */
  function night(first: WorkspaceSummary[]) {
    const fake = fakes({ workspaces: first, merges: [] });
    let conversation = {
      agent: 'claude' as 'claude' | 'codex',
      sessionId: 's-1',
      started: STARTED,
    };
    const services: McpServices = {
      ...fake.services,
      nucleus: {
        exportActivity: () => Promise.reject(new Error('not asked')),
        conversation: () => Promise.resolve(conversation),
      },
    };
    const mcp = server(services, { ...HIVE_ON, minuteMs: 60, pollMs: 5 });
    return {
      ...fake,
      mcp,
      /** A new conversation, or another agent's. */
      talk: (more: Partial<typeof conversation>) => (conversation = { ...conversation, ...more }),
      wait: async (caller = NUCLEUS, minutes = 1) =>
        (await call(mcp, 'wait', { minutes }, caller)).value,
    };
  }

  const NOTHING = { changed: [], waited: 1 };
  const names = (value: Record<string, unknown>) =>
    (value.changed as { workspace?: string; merge?: string }[]).map((c) => c.workspace ?? c.merge);

  it('answers at once with a stop that fell between two waits, once, in words', async () => {
    const n = night([driven('fix/a', { step: 'checking' }), driven('fix/b', { step: 'writing' })]);
    expect(await n.wait()).toEqual(NOTHING);
    // Between two waits.
    n.setWorkspaces([stuck('fix/a'), driven('fix/b', { step: 'writing' })]);
    expect(await n.wait(NUCLEUS, 5)).toEqual({
      changed: [
        {
          workspace: 'fix/a',
          hive: {
            step: 'stuck',
            round: 5,
            rounds: 5,
            stop: 'rounds',
            stopped: STOPPED,
            note: 'after 5 rounds the check still fails',
          },
        },
      ],
    });
    expect(await n.wait()).toEqual(NOTHING);
    // Started again and stopped again: another stop.
    n.setWorkspaces([stuck('fix/a', { stopped: '2026-12-30T06:00:00.000Z' })]);
    expect(names(await n.wait(NUCLEUS, 5))).toEqual(['fix/a']);
    expect(await n.wait()).toEqual(NOTHING);
  });

  it('says no stop twice: what the lists and one workspace said is told', async () => {
    for (const [tool, args] of [
      ['overview', {}],
      ['workspaces', {}],
      ['workspace', { branch: 'fix/a' }],
    ] as const) {
      const n = night([stuck('fix/a')]);
      expect((await call(n.mcp, tool, args, NUCLEUS)).isError).toBe(false);
      expect(await n.wait(), tool).toEqual(NOTHING);
    }
    // One workspace read says nothing of another; the person's own agent's read is not Nucleus's.
    const n = night([stuck('fix/a'), stuck('fix/b')]);
    await call(n.mcp, 'workspace', { branch: 'fix/b' }, NUCLEUS);
    await call(n.mcp, 'overview', {}, { via: 'mcp', client: 'codex' });
    expect(names(await n.wait(NUCLEUS, 5))).toEqual(['fix/a']);
  });

  it('tells a new conversation the stops there are, not what landed before it started', async () => {
    const n = night([stuck('fix/a'), landed('fix/b', '2026-12-29T22:00:00.000Z')]);
    expect(names(await n.wait(NUCLEUS, 5))).toEqual(['fix/a']);
    expect(await n.wait()).toEqual(NOTHING);
    n.talk({ started: '2026-12-30T09:00:00.000Z', sessionId: 's-2' });
    expect(names(await n.wait(NUCLEUS, 5))).toEqual(['fix/a']);
  });

  it('answers at once with what landed or was answered between two waits, and what waits for the person', async () => {
    const n = night([
      driven('fix/a', { step: 'landing' }),
      driven('spike/b', { step: 'writing' }),
      driven('fix/c', { step: 'writing' }),
    ]);
    expect(await n.wait()).toEqual(NOTHING);
    n.setWorkspaces([
      landed('fix/a', '2026-12-30T03:00:00.000Z'),
      driven('spike/b', { step: 'answered' }),
      driven('fix/c', {
        step: 'writing',
        pause: { reason: 'trust', folder: '/w/fix/c', pauseAt: 90, since: STOPPED },
      }),
    ]);
    const { changed } = await n.wait(NUCLEUS, 5);
    expect(changed).toMatchObject([
      {
        workspace: 'fix/a',
        hive: { step: 'landed', landing: { into: 'main', outcome: 'landed' } },
      },
      { workspace: 'spike/b', hive: { step: 'answered' } },
      {
        workspace: 'fix/c',
        waitingFor: 'the person to trust /w/fix/c in Claude Code',
        hive: { step: 'writing' },
      },
    ]);
    expect(await n.wait()).toEqual(NOTHING);
  });

  it("ends on what someone must act on, not on each of the writer's turns or of the merger's steps", async () => {
    const n = night([driven('fix/a', { step: 'writing' })]);
    const waiting = n.wait(NUCLEUS, 10);
    const turns = async () => {
      const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
      await pause();
      n.setWorkspaces([
        driven('fix/a', { step: 'checking' }),
        driven('fix/b', { step: 'writing' }, { agent: { state: 'working', kind: 'claude' } }),
      ]);
      await pause();
      const mine = { by: 'hive' as const, branch: 'fix/a', state: 'queued' as const };
      n.setWorkspaces([driven('fix/a', { step: 'landing' })]);
      n.setQueue([entry({ id: 'm1', ...mine }), entry({ id: 'm2', state: 'queued' })]);
      await pause();
      n.setQueue([
        entry({ id: 'm1', ...mine, state: 'ready' }),
        entry({ id: 'm2', state: 'checking' }),
      ]);
      await pause();
      n.setQueue([entry({ id: 'm2', branch: 'fix/a', state: 'failed', message: 'the check' })]);
    };
    const [value] = await Promise.all([waiting, turns()]);
    expect(value).toEqual({
      changed: [{ merge: 'm2', branch: 'fix/a', now: 'failed', message: 'the check' }],
    });
  });

  it("tells the person's own agent what comes while it waits, not what was there", async () => {
    const n = night([stuck('fix/a'), driven('fix/b', { step: 'reviewing' })]);
    const theirs = { via: 'mcp', client: 'codex' } as const;
    expect(await n.wait(theirs)).toEqual(NOTHING);
    const waiting = n.wait(theirs, 5);
    await new Promise((resolve) => setTimeout(resolve, 20));
    n.setWorkspaces([stuck('fix/a'), stuck('fix/b')]);
    expect(names(await waiting)).toEqual(['fix/b']);
    // Not kept for it: each of its waits starts from what is there.
    expect(await n.wait(theirs)).toEqual(NOTHING);
  });

  it('still says each change of a workspace Hive does not drive', async () => {
    const n = night([workspace('fix/n', 'working')]);
    const waiting = n.wait(NUCLEUS, 5);
    await new Promise((resolve) => setTimeout(resolve, 20));
    n.setWorkspaces([workspace('fix/n', 'ready')]);
    expect(await waiting).toEqual({
      changed: [{ workspace: 'fix/n', was: 'working', now: 'ready' }],
    });
  });
});
