import { describe, expect, it } from 'vitest';
import {
  GROUPS,
  GROUP_HELP,
  GROUP_NAMES,
  proofWords,
  savedWords,
} from '../src/settings/orchestrator-words.js';

// Settings → Hive's group "Alpha Ceph as orchestrator" (NU10, decision 1121): its rows' names, the
// line that says whether Alpha Ceph's calls are proven, and what a save says.
describe('Alpha Ceph as orchestrator, in words', () => {
  it('names the five groups in order, as the MCP names them', () => {
    expect(GROUPS.map((g) => GROUP_NAMES[g])).toEqual([
      'Agents',
      'Merges',
      'Verdicts',
      'Clean-ups',
      'Marking merged',
    ]);
  });

  it('says whether Alpha Ceph’s calls are proven its own, and what holds when not', () => {
    expect(proofWords({ proven: true, pid: 4242, session: 's' })).toBe(
      'Proven: its calls come from its own Claude Code process (pid 4242).',
    );
    expect(proofWords({ proven: false, why: 'Nucleus has no conversation' })).toBe(
      'Not proven now: Nucleus has no conversation. Its actions ask for your Confirm until they are.',
    );
  });

  it('says what a save does, with Hive on or off', () => {
    expect(savedWords('merges', true, true)).toBe(
      'Saved. Alpha Ceph acts on Hive’s merges without your Confirm, within Hive’s limits.',
    );
    expect(savedWords('cleanups', true, false)).toBe(
      'Saved. Alpha Ceph cleans up landed and answered Hive workspaces without your Confirm once Hive mode is on.',
    );
    expect(GROUP_HELP.cleanups).toBe(
      'Clean up Hive workspaces that are merged, landed in the branch they started from, or answered with no commit: never work that is not merged.',
    );
    expect(savedWords('agents', false, true)).toBe(
      'Saved. Starting an agent again waits for your Confirm.',
    );
  });
});
