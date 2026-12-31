// How a workspace's work ended, when cleaning it up loses nothing (decisions 1374, 1375): merged into
// the default branch, landed by Hive in another one, or answered by Hive with no commit. Read in git
// at the act: Hive's record alone never says that work landed.
import { existsSync } from 'node:fs';
import { commitsBetween, headIsKept, isAncestor, isCommit, type RefList } from '@symbiote/core';
import { readHive } from './hive-record.js';
import type { ReviewPlace } from './reviews.js';
import type { WorkspacesContext } from './workspace-context.js';
import type { WorkspaceFile } from './workspace-record.js';
import type { WorkspaceTrunk } from './workspace-trunk.js';

/** Why a clean-up of a workspace loses nothing. */
export type WorkEnded =
  /** Its commits are all in the default branch. */
  | { how: 'merged' }
  /** Hive landed it in `into`, another branch, and git shows its commits there. */
  | { how: 'landed'; into: string }
  /** Hive ended it with an answer, and it has no commit of its own. */
  | { how: 'answered' };

/** What a clean-up would lose: work not merged, or a commit that only its worktree names. */
export type WorkLeft = 'not-merged' | 'loose-commit';

/** How a workspace's work ended, over `repo`. */
export function workspaceEnding(
  { repo }: Pick<WorkspacesContext, 'repo'>,
  { mainOf, trunkOf }: Pick<WorkspaceTrunk, 'mainOf' | 'trunkOf'>,
) {
  /** The refs named `name`, here and on each remote, that hold `tip`: by their full names. */
  async function holding(refs: RefList, name: string | null | undefined, tip: string) {
    const named = [
      ...refs.branches
        .filter((b) => b.name === name)
        .map((b) => ({ ref: `refs/heads/${b.name}`, sha: b.sha })),
      ...refs.remotes
        .filter((r) => r.branch === name)
        .map((r) => ({ ref: `refs/remotes/${r.name}`, sha: r.sha })),
    ];
    const held: string[] = [];
    for (const { ref, sha } of named) if (await isAncestor(repo, tip, sha)) held.push(ref);
    return held;
  }

  /**
   * How `workspace`'s work ended, and `held`, the refs besides its branch that hold its tip, which
   * let its branch go; null for work not merged.
   */
  async function endingOf(
    where: ReviewPlace,
    workspace: WorkspaceFile,
    refs: RefList,
  ): Promise<{ ended: WorkEnded; held: string[] } | null> {
    const tip = refs.branches.find((b) => b.name === workspace.branch)?.sha;
    if (!tip || !(await isCommit(repo, workspace.base))) return null;
    const committed = (await commitsBetween(repo, workspace.base, tip, 1)).count > 0;
    if (committed) {
      for (const end of await trunkOf(refs)) {
        if (await isAncestor(repo, tip, end)) return { ended: { how: 'merged' }, held: [] };
      }
    }
    // Hive's record of an earlier workspace of the same name stays: only one Hive drives is asked.
    const hive = workspace.hive === true ? await readHive(where, workspace.branch) : null;
    if (hive?.step !== (committed ? 'landed' : 'answered')) return null;
    if (!committed) {
      const started = await holding(refs, workspace.from, tip);
      const held = started.length > 0 ? started : await holding(refs, await mainOf(refs), tip);
      return { ended: { how: 'answered' }, held };
    }
    const into = hive.landings?.findLast((l) => l.outcome === 'landed')?.into ?? workspace.from;
    if (!into) return null;
    const held = await holding(refs, into, tip);
    return held.length > 0 ? { ended: { how: 'landed', into }, held } : null;
  }

  /** Whether its worktree is at a commit no branch holds: one made with none checked out. */
  const isLoose = async (workspace: WorkspaceFile) =>
    existsSync(workspace.worktree) && !(await headIsKept(workspace.worktree));

  return { endingOf, isLoose };
}
