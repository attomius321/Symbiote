// Alpha Ceph's calls of Symbiote's MCP as the kernel proves them its own (NU10), for the tests of
// what goes without a Confirm: within the person's limits (`mcp-orchestrator.test.ts`) and without
// any (`mcp-no-limits.test.ts`).
import type {
  HivePause,
  McpCaller,
  NucleusActivityLine,
  OrchestratorGroups,
  WorkspaceSummary,
} from '@symbiote/core';
import type { McpServices } from '../src/mcp-context.js';
import type { Proof } from '../src/nucleus-proof.js';
import type { WorkEnded, WorkLeft } from '../src/workspace-ending.js';
import type { HiveFacts } from '../src/orchestrator.js';
import { HEAD, NUCLEUS, askOf, entry, fakes, server, workspace, type Mcp } from './mcp-fakes.js';

export const ALL_ON: OrchestratorGroups = {
  agents: true,
  merges: true,
  verdicts: true,
  cleanups: true,
  marks: true,
};
export const PROVEN = { proven: true, pid: 100, bridge: 101, session: 's-1' } as const;
export const FORGED = {
  proven: false,
  why: "the call came from pid 200 (node mcp-stdio.js --as nucleus), not from Alpha Ceph's bridge (pid 101)",
} as const;
/** Hive stopped fix/a after its rounds, at the commit its check passed on. */
export const STOPPED: HiveFacts = { step: 'stuck', checked: HEAD, stops: ['rounds'] };
export const PEER = { remotePort: 50001, localPort: 45005 };

export function setup(
  over: {
    /** Whether the person keeps limits on Alpha Ceph (NU12): they do unless told otherwise. */
    limits?: boolean;
    groups?: OrchestratorGroups;
    hive?: boolean;
    proof?: Proof;
    /** Services beside the fakes': a repository to set up, Nucleus's conversation. */
    more?: Partial<McpServices>;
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
    keptIssue?: string[];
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
    ...(over.keptIssue ? { keptIssue: over.keptIssue } : {}),
  });
  const lines: NucleusActivityLine[] = [];
  const facts = over.facts ?? { 'fix/a': STOPPED };
  let limits = () => Promise.resolve(over.limits ?? true);
  const withOrchestrator: McpServices = {
    ...services,
    ...over.more,
    orchestrator: {
      limits: () => limits(),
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
  /** From now on the person's switch cannot be read. */
  const limitsFail = () => void (limits = () => Promise.reject(new Error('no file')));
  return { mcp, calls, lines, setQueue, limitsFail };
}

let ids = 0;
/** A call over a connection, as `/api/mcp` hands it: the proof reads its peer. */
export async function callOver(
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
export async function asked(
  mcp: Mcp,
  name: string,
  args: Record<string, unknown>,
  caller?: McpCaller,
) {
  const pending = callOver(mcp, name, args, caller);
  const id = await askOf(mcp);
  const ask = mcp.asks().asks.find((a) => a.id === id);
  await mcp.answer({ id, yes: false });
  const done = await pending;
  return { ask, done };
}

/** fix/a's merge, ready: what the merge actions act on. */
export const READY = [entry({ state: 'ready' })];

/**
 * Each orchestrated tool, with arguments its limit lets go at once in `setup`'s defaults, and the
 * queue it needs: an approval or a queueing of fix/a, none of its own.
 */
export const AT_ONCE: [string, Record<string, unknown>, string, ReturnType<typeof entry>[]][] = [
  ['restart_agent', { branch: 'fix/a' }, 'agents', []],
  ['finish_review', { branch: 'fix/a', event: 'comment', summary: 'Read it' }, 'verdicts', []],
  ['finish_review', { branch: 'fix/a', event: 'approve', summary: 'Good' }, 'verdicts', []],
  ['queue_merge', { branch: 'fix/a' }, 'merges', []],
  ['land_merge', { id: 'm1' }, 'merges', READY],
  ['retry_merge', { id: 'm1' }, 'merges', READY],
  ['recheck_merge', { id: 'm1' }, 'merges', READY],
];
