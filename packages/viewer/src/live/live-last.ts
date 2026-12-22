// What happened last, in a few words each (V119): a card's last steps, where the canvas has the
// height — what the records say, and while its agent works the calls it finished — and the calls of
// a turn, as the details list them. Both modes'. Pure.
import type { ActivityEntry, DoneActivity } from '@symbiote/core';
import {
  COMMAND_TOOLS,
  EDIT_TOOLS,
  shortPath,
  shownCommand,
} from '../workspaces/activity/classify.js';
import { countsText, testCounts } from '../workspaces/activity/test-summary.js';
import { durationText } from '../workspaces/activity/words.js';
import { activityText } from '../workspaces/workspace-next.js';
import type { LiveSaid, LiveStep } from './live-spec.js';

/** How many a card has room for. */
const LAST = 3;

/** A tool in the past: with what it worked on, and alone. */
const DONE: Record<string, [verb: string, alone: string]> = {
  Read: ['Read', 'Read a file'],
  Edit: ['Edited', 'Edited a file'],
  MultiEdit: ['Edited', 'Edited a file'],
  NotebookEdit: ['Edited', 'Edited a notebook'],
  fileChange: ['Changed', 'Changed files'],
  Write: ['Wrote', 'Wrote a file'],
  Grep: ['Searched for', 'Searched'],
  Glob: ['Looked for', 'Looked for files'],
  WebFetch: ['Fetched', 'Fetched a page'],
  WebSearch: ['Searched the web for', 'Searched the web'],
  webSearch: ['Searched the web for', 'Searched the web'],
  Task: ['Ran a subagent:', 'Ran a subagent'],
  Agent: ['Ran a subagent:', 'Ran a subagent'],
  TodoWrite: ['Updated its to-do list', 'Updated its to-do list'],
};

/** An edit's lines: "+18 −2"; none when it says none. */
const linesOf = ({ added, removed }: Pick<DoneActivity, 'added' | 'removed'>) =>
  [added ? `+${added}` : '', removed ? `−${removed}` : ''].filter(Boolean).join(' ');

/** A finished call: "Read src/orders/list.ts", "Edited it, +18 −2", "npm test failed". */
export function callDone(
  { tool, subject, added, removed, failed }: Omit<DoneActivity, 'at'>,
  worktree: string,
): string {
  if (COMMAND_TOOLS.has(tool)) {
    const command = subject ? shownCommand(subject, worktree) : '';
    if (failed) return command ? `${command} failed` : 'A command failed';
    if (/^git commit\b/.test(command)) return 'Committed';
    return command ? `Ran ${command}` : 'Ran a command';
  }
  const lines = linesOf({ ...(added ? { added } : {}), ...(removed ? { removed } : {}) });
  const words = DONE[tool];
  const path = tool === 'Read' || EDIT_TOOLS.has(tool);
  const shown = subject && path ? shortPath(subject, worktree) : subject;
  const said = words
    ? shown && words[0] !== words[1]
      ? `${words[0]} ${shown}`
      : words[1]
    : `Used ${subject && tool === 'mcp' ? subject : tool.replace(/^mcp__(.+?)__/, '$1 ')}`;
  return `${said}${lines ? `, ${lines}` : ''}${failed ? ', which failed' : ''}`;
}

/** The newest three of `steps`, the oldest first. */
export const lastSteps = (steps: readonly LiveStep[]): LiveStep[] =>
  steps
    .map((step, i) => ({ step, i }))
    .sort((a, b) => Date.parse(a.step.at) - Date.parse(b.step.at) || a.i - b.i)
    .slice(-LAST)
    .map(({ step }) => step);

/** How many calls the details list. */
export const CALLS = 7;

/** A command as a line says it: its first line, "…" after it when more follow, 140 characters. */
const MOST = 140;
export function firstLine(text: string): string {
  const lines = text.trim().split('\n');
  const first = lines.length > 1 ? `${lines[0]!.trimEnd()} …` : (lines[0] ?? '');
  return first.length > MOST ? `${first.slice(0, MOST - 1).trimEnd()}…` : first;
}

/** What a call does or did: the agent's own words for it, else its tool's. */
function callWords(start: ActivityEntry, ended: boolean, worktree: string): string {
  if (start.about) return start.about;
  if (start.task?.subject) return start.task.subject;
  const { tool } = start;
  const subject = COMMAND_TOOLS.has(tool)
    ? firstLine(shownCommand(start.input ?? start.subject ?? '', worktree))
    : start.subject;
  const call = { tool, ...(subject ? { subject } : {}) };
  return ended ? callDone(call, worktree) : activityText(call);
}

/** How it ended: a command's tests, its exit or its time, an edit's lines. */
function callEnd(start: ActivityEntry, end: ActivityEntry): LiveSaid['end'] {
  if (end.interrupted) return { words: 'stopped', tone: 'idle' };
  if (end.failed)
    return { words: end.exit !== undefined ? `exit ${end.exit}` : 'failed', tone: 'fail' };
  if (EDIT_TOOLS.has(start.tool)) {
    const lines = linesOf(end);
    return lines ? { words: lines, tone: 'idle' } : undefined;
  }
  if (!COMMAND_TOOLS.has(start.tool)) return undefined;
  if (end.background) return { words: 'in the background', tone: 'idle' };
  const counts = end.output ? testCounts(end.output) : null;
  if (counts)
    return {
      words: countsText(counts).replaceAll(' · ', ', '),
      tone: counts.failed ? 'fail' : 'ok',
    };
  return end.ms !== undefined ? { words: durationText(end.ms), tone: 'idle' } : undefined;
}

/** The last calls of an agent, the newest first: when, what, and how each ended. */
export function callLines(
  tools: readonly ActivityEntry[],
  { worktree, since, working = true }: { worktree: string; since?: string; working?: boolean },
): LiveSaid[] {
  const ends = new Map(tools.filter((t) => t.phase === 'end').map((t) => [t.id, t]));
  return tools
    .filter((t) => t.phase === 'start' && (!since || t.at >= since))
    .slice(-CALLS)
    .map((start, i, all): LiveSaid => {
      const end = ends.get(start.id);
      const runs = !end && working && i === all.length - 1;
      const how: LiveSaid['end'] = end
        ? callEnd(start, end)
        : runs
          ? { words: 'now', tone: 'run' }
          : undefined;
      return {
        at: start.at,
        words: callWords(start, !runs, worktree),
        ...(how ? { end: how } : {}),
      };
    })
    .reverse();
}
