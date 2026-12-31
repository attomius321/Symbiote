// What Alpha Ceph was told of Hive's work (decision 1372). Hive stops a workspace whenever it does,
// often while Alpha Ceph is at another: a `wait` compared the states at its start with those after,
// so a stop that fell between two waits was never said. What someone may act on is now news until
// Nucleus's conversation was told of it, by `wait` or by a tool that lists it. Kept in memory: a
// restarted Symbiote tells the stops there are once more.
import type { McpCaller, MergeEntry, MergeState, WorkspaceSummary } from '@symbiote/core';
import type { McpContext, McpServices } from './mcp-context.js';
import { drivenBy, hiveSays, waitsForPerson } from './mcp-hive.js';

/** Something that is someone's turn, or over. */
export interface News {
  /** What it is of: a workspace, or a merge. */
  of: string;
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

/** What each of Symbiote's MCP's callers was told of Hive's work. */
export function mcpWatch({
  services,
  hiveOn,
}: Pick<McpContext, 'hiveOn'> & { services: Pick<McpServices, 'nucleus'> }) {
  /** Nucleus's conversation, by when it started, and what it was told. */
  let told: { started: string; ear: Ear } | undefined;

  /** What Nucleus's conversation was told; undefined for another agent, or with no conversation. */
  async function nucleusEar(caller: McpCaller): Promise<Ear | undefined> {
    if (caller.via !== 'nucleus') return undefined;
    const conversation = await services.nucleus?.conversation?.().catch(() => null);
    if (!conversation?.started) return undefined;
    if (told?.started !== conversation.started) {
      told = { started: conversation.started, ear: earOf(new Map(), conversation.started) };
    }
    return told.ear;
  }

  return {
    /** The ear of `caller`'s wait: another agent's starts from what there is, kept for that wait. */
    async ear(caller: McpCaller, there: readonly News[]): Promise<Ear> {
      const kept = await nucleusEar(caller);
      return kept ?? earOf(new Map(there.map((n) => [n.of, n.word])));
    },
    /** Nucleus's conversation was told `news` by a tool's answer, while Hive is on. */
    async tell(caller: McpCaller, news: readonly News[]): Promise<void> {
      if (news.length > 0 && (await hiveOn())) (await nucleusEar(caller))?.tell(news);
    },
  };
}

export type McpWatch = ReturnType<typeof mcpWatch>;
