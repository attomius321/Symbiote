// Alpha Ceph as orchestrator (NU10, decisions 1120, 1121): each group's name and what it does
// without the person's Confirm while Hive mode is on, as Settings → Hive and the Activity tab say.
import type { OrchestratorGroup, OrchestratorProof } from '@symbiote/core';

/** The groups in Settings' order. */
export const GROUPS: readonly OrchestratorGroup[] = [
  'agents',
  'merges',
  'verdicts',
  'cleanups',
  'marks',
];

/** Each group's name, as the MCP's tool descriptions say it too. */
export const GROUP_NAMES: Record<OrchestratorGroup, string> = {
  agents: 'Agents',
  merges: 'Merges',
  verdicts: 'Verdicts',
  cleanups: 'Clean-ups',
  marks: 'Marking merged',
};

/** What each group lets Alpha Ceph do at once, within Hive's limits. */
export const GROUP_HELP: Record<OrchestratorGroup, string> = {
  agents:
    "Start a workspace's agent again after Hive stopped it: once for each kind of stop, never past a budget, the usage pause, a host the sandbox refused or a landing Hive gave up.",
  merges:
    "Queue, check again, merge again, answer the merger, land and take out of the queue a Hive workspace's merges: approvals only at a commit Hive's check passed on, queued as Hive's.",
  verdicts:
    'Record a verdict on a Hive workspace: an approve only where Hive stopped, at a commit its check passed on and its reviewer did not ask to change.',
  cleanups: 'Clean up merged Hive workspaces: never work that is not merged.',
  marks: "Mark merged work merged in the docs with the repository's own commands.",
};

/** Whether Alpha Ceph's calls can be proven its own here, in a line. */
export function proofWords(proof: OrchestratorProof): string {
  return proof.proven
    ? `Proven: its calls come from its own Claude Code process (pid ${proof.pid}).`
    : `Not proven now: ${proof.why}. Its actions ask for your Confirm until they are.`;
}
