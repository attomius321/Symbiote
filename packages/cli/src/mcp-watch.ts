// What Alpha Ceph was told of Hive's work (decision 1372). Hive stops a workspace whenever it does,
// often while Alpha Ceph is at another: a `wait` compared the states at its start with those after,
// so a stop that fell between two waits was never said. What someone may act on is now news until
// Nucleus's conversation was told of it, by `wait` or by a tool that lists it. Kept in memory: a
// restarted Symbiote tells the stops there are once more. And whether a `wait` of its runs at all
// (decision 1373): Symbiote starts no turn of an agent's (364), so a turn that ended without one
// left Hive's stops with nobody. Its Stop hook (`nucleus-watch.ts`) asks here before a turn ends.
import type { McpCaller, MergeEntry, MergeState, WorkspaceSummary } from '@symbiote/core';
import type { McpContext } from './mcp-context.js';
import { drivenBy, hiveSays, hiveWorks, waitsForPerson } from './mcp-hive.js';
import { MAX_WAIT, MAX_WATCH } from './mcp-tools.js';

/** Something that is someone's turn, or over. */
export interface News {
  /** What it is of: a workspace, or a merge; and its name in a sentence. */
  of: string;
  name: string;
  /** Another word is other news: another stop, another failure. */
  word: string;
  /** When what it is of was over and needs nobody: old news to a conversation started later. */
  over?: string;
  /** As `wait` says it. */
  said: Record<string, unknown>;
}

/**
 * A workspace Hive drives, once it is not Hive's turn: stopped, landed, answered, or waiting for
 * the person. Not each turn of its writer's: Hive takes those.
 */
export function workspaceNews(w: WorkspaceSummary): News[] {
  const hive = drivenBy(w);
  if (!hive) return [];
  const waitingFor = waitsForPerson(hive);
  const over = hive.step === 'landed' || hive.step === 'answered';
  if (!waitingFor && !over && (hive.step !== 'stuck' || w.merged)) return [];
  const ended = hive.landing?.ended;
  return [
    {
      of: `workspace ${w.branch}`,
      name: w.branch,
      word: waitingFor ?? `${hive.step} ${hive.stopped ?? ended ?? ''}`,
      ...(hive.step === 'landed' && ended ? { over: ended } : {}),
      said: { workspace: w.branch, ...(waitingFor ? { waitingFor } : {}), hive: hiveSays(hive) },
    },
  ];
}

/** Merge states that are someone's turn, or its end; the others are the merger's. */
const MERGE_NEWS: ReadonlySet<MergeState> = new Set(['needs-you', 'ready', 'failed', 'landed']);

/** A merge once it is not the merger's turn; Hive's own are said by their workspace. */
export function mergeNews(e: MergeEntry): News[] {
  if (e.by === 'hive' || !MERGE_NEWS.has(e.state)) return [];
  return [
    {
      of: `merge ${e.id}`,
      name: `the merge of ${e.branch}`,
      word: `${e.state} ${e.updated}`,
      ...(e.state === 'landed' ? { over: e.landed ?? e.updated } : {}),
      said: {
        merge: e.id,
        branch: e.branch,
        now: e.state,
        ...(e.message ? { message: e.message } : {}),
      },
    },
  ];
}

/** Everything that is someone's turn, or over. */
export const newsOf = (
  workspaces: readonly WorkspaceSummary[],
  merges: readonly MergeEntry[],
): News[] => [...workspaces.flatMap(workspaceNews), ...merges.flatMap(mergeNews)];

/** What one who waits was told: `unheard` of what there is now, and `tell` what an answer says. */
export interface Ear {
  unheard(news: readonly News[]): News[];
  tell(news: readonly News[]): void;
}

/** An ear that was told `words`, by what they are of; `since`: what was over by then is no news. */
function earOf(words: Map<string, string>, since?: string): Ear {
  return {
    unheard(news) {
      // Hive's turn again: its next stop or landing is news, whatever its word.
      const now = new Set(news.map((n) => n.of));
      for (const of of words.keys()) if (!now.has(of)) words.delete(of);
      return news.filter(
        (n) => words.get(n.of) !== n.word && !(since && n.over !== undefined && n.over <= since),
      );
    },
    tell(news) {
      for (const n of news) words.set(n.of, n.word);
    },
  };
}

/** Most names the question gives of the workspaces it is about. */
const MAX_NAMES = 5;

/** How long a stopped workspace whose agent was given work is Hive's to take up: its next looks. */
const TAKEN_UP_MS = 60_000;

const named = (names: readonly string[]) =>
  names.length > MAX_NAMES
    ? `${names.slice(0, MAX_NAMES).join(', ')} and ${names.length - MAX_NAMES} more`
    : names.join(', ');

/** What Alpha Ceph is told before a turn ends with none of its waits running. */
function question(untold: readonly News[], works: readonly string[]): string {
  if (untold.length > 0) {
    return `Symbiote: Hive has news you were not told of: ${named(untold.map((n) => n.name))}. Call wait now, without minutes: it answers at once with what happened. Act on it, and while Hive works on a workspace, call wait again before you end your turn.`;
  }
  return `Symbiote: Hive works on ${named(works)}, and no wait of yours runs: its next stop would reach nobody. Call wait now, without minutes, then end your turn: after about two minutes the call goes on in the background, and its answer starts your next turn.`;
}

/** What each of Symbiote's MCP's callers was told of Hive's work, and whether Nucleus waits. */
export function mcpWatch({
  services,
  hiveOn,
  now,
}: Pick<McpContext, 'services' | 'hiveOn' | 'now'>) {
  /** Nucleus's conversation, by when it started, and what it was told. */
  let told: { started: string; ear: Ear } | undefined;
  /** Nucleus's `wait`s that run now. */
  let running = 0;
  /** Whether its Stop hook asked for a `wait` since the last one began. */
  let asked = false;
  /** When a tool last gave a workspace's agent work. */
  const given = new Map<string, number>();

  /** A stopped workspace whose agent a tool gave work since: Hive's record says so a moment later. */
  function startedAgain(w: WorkspaceSummary): boolean {
    const at = given.get(w.branch) ?? 0;
    const hive = drivenBy(w);
    if (hive?.step !== 'stuck' || now().getTime() - at > TAKEN_UP_MS) return false;
    return at > Date.parse(hive.stopped ?? '');
  }

  /** Nucleus's conversation now, while Hive is on; undefined for none. */
  async function conversation() {
    if (!(await hiveOn())) return undefined;
    return (await services.nucleus?.conversation?.().catch(() => null)) ?? undefined;
  }

  /** What the conversation started at `started` was told: another's is not its. */
  function earSince(started: string): Ear {
    if (told?.started !== started) told = { started, ear: earOf(new Map(), started) };
    return told.ear;
  }

  /** What Nucleus's conversation was told; undefined for another agent, or with no conversation. */
  async function nucleusEar(caller: McpCaller): Promise<Ear | undefined> {
    const started = caller.via === 'nucleus' ? (await conversation())?.started : undefined;
    return started ? earSince(started) : undefined;
  }

  /** Whether Alpha Ceph acts for the person: without limits (NU12), or by a group (NU10). */
  async function orchestrates(): Promise<boolean> {
    if ((await services.orchestrator?.limits().catch(() => true)) === false) return true;
    const groups = await services.orchestrator?.groups().catch(() => undefined);
    return !!groups && Object.values(groups).some(Boolean);
  }

  /** The minutes `caller`'s `wait` may take: more for Alpha Ceph on Claude Code (`MAX_WATCH`). */
  async function most(caller: McpCaller): Promise<number> {
    const claude = caller.via === 'nucleus' && (await conversation())?.agent === 'claude';
    return claude ? MAX_WATCH : MAX_WAIT;
  }

  return {
    most,

    /** Whether `caller` is to keep a `wait` running: who its Stop hook asks (`ask`). */
    keeps: async (caller: McpCaller): Promise<boolean> =>
      (await most(caller)) === MAX_WATCH && (await orchestrates()),

    /** The ear of `caller`'s wait: another agent's starts from what there is, kept for that wait. */
    async ear(caller: McpCaller, there: readonly News[]): Promise<Ear> {
      const kept = await nucleusEar(caller);
      return kept ?? earOf(new Map(there.map((n) => [n.of, n.word])));
    },

    /** Nucleus's conversation was told `news` by a tool's answer, while Hive is on. */
    async tell(caller: McpCaller, news: readonly News[]): Promise<void> {
      if (news.length > 0) (await nucleusEar(caller))?.tell(news);
    },

    /** A tool gave `branch`'s agent work: a stop of it before now is over once Hive looks. */
    resumed(branch: string): void {
      given.set(branch, now().getTime());
    },

    /** Runs `caller`'s `wait`; while Nucleus's runs, its Stop hook asks for no other. */
    async during<T>(caller: McpCaller, wait: () => Promise<T>): Promise<T> {
      if (caller.via !== 'nucleus') return wait();
      running += 1;
      asked = false;
      try {
        return await wait();
      } finally {
        running -= 1;
      }
    },

    /**
     * What Alpha Ceph's Stop hook tells it before a turn of `session`'s ends (decision 1373): to
     * call `wait`, when none of its runs and Hive works on a workspace or has news it was not told
     * of; undefined lets the turn end. Once for each `wait` that is missing: `again`, a Stop hook
     * has kept this turn going already.
     */
    async ask(session: string, again: boolean): Promise<string | undefined> {
      const own = await conversation();
      if (own?.agent !== 'claude' || own.sessionId !== session || !own.started) return undefined;
      if (!(await orchestrates())) return undefined;
      const [list, queue] = await Promise.all([
        services.workspaces?.list(),
        services.merges?.list(),
      ]);
      const workspaces = list?.workspaces ?? [];
      const untold = earSince(own.started).unheard(newsOf(workspaces, queue?.merges ?? []));
      const works = workspaces.flatMap((w) => {
        if (startedAgain(w)) return [`${w.branch} (started again)`];
        return hiveWorks(w) ? [`${w.branch} (${w.hive?.step})`] : [];
      });
      if (untold.length === 0 && works.length === 0) return undefined;
      if (running > 0 || (again && asked)) return undefined;
      asked = true;
      return question(untold, works);
    },
  };
}

export type McpWatch = ReturnType<typeof mcpWatch>;
