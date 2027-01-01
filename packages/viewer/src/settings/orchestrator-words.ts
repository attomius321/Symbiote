// Alpha Ceph as orchestrator: whether the person keeps limits on it (NU12, decisions 1395, 1397),
// and with limits each group's name and what it does without a Confirm while Hive mode is on (NU10,
// decisions 1120, 1121), as Settings → Hive and the Activity tab say.
import type { OrchestratorGroup, OrchestratorProof, OrchestratorState } from '@symbiote/core';

/** What Alpha Ceph may do, with limits or without. */
export const limitsHelp = (limits: boolean): string =>
  limits
    ? 'It reads, runs commands that only read, and acts through Symbiote: what is on below without your Confirm, within Hive’s limits, the rest with it.'
    : 'It can do here what you can: any file and command, every action of Symbiote’s and these settings, with no Confirm. It is told to go outside Hive’s way only when you ask or in an emergency. Its Activity shows every call.';

/** What a save of the switch did, Hive on or off. */
export function limitsSaved(limits: boolean, { hive }: Pick<OrchestratorState, 'hive'>): string {
  if (!hive) {
    return `Saved. Alpha Ceph has ${limits ? 'these' : 'no'} limits once Hive mode is on.`;
  }
  return limits
    ? 'Saved. The limits hold from Alpha Ceph’s next call.'
    : 'Saved. Nothing Alpha Ceph does through Symbiote waits for you now. A conversation that started with limits gets every tool with New Conversation, on its page.';
}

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
    'Start a workspace’s agent again after Hive stopped it: as many times for each kind of stop as Restarts without you says, never past a budget, the usage pause, a host the sandbox refused or a landing Hive gave up.',
  merges:
    'Queue, check again, merge again, answer the merger, land and take out of the queue a Hive workspace’s merges: approvals only at a commit Hive’s check passed on, queued as Hive’s.',
  verdicts:
    'Record a verdict on a Hive workspace: an approve only where Hive stopped, at a commit its check passed on and its reviewer did not ask to change.',
  cleanups:
    'Clean up Hive workspaces that are merged, landed in the branch they started from, or answered with no commit: never work that is not merged.',
  marks: 'Mark merged work merged in the docs with the repository’s own commands.',
};

/** Whether Alpha Ceph's calls can be proven its own here, in a line. */
export function proofWords(proof: OrchestratorProof): string {
  return proof.proven
    ? `Proven: its calls come from its own Claude Code process (pid ${proof.pid}).`
    : `Not proven now: ${proof.why}. Its actions ask for your Confirm until they are.`;
}

/** What each group does, as a save says it: "acts on Hive's merges". */
const DOES: Record<OrchestratorGroup, { at: string; waits: string }> = {
  agents: {
    at: 'starts a stopped Hive workspace’s agent again',
    waits: 'Starting an agent again waits',
  },
  merges: { at: 'acts on Hive’s merges', waits: 'Every merge action waits' },
  verdicts: { at: 'records verdicts on Hive workspaces', waits: 'A verdict waits' },
  cleanups: { at: 'cleans up landed and answered Hive workspaces', waits: 'A clean-up waits' },
  marks: { at: 'marks merged work merged', waits: 'Marking merged work waits' },
};

/** What a save of `group` says, Hive on or off. */
export function savedWords(group: OrchestratorGroup, on: boolean, hive: boolean): string {
  const does = DOES[group];
  if (!on) return `Saved. ${does.waits} for your Confirm.`;
  return hive
    ? `Saved. Alpha Ceph ${does.at} without your Confirm, within Hive’s limits.`
    : `Saved. Alpha Ceph ${does.at} without your Confirm once Hive mode is on.`;
}
