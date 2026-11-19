// The Activity tab's phases (V73, decisions 513, 515, 518): the events grouped as the work went —
// milestones (a prompt, the person's message, a question, a report, a commit, the verdict, a
// session's start and end) between phases of calls (exploring, implementing, documenting, testing,
// looking at screenshots, debugging, git). A presentation of the events: each event is in one
// group, as it is; a group says only what its events say.
import type { WorkspaceAgentState } from '@symbiote/core';
import type { ActivityEvent } from './events.js';
import type { ActivityGroup, Context, WorkEvent } from './group-parts.js';
import {
  TaskState,
  adjacent,
  commitsCut,
  commitsMade,
  debugging,
  runsOf,
  sandwiched,
  stragglers,
} from './runs.js';
import { workGroup } from './work-group.js';
import { milestone } from './milestones.js';
import { promptFrom } from '../thread-items.js';

/**
 * A background task's end or a subagent's hand-back (V111, decision 1135): Claude Code gives them
 * as prompts, but they are the work's, not the conversation's.
 */
function isWorkNotice(event: ActivityEvent): boolean {
  if (event.kind !== 'prompt') return false;
  const from = promptFrom(event.entry, event.first);
  return from === 'task' || from === 'subagent';
}

const timeOf = (event: ActivityEvent) => (event.at ? Date.parse(event.at) : 0);

/** Calls the timeline leaves to the raw stream: a question (its ask says it), reasoning. */
const SAID_ELSEWHERE = new Set(['AskUserQuestion', 'reasoning']);

/**
 * The ask an agent may wait on: its newest, when no prompt or report came after it (a report ends
 * the turn the ask was in).
 */
export function waitingAsk(
  events: readonly ActivityEvent[],
): Extract<ActivityEvent, { kind: 'asks' }> | undefined {
  const last = events.findLast(
    (e) => e.kind === 'asks' || e.kind === 'prompt' || e.kind === 'report',
  );
  return last?.kind === 'asks' ? last : undefined;
}

/** The text a milestone is compared by, to find one recorded twice. */
function sameness(event: ActivityEvent): string | null {
  switch (event.kind) {
    case 'prompt':
    case 'report':
      return `${event.kind}:${event.entry.session}:${event.entry.text}`;
    case 'asks':
      return `asks:${event.entry.session}:${event.entry.tool}:${JSON.stringify(event.entry.questions ?? event.entry.input ?? '')}`;
    case 'end':
      return `end:${event.entry.session}:${event.entry.reason ?? ''}`;
    default:
      return null;
  }
}

/**
 * The Activity tab's groups (V73), oldest first: milestones, and the phases of the calls between
 * them. `agent`: its state, for what runs and what waits; `worktree`: to write paths short;
 * `nucleus`: Nucleus's activity (NU2), its answers and its own milestones in its words.
 */
export function activityGroups(
  events: readonly ActivityEvent[],
  {
    agent,
    worktree,
    nucleus,
    nucleusName,
    reviewing,
  }: {
    agent: WorkspaceAgentState;
    worktree: string;
    nucleus?: true;
    nucleusName?: string;
    /** The log of Hive's running review now (V114). */
    reviewing?: string;
  },
): ActivityGroup[] {
  const lastPrompt = events.findLast((e) => e.kind === 'prompt');
  const asking = waitingAsk(events);
  const calls = new Map(
    events.flatMap((e) => (e.kind === 'call' ? [[e.call.id, e.call] as const] : [])),
  );
  const context: Context = {
    agent,
    worktree,
    calls,
    ...(nucleus ? { nucleus } : {}),
    ...(nucleusName ? { nucleusName } : {}),
    ...(reviewing ? { reviewing } : {}),
    turn: lastPrompt?.at ? Date.parse(lastPrompt.at) : -Infinity,
    ...(asking ? { lastAsks: asking.key } : {}),
  };

  // Each commit right after the call that made it.
  const made = commitsMade(events);
  const paired = new Set([...made.values()].map((e) => e.key));
  const ordered: ActivityEvent[] = [];
  for (const event of events) {
    if (paired.has(event.key)) continue;
    ordered.push(event);
    const commit = made.get(event.key);
    if (commit) ordered.push(commit);
  }

  const groups: ActivityGroup[] = [];
  const tasks = new TaskState();
  let stretch: WorkEvent[] = [];
  // Task ends met in a stretch: each joins the phase at its time — the one it starts, else the
  // one before — never a group of its own between two phases (V111, decision 1135).
  let notices: ActivityEvent[] = [];
  const flush = () => {
    if (stretch.length === 0) {
      // No work beside them: each its own row.
      for (const notice of notices) {
        const group = milestone(notice as Exclude<ActivityEvent, WorkEvent>, context);
        if (group) groups.push(group);
      }
      notices = [];
      return;
    }
    const runs = debugging(
      stragglers(sandwiched(adjacent(runsOf(stretch, tasks)), context)),
      context,
    );
    const made = runs.flatMap((run) => commitsCut(run).map((part) => workGroup(part, context)));
    for (const notice of notices) {
      const at = timeOf(notice);
      const home =
        made.find((g) => g.start !== undefined && Date.parse(g.start) >= at) ?? made.at(-1);
      if (!home) continue;
      home.events = [...home.events, notice].sort((a, b) => timeOf(a) - timeOf(b));
      if (notice.at && (!home.start || Date.parse(notice.at) < Date.parse(home.start))) {
        home.start = notice.at;
      }
      if (notice.at && (!home.end || Date.parse(notice.at) > Date.parse(home.end))) {
        home.end = notice.at;
      }
    }
    groups.push(...made);
    stretch = [];
    notices = [];
  };
  let previous: { same: string; at: number; group: ActivityGroup } | null = null;
  for (const event of ordered) {
    // A question's call is said by its ask; Codex's reasoning is no act (V48c): the raw stream's.
    if (event.kind === 'call' && SAID_ELSEWHERE.has(event.call.tool)) continue;
    if (event.kind === 'call' || (event.kind === 'commit' && paired.has(event.key))) {
      stretch.push(event);
      continue;
    }
    if (event.kind === 'notice') continue;
    if (isWorkNotice(event)) {
      notices.push(event);
      continue;
    }
    flush();
    // The same milestone recorded twice, one after the other: one group, both events in it.
    const same = sameness(event);
    const at = event.at ? Date.parse(event.at) : 0;
    if (
      same &&
      previous &&
      previous.same === same &&
      groups.at(-1) === previous.group &&
      at - previous.at <= 5000
    ) {
      previous.group.events.push(event);
      continue;
    }
    const group =
      event.kind === 'commit'
        ? workGroup({ kind: 'git', events: [event] }, context)
        : milestone(event, context);
    if (!group) continue;
    groups.push(group);
    previous = same ? { same, at, group } : null;
  }
  flush();
  return groups;
}
