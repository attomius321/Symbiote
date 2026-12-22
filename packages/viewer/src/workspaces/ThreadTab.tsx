// A workspace's Thread tab (V18c; V111, decisions 1131–1137): its conversation and the work
// between, in one tab — every message open as Markdown, whoever sent it; the work between two
// messages folded to a line that opens to its phases (V73) and each call; a live strip on top
// while the agent works or waits; the raw stream one switch away (`activity/ActivityTimeline.tsx`,
// shared with Nucleus's Activity since NU2). Read with the list (every 5 s while its agent works
// or waits) and when its files are written.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceHiveDetail, WorkspaceSummary, WorkspaceThread } from '@symbiote/core';
import { useTouched } from '../shell/events.js';
import { useNucleusName } from '../shell/names.js';
import { useChanges } from './ChangesPanel.js';
import { useTools } from './activity/api.js';
import { ActivityTimeline, type Mode } from './activity/ActivityTimeline.js';
import { activityEvents, rawLines } from './activity/events.js';
import { activityGroups } from './activity/groups.js';
import { liveActivity } from './activity/live.js';
import { reviewerLive, withReviewerLines, withReviewers } from './activity/reviewer.js';
import { useReviewerLogs } from './useReviewerLogs.js';
import { Reading } from '../ui/Nothing.js';

/**
 * A workspace's thread (V18c), read when it is picked and with every read of the list (on focus,
 * every 5 s while an agent works or waits).
 */
export function useThread(branch: string, version: unknown): [WorkspaceThread | null, () => void] {
  const [thread, setThread] = useState<WorkspaceThread | null>(null);
  const [asked, setAsked] = useState(0);
  // Its file written (V94c): an entry the list's JSON may not show.
  const touched = useTouched(`threads/${branch}.jsonl`);
  useEffect(() => {
    let live = true;
    fetch(`/api/workspaces/thread?branch=${encodeURIComponent(branch)}`)
      .then((response) => (response.ok ? (response.json() as Promise<WorkspaceThread>) : null))
      .then((read) => live && setThread(read))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [branch, version, asked, touched]);
  return [thread, useCallback(() => setAsked((n) => n + 1), [])];
}

export function ThreadTab({
  workspace,
  thread,
  version,
  plan = false,
  unrecorded = "Symbiote keeps an agent's messages from V18c on: Talk shows this one's.",
  hive,
  shows,
}: {
  workspace: WorkspaceSummary;
  thread: WorkspaceThread | null;
  /** The list as last read: its commits and tools are read again with it. */
  version: unknown;
  /** A plan waits for the person's OK (V89, decision 833): its report typeset, the tab at it. */
  plan?: boolean;
  /** What is said when Symbiote kept none of its messages (History's own words, V77). */
  unrecorded?: string;
  /** Hive's record of it (V114): its running reviewer's words, thinking and calls beside. */
  hive?: WorkspaceHiveDetail | null;
  /** The messages or the raw events, as the page's ⋯ menu picks (V119); its own bar without. */
  shows?: Mode;
}) {
  const changes = useChanges(workspace.branch, version);
  const commits = changes && typeof changes === 'object' ? changes.commits.listed : null;
  const read = useTools(workspace.branch, version);
  const tools = read?.tools;
  const worktree = workspace.worktree.path;
  const { logs, reviewing } = useReviewerLogs(workspace.branch, hive);
  const events = useMemo(
    () => withReviewers(activityEvents(workspace, thread, tools, commits), logs),
    [workspace, thread, tools, commits, logs],
  );
  const nucleusName = useNucleusName();
  const groups = useMemo(
    () =>
      activityGroups(events, {
        agent: workspace.agent,
        worktree,
        nucleusName,
        ...(reviewing ? { reviewing } : {}),
      }),
    [events, workspace.agent, worktree, nucleusName, reviewing],
  );
  // The writer's strip first; while Hive's running review runs, its own (V114).
  const live = useMemo(
    () =>
      liveActivity(workspace.agent, worktree, events, groups) ??
      (reviewing ? reviewerLive(events, groups, worktree, reviewing) : null),
    [workspace.agent, worktree, events, groups, reviewing],
  );
  if (!thread) return <Reading>Reading its messages…</Reading>;
  const said = !thread.recorded
    ? unrecorded
    : thread.entries.length === 0
      ? 'Nothing yet: the agent’s reports, your messages and its work show here.'
      : null;
  return (
    <ActivityTimeline
      events={events}
      groups={groups}
      live={live}
      raw={() => withReviewerLines(rawLines(workspace, thread, tools, commits), logs)}
      worktree={worktree}
      ready={read !== null}
      cut={read?.cut === true}
      plan={plan}
      {...(shows ? { shows } : {})}
      exportFrom={`/api/workspaces/activity/export?branch=${encodeURIComponent(workspace.branch)}`}
      after={
        <>
          {said && <li className="activity-note-row hint">{said}</li>}
          {read && !read.tools && thread.recorded && (
            <li className="activity-note-row hint">
              Its commands and edits are not recorded: its agent started before Symbiote kept them.
            </li>
          )}
        </>
      }
    />
  );
}
