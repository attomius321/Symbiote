// Nucleus's Activity (NU2): what it did, across its conversations, as a workspace's thread draws it
// (`ActivityTimeline`, V73's timeline and V74's colours; V111's spine, decision 1136): the person's
// messages and its answers open as Markdown, its calls with the gate's decisions, the web and
// Symbiote's tools folded between them, each Confirm standing, its sessions' own events.
import { useEffect, useMemo, useState } from 'react';
import type { NucleusActivity as Activity, PageAgentState } from '@symbiote/core';
import { useTouched } from '../shell/events.js';
import { ActivityIcon } from '../ui/icons.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { ActivityTimeline, type Mode } from '../workspaces/activity/ActivityTimeline.js';
import {
  nucleusEvents,
  nucleusRawLines,
  type ActivityEvent,
} from '../workspaces/activity/events.js';
import type { ActivityGroup } from '../workspaces/activity/group-parts.js';
import { activityGroups } from '../workspaces/activity/groups.js';
import { liveActivity, type LiveActivity } from '../workspaces/activity/live.js';
import { nucleusAgent } from './page-agent.js';

/** What Nucleus did as its page shows it, and what it does now for the toolbar's middle. */
export interface NucleusWork {
  /** Null until it is read. */
  activity: Activity | null;
  events: ActivityEvent[];
  groups: ActivityGroup[];
  live: LiveActivity | null;
}

/**
 * Nucleus's activity from `/api/nucleus/activity`, read while it is shown: again with each read of
 * its state, and when its file is written (V94c: a call or a Confirm its state does not show).
 */
export function useNucleusWork(read: PageAgentState | null, shown: boolean): NucleusWork {
  const [activity, setActivity] = useState<Activity | null>(null);
  const touched = useTouched('nucleus-activity.jsonl');
  useEffect(() => {
    if (!shown) return;
    let live = true;
    fetch('/api/nucleus/activity')
      .then((response) => (response.ok ? (response.json() as Promise<Activity>) : null))
      .then((answer) => {
        if (live && answer) setActivity(answer);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [read, touched, shown]);
  const conversation = read?.conversation ?? null;
  const agent = useMemo(() => nucleusAgent(conversation), [conversation]);
  const worktree = read?.checkout ?? '';
  const lines = activity?.lines;
  const events = useMemo(() => nucleusEvents(lines ?? []), [lines]);
  const groups = useMemo(
    () => activityGroups(events, { agent, worktree, nucleus: true }),
    [events, agent, worktree],
  );
  const live = useMemo(
    () => (shown && lines ? liveActivity(agent, worktree, events) : null),
    [shown, lines, agent, worktree, events],
  );
  return { activity, events, groups, live };
}

export function NucleusActivity({
  work,
  worktree,
  name,
  shows,
}: {
  work: NucleusWork;
  /** Where paths are written short from: the checkout. */
  worktree: string;
  name: string;
  /** Its messages and calls, or every line as recorded: the page's ⋯ menu picks. */
  shows: Mode;
}) {
  const { activity, events, groups } = work;
  if (!activity) return <Reading>Reading what {name} did…</Reading>;
  if (activity.lines.length === 0) {
    return (
      <Nothing icon={<ActivityIcon />} title="Nothing Recorded Yet">
        <p>
          What {name} does is recorded from its next conversation, or its session&apos;s next wake.
        </p>
      </Nothing>
    );
  }
  return (
    <div className="workspace-activity">
      <ActivityTimeline
        events={events}
        groups={groups}
        raw={() => nucleusRawLines(activity.lines)}
        worktree={worktree}
        ready
        cut={activity.cut}
        shows={shows}
        label="Activity"
      />
    </div>
  );
}
