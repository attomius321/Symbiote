// Symbiote's MCP: the merger's tools (MC1): the queue and a log; a merge queued, landed, resolved,
// retried, rechecked or removed once asked.
import { MERGE_STRATEGIES, type MergeEntry, type MergeStrategy } from '@symbiote/core';
import { approveAndQueue, type Approved } from './approve-merge.js';
import type { McpContext, McpRead, McpAsking } from './mcp-context.js';
import type { McpLookup } from './mcp-lookup.js';
import { via, ToolProblem, short, plural, words, branchOf, idOf, count } from './mcp-tools.js';
import { hiveOf, landingLimit, type AtOnce } from './mcp-limits.js';
import { mergeNews } from './mcp-watch.js';

/** An approval's answer: its queue entry as a row (MC3). */
export const approvedRow = (approved: Approved) =>
  approved.merge && 'id' in approved.merge
    ? { ...approved, merge: mergeRow(approved.merge) }
    : approved;

/** A merge's `strategy` argument, checked; undefined when absent. */
export function strategyOf(args: Record<string, unknown>): MergeStrategy | undefined {
  const { strategy } = args;
  if (strategy !== undefined && !MERGE_STRATEGIES.includes(strategy as MergeStrategy)) {
    throw new ToolProblem(`strategy: ${MERGE_STRATEGIES.join(' or ')}`);
  }
  return strategy as MergeStrategy | undefined;
}

/** A queue entry without its resolution's text or the check's whole output. */
export function mergeRow(e: MergeEntry) {
  return {
    id: e.id,
    branch: e.branch,
    head: e.head,
    into: e.into,
    state: e.state,
    title: e.title,
    updated: e.updated,
    ...(e.strategy ? { strategy: e.strategy } : {}),
    ...(e.behind ? { behind: e.behind } : {}),
    ...(e.merge ? { merge: e.merge } : {}),
    ...(e.message ? { message: e.message } : {}),
    ...(e.conflicts ? { conflicts: e.conflicts } : {}),
    ...(e.check
      ? {
          check: {
            commands: e.check.commands,
            ...(e.check.ok !== undefined ? { ok: e.check.ok } : {}),
            ...(e.check.failed ? { failed: e.check.failed } : {}),
            ...(e.check.ok === false && e.check.output
              ? { output: e.check.output.split('\n').slice(-20).join('\n') }
              : {}),
          },
        }
      : {}),
    ...(e.resolution
      ? {
          resolution: {
            agent: e.resolution.agent,
            regions: e.resolution.regions.map((r) => ({
              path: r.path,
              line: r.line,
              ...(r.note ? { note: r.note } : {}),
            })),
            ...(e.resolution.needsYou ? { needsYou: e.resolution.needsYou } : {}),
          },
        }
      : {}),
    ...(e.landed ? { landed: e.landed } : {}),
    ...(e.pushed ? { pushed: e.pushed } : {}),
  };
}

/** The merges tools: those that run at once, and those that ask. */
export function mcpMerges(
  { services, watch }: Pick<McpContext, 'services' | 'watch'>,
  { service, entryOf }: Pick<McpLookup, 'service' | 'entryOf'>,
) {
  /** Rechecks and retries Alpha Ceph made at once, by tool, entry and commit (decision 1124). */
  const doneOnce = new Set<string>();

  /** Whether `branch` is a workspace Hive drives (decision 1123), as a limit's words when not. */
  const hiveLimit = async (branch: string) => {
    const facts = await hiveOf(services.orchestrator, branch);
    return typeof facts === 'string' ? facts : undefined;
  };

  /** A queueing's limit at `head` (decisions 1124, 1125), as an `AtOnce`. */
  async function landing(branch: string, head: string | null | undefined): Promise<AtOnce> {
    const limit = await landingLimit(services, branch, head);
    return limit ? { limit } : {};
  }

  /** A merge action's limit on entry `e`: a workspace Hive drives, and `also`'s own. */
  const onEntry = (e: MergeEntry, also?: () => string | undefined) => async (): Promise<AtOnce> => {
    const limit = (await hiveLimit(e.branch)) ?? also?.();
    return limit ? { limit } : {};
  };

  /**
   * A recheck's or a retry's limit: once at once for each entry and approved commit; the act
   * remembers it.
   */
  const once =
    (tool: string, e: MergeEntry, act: () => Promise<unknown>) => async (): Promise<AtOnce> => {
      const key = `${tool}\u0000${e.id}\u0000${e.head}`;
      const limit =
        (await hiveLimit(e.branch)) ??
        (doneOnce.has(key)
          ? `Alpha Ceph ${tool === 'recheck_merge' ? 'ran its check again' : 'merged it again'} once already at ${short(e.head)}: the person decides`
          : undefined);
      if (limit) return { limit };
      return {
        act: async () => {
          doneOnce.add(key);
          return act();
        },
      };
    };

  /**
   * A branch nobody approved at its tip, as its review resolves it (MC3, decision 992); null when
   * there is no such branch, or no reviews here.
   */
  async function unapproved(branch: string, approvedAt: string | undefined) {
    const reviews = services.reviews;
    if (!reviews) return null;
    const found = await reviews.resolve(branch).catch(() => null);
    if (!found || found.info.head === approvedAt) return null;
    return { reviews, ...found };
  }

  const reads: Record<string, McpRead> = {
    async merges(args, caller) {
      const merger = service('merges');
      const branch = args.branch === undefined ? undefined : branchOf(args);
      const [{ merges }, targets] = await Promise.all([
        merger.list(),
        branch ? merger.targets(branch) : Promise.resolve(undefined),
      ]);
      await watch.tell(caller, merges.flatMap(mergeNews));
      return {
        merges: merges.map(mergeRow),
        ...(targets
          ? {
              targets: {
                branches: targets.branches,
                into: targets.into,
                ...(targets.head ? { head: targets.head } : {}),
                strategy: targets.strategy,
                ...(targets.fastForward ? { fastForward: targets.fastForward } : {}),
                ...(targets.blocked ? { blocked: targets.blocked } : {}),
              },
            }
          : {}),
      };
    },

    async merge_log(args) {
      const id = idOf(args);
      const last = count(args, 'last', 60, 400, 'a count from 1 to 400');
      const read = await service('merges').log(id, 0);
      if (!read) throw new ToolProblem(`no merge ${id}`);
      return { lines: read.lines.slice(-last), of: read.lines.length };
    },
  };
  const asking: Record<string, McpAsking> = {
    async queue_merge(args, caller) {
      const branch = branchOf(args);
      const into =
        args.into === undefined ? undefined : words(args, 'into', 'a branch to merge into', 255);
      const strategy = strategyOf(args);
      const merger = service('merges');
      const targets = await merger.targets(branch);
      // A fast-forward its target can no longer take, merged with a merge commit instead (V67).
      const waiting = targets.entry?.behind ? targets.entry : undefined;
      if (waiting && strategy === 'merge') {
        return {
          words: `Merge ${branch} into ${waiting.into} with a merge commit: it cannot fast-forward`,
          act: () => merger.mergeCommit(waiting.id).then(mergeRow),
          atOnce: onEntry(waiting),
        };
      }
      const target = into ?? targets.into;
      if (targets.blocked) {
        // Nobody approved its tip (MC3, decision 992): approved and queued in one Confirm.
        const found = await unapproved(branch, targets.head);
        if (!found) throw new ToolProblem(targets.blocked);
        if (targets.entry) throw new ToolProblem(`${branch} is in the merge queue already`);
        if (!target) throw new ToolProblem('into: the branch to merge into');
        if (!targets.branches.includes(target)) {
          throw new ToolProblem(`into: one of ${targets.branches.join(', ')}`);
        }
        const { reviews, info, pair } = found;
        const fastForward = (strategy ?? targets.strategy) === 'fast-forward';
        const read = (side: 'base' | 'head', path: string) =>
          services.readFile(side === 'base' ? pair.base : pair.head, path);
        const approve = (by?: 'hive') =>
          approveAndQueue(
            { reviews, merges: merger },
            info,
            {
              event: 'approve',
              body: 'Approved through queue_merge: merged without a review in Symbiote.',
              comments: [],
              via: via(caller),
            },
            read,
            { into: target, ...(strategy ? { strategy } : {}), ...(by ? { by } : {}) },
          ).then(approvedRow);
        return {
          words: `Approve ${branch} at ${short(info.head)} (not reviewed in Symbiote) and ${
            fastForward
              ? `fast-forward ${target} to it: no merge commit`
              : `merge it into ${target}`
          }`,
          act: () => approve(),
          // NU10 (decision 1125): at once, queued as Hive's, so Hive's landing rules hold.
          atOnce: async () => {
            const at = await landing(branch, info.head);
            return at.limit ? at : { act: () => approve('hive') };
          },
        };
      }
      if (!target) throw new ToolProblem('into: the branch to merge into');
      if (!targets.branches.includes(target)) {
        throw new ToolProblem(`into: one of ${targets.branches.join(', ')}`);
      }
      const head = targets.head;
      if (!head) throw new ToolProblem(`${branch} has no approval to merge`);
      const fastForward = (strategy ?? targets.strategy) === 'fast-forward';
      if (fastForward && !targets.fastForward?.includes(target)) {
        throw new ToolProblem(
          `${target} has commits ${branch} does not: it cannot fast-forward (strategy merge: a merge commit)`,
        );
      }
      const enqueue = (by?: 'hive') =>
        merger
          .enqueue({
            branch,
            into: target,
            ...(strategy ? { strategy } : {}),
            ...(by ? { by } : {}),
          })
          .then(mergeRow);
      return {
        words: fastForward
          ? `Fast-forward ${target} to ${branch} at ${short(head)}: no merge commit`
          : `Merge ${branch} at ${short(head)} into ${target}`,
        act: () => enqueue(),
        atOnce: async () => {
          const at = await landing(branch, head);
          return at.limit ? at : { act: () => enqueue('hive') };
        },
      };
    },

    async land_merge(args) {
      const e = await entryOf(idOf(args));
      if (e.state !== 'ready') {
        throw new ToolProblem(
          `${e.branch}'s merge into ${e.into} is ${e.state}, not ready to land`,
        );
      }
      return {
        words: `Land the merge of ${e.branch} into ${e.into}${e.merge ? ` (${short(e.merge)})` : ''}`,
        act: () => service('merges').land(e.id).then(mergeRow),
        atOnce: onEntry(e),
      };
    },

    async merge_resolution(args) {
      const e = await entryOf(idOf(args));
      const approve = args.approve;
      if (typeof approve !== 'boolean') throw new ToolProblem('approve: true or false');
      const comments = approve ? '' : words(args, 'comments', 'what the merger should do instead');
      if (e.state !== 'needs-you' || !e.resolution) {
        throw new ToolProblem(`${e.branch}'s merge has no resolution to answer (it is ${e.state})`);
      }
      const regions = plural(e.resolution.regions.length, 'region');
      return approve
        ? {
            words: `Accept the merger's resolution of ${e.branch} into ${e.into} (${regions}), and land it`,
            act: () => service('merges').approve(e.id).then(mergeRow),
            // Amends decision 147 for this case (NU10, 1124): only once its check passed.
            atOnce: onEntry(e, () =>
              e.check?.ok === true
                ? undefined
                : `the resolution's check ${e.check?.ok === false ? 'failed' : 'has not passed'}: the person decides`,
            ),
          }
        : {
            words: `Ask the merger again on ${e.branch} into ${e.into}: "${comments.slice(0, 120)}"`,
            act: () => service('merges').requestChanges(e.id, comments).then(mergeRow),
            atOnce: onEntry(e),
          };
    },

    async retry_merge(args) {
      const e = await entryOf(idOf(args));
      const act = () => service('merges').retry(e.id).then(mergeRow);
      return {
        words: `Merge ${e.branch} into ${e.into} again`,
        act,
        atOnce: once('retry_merge', e, act),
      };
    },

    async recheck_merge(args) {
      const e = await entryOf(idOf(args));
      const act = () => service('merges').recheck(e.id).then(mergeRow);
      return {
        words: `Run the check of ${e.branch}'s merge into ${e.into} again`,
        act,
        atOnce: once('recheck_merge', e, act),
      };
    },

    // MC3 (decision 990): merged work marked in the docs, where the repository says how.
    async mark_merged(args) {
      const marks = services.marks;
      if (!marks?.configured()) {
        throw new ToolProblem(
          'symbiote/config.json names no `merged` commands to mark merged work',
        );
      }
      const into =
        args.into === undefined ? undefined : words(args, 'into', 'a branch to mark on', 255);
      /** A merge into the branch under way: moving it would merge that one again. */
      const busy = async (on: string) => {
        const queue = await services.merges?.list();
        const running = queue?.merges.find(
          (e) => e.into === on && e.state !== 'queued' && e.state !== 'landed',
        );
        if (running) {
          throw new ToolProblem(
            `${running.branch}'s merge into ${on} is ${running.state}: mark merged work once it lands or leaves the queue`,
          );
        }
      };
      let plan;
      try {
        plan = await marks.preview(into);
      } catch (error) {
        throw new ToolProblem((error as Error).message);
      }
      await busy(plan.into);
      if (plan.files.length === 0) {
        throw new ToolProblem(
          `Nothing to mark on ${plan.into}: ${plan.output || 'no file changed'}`,
        );
      }
      const shown = plan.files.slice(0, 3).join(', ');
      const more = plan.files.length > 3 ? ` and ${plural(plan.files.length - 3, 'more')}` : '';
      return {
        words: `Mark merged work on ${plan.into}: one commit of ${plural(plan.files.length, 'file')} (${shown}${more})${
          plan.push ? `, pushed` : ''
        }`,
        act: async () => {
          await busy(plan.into);
          return marks.mark(plan.into);
        },
        // NU10: the repository's own commands, one commit, pushed as merge.push says.
        atOnce: () => Promise.resolve({}),
      };
    },

    async remove_merge(args) {
      const e = await entryOf(idOf(args));
      return {
        words: `Take ${e.branch}'s merge into ${e.into} out of the queue, with its log`,
        act: () =>
          service('merges')
            .remove(e.id)
            .then(() => ({ removed: e.id })),
        // Never a merge Hive or the queue still works on (decision 1124).
        atOnce: onEntry(e, () =>
          e.state === 'failed' || e.state === 'landed'
            ? undefined
            : `${e.branch}'s merge is ${e.state}: only a failed or landed one goes out at once`,
        ),
      };
    },
  };
  return { reads, asking };
}
