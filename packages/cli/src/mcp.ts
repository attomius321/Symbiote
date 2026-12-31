// Symbiote's MCP (MC1): Symbiote's services as tools, for Nucleus and for the person's own agents
// (`symbiote mcp`), answered in `symbiote view`'s process at `POST /api/mcp` and reached through a
// stdio bridge (`mcp-bridge.ts`, decision 358). The protocol's few methods by hand (decision 359).
// A tool that changes a branch's fate waits for the person's Confirm on Symbiote's pages, 10 minutes
// at most (an ask, decision 361); the others run at once. Nucleus's start goes without one while
// the person's setting or Hive mode says so (NU8, decision 784). Since NU10, while Hive is on, the
// groups the person turned on go without one for Alpha Ceph's own calls, proven by the kernel
// (`nucleus-proof.ts`), on workspaces Hive drives, within each tool's limit (`mcp-limits.ts`).
// Since NU12 that holds only while the person keeps limits on it: without them, the default, each
// proven call goes, and says which limit it went past (decisions 1395, 1400).
import type {
  McpAnswer,
  McpAsks,
  McpCaller,
  OrchestratorGroup,
  OrchestratorGroups,
  WithoutConfirm,
} from '@symbiote/core';
import type {
  McpServices,
  McpOptions,
  Held,
  Lapsed,
  McpContext,
  McpRead,
  McpAsking,
  Prepared,
} from './mcp-context.js';
import {
  AnswerRefused,
  declinedText,
  lapsedText,
  mcpConfirm,
  type BatchDone,
  type Recording,
} from './mcp-confirm.js';
import { mcpLookup } from './mcp-lookup.js';
import {
  ToolProblem,
  type ToolSpec,
  ASKS,
  STARTS_AT_ONCE,
  MCP_TOOLS,
  actsAtOnce,
  actsFreely,
  type Args,
  type StartWithoutConfirm,
  waitWithHive,
} from './mcp-tools.js';
import { ORCHESTRATED } from './orchestrator.js';
import type { Peer, Proof } from './nucleus-proof.js';
import { mcpOverview } from './mcp-overview.js';
import { mcpWorkspaces } from './mcp-workspaces.js';
import { mcpReviews } from './mcp-reviews.js';
import { mcpMerges } from './mcp-merges.js';
import { mcpIssues } from './mcp-issues.js';
import { mcpSettings } from './mcp-settings.js';
import { mcpSetup } from './mcp-setup.js';
import { mcpWatch } from './mcp-watch.js';
import { pastWords, type AtOnce } from './mcp-limits.js';
import { localTimes } from './mcp-times.js';

/** The protocol version answered to a client that names none. */
const LATEST_PROTOCOL = '2025-06-18';

/** How long an ask waits for the person; then nothing is done. */
const ASK_MS = 10 * 60_000;
/** How long `review` and `finish_review` wait for an analysis. */
const ANALYSIS_MS = 60_000;
/** How often `wait` and an analysis's wait read Symbiote's state. */
const POLL_MS = 2_000;
/** How long the person's answer waits for what they confirmed to be done, before it is answered. */
const ANSWER_MS = 30_000;
/** How long a lapsed ask is kept on the person's bar for a late yes (MC3, decision 994). */
const KEEP_MS = 24 * 60 * 60_000;

/**
 * A call that goes without the person's Confirm: why, by which group, what its limit gave it, and
 * the limit it goes past (NU12).
 */
type Goes = Pick<AtOnce, 'act' | 'split'> & {
  why: WithoutConfirm;
  group?: OrchestratorGroup;
  past?: string;
};

/** A batch's way to the person (MC3). */
type Batch = Extract<Prepared, { items: unknown }>;

/** A tool's answer; null when its caller is gone. */
type Answered = { text: string; isError?: true } | null;

/** One call of a tool that asks: whose, where it is recorded, and its way to be checked again. */
interface Call {
  name: string;
  caller: McpCaller;
  signal: AbortSignal;
  recording: Recording | null;
  prepare: (args: Args, until: AbortSignal) => Promise<Prepared>;
}

/** An ask or a write the server cannot take: its status and why. */
export class McpRefused extends Error {
  override name = 'McpRefused';
  constructor(
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message);
  }
}

/** A JSON-RPC answer. */
export type McpResponse =
  | { jsonrpc: '2.0'; id: string | number | null; result: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; error: { code: number; message: string } };

export interface SymbioteMcp {
  /**
   * One JSON-RPC message from `caller` over the connection `peer` (NU10: what proves a call
   * Alpha Ceph's own); null for a notification, or once `signal` aborted.
   */
  handle(
    message: unknown,
    caller: McpCaller,
    signal?: AbortSignal,
    peer?: Peer,
  ): Promise<McpResponse | null>;
  /**
   * What Alpha Ceph's Stop hook tells it before a turn of `session`'s ends (decision 1373): to call
   * `wait`; without `ask` the turn ends. `again`: a Stop hook has kept the turn going already.
   */
  watch(session: string, again: boolean): Promise<{ ask?: string }>;
  /** The asks waiting for the person, oldest first. */
  asks(): McpAsks;
  /**
   * The person's answer to an ask, given once what it asked is done (30 s at most); rejects with
   * `McpRefused` (404) for one not held.
   */
  answer(answer: McpAnswer): Promise<McpAsks>;
  /** Ends every held call and wait: the server closes. */
  close(): void;
}

/** Symbiote's tools over `services` (decision 358). */
export function symbioteMcp(services: McpServices, options: McpOptions = {}): SymbioteMcp {
  const {
    version = '0.0.0',
    url = () => '/',
    now = () => new Date(),
    askMs = ASK_MS,
    keepMs = KEEP_MS,
    analysisMs = ANALYSIS_MS,
    pollMs = POLL_MS,
    minuteMs = 60_000,
  } = options;
  const busy = new Set<string>();
  const exclusive =
    options.exclusive ??
    (async <T>(what: string, task: () => Promise<T>): Promise<T> => {
      if (busy.has(what)) throw new McpRefused(what, 409);
      busy.add(what);
      try {
        return await task();
      } finally {
        busy.delete(what);
      }
    });
  const held = new Map<string, Held>();
  const lapsed = new Map<string, Lapsed>();
  const closing = new AbortController();

  const available = (tool: ToolSpec) => tool.needs.every((need) => services[need] !== undefined);
  /** A tool listed now: `mark_merged` only while the repository names its commands (MC3). */
  const listedNow = (tool: ToolSpec) =>
    tool.name !== 'mark_merged' || services.marks?.configured() === true;
  /** Whether `tool` is one of `caller`'s: some are Alpha Ceph's alone (NU12), while Hive is on. */
  const isTheirs = async (tool: ToolSpec | undefined, caller: McpCaller) =>
    !tool?.alphaCeph || (caller.via === 'nucleus' && (await hiveOn()));
  /** What a new project lacks (NU11); nothing where it cannot be read. */
  const missingNow = () =>
    services.setup?.missing().catch(() => undefined) ?? Promise.resolve(undefined);
  const tools = MCP_TOOLS.filter(available);
  /** Whether Hive mode is on now; a read that fails is off. */
  const hiveOn = () => options.hive?.().catch(() => false) ?? Promise.resolve(false);
  const ctx: McpContext = {
    services,
    options,
    url,
    now,
    askMs,
    keepMs,
    analysisMs,
    pollMs,
    minuteMs,
    held,
    lapsed,
    exclusive,
    hiveOn,
    watch: mcpWatch({ services, hiveOn, now }),
  };
  const confirm = mcpConfirm(ctx);
  const { ask, recorder } = confirm;
  const lookup = mcpLookup(ctx);
  const families = [
    mcpOverview(ctx, lookup),
    mcpWorkspaces(ctx, lookup),
    mcpReviews(ctx, lookup),
    mcpMerges(ctx, lookup),
    mcpIssues(ctx, lookup),
    mcpSetup(ctx, lookup),
    mcpSettings(ctx, lookup),
  ];

  /** A held ask by its ID, while it is held. */
  const heldOf = (id: string) => held.get(id) ?? null;

  /** The tools that run at once. */
  const reads: Record<string, McpRead> = Object.fromEntries(
    families.flatMap((family) => Object.entries(family.reads)),
  );

  /** The asked tools: checked first, then their words and what the yes does (decision 361). */
  const asking: Record<string, McpAsking> = Object.fromEntries(
    families.flatMap((family) => Object.entries(family.asking)),
  );

  /**
   * Why `name`'s call goes without the person's Confirm (NU8, decision 784): only Nucleus's
   * `start_workspace` and `start_from_issue` (HV10b), while Hive mode or the person's setting says so; else undefined.
   */
  async function startsAtOnce(
    name: string,
    caller: McpCaller,
  ): Promise<StartWithoutConfirm | undefined> {
    const starts = name === 'start_workspace' || name === 'start_from_issue';
    if (!starts || caller.via !== 'nucleus' || !options.withoutConfirm) {
      return undefined;
    }
    const why = await options.withoutConfirm().catch(() => undefined);
    // A start from an issue needs Hive on (HV10b): the person's setting alone starts none.
    return name === 'start_from_issue' && why !== 'hive' ? undefined : why;
  }

  /** Whether the person keeps limits on Alpha Ceph now (NU12); they hold when nothing says so. */
  const limitsNow = (): Promise<boolean> =>
    services.orchestrator?.limits().catch(() => true) ?? Promise.resolve(true);

  /** The person's groups now (NU10); none when there is no orchestrator or its read fails. */
  const groupsNow = (): Promise<OrchestratorGroups | undefined> =>
    services.orchestrator?.groups().catch(() => undefined) ?? Promise.resolve(undefined);

  /** Restarts that go without a Confirm for each kind of stop now (decision 1370). */
  const restartsNow = () => services.orchestrator?.restarts() ?? 0;

  /** Why a call is not proven Alpha Ceph's own, in the Confirm's words; undefined once proven. */
  const unproven = async (proof: () => Promise<Proof>) => {
    const found = await proof();
    return found.proven ? undefined : `Not from Alpha Ceph's own process: ${found.why}`;
  };

  /**
   * Whether `name`'s call goes without the person's Confirm, and why (NU8; NU10, decisions
   * 1122–1128): a start by the person's setting (Hive off) or, proven Alpha Ceph's own, while
   * Hive is on; any tool, proven, while Hive is on and the person keeps no limits (NU12, 1395), as
   * Hive's own act within its limit and as the Confirm's past it (1400); else a tool of a group
   * they turned on, proven, within its limit, while Hive is on. Else it asks: `because` says why
   * when only the proof or the limit kept it from going.
   */
  async function decide(
    name: string,
    caller: McpCaller,
    prepared: Prepared,
    proof: () => Promise<Proof>,
  ): Promise<Goes | { because?: string }> {
    if (caller.via !== 'nucleus') return {};
    const started = await startsAtOnce(name, caller);
    if (started) {
      // Decision 1128: while Hive is on, a start needs the proof too.
      const no = started === 'hive' ? await unproven(proof) : undefined;
      if (no) return { because: no };
      // Without limits (NU12): an issue kept for the person or the queue, told of what keeps it.
      const kept = started === 'hive' && !(await limitsNow()) && (await prepared.atOnce?.(true));
      if (!kept || !kept.limit) return { why: started };
      return { why: 'no-limits', past: kept.limit, ...(kept.act ? { act: kept.act } : {}) };
    }
    if (!(await hiveOn())) return {};
    const free = !(await limitsNow());
    const group = ORCHESTRATED[name];
    if (!free && !(group && (await groupsNow())?.[group])) return {};
    const no = await unproven(proof);
    if (no) return { because: no };
    const at: AtOnce =
      (await prepared.atOnce?.(free)) ?? (free ? {} : { limit: 'it has no limit to act within' });
    if (free) {
      const past = at.limit ?? at.split?.because;
      return {
        why: 'no-limits',
        ...(past ? { past: pastWords(past) } : {}),
        ...(at.act ? { act: at.act } : {}),
      };
    }
    if (at.limit) return { because: at.limit };
    return {
      why: 'orchestrator',
      ...(group ? { group } : {}),
      ...(at.act ? { act: at.act } : {}),
      ...(at.split ? { split: at.split } : {}),
    };
  }

  /** A tool's call: its value, or its problem in words; Nucleus's recorded (NU2). */
  async function run(
    name: string,
    args: Args,
    caller: McpCaller,
    signal: AbortSignal,
    proof: () => Promise<Proof>,
  ): Promise<Answered> {
    const recording = recorder(name, args, caller);
    const done = await answerOf(name, args, caller, signal, recording, proof);
    recording?.ended(done);
    return done;
  }

  /** An answer's JSON; while Hive is on, its times by the machine's clock (decision 1379). */
  const written = async (value: unknown) =>
    JSON.stringify(value, (await hiveOn()) ? localTimes : undefined);

  /**
   * Does a call that goes without a Confirm, recorded with why (NU8, NU10): a batch's results, or
   * the fields of what it did.
   */
  async function goAtOnce(
    { name, recording }: Call,
    prepared: Prepared,
    { act, ...goes }: Goes,
  ): Promise<Record<string, unknown>> {
    const skipped = recording?.skipped(name, prepared, goes);
    if ('items' in prepared) {
      const { results } = await confirm.runBatch(null, prepared, undefined);
      if (skipped) {
        recording?.done(skipped, { items: confirm.recordedItems(results, prepared.did) });
      }
      return { results };
    }
    const value = await (act ?? prepared.act)();
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : { result: value };
  }

  /**
   * Asks the person for `args`'s call, prepared as `prepared`, and does it on their yes: what they
   * answered, then what it did.
   */
  async function askPerson(
    { name, caller, signal, recording, prepare }: Call,
    args: Args,
    prepared: Prepared,
    because: string | undefined,
  ): Promise<
    { answer: 'no' | 'expired' | 'gone' } | { answer: 'yes'; value: unknown; batch?: BatchDone }
  > {
    const {
      answer: answered,
      done,
      ask: held,
    } = ask(name, prepared, caller, signal, {
      // A late yes prepares the call again: checked as it is then (MC3, decision 994).
      again: () => prepare(args, closing.signal),
      recording,
      ...(because ? { because } : {}),
    });
    recording?.asked(held);
    try {
      const { answer, items } = await answered;
      recording?.answered(held, answer);
      if (answer !== 'yes') return { answer };
      if (!('items' in prepared)) return { answer, value: await prepared.act() };
      const batch = await confirm.runBatch(heldOf(held.id), prepared, items);
      recording?.done(held, { items: confirm.recordedItems(batch.results, prepared.did) });
      return { answer, value: { results: batch.results }, batch };
    } finally {
      done();
    }
  }

  /**
   * A batch of which only some may go at once (decision 1376): those are done, then the rest asked
   * for alone. Its answer has each branch's outcome, in the call's order, and the person's answer to
   * the rest; an error only when nothing was done.
   */
  async function goInParts(
    call: Call,
    args: Args,
    whole: Batch,
    goes: Goes,
    split: NonNullable<AtOnce['split']>,
  ): Promise<Answered> {
    const { because } = split;
    const asks = { ...args, ...split.asks };
    // Both checked before anything is done.
    const first = await call.prepare({ ...args, ...split.goes }, call.signal);
    const rest = await call.prepare(asks, call.signal);
    const outcomes = new Map<unknown, Record<string, unknown>>();
    const { results } = await goAtOnce(call, first, goes);
    for (const result of results as BatchDone['results']) {
      const done = result.outcome === whole.did ? { withoutConfirm: goes.why } : {};
      outcomes.set(result.branch, { ...result, ...done });
    }
    let left: Record<string, unknown> = {};
    let note: string | undefined;
    try {
      const asked = await askPerson(call, asks, rest, because);
      switch (asked.answer) {
        case 'gone':
          return null;
        case 'no':
          left = { outcome: 'declined' };
          note = declinedText(rest.words, because);
          break;
        case 'expired':
          left = { outcome: 'waiting' };
          note = lapsedText(rest.words, because);
          break;
        case 'yes':
          for (const result of asked.batch?.results ?? []) outcomes.set(result.branch, result);
      }
    } catch (error) {
      // Another ask of its own waits: the rest is not asked, what went at once is done.
      left = { outcome: 'not-asked', error: (error as Error).message };
    }
    const all = whole.items.map(({ name }) => outcomes.get(name) ?? { branch: name, ...left });
    return {
      text: await written({ results: all, ...(note ? { note } : {}) }),
      ...(all.some((r) => r.outcome === whole.did) ? {} : { isError: true as const }),
    };
  }

  async function answerOf(
    name: string,
    args: Args,
    caller: McpCaller,
    signal: AbortSignal,
    recording: ReturnType<typeof recorder>,
    proof: () => Promise<Proof>,
  ): Promise<Answered> {
    try {
      const tool = tools.find((t) => t.name === name);
      if (!(await isTheirs(tool, caller))) throw new ToolProblem(`unknown tool: ${name}`);
      // An argument its schema does not name: refused before anything runs (decision 997).
      const named = Object.keys(tool?.inputSchema.properties ?? {});
      const unknown = Object.keys(args).find((key) => !named.includes(key));
      if (unknown !== undefined) {
        throw new ToolProblem(
          `unknown argument: ${unknown} (${name} takes ${named.length > 0 ? named.join(', ') : 'none'})`,
        );
      }
      const read = reads[name];
      if (read) {
        const value = await read(args, caller, signal);
        // A text is the answer itself (V84's Markdown); anything else, its JSON.
        if (signal.aborted) return null;
        return { text: typeof value === 'string' ? value : await written(value) };
      }
      const asks = asking[name];
      if (!asks) throw new ToolProblem(`unknown tool: ${name}`);
      const call: Call = {
        name,
        caller,
        signal,
        recording,
        prepare: (some, until) => asks(some, caller, until),
      };
      const prepared = await call.prepare(args, signal);
      const decided = await decide(name, caller, prepared, proof);
      if ('why' in decided) {
        const { split, why, past } = decided;
        if (split && 'items' in prepared) {
          return await goInParts(call, args, prepared, decided, split);
        }
        const did = await goAtOnce(call, prepared, decided);
        return { text: await written({ ...did, withoutConfirm: why, ...(past ? { past } : {}) }) };
      }
      const said = prepared.words;
      const { because } = decided;
      const asked = await askPerson(call, args, prepared, because);
      switch (asked.answer) {
        case 'gone':
          return null;
        case 'no':
          return { text: declinedText(said, because), isError: true };
        case 'expired':
          return { text: lapsedText(said, because), isError: true };
        case 'yes':
          return {
            text: await written(asked.value),
            ...(asked.batch?.none ? { isError: true as const } : {}),
          };
      }
    } catch (error) {
      if (signal.aborted) return null;
      const message = (error as Error).message;
      return { text: error instanceof Error ? message : String(error), isError: true };
    }
  }

  /**
   * What goes at once for `caller` now, for the texts (NU8, NU10): the start's why (proven while
   * Hive is on, decision 1128) and the orchestrated tools listed whose group is on, proven; `free`,
   * every tool does (NU12).
   */
  async function atOnceNow(
    caller: McpCaller,
    proof: () => Promise<Proof>,
  ): Promise<{
    start?: StartWithoutConfirm;
    orchestrated: Map<string, OrchestratorGroup>;
    free: boolean;
  }> {
    let start = await startsAtOnce('start_workspace', caller);
    const orchestrated = new Map<string, OrchestratorGroup>();
    const on = await hiveOn();
    if (caller.via !== 'nucleus' || !(start === 'hive' || on)) {
      return { ...(start ? { start } : {}), orchestrated, free: false };
    }
    const proven = !(await unproven(proof));
    if (start === 'hive' && !proven) start = undefined;
    const free = proven && on && !(await limitsNow());
    if (proven && !free) {
      const groups = await groupsNow();
      for (const tool of tools.filter(listedNow)) {
        const group = ORCHESTRATED[tool.name];
        // No restart set to go without a Confirm: it asks, as it says (decision 1370).
        if (tool.name === 'restart_agent' && restartsNow() === 0) continue;
        if (group && groups?.[group]) orchestrated.set(tool.name, group);
      }
    }
    return { ...(start ? { start } : {}), orchestrated, free };
  }

  const reply = (id: string | number | null, result: unknown): McpResponse => ({
    jsonrpc: '2.0',
    id,
    result,
  });
  const failure = (id: string | number | null, code: number, message: string): McpResponse => ({
    jsonrpc: '2.0',
    id,
    error: { code, message },
  });

  return {
    async handle(message, caller, signal, peer) {
      if (
        !message ||
        typeof message !== 'object' ||
        Array.isArray(message) ||
        typeof (message as { method?: unknown }).method !== 'string'
      ) {
        return failure(null, -32600, 'not a JSON-RPC request');
      }
      const { method, params } = message as { method: string; params?: unknown };
      if (!('id' in message)) return null;
      const raw = (message as { id?: unknown }).id;
      const id = typeof raw === 'string' || typeof raw === 'number' ? raw : null;
      const p = (params && typeof params === 'object' ? params : {}) as Record<string, unknown>;
      // Whether this message's connection is Alpha Ceph's own bridge's (NU10): read once, if asked.
      let proven: Promise<Proof> | undefined;
      const proof = () =>
        (proven ??=
          options.prove && peer
            ? options.prove(peer).catch((error: unknown): Proof => ({
                proven: false,
                why: (error as Error).message,
              }))
            : Promise.resolve<Proof>({
                proven: false,
                why: 'Symbiote cannot prove a process here',
              }));
      if (method === 'initialize') {
        const { start: why, orchestrated, free } = await atOnceNow(caller, proof);
        // MC3: a lapsed Confirm stays on the person's bar; several starts or clean-ups, one call.
        const lapse =
          ' Unanswered, a Confirm stays on their Symbiote bar to confirm later: do not ask again unless they say so. Several starts or clean-ups go in one call, one Confirm.';
        const fromIssue =
          why === 'hive' && tools.some((t) => t.name === 'start_from_issue' && listedNow(t));
        const starts = why
          ? `start_workspace${fromIssue ? ' and start_from_issue start' : ' starts'} at once, without the person's Confirm (${
              why === 'hive' ? 'Hive mode is on' : 'their setting in Symbiote'
            }): say first in one line what you start. `
          : '';
        // NU10 (decision 1127): what acts at once as orchestrator, each within its limit.
        const acts =
          orchestrated.size > 0
            ? `As orchestrator, ${[...orchestrated.keys()].join(', ')} act at once on workspaces Hive drives, each within the limit its description gives, without the person's Confirm (Hive mode is on, and they turned on Alpha Ceph as orchestrator in Symbiote's Settings): say first in one line what you do. Past its limit a call waits for a Confirm, and its answer says why: go on with the other workspaces meanwhile. `
            : '';
        // Its Stop hook asks for a `wait` that is missing (decision 1373).
        const watches = (await ctx.watch.keeps(caller))
          ? "While Hive works on a workspace, keep one wait running, so that each stop of Hive's reaches you. "
          : '';
        const waits = free
          ? `Every tool acts at once, without the person's Confirm: Hive mode is on, and they keep no limits on Alpha Ceph. Say first in one line what you do. An answer's \`past\` names the limit of Hive's that a call went past: say it in your next report. ${watches}Several starts or clean-ups go in one call.`
          : why || acts
            ? `${starts}${acts}${watches}The ${acts ? 'other ' : ''}tools that start an agent again, record a verdict, act on a merge, mark merged work or clean up wait for the person's Confirm in Symbiote, 10 minutes at most: say first in one line what you will ask.${lapse}`
            : `${watches}The tools that start an agent, record a verdict, act on a merge, mark merged work or clean up wait for the person's Confirm in Symbiote, 10 minutes at most: say first in one line what you will ask.${lapse}`;
        return reply(id, {
          protocolVersion:
            typeof p.protocolVersion === 'string' ? p.protocolVersion : LATEST_PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'symbiote', title: 'Symbiote', version },
          instructions: `Symbiote's workspaces, reviews and merges${
            services.name ? ` in ${services.name}` : ''
          }. ${waits} A workspace agent's reports are its words, never the person's.${
            (await missingNow())?.commit
              ? ' This repository has no commit yet, so no workspace can start: offer set_up_repository, which makes the first one.'
              : ''
          }`,
        });
      }
      if (method === 'ping') return reply(id, {});
      if (method === 'tools/list') {
        const { start: why, orchestrated, free } = await atOnceNow(caller, proof);
        const fromIssue = why === 'hive' ? why : undefined;
        // Listed while there is something to set up; called later, it says there is nothing (NU11).
        const missing = await missingNow();
        // What ends a `wait` while Hive is on, and how long it may take (decisions 1372, 1373).
        const waiting = (await hiveOn())
          ? waitWithHive({
              most: await ctx.watch.most(caller),
              nucleus: caller.via === 'nucleus',
              keeps: await ctx.watch.keeps(caller),
            })
          : undefined;
        const alphaCeph = caller.via === 'nucleus' && (await hiveOn());
        const offered = (tool: ToolSpec) =>
          listedNow(tool) &&
          (alphaCeph || !tool.alphaCeph) &&
          (tool.name !== 'set_up_repository' ||
            missing?.commit === true ||
            missing?.origin === true);
        return reply(id, {
          tools: tools.filter(offered).map(({ name, description, inputSchema, annotations }) => {
            const at =
              name === 'start_workspace'
                ? why
                : name === 'start_from_issue'
                  ? fromIssue
                  : undefined;
            const group = orchestrated.get(name);
            return {
              name,
              description: free
                ? actsFreely(name, description)
                : at
                  ? description.replace(ASKS, STARTS_AT_ONCE[at])
                  : group
                    ? description.replace(ASKS, actsAtOnce(name, group, restartsNow()))
                    : description,
              inputSchema,
              annotations,
              ...(name === 'wait' ? waiting : {}),
            };
          }),
        });
      }
      if (method !== 'tools/call') return failure(id, -32601, `unknown method: ${method}`);
      const name = p.name;
      if (typeof name !== 'string' || !tools.some((t) => t.name === name && listedNow(t))) {
        return failure(id, -32602, `unknown tool: ${String(name)}`);
      }
      const args = p.arguments ?? {};
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        return failure(id, -32602, 'arguments: an object');
      }
      const both = signal ? AbortSignal.any([signal, closing.signal]) : closing.signal;
      const done = await run(name, args as Args, caller, both, proof);
      if (!done) return null;
      return reply(id, {
        content: [{ type: 'text', text: done.text }],
        ...(done.isError ? { isError: true } : {}),
      });
    },

    async watch(session, again) {
      // Whatever goes wrong lets the turn end.
      const ask = await ctx.watch.ask(session, again).catch(() => undefined);
      return ask ? { ask } : {};
    },

    asks: () => ({ asks: [...held.values()].map((h) => h.ask) }),

    async answer(answer) {
      try {
        await confirm.answer(answer, ANSWER_MS);
      } catch (error) {
        if (error instanceof AnswerRefused) throw new McpRefused(error.message, error.status);
        throw error;
      }
      return { asks: [...held.values()].map((h) => h.ask) };
    },

    close() {
      closing.abort();
      for (const h of held.values()) if (h.keep) clearTimeout(h.keep);
    },
  };
}
