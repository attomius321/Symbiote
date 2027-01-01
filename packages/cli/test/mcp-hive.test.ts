import { rmSync } from 'node:fs';
import {
  openRepo,
  type WorkspaceHive,
  type WorkspaceHiveDetail,
  type WorkspaceSummary,
} from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { hiveWorkspace } from '../src/hive-workspace.js';
import type { McpServices } from '../src/mcp-context.js';
import { localTime } from '../src/mcp-times.js';
import { ALL_OFF } from '../src/orchestrator.js';
import {
  ALPHA_CEPH,
  HEAD,
  NUCLEUS,
  PEER,
  askOf,
  call,
  entry,
  fakes,
  server,
  workspace,
  type Mcp,
} from './mcp-fakes.js';

// What Symbiote's tools say of the workspaces Hive drives (decisions 1371–1373, 1377–1379): a night
// of Hive showed that `wait` and the lists read the agents' states alone, so a stop of Hive's passed
// unseen, and that a review whose findings could not be proven read as a passed one.

const COMMIT = 'd'.repeat(40);
const STOPPED = '2026-12-30T05:20:10.000Z';
/** The same in an answer: by the machine's clock (decision 1379). */
const SAID = localTime(STOPPED);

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
          review: { round: 1, at: HEAD, verdict: 'changes', kept: 1, unproven: 3, minor: 2 },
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
      stopped: SAID,
      note: 'after 5 rounds the check still fails',
      check: { commit: COMMIT, ok: false, failed: 'make test' },
    });
    expect(rows(value)[1]?.hive).toEqual({
      step: 'reviewing',
      round: 2,
      rounds: 5,
      runs: { what: 'review', since: SAID },
      check: { commit: COMMIT, ok: true },
      // Not a pass: a finding proven, and three that Symbiote could prove neither way. Two small ones
      // named, which no agent is sent (decision 1393).
      review: { commit: HEAD, verdict: 'changes', proven: 1, unproven: 3, small: 2 },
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
        pause: { reason: 'usage', percent: 93, until: SAID },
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
        stopped: SAID,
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
        stopped: SAID,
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
          minor: ['save.ts: an empty name is saved as " "', 'list.ts: two of one time swap'],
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
      stopped: SAID,
      open: { at: SAID, text: 'Fix the empty list.' },
      reviews: [
        { round: 1, commit: HEAD, verdict: 'approved', proven: 0, dropped: 1 },
        {
          round: 5,
          commit: COMMIT,
          verdict: 'changes',
          proven: 1,
          unproven: 1,
          dropped: 1,
          small: 2,
        },
      ],
      small: [
        'Round 5: save.ts: an empty name is saved as " "',
        'Round 5: list.ts: two of one time swap',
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

  it('says what an agent of Hive’s that is started again was told, so that nobody sends it again (1390)', async () => {
    const one = async (row: WorkspaceSummary, on: boolean) => {
      const { services } = fakes({ workspaces: [row] });
      const mcp = server(services, on ? HIVE_ON : {});
      const asked = call(mcp, 'restart_agent', { branch: 'fix/a' });
      await mcp.answer({ id: await askOf(mcp), yes: true });
      return (await asked).value;
    };
    expect((await one(stuck('fix/a'), true)).told).toMatch(
      /^its brief, what its branch holds, why Hive stopped it and what was open then/,
    );
    expect(await one(workspace('fix/a', 'failed'), true)).not.toHaveProperty('told');
    expect(await one(workspace('fix/a', 'failed'), false)).not.toHaveProperty('told');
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
            stopped: SAID,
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

describe('Alpha Ceph keeps one wait running (decision 1373)', () => {
  const THEIRS = { via: 'mcp', client: 'codex' } as const;

  /** What its Stop hook asks of: Hive on, a group on, Nucleus's conversation on Claude Code. */
  function watched(
    list: WorkspaceSummary[],
    over: {
      hive?: boolean;
      limits?: boolean;
      groups?: Partial<typeof ALL_OFF>;
      agent?: 'claude' | 'codex';
      now?: () => Date;
    } = {},
  ) {
    // A copy: `setWorkspaces` changes the list it was given.
    const fake = fakes({ workspaces: [...list], merges: [] });
    const { agent = 'claude', hive = true, limits = true, now } = over;
    const { groups = { agents: true } } = over;
    const services: McpServices = {
      ...fake.services,
      nucleus: {
        exportActivity: () => Promise.reject(new Error('not asked')),
        conversation: () =>
          Promise.resolve({
            agent,
            ...(agent === 'claude' ? { sessionId: 's-1' } : {}),
            started: '2026-12-30T00:10:00.000Z',
          }),
      },
      orchestrator: {
        limits: () => Promise.resolve(limits),
        groups: () => Promise.resolve({ ...ALL_OFF, ...groups }),
        hive: () => Promise.resolve(null),
        paused: () => Promise.resolve(null),
        lands: () => 'queue',
        restarts: () => 1,
      },
    };
    const mcp = server(services, {
      ...ALPHA_CEPH,
      hive: () => Promise.resolve(hive),
      minuteMs: 60,
      pollMs: 5,
      ...(now ? { now } : {}),
    });
    return { ...fake, mcp };
  }

  const WORKS = [driven('fix/a', { step: 'checking' }), stuck('fix/b')];
  /** A conversation told of what there is: only Hive's work is left to wait for. */
  const told = async (list: WorkspaceSummary[], over?: Parameters<typeof watched>[1]) => {
    const w = watched(list, over);
    await call(w.mcp, 'workspaces', {}, NUCLEUS);
    return w;
  };

  it('asks for a wait while Hive works on a workspace and none runs', async () => {
    const { mcp } = await told(WORKS);
    const { ask } = await mcp.watch('s-1', false);
    expect(ask).toContain('Hive works on fix/a (checking)');
    expect(ask).toContain('Call wait now, without minutes, then end your turn');
    expect(ask).not.toContain('fix/b');
  });

  it('counts a stopped one a tool just gave work: Hive takes it up a moment later', async () => {
    // Its agent can read as working while Hive cannot see its turn: that alone is no news to come.
    const works = { agent: { state: 'working', kind: 'claude' } } as const;
    const list = [
      driven('fix/a', { step: 'stuck', stop: 'unseen', stopped: STOPPED }, works),
      driven('fix/b', { step: 'stuck', stop: 'asked', stopped: STOPPED }, works),
    ];
    let now = new Date('2026-12-30T06:00:00.000Z');
    const w = await told(list, { now: () => now });
    expect(await w.mcp.watch('s-1', false)).toEqual({});
    await call(w.mcp, 'reply', { branch: 'fix/b', text: 'Use the second one.' }, NUCLEUS);
    const { ask } = await w.mcp.watch('s-1', false);
    expect(ask).toContain('Hive works on fix/b (started again)');
    expect(ask).not.toContain('fix/a');
    // Stopped once more, and told of it: nothing is to come.
    w.setWorkspaces([
      driven('fix/a', { step: 'stuck', stop: 'unseen', stopped: STOPPED }, works),
      driven('fix/b', { step: 'stuck', stop: 'asked', stopped: '2026-12-30T06:00:30.000Z' }, works),
    ]);
    await call(w.mcp, 'workspaces', {}, NUCLEUS);
    expect(await w.mcp.watch('s-1', false)).toEqual({});
    // Hive did not take it up: it is not waited for all night.
    w.setWorkspaces(list);
    await call(w.mcp, 'workspaces', {}, NUCLEUS);
    now = new Date('2026-12-30T06:02:00.000Z');
    expect(await w.mcp.watch('s-1', false)).toEqual({});
  });

  it('asks nothing when nothing is to come, or it is not Alpha Ceph as orchestrator', async () => {
    const quiet: [string, Parameters<typeof told>, string?][] = [
      ['nothing Hive works on', [[stuck('fix/b'), driven('fix/c', { step: 'landed' })]]],
      ['Hive off', [WORKS, { hive: false }]],
      ['no group on', [WORKS, { groups: {} }]],
      ['Codex', [WORKS, { agent: 'codex' }]],
      ["another session's hook", [WORKS], 's-2'],
      [
        'one that waits for the person alone',
        [
          [
            driven('fix/a', {
              step: 'writing',
              pause: { reason: 'trust', pauseAt: 90, since: STOPPED },
            }),
          ],
        ],
      ],
    ];
    for (const [what, args, session = 's-1'] of quiet) {
      const { mcp } = await told(...args);
      expect(await mcp.watch(session, false), what).toEqual({});
    }
  });

  it('asks for the wait without limits too, whatever the groups say (NU12, decision 1395)', async () => {
    const free = await told(WORKS, { limits: false, groups: {} });
    expect((await free.mcp.watch('s-1', false)).ask).toContain('Call wait now');
    const held = await told(WORKS, { limits: true, groups: {} });
    expect(await held.mcp.watch('s-1', false)).toEqual({});
  });

  it('asks nothing while a wait of its runs, whoever else waits', async () => {
    const w = await told(WORKS);
    const theirs = call(w.mcp, 'wait', { minutes: 1 }, THEIRS);
    expect((await w.mcp.watch('s-1', false)).ask).toBeDefined();
    const own = call(w.mcp, 'wait', { minutes: 1 }, NUCLEUS);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(await w.mcp.watch('s-1', false)).toEqual({});
    await Promise.all([own, theirs]);
    expect((await w.mcp.watch('s-1', false)).ask).toBeDefined();
  });

  it('forgets a wait whose client is gone, and tells it nothing', async () => {
    const w = await told(WORKS);
    const gone = new AbortController();
    const own = w.mcp.handle(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'wait', arguments: {} } },
      NUCLEUS,
      gone.signal,
      PEER,
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
    gone.abort();
    await own;
    w.setWorkspaces([stuck('fix/a'), stuck('fix/b')]);
    const { ask } = await w.mcp.watch('s-1', false);
    expect(ask).toContain('Hive has news you were not told of: fix/a.');
  });

  it('names what it was not told of, though nothing else runs', async () => {
    const { mcp } = watched([stuck('fix/b')]);
    const { ask } = await mcp.watch('s-1', false);
    expect(ask).toContain('Hive has news you were not told of: fix/b.');
    expect(ask).toContain('Call wait now, without minutes: it answers at once');
    // The question tells it nothing itself.
    expect((await mcp.watch('s-1', false)).ask).toBe(ask);
  });

  it('asks once for each wait that is missing: again in one turn only once a wait came', async () => {
    const w = await told(WORKS);
    // The person's own Stop hook may have kept the turn going first: asked all the same.
    expect((await w.mcp.watch('s-1', true)).ask).toBeDefined();
    expect(await w.mcp.watch('s-1', true)).toEqual({});
    expect(await w.mcp.watch('s-1', true)).toEqual({});
    // A turn of its own: asked again.
    expect((await w.mcp.watch('s-1', false)).ask).toBeDefined();
    // It waited, heard of a stop and ends the same turn with nothing waiting: asked again, once.
    w.setWorkspaces([stuck('fix/a'), stuck('fix/b'), driven('fix/c', { step: 'writing' })]);
    await call(w.mcp, 'wait', {}, NUCLEUS);
    expect((await w.mcp.watch('s-1', true)).ask).toContain('Hive works on fix/c (writing)');
    expect(await w.mcp.watch('s-1', true)).toEqual({});
  });

  it('lets the turn end when Symbiote cannot say', async () => {
    const w = await told(WORKS);
    const broken = server(
      {
        ...w.services,
        nucleus: {
          exportActivity: () => Promise.reject(new Error('no')),
          conversation: () => Promise.reject(new Error('no')),
        },
      },
      { ...ALPHA_CEPH, ...HIVE_ON },
    );
    expect(await broken.watch('s-1', false)).toEqual({});
  });

  describe('how long it waits, and what its description says', () => {
    const waitOf = async (mcp: Mcp, caller: Parameters<typeof call>[3] = NUCLEUS) => {
      const { result } = (await mcp.handle(
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        caller,
        undefined,
        PEER,
      )) as {
        result: {
          tools: { name: string; description: string; inputSchema: { properties: unknown } }[];
        };
      };
      const tool = result.tools.find((t) => t.name === 'wait');
      if (!tool) throw new Error('no wait');
      return { words: tool.description, minutes: (tool.inputSchema.properties as Minutes).minutes };
    };
    interface Minutes {
      minutes: { maximum: number };
    }

    it('is 25 minutes for Alpha Ceph on Claude Code, told to keep one running; 10 for the others', async () => {
      const own = await waitOf(watched(WORKS).mcp);
      expect(own.minutes).toMatchObject({ minimum: 1, maximum: 25 });
      expect(own.words).toContain('(25 at most)');
      expect(own.words).toContain('at once with what this conversation was not told of');
      expect(own.words).toContain('While Hive works on a workspace, keep one running');
      expect(own.words).not.toContain('Only when the person asked');
      // Codex holds a tool's call 11 minutes; its calls are never proven its own.
      const codex = await waitOf(watched(WORKS, { agent: 'codex' }).mcp);
      expect(codex.minutes.maximum).toBe(10);
      expect(codex.words).toContain('(10 at most)');
      const agent = await waitOf(watched(WORKS).mcp, THEIRS);
      expect(agent.minutes.maximum).toBe(10);
      expect(agent.words).toContain('Hive stopped a workspace');
      expect(agent.words).toContain('Only when the person asked to watch.');
      expect(agent.words).not.toContain('keep one running');
      // No group on: it acts on nothing by itself, and watches when asked.
      const none = await waitOf(watched(WORKS, { groups: {} }).mcp);
      expect(none.words).toContain('Only when the person asked to watch.');
    });

    it('is as before with Hive off', async () => {
      const off = await waitOf(watched(WORKS, { hive: false }).mcp);
      expect(off).toEqual(await waitOf(server(fakes().services)));
    });

    it('takes what it lists, and says no more than it takes', async () => {
      const { mcp } = await told(WORKS);
      expect((await call(mcp, 'wait', { minutes: 1 }, NUCLEUS)).value).toEqual({
        changed: [],
        waited: 1,
      });
      expect(await call(mcp, 'wait', { minutes: 26 }, NUCLEUS)).toMatchObject({
        isError: true,
        text: 'minutes: from 1 to 25',
      });
      expect(await call(mcp, 'wait', { minutes: 11 }, THEIRS)).toMatchObject({
        isError: true,
        text: 'minutes: from 1 to 10',
      });
    });

    it("is in the instructions of Alpha Ceph's own process", async () => {
      const said = async (over?: Parameters<typeof watched>[1]) =>
        (
          (await watched(WORKS, over).mcp.handle(
            { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
            NUCLEUS,
            undefined,
            PEER,
          )) as { result: { instructions: string } }
        ).result.instructions;
      const words = 'While Hive works on a workspace, keep one wait running';
      expect(await said()).toContain(words);
      expect(await said({ groups: {} })).not.toContain(words);
      expect(await said({ hive: false })).not.toContain(words);
    });
  });
});

describe('a message while Hive checks or reviews a workspace (decision 1377)', () => {
  const started = '2026-12-30T05:00:00.000Z';
  /** The time the call is made: 12 minutes and 5 seconds into what runs. */
  const at = { ...HIVE_ON, now: () => new Date('2026-12-30T05:12:05.000Z') };
  const checks = () =>
    driven('fix/a', {
      step: 'checking',
      live: { kind: 'check', started, commands: ['make test'], step: 0, since: started, done: [] },
    });
  const sent = (calls: unknown[][]) => calls.filter((c) => c[0] === 'reply').map((c) => c[1]);
  const message = { branch: 'fix/a', text: 'And the footer' };

  it('is refused, with how long that has run and what a message does to it; sent with stop: true', async () => {
    const { services, calls } = fakes({ workspaces: [checks()] });
    const mcp = server(services, at);
    expect(await call(mcp, 'reply', message)).toMatchObject({
      isError: true,
      text: "Hive's check of fix/a has run for 12 min 5 s: a message would stop it, and Hive would check the work anew after the agent's turn. Send it once the check is over, or now with stop: true",
    });
    expect(sent(calls)).toEqual([]);
    expect((await call(mcp, 'reply', { ...message, stop: true })).isError).toBe(false);
    expect(sent(calls)).toEqual([{ ...message, by: 'nucleus', stop: true }]);
  });

  it('is refused while its reviewer runs too, from any agent; not once nothing runs', async () => {
    const reviews = driven('fix/a', { step: 'reviewing', live: { kind: 'review', started } });
    const other = { via: 'mcp', client: 'codex' } as const;
    const during = fakes({ workspaces: [reviews] });
    expect((await call(server(during.services, at), 'reply', message, other)).text).toMatch(
      /^Hive's review of fix\/a has run for 12 min 5 s/,
    );
    expect(sent(during.calls)).toEqual([]);
    for (const w of [driven('fix/a', { step: 'writing' }), stuck('fix/a')]) {
      const { services, calls } = fakes({ workspaces: [w] });
      expect((await call(server(services, at), 'reply', message)).isError).toBe(false);
      expect(sent(calls)).toHaveLength(1);
    }
  });

  it('is sent as before with Hive off: the workspace is not even read', async () => {
    const { services, calls } = fakes({ workspaces: [checks()] });
    let lists = 0;
    const list = services.workspaces?.list;
    if (services.workspaces && list) {
      services.workspaces = {
        ...services.workspaces,
        list: () => {
          lists += 1;
          return list();
        },
      };
    }
    const off = server(services, { ...at, hive: () => Promise.resolve(false) });
    expect((await call(off, 'reply', message)).isError).toBe(false);
    expect(sent(calls)).toEqual([{ ...message, by: 'nucleus' }]);
    expect(lists).toBe(0);
  });
});

describe("the times in the tools' answers (decision 1379)", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it("are the machine's clock's, with its offset then", () => {
    const at = (tz: string, iso: string) => {
      process.env.TZ = tz;
      return localTime(iso);
    };
    expect(at('Europe/Bucharest', STOPPED)).toBe('2026-12-30T07:20:10+02:00');
    expect(at('Europe/Bucharest', '2026-07-01T22:30:00Z')).toBe('2026-07-02T01:30:00+03:00');
    expect(at('America/St_Johns', STOPPED)).toBe('2026-12-30T01:50:10-03:30');
    expect(at('UTC', STOPPED)).toBe('2026-12-30T05:20:10+00:00');
    // The same instant: an input that takes a time reads either.
    expect(Date.parse(at('America/St_Johns', STOPPED))).toBe(
      Date.parse('2026-12-30T05:20:10.000Z'),
    );
    expect(at('Europe/Bucharest', '2026-13-99T99:99:99Z')).toBe('2026-13-99T99:99:99Z');
  });

  it('while Hive is on, wherever an answer has one; never inside words', async () => {
    process.env.TZ = 'Europe/Bucharest';
    const note = `since ${STOPPED} its check fails`;
    const list = [stuck('fix/a', { note }), workspace('feature/b', 'ready', { merged: true })];
    const { services } = fakes({ workspaces: list });
    const mcp = server(services, HIVE_ON);
    const { value } = await call(mcp, 'workspaces');
    expect(rows(value)[0]).toMatchObject({
      created: '2026-10-25T12:00:00+02:00',
      hive: { stopped: '2026-12-30T07:20:10+02:00', note },
    });
    // What an asked tool did, once confirmed.
    const pending = call(mcp, 'clean_workspace', { branch: 'feature/b' });
    await mcp.answer({ id: await askOf(mcp), yes: true });
    expect((await pending).value).toEqual({ finished: '2026-10-25T13:00:00+02:00' });
  });

  it('are as they were with Hive off', async () => {
    process.env.TZ = 'Europe/Bucharest';
    const { services } = fakes({ workspaces: [workspace('fix/c', 'working')] });
    const { value } = await call(server(services), 'workspaces');
    expect(rows(value)[0]?.created).toBe('2026-10-25T10:00:00.000Z');
  });
});
