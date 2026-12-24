// A workspace's thread (V18c): who sent a prompt, what the agent asks, how the box answers it, and
// the review's verdict to send. The Thread tab draws its entries through Activity's groups (V111).
import type { WorkspaceAgentState, WorkspaceThread, PromptFrom, ThreadEntry } from '@symbiote/core';

/**
 * Who sent a prompt: as the thread's reader labelled it (AR2), else, for a thread read before,
 * the first prompt Symbiote's, a background job's end by its tag, and the rest the person's.
 */
export function promptFrom(
  entry: Extract<ThreadEntry, { kind: 'prompt' }>,
  first: boolean,
): PromptFrom {
  if (entry.from) return entry.from;
  if (first) return 'start';
  return entry.text.trimStart().startsWith('<task-notification>') ? 'task' : 'person';
}

/** Tools whose permission is to change a file (`file_path` in their input). */
const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/**
 * What a permission is for: to run a command, to edit a file (inside the worktree, by its path
 * there) or to use a tool.
 */
export function asksToDo(
  entry: Extract<ThreadEntry, { kind: 'asks' }>,
  worktree?: string,
): { verb: 'run' | 'edit' | 'use'; subject: string } {
  let input: { command?: unknown; file_path?: unknown } = {};
  try {
    input = (JSON.parse(entry.input ?? '') as typeof input | null) ?? {};
  } catch {
    // Cut at 4 KB, or not JSON: only the tool is shown.
  }
  if (entry.tool === 'Bash' && typeof input.command === 'string') {
    return { verb: 'run', subject: input.command };
  }
  if (EDITS.has(entry.tool) && typeof input.file_path === 'string') {
    const path = input.file_path;
    const inside = worktree && [`${worktree}/`, `${worktree}\\`].find((p) => path.startsWith(p));
    return { verb: 'edit', subject: inside ? path.slice(inside.length) : path };
  }
  return { verb: 'use', subject: entry.tool };
}

/** What an ask is for, in words (V48): a question and its options, or the permission it asks. */
export function askedFor(entry: Extract<ThreadEntry, { kind: 'asks' }>, worktree?: string): string {
  if (entry.questions) {
    const asked = entry.questions.map((q) =>
      q.options.length > 0 ? `${q.question} ${q.options.join(', ')}` : q.question,
    );
    return `Asks: ${asked.join('; ')}`;
  }
  const { verb, subject } = asksToDo(entry, worktree);
  return `Permission to ${verb} ${subject}`;
}

/**
 * How a message reaches the agent: sent (its turn ended, or it stopped; Codex on its app server
 * while it works, the message joining its turn, V27a), sent once its turn is stopped (it works,
 * or waits on a prompt), or not at all (no session to continue).
 */
export function replyMode(agent: WorkspaceAgentState): 'send' | 'stop-and-send' | 'none' {
  switch (agent.state) {
    case 'working':
      return agent.remote ? 'send' : 'stop-and-send';
    case 'needs-you':
      return agent.waitingFor ? 'stop-and-send' : 'send';
    case 'plan-ready':
    case 'checking':
    case 'ready':
    case 'done':
    case 'stopped':
    case 'failed':
      return 'send';
    default:
      return 'none';
  }
}

/** The review's last verdict, when it is newer than the last message the agent got. */
export function verdictToSend(thread: WorkspaceThread | null): WorkspaceThread['verdict'] | null {
  const verdict = thread?.verdict;
  if (!verdict) return null;
  const last = thread.entries.findLast((e) => e.kind === 'prompt');
  return !last || verdict.at > last.at ? verdict : null;
}
