// Symbiote's MCP: the workspaces' tools (MC1): the list, one workspace, its thread and activity,
// the start's options and advice, a message, a stop; a start, a restart and a clean-up asked.
import {
  AGENT_KINDS,
  PERMISSION_MODES,
  WORK_KINDS,
  type AgentKind,
  type McpCaller,
  type PermissionMode,
  type SuggestRequest,
  type WorkspaceOptions,
  type WorkspaceRequest,
  type WorkspaceSummary,
} from '@symbiote/core';
import { duration } from './activity-export.js';
import { AGENT_NAMES, PERMISSION_NAMES } from './agent-levels.js';
import { parseSuggestRequest, parseWorkspaceRequest } from './server-requests.js';
import type { McpContext, McpRead, McpAsking } from './mcp-context.js';
import { drivenBy, hiveDetailSays, hiveSays } from './mcp-hive.js';
import type { McpLookup } from './mcp-lookup.js';
import { workspaceNews } from './mcp-watch.js';
import type { WorkEnded, WorkLeft } from './workspace-ending.js';
import { hiveOf, pauseWords, restartLimit, type AtOnce } from './mcp-limits.js';
import {
  via,
  ToolProblem,
  words,
  branchOf,
  flag,
  count,
  cut,
  plural,
  MAX_STARTS,
  MAX_CLEANS,
  START_FIELDS,
  type Args,
} from './mcp-tools.js';

/**
 * Most of an activity `activity` gives (V84, decision 672): ~15K tokens, under Claude Code's
 * limit on a tool's answer (25K).
 */
const MAX_ACTIVITY = 60 * 1024;

/** Most of an entry's text `thread` gives. */
const MAX_ENTRY = 4000;

/** A workspace as the tools' lists answer it: no brief, no paths. */
export function row(w: WorkspaceSummary) {
  const { state, kind, waitingFor, interrupted, error } = w.agent;
  const hive = drivenBy(w);
  return {
    branch: w.branch,
    ...(w.kind ? { kind: w.kind } : {}),
    ...(w.title ? { title: w.title } : {}),
    agent: {
      state,
      ...(kind ? { kind } : {}),
      ...(waitingFor ? { waitingFor } : {}),
      ...(interrupted ? { interrupted } : {}),
      ...(error ? { error } : {}),
    },
    planFirst: w.planFirst,
    ahead: w.ahead,
    merged: w.merged,
    // Hive's word on a workspace it drives, while Hive is on (decision 1371).
    ...(hive ? { hive: hiveSays(hive) } : {}),
    created: w.created,
    ...(w.lastAction ? { lastAction: w.lastAction } : {}),
    ...(w.worktree.exists ? {} : { worktree: 'gone' }),
    ...(w.worktree.changed ? { uncommitted: w.worktree.changed } : {}),
    ...(w.via ? { via: w.via } : {}),
    // HV10: the issue it was started from, by its number and address; the queue's start said
    // (decision 1155).
    ...(w.issue
      ? {
          issue: {
            number: w.issue.number,
            url: w.issue.url,
            ...(w.issue.queue ? { queue: true } : {}),
          },
        }
      : {}),
  };
}

/** How a workspace's work ended, for a clean-up's words. */
const endedWords = (ended: WorkEnded) =>
  ended.how === 'landed'
    ? `landed in ${ended.into}`
    : ended.how === 'answered'
      ? 'answered, no commit'
      : 'merged';

/** What an agent of Hive's that is started again is told by Symbiote (`hive.again`, decision 1390). */
const TOLD_AGAIN =
  'its brief, what its branch holds, why Hive stopped it and what was open then: send it none of that';

/** Why a clean-up cannot be done as asked, and what to do. */
const LEFT: Record<WorkLeft, string> = {
  'not-merged': 'not merged: unmerged: true cleans it up and keeps its branch',
  'loose-commit': 'its worktree is at a commit no branch holds: put it on a branch first',
};

/** What a start takes when it does not say: the agent offered first, Settings' mode (V110). */
interface StartDefaults {
  agent: AgentKind | undefined;
  permissionMode: PermissionMode;
}

const startDefaults = (options: WorkspaceOptions): StartDefaults => ({
  agent: options.agents[0]?.kind,
  permissionMode: options.agents.find((a) => a.kind === 'claude')?.permissionMode ?? 'default',
});

/** The workspaces tools: those that run at once, and those that ask. */
export function mcpWorkspaces(
  {
    services,
    exclusive,
    options: mcpOptions,
    watch,
    hiveOn,
    now,
  }: Pick<McpContext, 'services' | 'exclusive' | 'options' | 'watch' | 'hiveOn' | 'now'>,
  { service, workspaceOf }: Pick<McpLookup, 'service' | 'workspaceOf'>,
) {
  const reads: Record<string, McpRead> = {
    async workspaces(_args, caller) {
      const { workspaces } = await service('workspaces').list();
      await watch.tell(caller, workspaces.flatMap(workspaceNews));
      return { workspaces: workspaces.map(row) };
    },

    async workspace(args, caller) {
      const branch = branchOf(args);
      const w = await workspaceOf(branch);
      const ws = service('workspaces');
      const hive = drivenBy(w);
      const [changes, merge, reviews, detail] = await Promise.all([
        ws.changes(branch),
        ws.merge(branch).catch((error: Error) => ({ error: error.message })),
        services.reviews?.list().catch(() => null),
        hive ? services.hiveWorkspace?.detail(branch).catch(() => null) : null,
      ]);
      const review = reviews?.reviews.find((r) => r.branch === branch);
      await watch.tell(caller, workspaceNews(w));
      return {
        ...row(w),
        ...(hive && detail ? { hive: { ...hiveSays(hive), ...hiveDetailSays(detail) } } : {}),
        // Where Nucleus reads its files and uncommitted changes (V80).
        ...(w.worktree.exists ? { worktree: w.worktree.path } : {}),
        ...(w.from ? { from: w.from } : {}),
        base: w.base,
        tip: w.tip,
        brief: w.brief,
        ...(w.documents ? { documents: w.documents.files } : {}),
        commits: changes.commits,
        files: { ...changes.files, listed: changes.files.listed.slice(0, 100) },
        ...(changes.uncommitted ? { uncommitted: changes.uncommitted } : {}),
        merge,
        ...(review
          ? {
              review: {
                marks: review.marks,
                ...(review.verdict ? { verdict: review.verdict } : {}),
              },
            }
          : {}),
      };
    },

    async thread(args) {
      const branch = branchOf(args);
      const last = count(args, 'last', 20, 100, 'a count from 1 to 100');
      const thread = await service('workspaces').thread(branch);
      return {
        recorded: thread.recorded,
        entries: thread.entries
          .slice(-last)
          .map((e) => ('text' in e ? { ...e, text: cut(e.text, MAX_ENTRY) } : e)),
        ...(thread.verdict ? { verdict: thread.verdict } : {}),
      };
    },

    async activity(args) {
      const nucleus = flag(args, 'nucleus');
      const named = args.branch !== undefined;
      if (nucleus === named)
        throw new ToolProblem("branch: a workspace's branch, or nucleus: true");
      const within = { maxBytes: MAX_ACTIVITY };
      if (!nucleus) {
        return (await service('workspaces').exportActivity(branchOf(args), 'markdown', within))
          .text;
      }
      const own = services.nucleus?.exportActivity;
      if (!own) throw new ToolProblem('nucleus: none in this Symbiote');
      return (await own('markdown', within)).text;
    },

    async start_options() {
      const o = await service('workspaces').options();
      return {
        base: o.base,
        branches: o.branches.slice(0, 50),
        branchPrefixes: o.branchPrefixes,
        kinds: o.kinds,
        agents: o.agents,
        maxBrief: o.maxBrief,
      };
    },

    // Not asked (decision 582): a proposal, which starts nothing; the start that follows asks.
    async suggest_settings(args) {
      const picked = Object.fromEntries(
        ['kind', 'title', 'parts', 'agent', 'documents']
          .filter((k) => args[k] !== undefined)
          .map((k) => [k, args[k]]),
      );
      let request: SuggestRequest;
      try {
        request = parseSuggestRequest(JSON.stringify(picked));
      } catch (error) {
        throw new ToolProblem((error as Error).message);
      }
      return service('workspaces').suggest(request);
    },

    async reply(args) {
      const branch = branchOf(args);
      const text = words(args, 'text', 'the message for the agent');
      const stop = flag(args, 'stop');
      const runs =
        !stop && (await hiveOn()) ? drivenBy(await workspaceOf(branch))?.live : undefined;
      if (runs) {
        // Hive's runner stops what it runs once its writer has a new prompt (decision 1377).
        const ran = duration(Math.max(0, now().getTime() - Date.parse(runs.started)));
        throw new ToolProblem(
          `Hive's ${runs.kind} of ${branch} has run for ${ran}: a message would stop it, and Hive would check the work anew after the agent's turn. Send it once the ${runs.kind} is over, or now with stop: true`,
        );
      }
      const replied = await exclusive('a message is being sent', () =>
        service('workspaces').reply({
          branch,
          text,
          by: 'nucleus',
          ...(stop ? { stop: true } : {}),
        }),
      );
      watch.resumed(branch);
      return { workspace: row(replied.workspace), ...(replied.copy ? { copy: replied.copy } : {}) };
    },

    async stop_agent(args) {
      const branch = branchOf(args);
      const stopped = await service('workspaces').stopAgent(branch);
      return { workspace: row(stopped.workspace) };
    },
  };
  const ws = () => service('workspaces');

  /** One start's fields, checked as `/api/workspaces` checks them; its words but for the branch. */
  async function startOf(fields: Args, defaults: () => Promise<StartDefaults>) {
    const picked = Object.fromEntries(
      START_FIELDS.filter((k) => fields[k] !== undefined).map((k) => [k, fields[k]]),
    );
    let request: WorkspaceRequest;
    try {
      request = parseWorkspaceRequest(JSON.stringify(picked));
    } catch (error) {
      throw new ToolProblem((error as Error).message);
    }
    if (!request.kind || !WORK_KINDS.includes(request.kind)) {
      throw new ToolProblem(`kind: ${WORK_KINDS.join(', ')}`);
    }
    if (request.agent !== undefined && !AGENT_KINDS.includes(request.agent)) {
      throw new ToolProblem(`agent: ${AGENT_KINDS.join(' or ')}`);
    }
    const own = request.permissionMode;
    if (own !== undefined && !PERMISSION_MODES.includes(own)) {
      throw new ToolProblem('permissionMode: default (Ask), acceptEdits or auto');
    }
    // Settings' mode and the agent offered first, read only when the start does not say (V110).
    const known = request.agent !== undefined && (own !== undefined || request.agent === 'codex');
    const settled = known ? null : await defaults();
    const agent: AgentKind | undefined = request.agent ?? settled?.agent;
    // Refused before asking, as the start would refuse it.
    if (agent === 'codex' && own !== undefined) {
      throw new ToolProblem(
        "permissionMode: a permission mode is Claude Code's: Codex runs in its sandbox",
      );
    }
    // The settings it starts with, so the person confirms them too (decisions 584, 1091): the
    // start's own mode, else Settings'; every start is Hive's, in auto, while Hive is on (773).
    const hive = (await mcpOptions.withoutConfirm?.().catch(() => undefined)) === 'hive';
    const mode: PermissionMode = own ?? settled?.permissionMode ?? 'default';
    const modeWords =
      agent !== 'claude'
        ? ''
        : hive
          ? ', in Auto mode (Hive)'
          : `, in ${PERMISSION_NAMES[mode]} mode`;
    const by = `${agent ? `with ${AGENT_NAMES[agent]}` : 'with no agent installed'}${
      request.model ? ` on ${request.model}` : ''
    }${request.effort ? ` at ${request.effort}` : ''}${modeWords}`;
    const rest = `${by}${request.planFirst ? ', plan first' : ''}${
      request.from ? `, from ${request.from}` : ''
    }`;
    return { request, rest };
  }

  /** A start, once confirmed: one at a time, as the page's (the server's one-at-a-time rule). */
  const startNow = (request: WorkspaceRequest, caller: McpCaller) =>
    exclusive('a workspace is being started', () =>
      ws().start({ ...request, via: via(caller) }),
    ).then((started) => ({ workspace: row(started.workspace) }));

  const asking: Record<string, McpAsking> = {
    async start_workspace(args, caller) {
      if (args.workspaces === undefined) {
        const { request, rest } = await startOf(args, async () =>
          startDefaults(await ws().options()),
        );
        const title = request.title ? `, "${request.title}"` : '';
        return {
          words: `Start ${request.branch}${title}, ${rest}`,
          act: () => startNow(request, caller),
        };
      }
      // Several in one Confirm (MC3, decision 987).
      if (START_FIELDS.some((k) => args[k] !== undefined)) {
        throw new ToolProblem("workspaces: a list of starts, or one start's fields, not both");
      }
      const listed = args.workspaces;
      if (!Array.isArray(listed) || listed.length < 1 || listed.length > MAX_STARTS) {
        throw new ToolProblem(`workspaces: 1 to ${MAX_STARTS} starts`);
      }
      const [options, { workspaces }] = await Promise.all([ws().options(), ws().list()]);
      const defaults = () => Promise.resolve(startDefaults(options));
      const starts: Awaited<ReturnType<typeof startOf>>[] = [];
      for (const [i, one] of (listed as unknown[]).entries()) {
        if (!one || typeof one !== 'object' || Array.isArray(one)) {
          throw new ToolProblem(`workspaces[${i + 1}]: a start's fields`);
        }
        const unknown = Object.keys(one).find(
          (key) => !(START_FIELDS as readonly string[]).includes(key),
        );
        if (unknown !== undefined) {
          throw new ToolProblem(`workspaces[${i + 1}]: unknown argument: ${unknown}`);
        }
        try {
          starts.push(await startOf(one as Args, defaults));
        } catch (error) {
          throw new ToolProblem(`workspaces[${i + 1}]: ${(error as Error).message}`);
        }
      }
      const twice = starts.find((s, i) =>
        starts.some((t, j) => j < i && t.request.branch === s.request.branch),
      );
      if (twice) throw new ToolProblem(`workspaces: ${twice.request.branch} twice`);
      const items = starts.map(({ request, rest }) => {
        const branch = request.branch;
        // Checked before asking: what the start would refuse (MC3).
        const cant = workspaces.some((w) => w.branch === branch)
          ? `a workspace ${branch} exists already`
          : options.branches.some((b) => b.name === branch && !b.remote)
            ? `a branch ${branch} exists already`
            : undefined;
        return {
          name: branch,
          words: `${request.title ? `“${request.title}”, ` : ''}${rest}`,
          ...(cant ? { cant } : {}),
          act: () => startNow(request, caller),
        };
      });
      if (items.every((item) => item.cant)) {
        throw new ToolProblem(items.map((item) => `${item.name}: ${item.cant}`).join('; '));
      }
      return { words: `Start ${plural(items.length, 'workspace')}`, items, did: 'started' };
    },

    async restart_agent(args) {
      const branch = branchOf(args);
      const w = await workspaceOf(branch);
      const kind = w.agent.kind;
      return {
        words: `Start ${branch}'s agent again${kind ? ` (${AGENT_NAMES[kind]})` : ''}`,
        act: () =>
          exclusive('a workspace is being started', () =>
            service('workspaces').startAgent(branch),
          ).then((started) => {
            watch.resumed(branch);
            const told = drivenBy(w) ? { told: TOLD_AGAIN } : {};
            return { workspace: row(started.workspace), ...told };
          }),
        // NU10 (decision 1124): a workspace Hive stopped, as often a kind of stop as the person
        // set (1370), through Hive's gate. Without limits (NU12) however often, past the gate too.
        async atOnce(free): Promise<AtOnce> {
          const facts = await hiveOf(services.orchestrator, branch);
          if (typeof facts === 'string') return { limit: facts };
          const restarts = free ? Infinity : (services.orchestrator?.restarts() ?? 0);
          const limit = restartLimit(branch, facts, restarts);
          if (limit) return { limit };
          const pause = await services.orchestrator?.paused();
          if (pause && !free) throw new ToolProblem(pauseWords(pause));
          return pause ? { limit: pauseWords(pause) } : {};
        },
      };
    },

    async clean_workspace(args) {
      const unmerged = flag(args, 'unmerged');
      if (args.branches === undefined) {
        const branch = branchOf(args);
        const w = await workspaceOf(branch);
        const ended = await endedOf(w);
        // Hive's, checked before asking, as each of several is: a yes could only fail.
        const cant =
          drivenBy(w) && !unmerged && typeof ended === 'string' ? LEFT[ended] : undefined;
        if (cant) throw new ToolProblem(`${branch}: ${cant}`);
        return {
          words: unmerged
            ? `Clean up ${branch}: its agent's sessions and its worktree; its branch stays, not merged`
            : typeof ended !== 'string' && ended.how !== 'merged'
              ? `Clean up ${branch}: its agent's sessions, its worktree and its branch, ${
                  ended.how === 'landed' ? endedWords(ended) : 'which has no commit'
                }`
              : `Clean up ${branch}: its agent's sessions and its worktree, and its branch once merged`,
          act: () => ws().clean({ branch, ...(unmerged ? { unmerged: true } : {}) }),
          atOnce: async () =>
            unmerged ? unmergedLimit([{ branch, ended }]) : { limit: await cleanLimit(branch) },
        };
      }
      // Several in one Confirm (MC3, decision 987).
      if (args.branch !== undefined) {
        throw new ToolProblem("branches: a list of workspaces' branches, or branch, not both");
      }
      const listed = args.branches;
      if (
        !Array.isArray(listed) ||
        listed.length < 1 ||
        listed.length > MAX_CLEANS ||
        !listed.every((b) => typeof b === 'string' && b.trim() !== '' && b.length <= 255)
      ) {
        throw new ToolProblem(`branches: 1 to ${MAX_CLEANS} workspaces' branches`);
      }
      const branches = listed as string[];
      const twice = branches.find((b, i) => branches.indexOf(b) !== i);
      if (twice) throw new ToolProblem(`branches: ${twice} twice`);
      const { workspaces } = await ws().list();
      const found = branches.map((branch) => {
        const w = workspaces.find((one) => one.branch === branch);
        if (!w) throw new ToolProblem(`no workspace ${branch}`);
        return w;
      });
      const endings = await Promise.all(
        found.map(async (w) => ({ branch: w.branch, ended: await endedOf(w) })),
      );
      const items = found.map((w, i) => {
        const { branch } = w;
        const ended = endings[i]?.ended ?? 'not-merged';
        const changed = w.worktree.changed ?? 0;
        // Checked before asking: what the clean-up would refuse (MC3).
        const cant =
          typeof ended === 'string' && !unmerged
            ? LEFT[ended]
            : changed > 0
              ? `${plural(changed, 'file')} not committed in its worktree: commit or remove ${
                  changed === 1 ? 'it' : 'them'
                } first`
              : undefined;
        return {
          name: branch,
          words:
            typeof ended !== 'string' && (ended.how === 'merged' || !unmerged)
              ? endedWords(ended)
              : `${ended === 'loose-commit' ? 'at a commit on no branch' : 'not merged'}${
                  unmerged ? ': its branch stays' : ''
                }`,
          ...(cant ? { cant } : {}),
          act: () =>
            ws()
              .clean({ branch, ...(unmerged ? { unmerged: true } : {}) })
              .then(() => ({})),
        };
      });
      if (items.every((item) => item.cant)) {
        throw new ToolProblem(items.map((item) => `${item.name}: ${item.cant}`).join('; '));
      }
      const others =
        !unmerged &&
        endings.some(({ ended }) => typeof ended !== 'string' && ended.how !== 'merged');
      return {
        words: `Clean up ${plural(items.length, 'workspace')}: each one's worktree and agent sessions, and its branch once merged${others ? ', landed or answered' : ''}`,
        items,
        did: 'cleaned',
        atOnce: async () => {
          if (unmerged) return unmergedLimit(endings);
          // Those that cannot be cleaned up are said with what goes at once: nothing to ask of them.
          const limits = new Map<string, string>();
          for (const { name, cant } of items) {
            const limit = cant ? undefined : await cleanLimit(name);
            if (limit) limits.set(name, limit);
          }
          if (limits.size === 0) return {};
          const because = [...limits.values()].join('; ');
          const goes = items.filter(({ name }) => !limits.has(name));
          if (goes.every(({ cant }) => cant)) return { limit: because };
          return {
            split: {
              goes: { branches: goes.map(({ name }) => name) },
              asks: { branches: [...limits.keys()] },
              because,
            },
          };
        },
      };
    },
  };

  /**
   * How a workspace's work ended, when cleaning it up loses nothing, or what it would lose (decision
   * 1374); of the person's, and while Hive is off, merged or not, as before.
   */
  async function endedOf(w: WorkspaceSummary): Promise<WorkEnded | WorkLeft> {
    if (w.merged) return { how: 'merged' };
    return drivenBy(w) ? ws().cleanable(w.branch) : 'not-merged';
  }

  /**
   * A clean-up's limit (NU10, decisions 1124, 1374): only a workspace Hive drives whose work is
   * merged, landed or answered, so that nothing is lost; asked of git at the act.
   */
  async function cleanLimit(branch: string): Promise<string | undefined> {
    const facts = await hiveOf(services.orchestrator, branch);
    if (typeof facts === 'string') return facts;
    const ended = await ws().cleanable(branch);
    if (typeof ended !== 'string') return undefined;
    return ended === 'loose-commit'
      ? `${branch}'s worktree is at a commit no branch holds: the person decides`
      : `${branch} is not merged: the person decides`;
  }

  /**
   * `unmerged: true` removes the worktree of work not merged: never at once. Where the call would go
   * at once without it, it is refused: it would wait for the person for nothing (decision 1374).
   */
  async function unmergedLimit(
    of: readonly { branch: string; ended: WorkEnded | WorkLeft }[],
  ): Promise<AtOnce> {
    const limits = await Promise.all(of.map(({ branch }) => cleanLimit(branch)));
    if (limits.some((limit) => limit !== undefined)) {
      return { limit: 'unmerged: true cleans up work that is not merged: the person decides' };
    }
    const ended = of.map(
      (w) => `${w.branch} (${typeof w.ended === 'string' ? 'ended' : endedWords(w.ended)})`,
    );
    throw new ToolProblem(
      `unmerged: true is not needed for ${ended.join(', ')}: call it without unmerged: true, and it goes at once, without the person's Confirm`,
    );
  }

  return { reads, asking };
}
