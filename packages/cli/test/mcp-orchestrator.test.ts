import type {
  HivePause,
  McpCaller,
  NucleusActivityLine,
  OrchestratorGroups,
  WorkspaceHive,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { McpServices } from '../src/mcp-context.js';
import type { Proof } from '../src/nucleus-proof.js';
import type { WorkEnded, WorkLeft } from '../src/workspace-ending.js';
import type { HiveFacts } from '../src/orchestrator.js';
import { ALL_OFF } from '../src/orchestrator.js';
import { localTime } from '../src/mcp-times.js';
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
    /** The workspaces, and how the work of some ended (decision 1374), in place of the two. */
    workspaces?: WorkspaceSummary[];
    ended?: Record<string, WorkEnded | WorkLeft>;
    refuse?: NonNullable<Parameters<typeof fakes>[0]>['refuse'];
    askMs?: number;
    merges?: Parameters<typeof fakes>[0] extends infer O
      ? O extends { merges?: infer M }
        ? M
        : never
      : never;
    withoutConfirm?: 'setting' | 'hive';
  } = {},
) {
  const { services, calls, setQueue } = fakes({
    workspaces: over.workspaces ?? [
      workspace('fix/a', 'stopped', { merged: over.merged ?? false }),
      workspace('feature/normal', 'stopped', { merged: true }),
    ],
    ...(over.merges ? { merges: over.merges } : {}),
    ...(over.ended ? { ended: over.ended } : {}),
    ...(over.refuse ? { refuse: over.refuse } : {}),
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
    ...(over.askMs === undefined ? {} : { askMs: over.askMs }),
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
    // By the machine's clock (decision 1379).
    expect(refused.text).toContain(
      `Hive's usage pause holds until ${localTime('2026-11-15T20:00:00.000Z')}: a window is at 93 %`,
    );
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
      await because({ merged: false }, 'clean_workspace', { branch: 'fix/a', unmerged: true }),
    ).toBe('unmerged: true cleans up work that is not merged: the person decides');
    // Merged, its worktree at a commit of its own that no branch holds.
    expect(
      await because({ merged: true, ended: { 'fix/a': 'loose-commit' } }, 'clean_workspace', {
        branch: 'fix/a',
      }),
    ).toBe("fix/a's worktree is at a commit no branch holds: the person decides");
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

  it('says which clean-ups go at once, and that only the rest of several wait (decisions 1374, 1376)', async () => {
    const { of } = await texts(setup().mcp);
    expect(of('clean_workspace')).toContain(
      "Acts at once, without the person's Confirm, for workspaces Hive drives that are merged, landed in the branch they started from, or answered with no commit (of several, only the others wait for the person); never with unmerged: true: Hive mode is on",
    );
  });

  it("says in a call's answer why it asked, as its description promises (decision 1126)", async () => {
    const why =
      "feature/normal is not a workspace Hive drives (started in normal mode, or no workspace's): the person decides";
    const args = { branch: 'feature/normal' };
    const { done } = await asked(setup({ merged: true }).mcp, 'clean_workspace', args);
    expect(done.text).toMatch(/^The person declined: Clean up feature\/normal.*Nothing was done\./);
    expect(done.text).toContain(`It asked because: ${why}.`);
    const late = await callOver(setup({ merged: true, askMs: 20 }).mcp, 'clean_workspace', args);
    expect(late.text).toMatch(/^No answer from the person to: Clean up feature\/normal/);
    expect(late.text).toContain(`It asked because: ${why}.`);
    // With Hive off nothing is added.
    const off = setup({ merged: true, askMs: 20, hive: false });
    expect((await callOver(off.mcp, 'clean_workspace', args)).text).toMatch(
      /unless they say so\.$/,
    );
  });

  it('says what it said before with Hive off, word for word', async () => {
    const plain = fakes({ workspaces: [workspace('fix/a', 'stopped')] });
    const before = await texts(server(plain.services, {}));
    const now = await texts(setup({ hive: false }).mcp);
    expect(now.tools).toEqual(before.tools);
    expect(now.instructions).toBe(before.instructions);
  });
});

describe('clean-ups of what Hive ended (decisions 1374, 1376)', () => {
  /** A workspace Hive drives, at `step`. */
  const hives = (
    branch: string,
    step: WorkspaceHive['step'],
    more: Partial<WorkspaceSummary> = {},
  ) => workspace(branch, 'stopped', { hive: { step, round: 1, rounds: 5 }, ...more });
  const LANDED = { how: 'landed', into: 'release' } as const;
  const ended = { 'fix/landed': LANDED, 'spike/look': { how: 'answered' } } as const;
  const workspaces = [
    hives('fix/landed', 'landed'),
    hives('spike/look', 'answered', { kind: 'spike', ahead: 0 }),
    hives('fix/merged', 'landed', { merged: true }),
    hives('fix/open', 'stuck'),
    workspace('feature/normal', 'stopped', { merged: true }),
  ];
  const facts = Object.fromEntries(
    workspaces.filter((w) => w.hive).map((w) => [w.branch, { step: 'landed', stops: [] }]),
  ) as unknown as Record<string, HiveFacts>;
  const cleaning = (over: Parameters<typeof setup>[0] = {}) =>
    setup({ workspaces: [...workspaces], ended, facts, ...over });
  const cleaned = (calls: unknown[][]) =>
    calls.filter((c) => c[0] === 'clean').map((c) => c[1] as Record<string, unknown>);
  const confirms = (lines: NucleusActivityLine[]) =>
    lines.flatMap((l) => ('kind' in l && l.kind === 'confirm' ? [l] : []));

  it('goes at once for work landed in the branch it started from, and for a task answered with no commit', async () => {
    const { mcp, calls, lines } = cleaning();
    for (const [branch, words] of [
      ['fix/landed', 'landed in release'],
      ['spike/look', 'which has no commit'],
    ] as const) {
      const done = await callOver(mcp, 'clean_workspace', { branch });
      expect(done.value, done.text).toMatchObject({ withoutConfirm: 'orchestrator' });
      expect(confirms(lines).at(-1)).toMatchObject({
        stage: 'skipped',
        words: `Clean up ${branch}: its agent's sessions, its worktree and its branch, ${words}`,
      });
    }
    expect(cleaned(calls)).toEqual([{ branch: 'fix/landed' }, { branch: 'spike/look' }]);
  });

  it('of several, cleans up those within its limit at once and asks for the rest alone', async () => {
    const { mcp, calls, lines } = cleaning();
    const pending = callOver(mcp, 'clean_workspace', {
      branches: ['fix/merged', 'feature/normal', 'fix/landed', 'fix/open', 'spike/look'],
    });
    const id = await askOf(mcp);
    // Done before the person answers.
    expect(cleaned(calls)).toEqual([
      { branch: 'fix/merged' },
      { branch: 'fix/landed' },
      { branch: 'spike/look' },
    ]);
    expect(mcp.asks().asks[0]).toMatchObject({
      words:
        "Clean up 1 workspace: each one's worktree and agent sessions, and its branch once merged",
      items: [{ id: 'i1', name: 'feature/normal', words: 'merged' }],
      because:
        "feature/normal is not a workspace Hive drives (started in normal mode, or no workspace's): the person decides",
    });
    await mcp.answer({ id, yes: true });
    const done = await pending;
    expect(done.isError).toBe(false);
    const withoutConfirm = 'orchestrator';
    expect(done.value).toEqual({
      results: [
        { branch: 'fix/merged', outcome: 'cleaned', withoutConfirm },
        { branch: 'feature/normal', outcome: 'cleaned' },
        { branch: 'fix/landed', outcome: 'cleaned', withoutConfirm },
        {
          branch: 'fix/open',
          outcome: 'cant',
          error: 'not merged: unmerged: true cleans it up and keeps its branch',
        },
        { branch: 'spike/look', outcome: 'cleaned', withoutConfirm },
      ],
    });
    expect(cleaned(calls).at(-1)).toEqual({ branch: 'feature/normal' });
    // Nucleus's record: what went at once, then what was asked.
    expect(confirms(lines).map((l) => l.stage)).toEqual([
      'skipped',
      'done',
      'asked',
      'ended',
      'done',
    ]);
    expect(confirms(lines)[0]).toMatchObject({
      why: 'orchestrator',
      group: 'cleanups',
      words:
        "Clean up 4 workspaces: each one's worktree and agent sessions, and its branch once merged, landed or answered",
      items: [
        { name: 'fix/merged', words: 'merged' },
        { name: 'fix/landed', words: 'landed in release' },
        { name: 'fix/open', words: 'not merged', cant: expect.any(String) as string },
        { name: 'spike/look', words: 'answered, no commit' },
      ],
    });
  });

  it('says what it cleaned up when the person declines the rest, or does not answer', async () => {
    const branches = ['fix/landed', 'feature/normal'];
    const first = { branch: 'fix/landed', outcome: 'cleaned', withoutConfirm: 'orchestrator' };
    const declined = cleaning();
    const { done } = await asked(declined.mcp, 'clean_workspace', { branches });
    expect(done.isError).toBe(false);
    expect(done.value).toMatchObject({
      results: [first, { branch: 'feature/normal', outcome: 'declined' }],
      note: expect.stringMatching(/^The person declined: Clean up 1 workspace/) as string,
    });
    const lapsed = cleaning({ askMs: 20 });
    const late = await callOver(lapsed.mcp, 'clean_workspace', { branches });
    expect(late.isError).toBe(false);
    expect(late.value).toMatchObject({
      results: [first, { branch: 'feature/normal', outcome: 'waiting' }],
      note: expect.stringMatching(/stays on their Symbiote bar for 24 hours/) as string,
    });
    // Confirmed later: that one alone.
    const [ask] = lapsed.mcp.asks().asks;
    await lapsed.mcp.answer({ id: ask?.id ?? '', yes: true });
    expect(cleaned(lapsed.calls)).toEqual([{ branch: 'fix/landed' }, { branch: 'feature/normal' }]);
    // Another ask of its own waits already: the rest is not asked, the first still cleaned up.
    const busy = cleaning();
    const other = callOver(busy.mcp, 'clean_workspace', { branch: 'feature/normal' });
    await askOf(busy.mcp);
    expect((await callOver(busy.mcp, 'clean_workspace', { branches })).value).toMatchObject({
      results: [
        first,
        {
          branch: 'feature/normal',
          outcome: 'not-asked',
          error: expect.stringMatching(/An ask of yours waits/) as string,
        },
      ],
    });
    await busy.mcp.answer({ id: busy.mcp.asks().asks[0]?.id ?? '', yes: false });
    await other;
  });

  it('says how one failed, and still asks for the rest', async () => {
    const { mcp } = cleaning({ refuse: { clean: { 'fix/landed': 'its folder is in use' } } });
    const { done } = await asked(mcp, 'clean_workspace', {
      branches: ['fix/landed', 'feature/normal'],
    });
    // Nothing was cleaned up: an error, as for a batch of which nothing was done.
    expect(done.isError).toBe(true);
    expect(done.value).toMatchObject({
      results: [
        { branch: 'fix/landed', outcome: 'failed', error: 'its folder is in use' },
        { branch: 'feature/normal', outcome: 'declined' },
      ],
    });
  });

  it('refuses unmerged: true for work that needs none: it would wait for the person for nothing', async () => {
    const { mcp, calls } = cleaning();
    for (const [args, which] of [
      [{ branch: 'fix/landed' }, 'fix/landed (landed in release)'],
      [
        { branches: ['spike/look', 'fix/merged'] },
        'spike/look (answered, no commit), fix/merged (merged)',
      ],
    ] as const) {
      const done = await callOver(mcp, 'clean_workspace', { ...args, unmerged: true });
      expect(done.isError).toBe(true);
      expect(done.text).toContain(which);
      expect(done.text).toContain('call it without unmerged: true');
    }
    expect(cleaned(calls)).toEqual([]);
    expect(mcp.asks().asks).toEqual([]);
    // One of them not merged: the person decides on all, as asked.
    const { ask } = await asked(mcp, 'clean_workspace', {
      branches: ['fix/landed', 'fix/open'],
      unmerged: true,
    });
    expect(ask?.items).toHaveLength(2);
  });

  it('refuses at once what the clean-up would refuse after the yes', async () => {
    const { mcp, calls } = cleaning({ ended: { ...ended, 'spike/look': 'loose-commit' } });
    for (const [branch, why] of [
      ['fix/open', 'not merged: unmerged: true cleans it up and keeps its branch'],
      ['spike/look', 'its worktree is at a commit no branch holds: put it on a branch first'],
    ] as const) {
      const done = await callOver(mcp, 'clean_workspace', { branch });
      expect(done).toMatchObject({ isError: true, text: `${branch}: ${why}` });
      const batch = await callOver(mcp, 'clean_workspace', { branches: [branch, 'fix/landed'] });
      expect(batch.value).toMatchObject({
        results: [
          { branch, outcome: 'cant', error: why },
          { branch: 'fix/landed', outcome: 'cleaned' },
        ],
      });
    }
    expect(cleaned(calls)).toEqual([{ branch: 'fix/landed' }, { branch: 'fix/landed' }]);
    expect(mcp.asks().asks).toEqual([]);
  });

  it('asks once for them all while the group is off, saying how each ended', async () => {
    const { mcp, calls } = cleaning({ groups: ALL_OFF });
    const { ask } = await asked(mcp, 'clean_workspace', { branches: ['fix/landed', 'fix/merged'] });
    expect(ask).toMatchObject({
      items: [
        { name: 'fix/landed', words: 'landed in release' },
        { name: 'fix/merged', words: 'merged' },
      ],
    });
    expect(ask).not.toHaveProperty('because');
    expect(cleaned(calls)).toEqual([]);
  });
});
