// What a page agent does now, for the toolbar's middle on its page (V73, decision 516; V119, decision
// 1263): from its state and its newest call not ended this turn, never a progress guessed. Elapsed
// from that call's recorded start; none for Codex's untimed items.
import type { WorkspaceAgentState } from '@symbiote/core';
import { activityText } from '../workspace-next.js';
import { askedFor } from '../thread-items.js';
import { COMMAND_TOOLS, shownCommand } from './classify.js';
import type { ActivityEvent, ToolCall } from './events.js';
import { waitingAsk } from './groups.js';
import { questionsOf } from './milestones.js';

export interface LiveActivity {
  /** The agent's words for it, else what it is: "Run the full check", "Reading src/a.ts". */
  text: string;
  /** Since when, when it was recorded. */
  since?: string;
}

const lineAt = (call: ToolCall) => Date.parse((call.start ?? call.end)?.at ?? '') || 0;
const firstLine = (text: string) =>
  (text.split('\n').find((line) => line.trim() !== '') ?? '').trim();

/**
 * What `agent` does now, from its events; null when it is not at work, or waits for the person and
 * what it asks is not recorded: that it waits is the capsule's own word. `worktree`: where its paths
 * are written short from.
 */
export function liveActivity(
  agent: WorkspaceAgentState,
  worktree: string,
  events: readonly ActivityEvent[],
): LiveActivity | null {
  if (agent.state === 'needs-you') {
    const asks = agent.interrupted ? undefined : waitingAsk(events);
    if (!asks) return null;
    const text = asks.entry.questions
      ? `Asks: ${questionsOf(asks.entry)}`
      : askedFor(asks.entry, worktree);
    return { text, since: asks.entry.at };
  }
  if (agent.state !== 'working') return null;

  const prompt = events.findLast((e) => e.kind === 'prompt');
  const turn = prompt?.at ? Date.parse(prompt.at) : -Infinity;
  const calls = events
    .filter((e): e is Extract<ActivityEvent, { kind: 'call' }> => e.kind === 'call')
    .map((e) => e.call)
    .filter((call) => lineAt(call) >= turn);
  const open = calls.filter((call) => !call.end).at(-1);
  if (open && open.tool !== 'reasoning') {
    const command = COMMAND_TOOLS.has(open.tool)
      ? firstLine(shownCommand(open.input ?? open.subject ?? '', worktree))
      : undefined;
    const text =
      open.about ??
      (command
        ? `Running ${command}`
        : activityText({ tool: open.tool, ...(open.subject ? { subject: open.subject } : {}) }));
    return { text, ...(open.startedAt ? { since: open.startedAt } : {}) };
  }
  const ended = calls
    .flatMap((call) => (call.endedAt ? [call.endedAt] : []))
    .sort()
    .at(-1);
  const since = ended ?? prompt?.at;
  return { text: 'Thinking', ...(since ? { since } : {}) };
}
