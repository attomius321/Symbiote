// A workspace's Thread tab (V18c; V111, decisions 1131–1137): its conversation and the work
// between, in one tab — every message open as Markdown, whoever sent it; the work between two
// messages folded to a line that opens to its phases (V73) and each call; the raw stream in its place
// when the page's ⋯ menu says so (`activity/ActivityTimeline.tsx`, shared with Nucleus's Activity
// since NU2). Read with the list (every 5 s while its agent works or waits) and when its files are
// written.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceHiveDetail, WorkspaceSummary, WorkspaceThread } from '@symbiote/core';
import { useTouched } from '../shell/events.js';
import { useNucleusName } from '../shell/names.js';
import { useChanges } from './ChangesPanel.js';
import { useTools } from './activity/api.js';
import { ActivityTimeline, type Mode } from './activity/ActivityTimeline.js';
import { activityEvents, rawLines } from './activity/events.js';
import { activityGroups } from './activity/groups.js';
import { withReviewerLines, withReviewers } from './activity/reviewer.js';
import { useReviewerLogs } from './useReviewerLogs.js';
import { whyNot } from '../ui/http.js';
import { Reading, Unread } from '../ui/Nothing.js';

/**
 * A workspace's thread (V18c), read when it is picked and with every read of the list (on focus,
 * every 5 s while an agent works or waits); why it cannot be read, while nothing of it was (V119).
 */
export function useThread(
  branch: string,
  version: unknown,
): [WorkspaceThread | string | null, () => void] {
  /** What was read last, and of which workspace: Live's details stay while the pick changes. */
  const [last, setLast] = useState<{ of: string; read: WorkspaceThread | string } | null>(null);
  const [asked, setAsked] = useState(0);
  // Its file written (V94c): an entry the list's JSON may not show.
  const touched = useTouched(`threads/${branch}.jsonl`);
  useEffect(() => {
    let live = true;
    fetch(`/api/workspaces/thread?branch=${encodeURIComponent(branch)}`)
      .then(async (response) =>
        response.ok ? ((await response.json()) as WorkspaceThread) : whyNot(response),
      )
      .then((read) => {
        // An error keeps what was read before.
        if (live)
          setLast((was) =>
            typeof read === 'string' && was?.of === branch ? was : { of: branch, read },
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [branch, version, asked, touched]);
  const again = useCallback(() => setAsked((n) => n + 1), []);
  return [last?.of === branch ? last.read : null, again];
}

export function ThreadTab({
  workspace,
  thread: read,
  onAgain,
  version,
  plan = false,
  unrecorded = 'Symbiote did not record this agent’s messages: its terminal shows them.',
  hive,
  shows,
}: {
  workspace: WorkspaceSummary;
  /** As `useThread` gives it: null while it is read, why when it cannot be. */
  thread: WorkspaceThread | string | null;
  onAgain: () => void;
  /** The list as last read: its commits and tools are read again with it. */
  version: unknown;
  /** A plan waits for the person's OK (V89, decision 833): its report typeset, the tab at it. */
  plan?: boolean;
  /** What is said when Symbiote kept none of its messages (History's own words, V77). */
  unrecorded?: string;
  /** Hive's record of it (V114): its running reviewer's words, thinking and calls beside. */
  hive?: WorkspaceHiveDetail | null;
  /** The messages or the raw events, as the page's ⋯ menu picks (V119). */
  shows: Mode;
}) {
  const changes = useChanges(workspace.branch, version);
  const commits = changes && typeof changes === 'object' ? changes.commits.listed : null;
  const kept = useTools(workspace.branch, version);
  const tools = kept?.tools;
  const thread = typeof read === 'string' ? null : read;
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
  if (typeof read === 'string')
    return <Unread title="Its messages cannot be read" why={read} onAgain={onAgain} />;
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
      raw={() => withReviewerLines(rawLines(workspace, thread, tools, commits), logs)}
      worktree={worktree}
      ready={kept !== null}
      cut={kept?.cut === true}
      plan={plan}
      shows={shows}
      after={
        <>
          {said && <li className="activity-note-row hint">{said}</li>}
          {kept && !kept.tools && thread.recorded && (
            <li className="activity-note-row hint">
              Its commands and edits are not recorded: its agent started before Symbiote kept them.
            </li>
          )}
        </>
      }
    />
  );
}
