// The sidebar's workspaces in Hive mode (V92, decisions 868, 869): In flight, Stopped, Landed today
// and Earlier, folded; the rows are the ones of normal mode (V119).
import type { ReactNode } from 'react';
import type { BranchReviewList, WorkspaceSummary } from '@symbiote/core';
import { hiveGroups, type WorkspaceRow } from '../workspaces/workspace-groups.js';
import { SidenavGroup } from './SidenavGroup.js';
import { DoneRowItem, HiveRowItem } from './SidenavRow.js';

const EARLIER_KEY = 'symbiote.viewer.hive-earlier';

/** Hive's groups of workspaces (decision 868), with the workspaces being made in flight. */
export function HiveSidenavGroups({
  workspaces,
  reviews,
  picked,
  onPick,
  starting,
}: {
  workspaces: readonly WorkspaceSummary[];
  reviews: BranchReviewList | null;
  picked: string | null;
  onPick: (branch: string) => void;
  /** The workspaces being made: their rows in flight. */
  starting: ReactNode[];
}) {
  // Today moves at midnight: the list's own reads draw it again often enough.
  const groups = hiveGroups(workspaces, reviews, Date.now());
  const under = ({ workspace }: WorkspaceRow) => (
    <HiveRowItem
      key={workspace.branch}
      workspace={workspace}
      picked={picked === workspace.branch}
      onPick={() => onPick(workspace.branch)}
    />
  );
  const done = ({ workspace }: WorkspaceRow, at?: string) => (
    <DoneRowItem
      key={workspace.branch}
      workspace={workspace}
      at={at}
      picked={picked === workspace.branch}
      onPick={() => onPick(workspace.branch)}
      cleanable={false}
    />
  );
  const flight = groups.flight.length + starting.length;
  return (
    <>
      <SidenavGroup group="flight" title="In flight" count={flight}>
        {() =>
          flight === 0 ? (
            <li className="sidenav-none">Nothing yet: start a goal</li>
          ) : (
            <>
              {groups.flight.map(under)}
              {starting}
            </>
          )
        }
      </SidenavGroup>
      {groups.stopped.length > 0 && (
        <SidenavGroup group="stopped" title="Stopped" count={groups.stopped.length}>
          {() => groups.stopped.map(under)}
        </SidenavGroup>
      )}
      {groups.today.length > 0 && (
        <SidenavGroup group="done" title="Landed today" count={groups.today.length}>
          {() => groups.today.map((row) => done(row, row.at))}
        </SidenavGroup>
      )}
      {groups.earlier.length > 0 && (
        <SidenavGroup
          group="earlier"
          title="Earlier"
          count={groups.earlier.length}
          fold={EARLIER_KEY}
        >
          {(open) =>
            groups.earlier
              .filter((row) => open || row.workspace.branch === picked)
              .map((row) => done(row))
          }
        </SidenavGroup>
      )}
    </>
  );
}
