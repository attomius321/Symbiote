import type { HivePause, McpCaller, NucleusActivityLine } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { HiveFacts } from '../src/orchestrator.js';
import { ALL_OFF } from '../src/orchestrator.js';
import { ASKS, MCP_TOOLS } from '../src/mcp-tools.js';
import { HEAD, NUCLEUS, entry, workspace, type Mcp } from './mcp-fakes.js';
import {
  AT_ONCE,
  FORGED,
  PEER,
  READY,
  STOPPED,
  asked,
  callOver,
  setup,
} from './mcp-orchestrated.js';

// Alpha Ceph without limits (NU12, decisions 1395, 1400): while Hive is on and the person keeps no
// limits on it, every call proven its own goes at once. Within Hive's own way it does what it did as
// orchestrator; past a limit, what the person's Confirm would have done, and says which limit.

const free = (over: Parameters<typeof setup>[0] = {}) =>
  setup({ limits: false, groups: ALL_OFF, ...over });

const confirms = (lines: NucleusActivityLine[]) =>
  lines.flatMap((l) => ('kind' in l && l.kind === 'confirm' ? [l] : []));

const facts = (more: Partial<HiveFacts>) => ({ 'fix/a': { ...STOPPED, ...more } });

const PAUSED: HivePause = {
  reason: 'usage',
  pauseAt: 90,
  percent: 93,
  until: '2026-11-15T20:00:00.000Z',
  since: '2026-11-15T15:00:00.000Z',
};

describe('within Hive’s own way', () => {
  it('acts at once with every group off, as it did with its group on, and records why', async () => {
    for (const [name, args, , merges] of AT_ONCE) {
      const { mcp, lines } = free({ merges });
      const done = await callOver(mcp, name, args);
      expect(done.isError, `${name}: ${done.text}`).toBe(false);
      expect(done.value, name).toMatchObject({ withoutConfirm: 'no-limits' });
      expect(done.value, name).not.toHaveProperty('past');
      expect(mcp.asks().asks).toEqual([]);
      const [skipped] = confirms(lines);
      expect(skipped).toMatchObject({ tool: name, stage: 'skipped', why: 'no-limits' });
      expect(skipped).not.toHaveProperty('past');
    }
  });

  it('queues an approval as Hive’s, so Hive’s landing rules hold', async () => {
    const { mcp, calls } = free({ merges: [] });
    await callOver(mcp, 'finish_review', { branch: 'fix/a', event: 'approve', summary: 'Good' });
    expect(calls).toContainEqual(['enqueue', { branch: 'fix/a', into: 'main', by: 'hive' }]);
  });
});

describe('past a limit it acts too, and says which', () => {
  const approve = { branch: 'fix/a', event: 'approve', summary: 'Good' };
  const queued = { branch: 'fix/a', into: 'main' };
  /** The call, what it went past, and what the services were asked: the Confirm's own act. */
  const PAST: [string, Record<string, unknown>, string, Parameters<typeof setup>[0], unknown[]][] =
    [
      [
        'restart_agent',
        { branch: 'fix/a' },
        'Hive is driving fix/a (writing): it starts its agent itself',
        { facts: facts({ step: 'writing' }) },
        ['startAgent', 'fix/a'],
      ],
      [
        'restart_agent',
        { branch: 'fix/a' },
        'Hive stopped fix/a for its budget ran out',
        { facts: facts({ stops: ['budget'] }) },
        ['startAgent', 'fix/a'],
      ],
      [
        'restart_agent',
        { branch: 'feature/normal' },
        "feature/normal is not a workspace Hive drives (started in normal mode, or no workspace's)",
        {},
        ['startAgent', 'feature/normal'],
      ],
      [
        'finish_review',
        approve,
        "Hive's check has not passed at fix/a's tip bbbbbbb (it passed at fffffff)",
        { facts: facts({ checked: 'f'.repeat(40) }) },
        ['enqueue', queued],
      ],
      [
        'queue_merge',
        { branch: 'fix/a' },
        "Hive's running reviewer asked for changes at bbbbbbb",
        { facts: facts({ review: { at: HEAD, verdict: 'changes' } }) },
        ['enqueue', queued],
      ],
      [
        'remove_merge',
        { id: 'm1' },
        "fix/a's merge is queued: only a failed or landed one goes out at once",
        { merges: [entry({ state: 'queued' })] },
        ['remove', 'm1'],
      ],
      [
        'merge_resolution',
        { id: 'm1', approve: true },
        "the resolution's check failed",
        {
          merges: [
            entry({
              state: 'needs-you',
              resolution: { agent: 'claude', regions: [{ path: 'a.ts', line: 3 }] },
              check: { commands: ['pnpm check'], ok: false },
            } as Parameters<typeof entry>[0]),
          ],
        },
        ['approve', 'm1'],
      ],
      [
        'clean_workspace',
        { branch: 'fix/a', unmerged: true },
        'unmerged: true cleans up work that is not merged',
        { merged: false },
        ['clean', { branch: 'fix/a', unmerged: true }],
      ],
      [
        'clean_workspace',
        { branch: 'feature/normal' },
        "feature/normal is not a workspace Hive drives (started in normal mode, or no workspace's)",
        {},
        ['clean', { branch: 'feature/normal' }],
      ],
    ];

  it.each(PAST)('%s %j: %s', async (name, args, past, over, act) => {
    const { mcp, calls, lines } = free(over);
    const done = await callOver(mcp, name, args);
    expect(done.isError, done.text).toBe(false);
    expect(done.value).toMatchObject({ withoutConfirm: 'no-limits', past });
    expect(calls).toContainEqual(act);
    expect(mcp.asks().asks).toEqual([]);
    expect(confirms(lines)[0]).toMatchObject({ stage: 'skipped', why: 'no-limits', past });
  });

  it('starts an agent again as often as it takes: Restarts without you is a limit of the groups', async () => {
    const { mcp } = free({ restarts: 0, facts: facts({ stops: ['rounds', 'rounds', 'rounds'] }) });
    const done = await callOver(mcp, 'restart_agent', { branch: 'fix/a' });
    expect(done.value).toMatchObject({ withoutConfirm: 'no-limits' });
    expect(done.value).not.toHaveProperty('past');
  });

  it('starts one while Hive’s usage pause holds, as the person’s own click would', async () => {
    const { mcp, calls } = free({ paused: PAUSED });
    const done = await callOver(mcp, 'restart_agent', { branch: 'fix/a' });
    expect(done.isError, done.text).toBe(false);
    expect(done.value?.past).toContain("Hive's usage pause holds");
    expect(calls).toContainEqual(['startAgent', 'fix/a']);
  });

  it('runs a check a second time at one commit, and says it had', async () => {
    const { mcp, calls } = free({ merges: [entry({ state: 'failed' })] });
    expect((await callOver(mcp, 'recheck_merge', { id: 'm1' })).value).not.toHaveProperty('past');
    expect((await callOver(mcp, 'recheck_merge', { id: 'm1' })).value).toMatchObject({
      past: 'Alpha Ceph ran its check again once already at bbbbbbb',
    });
    expect(calls.filter(([method]) => method === 'recheck')).toHaveLength(2);
  });

  it('cleans up several at once, the ones past its limit with the rest', async () => {
    const workspaces = [
      workspace('fix/merged', 'stopped', {
        merged: true,
        hive: { step: 'landed', round: 1, rounds: 5 },
      }),
      workspace('feature/normal', 'stopped', { merged: true }),
    ];
    const { mcp, calls } = free({
      workspaces,
      facts: { 'fix/merged': { step: 'landed', stops: [] } },
    });
    const branches = ['fix/merged', 'feature/normal'];
    const done = await callOver(mcp, 'clean_workspace', { branches });
    expect(done.value).toMatchObject({
      results: branches.map((branch) => ({ branch, outcome: 'cleaned' })),
      withoutConfirm: 'no-limits',
      past: "feature/normal is not a workspace Hive drives (started in normal mode, or no workspace's)",
    });
    expect(calls.filter(([method]) => method === 'clean')).toHaveLength(2);
    expect(mcp.asks().asks).toEqual([]);
  });

  it('starts an issue kept for the person or the queue, told of what keeps it', async () => {
    const keptIssue = ['Issue #12 is held for the person: it holds hidden text'];
    const { mcp, calls, lines } = free({ keptIssue });
    const done = await callOver(mcp, 'start_from_issue', { number: 12 });
    expect(done.isError, done.text).toBe(false);
    expect(done.value).toMatchObject({ withoutConfirm: 'no-limits', past: keptIssue[0] });
    expect(calls).toContainEqual(['startFromIssue', 12, { by: 'nucleus', past: keptIssue }]);
    expect(confirms(lines)[0]).toMatchObject({ why: 'no-limits', past: keptIssue[0] });
    // Nothing keeps it, or the person keeps limits: a start of Hive's, as before.
    for (const over of [{}, { limits: true, keptIssue }]) {
      const plain = free(over);
      const started = await callOver(plain.mcp, 'start_from_issue', { number: 12 });
      expect(started.value).toMatchObject({ withoutConfirm: 'hive' });
      expect(started.value).not.toHaveProperty('past');
      expect(plain.calls).toContainEqual(['startFromIssue', 12, { by: 'nucleus' }]);
    }
  });

  it('sets a new project up at once: a tool that has no group', async () => {
    const ran: unknown[] = [];
    const project = { id: 'new', name: 'atlas', branch: 'main', author: 'Ada <ada@example.com>' };
    const { mcp } = free({
      more: {
        setup: {
          missing: () => Promise.resolve({ commit: true, origin: true }),
          read: () =>
            Promise.resolve({ ...project, first: { count: 1, files: ['a.ts'], leftOut: [] } }),
          account: () => Promise.resolve({ login: 'ada' }),
          run: (request: unknown) => {
            ran.push(request);
            return Promise.resolve({ commit: { sha: 'c'.repeat(40), files: 1 } });
          },
        } as unknown as NonNullable<NonNullable<Parameters<typeof setup>[0]>['more']>['setup'],
      },
    });
    const done = await callOver(mcp, 'set_up_repository', {});
    expect(done.isError, done.text).toBe(false);
    expect(done.value).toMatchObject({ withoutConfirm: 'no-limits' });
    expect(ran).toHaveLength(1);
  });
});

describe('only its own calls, only while Hive is on, only without limits', () => {
  it('asks a call that is not proven its own, whatever the groups, and says why', async () => {
    for (const [name, args, , merges] of AT_ONCE) {
      const { ask } = await asked(free({ proof: FORGED, merges }).mcp, name, args);
      expect(ask?.because, name).toBe(`Not from Alpha Ceph's own process: ${FORGED.why}`);
    }
  });

  it('asks the person’s own agents, and Nucleus with Hive off, as before', async () => {
    const agent: McpCaller = { via: 'mcp', client: 'claude-code', folder: '/w/fix-a' };
    const other = await asked(free({ merges: READY }).mcp, 'land_merge', { id: 'm1' }, agent);
    expect(other.ask).not.toHaveProperty('because');
    const off = await asked(free({ merges: READY, hive: false }).mcp, 'land_merge', { id: 'm1' });
    expect(off.ask).not.toHaveProperty('because');
  });

  it('asks when the person’s switch cannot be read: limits hold', async () => {
    const { mcp, limitsFail } = free({ merges: READY });
    limitsFail();
    expect((await asked(mcp, 'land_merge', { id: 'm1' })).ask).toBeDefined();
  });
});

describe('what it is told', () => {
  async function texts(mcp: Mcp) {
    const ask = async (method: string) =>
      (
        (await mcp.handle(
          { jsonrpc: '2.0', id: 1, method, params: {} },
          NUCLEUS,
          undefined,
          PEER,
        )) as {
          result: { instructions: string; tools: { name: string; description: string }[] };
        }
      ).result;
    const { tools } = await ask('tools/list');
    return {
      instructions: (await ask('initialize')).instructions,
      of: (name: string) => tools.find((t) => t.name === name)?.description ?? '',
      tools,
    };
  }

  it('says that every tool acts at once, and of each what Hive’s own limit would be', async () => {
    const { instructions, of, tools } = await texts(free().mcp);
    expect(instructions).toContain(
      "Every tool acts at once, without the person's Confirm: Hive mode is on, and they keep no limits on Alpha Ceph.",
    );
    expect(instructions).not.toMatch(/waits? for the person's Confirm/);
    const asking = MCP_TOOLS.filter((t) => t.asks && tools.some((l) => l.name === t.name));
    expect(asking.length).toBeGreaterThan(8);
    for (const { name } of asking) {
      expect(of(name), name).not.toContain(ASKS.trim());
      expect(of(name), name).toContain("at once, without the person's Confirm");
    }
    expect(of('land_merge')).toContain(
      "Acts at once, without the person's Confirm: Hive mode is on, and they keep no limits on Alpha Ceph. Hive's own way is for a ready merge of a workspace Hive drives; past it, the answer's `past` says what it went past.",
    );
    // Neither the queue nor a hold refuses it an issue: only what refuses the person's click too.
    expect(of('start_from_issue')).toContain(
      'Refused with Hive off, for an issue not taken, or with a workspace open.',
    );
    expect(of('start_from_issue')).toContain(
      "Hive's own way is for an issue neither held for the person nor in Hive's issue queue;",
    );
    // The person's count of restarts is a limit of the groups: nothing of it here.
    expect(of('restart_agent')).not.toMatch(/\{times\}|once for each|twice/);
  });

  it('says what it said before to a call not proven, and with Hive off', async () => {
    for (const over of [{ proof: FORGED }, { hive: false }]) {
      const now = await texts(free(over).mcp);
      const before = await texts(setup({ ...over, groups: ALL_OFF }).mcp);
      expect(now.tools).toEqual(before.tools);
      expect(now.instructions).toBe(before.instructions);
    }
  });
});
