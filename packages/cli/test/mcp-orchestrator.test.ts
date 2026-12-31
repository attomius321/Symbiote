import type { HivePause, McpCaller, NucleusActivityLine, OrchestratorGroups } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { McpServices } from '../src/mcp-context.js';
import type { Proof } from '../src/nucleus-proof.js';
import type { HiveFacts } from '../src/orchestrator.js';
import { ALL_OFF } from '../src/orchestrator.js';
import { ASKS } from '../src/mcp-tools.js';
import { HEAD, NUCLEUS, askOf, entry, fakes, server, workspace, type Mcp } from './mcp-fakes.js';

// Alpha Ceph as orchestrator (NU10, decisions 1118–1128): while Hive is on, a tool of a group the
// person turned on goes without a Confirm, only for a call proven to come from Alpha Ceph's own
// process, on a workspace Hive drives, within the tool's limit. Anyone else's call still asks.

const ALL_ON: OrchestratorGroups = {
  agents: true,
  merges: true,
  verdicts: true,
  cleanups: true,
  marks: true,
};
const PROVEN: Proof = { proven: true, pid: 100, bridge: 101, session: 's-1' };
const FORGED: Proof = {
  proven: false,
  why: "the call came from pid 200 (node mcp-stdio.js --as nucleus), not from Alpha Ceph's bridge (pid 101)",
};
/** Hive stopped fix/a after its rounds, at the commit its check passed on. */
const STOPPED: HiveFacts = { step: 'stuck', checked: HEAD, stops: ['rounds'] };
const PEER = { remotePort: 50001, localPort: 45005 };

function setup(
  over: {
    groups?: OrchestratorGroups;
    hive?: boolean;
    proof?: Proof;
    facts?: Record<string, HiveFacts>;
    paused?: HivePause | null;
    lands?: 'queue' | 'request';
    /** Settings' restarts for each kind of stop (decision 1359): 1 unless given. */
    restarts?: number;
    merged?: boolean;
    merges?: Parameters<typeof fakes>[0] extends infer O
      ? O extends { merges?: infer M }
        ? M
        : never
      : never;
    withoutConfirm?: 'setting' | 'hive';
  } = {},
) {
  const { services, calls, setQueue } = fakes({
    workspaces: [
      workspace('fix/a', 'stopped', { merged: over.merged ?? false }),
      workspace('feature/normal', 'stopped', { merged: true }),
    ],
    ...(over.merges ? { merges: over.merges } : {}),
  });
  const lines: NucleusActivityLine[] = [];
  const facts = over.facts ?? { 'fix/a': STOPPED };
  const withOrchestrator: McpServices = {
    ...services,
    orchestrator: {
      groups: () => Promise.resolve(over.groups ?? ALL_ON),
      hive: (branch) => Promise.resolve(facts[branch] ?? null),
      paused: () => Promise.resolve(over.paused ?? null),
      lands: () => over.lands ?? 'queue',
      restarts: () => over.restarts ?? 1,
    },
  };
  const hive = over.hive ?? true;
  const mcp = server(withOrchestrator, {
    record: (line) => void lines.push(line),
    hive: () => Promise.resolve(hive),
    withoutConfirm: () =>
      Promise.resolve(over.withoutConfirm ?? (hive ? ('hive' as const) : undefined)),
    prove: () => Promise.resolve(over.proof ?? PROVEN),
  });
  return { mcp, calls, lines, setQueue };
}

let ids = 0;
/** A call over a connection, as `/api/mcp` hands it: the proof reads its peer. */
async function callOver(
  mcp: Mcp,
  name: string,
  args: Record<string, unknown> = {},
  caller: McpCaller = NUCLEUS,
) {
  const answer = (await mcp.handle(
    { jsonrpc: '2.0', id: ++ids, method: 'tools/call', params: { name, arguments: args } },
    caller,
    undefined,
    PEER,
  )) as { result: { content: { text: string }[]; isError?: boolean } };
  const text = answer.result.content.map((c) => c.text).join('');
  let value: Record<string, unknown> | undefined;
  try {
    value = JSON.parse(text) as Record<string, unknown>;
  } catch {
    value = undefined;
  }
  return { text, isError: answer.result.isError === true, value };
}

/** The call's ask once held, then declined: what it said and why it asked. */
async function asked(mcp: Mcp, name: string, args: Record<string, unknown>, caller?: McpCaller) {
  const pending = callOver(mcp, name, args, caller);
  const id = await askOf(mcp);
  const ask = mcp.asks().asks.find((a) => a.id === id);
  await mcp.answer({ id, yes: false });
  const done = await pending;
  return { ask, done };
}

/** fix/a's merge, ready: what the merge actions act on. */
const READY = [entry({ state: 'ready' })];

/**
 * Each orchestrated tool, with arguments its limit lets go at once in `setup`'s defaults, and the
 * queue it needs: an approval or a queueing of fix/a, none of its own.
 */
const AT_ONCE: [string, Record<string, unknown>, string, ReturnType<typeof entry>[]][] = [
  ['restart_agent', { branch: 'fix/a' }, 'agents', []],
  ['finish_review', { branch: 'fix/a', event: 'comment', summary: 'Read it' }, 'verdicts', []],
  ['finish_review', { branch: 'fix/a', event: 'approve', summary: 'Good' }, 'verdicts', []],
  ['queue_merge', { branch: 'fix/a' }, 'merges', []],
  ['land_merge', { id: 'm1' }, 'merges', READY],
  ['retry_merge', { id: 'm1' }, 'merges', READY],
  ['recheck_merge', { id: 'm1' }, 'merges', READY],
];

describe('Alpha Ceph as orchestrator: its own calls act at once (NU10, decision 1122)', () => {
  it('acts at once on a workspace Hive stopped, for each group the person turned on, and records it', async () => {
    for (const [name, args, group, merges] of AT_ONCE) {
      const { mcp, lines } = setup({ merges });
      const done = await callOver(mcp, name, args);
      expect(done.isError, `${name}: ${done.text}`).toBe(false);
      expect(done.value).toMatchObject({ withoutConfirm: 'orchestrator' });
      expect(mcp.asks().asks).toEqual([]);
      const skipped = lines.find((l) => 'kind' in l && l.kind === 'confirm');
      expect(skipped).toMatchObject({ tool: name, stage: 'skipped', why: 'orchestrator', group });
    }
  });

  it("queues an approval as Hive's, so Hive's landing rules hold (decision 1125)", async () => {
    const { mcp, calls } = setup({ merges: [] });
    await callOver(mcp, 'finish_review', { branch: 'fix/a', event: 'approve', summary: 'Good' });
    expect(calls).toContainEqual(['enqueue', { branch: 'fix/a', into: 'main', by: 'hive' }]);
  });

  it('cleans up a merged workspace Hive drives at once; removes a failed merge; answers a resolution whose check passed', async () => {
    const merged = setup({ merged: true });
    expect(
      (await callOver(merged.mcp, 'clean_workspace', { branch: 'fix/a' })).value,
    ).toMatchObject({ withoutConfirm: 'orchestrator' });
    expect(merged.calls).toContainEqual(['clean', { branch: 'fix/a' }]);
    const failed = setup({ merges: [entry({ state: 'failed' })] });
    expect((await callOver(failed.mcp, 'remove_merge', { id: 'm1' })).value).toMatchObject({
      removed: 'm1',
      withoutConfirm: 'orchestrator',
    });
    const resolved = setup({
      merges: [
        entry({
          state: 'needs-you',
          resolution: { agent: 'claude', regions: [{ path: 'a.ts', line: 3 }] },
          check: { commands: ['pnpm check'], ok: true },
        } as Parameters<typeof entry>[0]),
      ],
    });
    expect(
      (await callOver(resolved.mcp, 'merge_resolution', { id: 'm1', approve: true })).value,
    ).toMatchObject({ withoutConfirm: 'orchestrator' });
  });
});

describe('the same calls from anyone else ask (decision 1118)', () => {
  it("asks a call not proven Alpha Ceph's own, for every tool, and says why on the Confirm", async () => {
    for (const [name, args, , merges] of AT_ONCE) {
      const { mcp, lines } = setup({ proof: FORGED, merges });
      const { ask, done } = await asked(mcp, name, args);
      expect(ask?.because).toBe(`Not from Alpha Ceph's own process: ${FORGED.why}`);
      expect(done.isError).toBe(true);
      expect(lines.find((l) => 'stage' in l && l.stage === 'asked')).toMatchObject({
        because: `Not from Alpha Ceph's own process: ${FORGED.why}`,
      });
    }
  });

  it("asks the person's own agents through symbiote mcp, proven or not", async () => {
    const { mcp } = setup({ merges: [entry({ state: 'ready' })] });
    const agent: McpCaller = { via: 'mcp', client: 'claude-code', folder: '/w/fix-a' };
    const { ask } = await asked(mcp, 'land_merge', { id: 'm1' }, agent);
    expect(ask).toBeDefined();
    expect(ask).not.toHaveProperty('because');
  });

  it('asks as before with Hive off or the group off: no reason added (decision 1122)', async () => {
    for (const over of [{ hive: false }, { groups: ALL_OFF }]) {
      const { mcp, lines } = setup({ ...over, merges: [entry({ state: 'ready' })] });
      const { ask } = await asked(mcp, 'land_merge', { id: 'm1' });
      expect(ask).not.toHaveProperty('because');
      expect(lines.find((l) => 'stage' in l && l.stage === 'asked')).not.toHaveProperty('because');
    }
  });
});

describe("each tool's limit (decisions 1123, 1124)", () => {
  /** What the ask said, for a call that asks although proven and its group on. */
  const because = async (over: Parameters<typeof setup>[0], name: string, args: object) =>
    (await asked(setup(over).mcp, name, args as Record<string, unknown>)).ask?.because;

  it("asks for a workspace started in normal mode, and for a branch that is no workspace's", async () => {
    expect(
      await because({ merged: true }, 'clean_workspace', { branch: 'feature/normal' }),
    ).toContain('not a workspace Hive drives');
  });

  it('restarts as often for each kind of stop as Settings says, then asks and names the setting (decision 1370)', async () => {
    const stopped = (stops: HiveFacts['stops']) => ({
      'fix/a': { step: 'stuck' as const, stops },
    });
    const restart = { branch: 'fix/a' };
    // The third stop of a kind, with three restarts set: at once, as the first and the second.
    for (const stops of [['rounds'], ['rounds', 'failed', 'rounds', 'rounds']] as const) {
      const { mcp, calls } = setup({ restarts: 3, facts: stopped([...stops]) });
      expect((await callOver(mcp, 'restart_agent', restart)).value).toMatchObject({
        withoutConfirm: 'orchestrator',
      });
      expect(calls).toContainEqual(['startAgent', 'fix/a']);
    }
    expect(
      await because(
        { restarts: 3, facts: stopped(['rounds', 'rounds', 'rounds', 'rounds']) },
        'restart_agent',
        restart,
      ),
    ).toBe(
      "Hive stopped fix/a a 4th time for its rounds ran out, past the 3 restarts each kind of stop gets without a Confirm (Settings → Hive Mode → Limits, Restarts without you): starting it again once more is the person's choice",
    );
    // None set: the first stop asks too.
    expect(
      await because({ restarts: 0, facts: stopped(['failed']) }, 'restart_agent', restart),
    ).toBe(
      "Hive stopped fix/a for its agent failed, and no restart goes without a Confirm (Settings → Hive Mode → Limits, Restarts without you): starting it again is the person's choice",
    );
    // However many are set, a stop only the person resolves asks.
    expect(
      await because({ restarts: 20, facts: stopped(['budget']) }, 'restart_agent', restart),
    ).toBe('Hive stopped fix/a for its budget ran out: the person decides');
  });

  it('restarts once for each kind of stop unless set; never past a stop the person resolves; refused while usage pauses', async () => {
    expect(
      await because({ facts: { 'fix/a': { step: 'writing', stops: [] } } }, 'restart_agent', {
        branch: 'fix/a',
      }),
    ).toContain('Hive is driving fix/a (writing)');
    expect(
      await because({ facts: { 'fix/a': { step: 'stuck', stops: ['budget'] } } }, 'restart_agent', {
        branch: 'fix/a',
      }),
    ).toBe('Hive stopped fix/a for its budget ran out: the person decides');
    expect(
      await because(
        { facts: { 'fix/a': { step: 'stuck', stops: ['rounds', 'failed', 'rounds'] } } },
        'restart_agent',
        { branch: 'fix/a' },
      ),
    ).toContain('a second time for its rounds ran out');
    const { mcp, calls } = setup({
      paused: {
        reason: 'usage',
        pauseAt: 90,
        percent: 93,
        until: '2026-11-15T20:00:00.000Z',
        since: '2026-11-15T15:00:00.000Z',
      },
    });
    const refused = await callOver(mcp, 'restart_agent', { branch: 'fix/a' });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("Hive's usage pause holds until 2026-11-15T20:00:00.000Z");
    expect(calls.some((c) => c[0] === 'startAgent')).toBe(false);
    expect(mcp.asks().asks).toEqual([]);
  });

  it('approves and queues only where Hive stopped, at the commit its check passed on, which its reviewer did not ask to change', async () => {
    const approve = { branch: 'fix/a', event: 'approve', summary: 'Good' };
    expect(
      await because(
        { facts: { 'fix/a': { ...STOPPED, checked: 'f'.repeat(40) } } },
        'finish_review',
        approve,
      ),
    ).toContain("Hive's check has not passed at fix/a's tip bbbbbbb (it passed at fffffff)");
    expect(
      await because(
        { facts: { 'fix/a': { ...STOPPED, review: { at: HEAD, verdict: 'changes' } } } },
        'queue_merge',
        { branch: 'fix/a' },
      ),
    ).toContain('running reviewer asked for changes');
    expect(await because({ lands: 'request' }, 'queue_merge', { branch: 'fix/a' })).toContain(
      'through a pull or merge request',
    );
    expect(
      await because(
        { facts: { 'fix/a': { step: 'landing', checked: HEAD, stops: [] } } },
        'finish_review',
        approve,
      ),
    ).toContain('it approves and lands it itself');
  });

  it('cleans up neither work not merged nor with unmerged: true', async () => {
    expect(await because({ merged: false }, 'clean_workspace', { branch: 'fix/a' })).toBe(
      'fix/a is not merged: the person decides',
    );
    expect(
      await because({ merged: true }, 'clean_workspace', { branch: 'fix/a', unmerged: true }),
    ).toContain('unmerged: true');
  });

  it('runs a check again or merges again once for each merge and commit; removes only a failed or landed merge', async () => {
    const { mcp } = setup({ merges: [entry({ state: 'failed' })] });
    expect((await callOver(mcp, 'recheck_merge', { id: 'm1' })).value).toMatchObject({
      withoutConfirm: 'orchestrator',
    });
    const again = await asked(mcp, 'recheck_merge', { id: 'm1' });
    expect(again.ask?.because).toContain('ran its check again once already at bbbbbbb');
    expect(
      await because({ merges: [entry({ state: 'queued' })] }, 'remove_merge', { id: 'm1' }),
    ).toBe("fix/a's merge is queued: only a failed or landed one goes out at once");
  });

  it('accepts a resolution only once its check passed; asks the merger again at once', async () => {
    const needs = (ok?: boolean) =>
      entry({
        state: 'needs-you',
        resolution: { agent: 'claude', regions: [{ path: 'a.ts', line: 3 }] },
        ...(ok === undefined ? {} : { check: { commands: ['pnpm check'], ok } }),
      } as Parameters<typeof entry>[0]);
    expect(
      await because({ merges: [needs(false)] }, 'merge_resolution', { id: 'm1', approve: true }),
    ).toBe("the resolution's check failed: the person decides");
    const { mcp } = setup({ merges: [needs()] });
    expect(
      (await callOver(mcp, 'merge_resolution', { id: 'm1', approve: false, comments: 'Keep both' }))
        .value,
    ).toMatchObject({ withoutConfirm: 'orchestrator' });
  });
});

describe('starts while Hive is on need the proof too (decision 1128)', () => {
  const request = {
    kind: 'fix',
    title: 'The button',
    branch: 'fix/the-button',
    parts: { happens: 'It does nothing' },
    planFirst: false,
    agent: 'codex',
  };

  it("starts Alpha Ceph's own at once, and asks a call not proven", async () => {
    const proven = setup();
    expect((await callOver(proven.mcp, 'start_workspace', request)).value).toMatchObject({
      withoutConfirm: 'hive',
    });
    const forged = setup({ proof: FORGED });
    const { ask } = await asked(forged.mcp, 'start_workspace', request);
    expect(ask?.because).toContain("Not from Alpha Ceph's own process");
  });

  it("keeps NU8's setting with Hive off: the key alone starts at once", async () => {
    const { mcp } = setup({ hive: false, withoutConfirm: 'setting', proof: FORGED });
    expect((await callOver(mcp, 'start_workspace', request)).value).toMatchObject({
      withoutConfirm: 'setting',
    });
  });
});

describe('what Alpha Ceph is told (decision 1127)', () => {
  async function texts(mcp: Mcp, caller: McpCaller = NUCLEUS) {
    const listed = (await mcp.handle(
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      caller,
      undefined,
      PEER,
    )) as { result: { tools: { name: string; description: string }[] } };
    const init = (await mcp.handle(
      { jsonrpc: '2.0', id: 2, method: 'initialize', params: {} },
      caller,
      undefined,
      PEER,
    )) as { result: { instructions: string } };
    const of = (name: string) => listed.result.tools.find((t) => t.name === name)?.description;
    return { of, instructions: init.result.instructions, tools: listed.result.tools };
  }

  it('says which tools act at once, each with its limit, to its own process only', async () => {
    const own = await texts(setup({ groups: { ...ALL_OFF, merges: true } }).mcp);
    expect(own.of('land_merge')).toContain(
      "Acts at once, without the person's Confirm, for a ready merge of a workspace Hive drives: Hive mode is on and they turned on Alpha Ceph as orchestrator → Merges.",
    );
    expect(own.of('restart_agent')).toContain(ASKS.trim());
    expect(own.instructions).toContain(
      'As orchestrator, queue_merge, land_merge, merge_resolution, retry_merge, recheck_merge, remove_merge act at once',
    );
    expect(own.instructions).toContain(
      "start_workspace and start_from_issue start at once, without the person's Confirm (Hive mode is on)",
    );
    const forged = await texts(setup({ proof: FORGED }).mcp);
    expect(forged.of('land_merge')).toContain(ASKS.trim());
    expect(forged.of('start_workspace')).toContain(ASKS.trim());
    expect(forged.instructions).not.toContain('As orchestrator');
  });

  it('says how many restarts go at once for each kind of stop, as Settings says now (decision 1370)', async () => {
    const said = async (restarts: number) => {
      const { of, instructions } = await texts(setup({ restarts }).mcp);
      return { restart: of('restart_agent'), instructions };
    };
    expect((await said(1)).restart).toContain(
      'on a workspace Hive stopped, once for each kind of stop, never past a budget',
    );
    expect((await said(2)).restart).toContain('twice for each kind of stop');
    expect((await said(5)).restart).toContain('up to 5 times for each kind of stop');
    // None: it always asks, and is not among what acts at once.
    const none = await said(0);
    expect(none.restart).toContain(ASKS.trim());
    expect(none.restart).not.toContain('Acts at once');
    expect(none.instructions).not.toContain('restart_agent');
    expect((await said(1)).instructions).toContain('As orchestrator, restart_agent, ');
  });

  it('says what it said before with Hive off, word for word', async () => {
    const plain = fakes({ workspaces: [workspace('fix/a', 'stopped')] });
    const before = await texts(server(plain.services, {}));
    const now = await texts(setup({ hive: false }).mcp);
    expect(now.tools).toEqual(before.tools);
    expect(now.instructions).toBe(before.instructions);
  });
});
