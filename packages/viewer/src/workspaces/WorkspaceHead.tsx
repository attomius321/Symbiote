// A workspace's toolbar (V72, decision 511; V89, decision 823; V119, decisions 1254, 1259): its name,
// its branch and where it started; what goes on, in the middle; its views, its tools, the one next
// step, and what hides its inspector.
import type { ReactNode } from 'react';
import type { ReviewMark } from '../history/branchReviews.js';
import { EditorIcon, SplitIcon } from '../ui/icons.js';
import { InspectorButton, type InspectorState } from '../ui/Inspector.js';
import { Loading } from '../ui/Loading.js';
import { MoreActions, type MenuAction } from '../ui/MoreActions.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { useShell } from '../shell/shell-context.js';
import { MergeButton } from './MergeButton.js';
import { WorkspaceBranch } from './WorkspaceFacts.js';
import { ViewSwitch, type AgentView, type View } from './WorkspaceTabs.js';
import type { WorkspaceRow } from './workspace-groups.js';
import { mergedForCard } from './workspace-next.js';
import { briefTip, workspaceName } from './workspaces.js';

/** A workspace's issue (HV10b): `#n`, opening it on the Issues page. */
function IssueLink({ number }: { number: number }) {
  const shell = useShell();
  return (
    <a
      className="workspace-issue"
      href={`/issues?number=${number}`}
      {...tip('Its issue, on the Issues page')}
      onClick={(event) => {
        if (!shell) return;
        event.preventDefault();
        shell.navigate({ page: 'issues', number });
      }}
    >
      #{number}
    </a>
  );
}

export function WorkspaceHead({
  row,
  mark,
  back,
  activity,
  views,
  view,
  onShow,
  split,
  onSplit,
  menu,
  inspector,
  busy,
  cleaning,
  restartable,
  hiveLands,
  onStart,
  onReview,
  onOpenInCode,
  onCleanUp,
}: {
  row: WorkspaceRow;
  mark: ReviewMark | undefined;
  /** The way back to the page it was opened from (Live's, V112d). */
  back: { label: string; onBack: () => void } | undefined;
  /** What goes on, in the middle. */
  activity: ReactNode;
  views: AgentView[];
  view: View;
  onShow: (view: AgentView) => void;
  /** Its agent and a shell side by side: on or off; null where that cannot be. */
  split: boolean | null;
  onSplit: () => void;
  menu: readonly (MenuAction | null)[];
  /** Null while Focus hides it. */
  inspector: InspectorState | null;
  busy: boolean;
  /** Being cleaned up. */
  cleaning: boolean;
  restartable: boolean;
  /** Hive lands it (HV4, decision 774): no Merge, no Review. */
  hiveLands: boolean;
  onStart: () => void;
  onReview: () => void;
  onOpenInCode: () => void;
  onCleanUp: () => void;
}) {
  const { workspace } = row;
  const merged = mergedForCard(workspace);
  const reviewable = !hiveLands && workspace.ahead > 0 && workspace.tip !== null;
  // One filled button: Review until its tip is approved, then Merge.
  const approved = mark?.tone === 'approved';
  return (
    <PageHead
      className="workspace-top"
      back={back}
      title={<span {...tip(briefTip(workspace.brief))}>{workspaceName(workspace)}</span>}
      line={
        <>
          <WorkspaceBranch row={row} mark={mark} />
          {workspace.from && <>, from {workspace.from}</>}
          {workspace.issue && (
            <>
              , <IssueLink number={workspace.issue.number} />
            </>
          )}
        </>
      }
      activity={activity}
      actions={
        <>
          <ViewSwitch views={views} view={view} onShow={onShow} />
          <span className="tools">
            {split !== null && (
              <button
                type="button"
                className="icon-button in-menu-too"
                aria-label="Split"
                aria-pressed={split}
                {...tip(
                  split
                    ? 'Back to one terminal'
                    : 'The agent and a shell side by side\nA shell opens if none is',
                  { side: 'bottom' },
                )}
                onClick={onSplit}
              >
                <SplitIcon />
              </button>
            )}
            {workspace.worktree.exists && (
              <button
                type="button"
                className="icon-button in-menu-too"
                aria-label="Open in VS Code"
                disabled={busy}
                {...tip('Open its worktree in VS Code', { side: 'bottom' })}
                onClick={onOpenInCode}
              >
                <EditorIcon />
              </button>
            )}
            <MoreActions actions={menu} />
          </span>
          {restartable && workspace.worktree.exists && (
            <button type="button" className="button secondary" disabled={busy} onClick={onStart}>
              Start the Agent
            </button>
          )}
          {/* Hive lands its own (HV4, decision 774): no Merge while Hive drives it. */}
          {workspace.ahead > 0 && !merged && !hiveLands && (
            <MergeButton branch={workspace.branch} primary={approved} />
          )}
          {reviewable && (
            <button
              type="button"
              className={merged || approved ? 'button secondary' : 'button'}
              disabled={busy}
              onClick={onReview}
            >
              Review
            </button>
          )}
          {merged && (
            <button
              type="button"
              className="button danger"
              disabled={busy}
              {...tip('Remove its sessions, its worktree and its merged branch', {
                side: 'bottom',
              })}
              onClick={onCleanUp}
            >
              {cleaning ? <Loading inline>Cleaning Up…</Loading> : 'Clean Up'}
            </button>
          )}
        </>
      }
      end={inspector && <InspectorButton state={inspector} />}
    />
  );
}
