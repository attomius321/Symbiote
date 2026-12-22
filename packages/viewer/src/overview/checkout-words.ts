// The Overview's line under its title (V119; the status bar's left side until then, decision 879): where
// the person's checkout is, and how it stands with the branch it tracks. Pure.
import type { LocalBranch, Operation, RepoStatus } from '@symbiote/core';
import { plural } from '../ui/plural.js';

const OPERATIONS: Record<Operation, string> = {
  merge: 'a merge',
  rebase: 'a rebase',
  am: 'applying patches',
  'cherry-pick': 'a cherry-pick',
  revert: 'a revert',
  bisect: 'a bisect',
};

/** "2 commits ahead of origin/main"; nothing for a branch that tracks none. */
function standing(branch: LocalBranch | undefined): string | undefined {
  if (!branch?.upstream) return undefined;
  const { upstream, gone, ahead = 0, behind = 0 } = branch;
  if (gone) return `${upstream} is gone`;
  if (ahead > 0 && behind > 0) return `${ahead} ahead and ${behind} behind ${upstream}`;
  if (ahead > 0) return `${plural(ahead, 'commit')} ahead of ${upstream}`;
  if (behind > 0) return `${plural(behind, 'commit')} behind ${upstream}`;
  return `up to date with ${upstream}`;
}

/** Where the checkout is: "main b0e738e, up to date with origin/main". `branches`: null until read. */
export function checkoutWords(
  { branch, head, operation }: Pick<RepoStatus, 'branch' | 'head' | 'operation'>,
  branches: readonly LocalBranch[] | null,
): string {
  if (!head) return `${branch ?? 'No branch'}, no commits yet`;
  const at = branch ? `${branch} ${head.slice(0, 7)}` : `Detached at ${head.slice(0, 7)}`;
  const then = operation
    ? `in the middle of ${OPERATIONS[operation]}`
    : standing(branch ? branches?.find((known) => known.name === branch) : undefined);
  return then ? `${at}, ${then}` : at;
}
