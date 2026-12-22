// What a workspace's toolbar and its row in the sidebar say of its branch: whether it merges (V17), and
// its name with its review's mark.
import { useEffect, useState } from 'react';
import type { BranchMerge, WorkspaceSummary } from '@symbiote/core';
import { reviewTip, type ReviewMark } from '../history/branchReviews.js';
import { GIT_PAGE } from '../shell/pages.js';
import type { WorkspaceRow } from './workspace-groups.js';
import { mergedForCard } from './workspace-next.js';
import { tip } from '../ui/tip.js';

/** Each branch's last check, for a list that asks nothing itself (⌘K's, V119). */
const lastChecks = new Map<string, BranchMerge | null>();

/** Whether a workspace merges, as last read for its row or its page; null when it was not. */
export const lastMergeCheck = (workspace: WorkspaceSummary): BranchMerge | null =>
  mergedForCard(workspace)
    ? null
    : (lastChecks.get(`${workspace.branch} ${workspace.tip}`) ?? null);

/**
 * Whether a workspace with commits merges into the branch it is reviewed against (V17's check,
 * V65), read once per tip and pick; not at all where it is not shown (`read` false).
 */
export function useMergeCheck(workspace: WorkspaceSummary, read = true): BranchMerge | null {
  const [merge, setMerge] = useState<BranchMerge | null>(null);
  const wanted = read && workspace.ahead > 0 && !mergedForCard(workspace) && workspace.tip !== null;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    fetch(`/api/workspaces/merge?branch=${encodeURIComponent(workspace.branch)}`)
      .then((response) => (response.ok ? (response.json() as Promise<BranchMerge>) : null))
      .then((check) => {
        lastChecks.set(`${workspace.branch} ${workspace.tip}`, check);
        if (live) setMerge(check);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [wanted, workspace.branch, workspace.tip, workspace.against]);
  return wanted ? merge : null;
}

/** A workspace's branch (a link to its commits) and its review's mark. */
export function WorkspaceBranch({
  row: { workspace },
  mark,
}: {
  row: WorkspaceRow;
  mark?: ReviewMark | undefined;
}) {
  const { branch } = workspace;
  return (
    <>
      {workspace.tip === null ? (
        <span className="ref-branch">{branch}</span>
      ) : (
        <a
          className="ref-branch"
          href={`${GIT_PAGE}?branch=${encodeURIComponent(branch)}`}
          {...tip(`${branch}\nIts commits in Git`, { side: 'bottom' })}
        >
          {branch}
        </a>
      )}
      {mark && (
        <span className={`ref-review ref-review-${mark.tone}`} {...reviewTip(mark)}>
          {mark.mark}
        </span>
      )}
    </>
  );
}
