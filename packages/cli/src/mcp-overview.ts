// Symbiote's MCP: the tools over everything (MC1): the overview, usage, the code map, a wait.
import type { WorkspaceSummary } from '@symbiote/core';
import type { McpContext, McpRead, McpAsking } from './mcp-context.js';
import { drivenBy, hiveNeeds } from './mcp-hive.js';
import { sleep, type McpLookup, type States } from './mcp-lookup.js';
import { words, count } from './mcp-tools.js';
import { mergeNews, workspaceNews, type News } from './mcp-watch.js';

/** Workspace states that wait on the person, and merge states. */
const WORKSPACE_NEEDS = new Set(['plan-ready', 'needs-you', 'ready', 'failed', 'not-started']);

const MERGE_NEEDS = new Set(['needs-you', 'ready', 'failed']);

/** What changed in the agents' and the merges' states from `before` to `after`. */
function changes(before: States, after: States): Record<string, unknown>[] {
  const changed: Record<string, unknown>[] = [];
  for (const [branch, state] of after.workspaces) {
    const was = before.workspaces.get(branch) ?? null;
    // One Hive drove at the start and does no more is not a new one.
    if (was === null && before.branches.has(branch)) continue;
    if (was !== state) changed.push({ workspace: branch, was, now: state });
  }
  for (const [branch, was] of before.workspaces) {
    if (!after.branches.has(branch)) changed.push({ workspace: branch, was, now: null });
  }
  for (const [id, entry] of after.merges) {
    const was = before.merges.get(id)?.state ?? null;
    if (was !== entry.state) {
      changed.push({ merge: id, branch: entry.branch, was, now: entry.state });
    }
  }
  for (const [id, entry] of before.merges) {
    if (!after.merges.has(id)) {
      changed.push({ merge: id, branch: entry.branch, was: entry.state, now: null });
    }
  }
  return changed;
}

/** The overview tools: those that run at once, and those that ask. */
export function mcpOverview(
  {
    services,
    held,
    lapsed,
    now,
    minuteMs,
    pollMs,
    hiveOn,
    watch,
  }: Pick<
    McpContext,
    'services' | 'held' | 'lapsed' | 'now' | 'minuteMs' | 'pollMs' | 'hiveOn' | 'watch'
  >,
  { service, states }: Pick<McpLookup, 'service' | 'states'>,
) {
  /** What someone must do about a workspace Hive drives, if anything (decision 1371). */
  const needsOf = (w: WorkspaceSummary) => {
    const hive = drivenBy(w);
    return hive && hiveNeeds(w, hive);
  };

  const reads: Record<string, McpRead> = {
    async overview(_args, caller) {
      const [status, list, queue, issues, missing] = await Promise.all([
        services.status(),
        services.workspaces?.list(),
        services.merges?.list(),
        // Hive's issue queue while the label watch is on (decision 1155); a read that fails, none.
        services.issueQueue?.answer().catch(() => null),
        // A new project (NU11): what it lacks before a workspace can start.
        services.setup?.missing().catch(() => null),
      ]);
      const workspaces = list?.workspaces ?? [];
      const merges = (queue?.merges ?? []).filter((e) => e.state !== 'landed');
      // A merged workspace is done, as the page's Done group has it (MC3, decision 993): counted as
      // merged, never among what needs the person.
      const counts: Record<string, number> = {};
      for (const w of workspaces) {
        const state = w.merged ? 'merged' : (drivenBy(w)?.step ?? w.agent.state);
        counts[state] = (counts[state] ?? 0) + 1;
      }
      // The asks that wait; lapsed ones, kept for a late yes, with what became of them (MC3).
      const open = [...held.values()].filter((h) => !h.ask.stage).map((h) => h.ask.words);
      const at = now().getTime();
      const late = [...lapsed.values()]
        .filter((l) => l.until > at)
        .map((l) => ({
          words: l.words,
          asked: l.asked,
          now: l.now,
          ...(l.results ? { results: l.results } : {}),
        }));
      // What it names below, Nucleus's conversation was told (decision 1372).
      await watch.tell(caller, [
        ...workspaces.filter((w) => needsOf(w) !== undefined).flatMap(workspaceNews),
        ...merges.flatMap(mergeNews),
      ]);
      return {
        ...(services.name ? { repository: services.name } : {}),
        checkout: {
          branch: status.branch,
          head: status.head,
          changed: status.changed,
          ...(status.operation ? { operation: status.operation } : {}),
        },
        ...(missing?.commit
          ? {
              setup: {
                missing: ['a first commit', ...(missing.origin ? ['origin'] : [])],
                tool: 'set_up_repository',
              },
            }
          : {}),
        needsYou: [
          // One Hive drives needs someone when Hive stopped it or waits for the person, whatever its
          // agent's state between turns (decision 1371).
          ...workspaces.flatMap((w): Record<string, unknown>[] => {
            if (drivenBy(w)) return [needsOf(w)].filter((needs) => needs !== undefined);
            if (w.merged || !WORKSPACE_NEEDS.has(w.agent.state)) return [];
            return [
              {
                workspace: w.branch,
                state: w.agent.state,
                ...(w.agent.waitingFor ? { waitingFor: w.agent.waitingFor } : {}),
                ...(w.agent.error ? { error: w.agent.error } : {}),
              },
            ];
          }),
          ...merges
            .filter((e) => MERGE_NEEDS.has(e.state))
            .map((e) => ({
              merge: e.id,
              branch: e.branch,
              state: e.state,
              ...(e.message ? { message: e.message } : {}),
            })),
        ],
        workspaces: counts,
        merges: merges.map((e) => ({ id: e.id, branch: e.branch, into: e.into, state: e.state })),
        ...(issues?.watch
          ? {
              issueQueue: {
                label: issues.label,
                atOnce: issues.atOnce,
                issues: issues.entries.map((e) => ({
                  number: e.number,
                  ...(e.title ? { title: e.title } : {}),
                  state: e.state,
                  ...(e.wait ? { wait: e.wait } : {}),
                })),
              },
            }
          : {}),
        ...(open.length > 0 ? { asks: open } : {}),
        ...(late.length > 0 ? { lapsed: late } : {}),
      };
    },

    async usage() {
      return service('usage').report();
    },

    async code_map(args) {
      const folder =
        args.folder === undefined ? '' : words(args, 'folder', 'a repo-relative folder', 1000);
      const prefix = folder.replace(/^\.?\/+|\/+$/g, '');
      const map = await service('monitor').map();
      const groups = new Map<
        string,
        { folder: string; files: number; code: number; lines: number }
      >();
      for (const file of map.files) {
        if (file.kind === 'aside') continue;
        if (prefix && !file.path.startsWith(`${prefix}/`)) continue;
        const rest = prefix ? file.path.slice(prefix.length + 1) : file.path;
        const name = rest.split('/')[0] ?? rest;
        const key = prefix ? `${prefix}/${name}` : name;
        const group = groups.get(key) ?? { folder: key, files: 0, code: 0, lines: 0 };
        group.files += 1;
        group.code += file.code;
        group.lines += file.lines;
        groups.set(key, group);
      }
      return {
        commit: map.commit,
        ...(map.branch ? { branch: map.branch } : {}),
        folders: [...groups.values()].sort((a, b) => b.code - a.code).slice(0, 30),
      };
    },

    async wait(args, caller, signal) {
      const most = await watch.most(caller);
      const minutes = count(args, 'minutes', most, most, `from 1 to ${most}`);
      return watch.during(caller, async () => {
        const hive = await hiveOn();
        const before = await states(hive);
        const ear = await watch.ear(caller, before.news);
        const said = (news: News[]) => {
          ear.tell(news);
          return news.map((n) => n.said);
        };
        // What came between two waits ends this one at once (decision 1372).
        const missed = ear.unheard(before.news);
        if (missed.length > 0) return { changed: said(missed) };
        const until = Date.now() + minutes * minuteMs;
        while (Date.now() < until && !signal.aborted) {
          await sleep(Math.min(pollMs, Math.max(0, until - Date.now())), signal);
          if (signal.aborted) break;
          const after = await states(hive);
          const changed = [...changes(before, after), ...said(ear.unheard(after.news))];
          if (changed.length > 0) return { changed };
        }
        return { changed: [], waited: minutes };
      });
    },
  };
  const asking: Record<string, McpAsking> = {};
  return { reads, asking };
}
