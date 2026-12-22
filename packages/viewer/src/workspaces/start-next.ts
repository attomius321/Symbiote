// What New Workspace says will happen once it starts (V93, decision 883; V119: in two sentences under
// Plan first). Pure: `test/start-next.test.ts`.
import type { WorkKind } from '@symbiote/core';

/** What happens once the workspace starts: planned or not, a spike or not, with an agent or not. */
export function whatHappensNext({
  planFirst,
  into,
  kind,
  agent,
}: {
  planFirst: boolean;
  /** The branch it merges into: the one it starts from. */
  into: string;
  kind: WorkKind;
  /** An agent is found: without one, the person gives the prompt. */
  agent: boolean;
}): string {
  if (!agent) return 'Symbiote makes the branch and its worktree. You give an agent its prompt.';
  if (kind === 'spike') {
    return planFirst
      ? 'The agent waits for your OK on its plan, then answers with a report. Nothing merges.'
      : 'The agent answers with a report. Nothing merges.';
  }
  const first = planFirst
    ? 'The agent waits for your OK on its plan.'
    : 'The agent starts at once.';
  return `${first} You review its commits, and your Approve merges them into ${into}.`;
}
