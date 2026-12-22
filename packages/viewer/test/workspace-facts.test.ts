import type { WorkspaceHiveDetail, WorkspaceSummary } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { agentFacts, hiveFacts, spendWords } from '../src/workspaces/workspace-facts.js';

// V119: the inspector's facts of a workspace, and a Hive one's spend.
const CREATED = new Date(new Date().setHours(14, 2, 0, 0)).toISOString();
const workspace = (over: Partial<WorkspaceSummary> = {}) => ({
  branch: 'feature/saved-carts',
  created: CREATED,
  kind: 'feature' as const,
  planFirst: true,
  agent: { state: 'working' as const, kind: 'claude' as const, id: 's1' },
  ...over,
});
const pairs = (facts: { name: string; value: string }[]) => facts.map((f) => [f.name, f.value]);
const names = { nucleus: 'Nucleus' };

describe('agentFacts', () => {
  it('its agent, its model and level, when it started; its kind where its branch does not say it', () => {
    const facts = agentFacts(workspace(), names);
    expect(pairs(facts).slice(0, 3)).toEqual([
      ['Agent', 'Claude Code'],
      ['Model', 'Default model'],
      ['Effort', 'Default'],
    ]);
    expect(facts[3]?.value).toMatch(/02.*, plan first$/);
    expect(facts.map((f) => f.name)).not.toContain('Kind');
    expect(pairs(agentFacts(workspace({ branch: 'carts' }), names))).toContainEqual([
      'Kind',
      'Feature',
    ]);
  });

  it('as its session says it runs, whoever started it, and what its shells run', () => {
    const facts = agentFacts(
      workspace({
        planFirst: false,
        via: 'nucleus',
        agent: {
          state: 'working',
          kind: 'claude',
          id: 's1',
          model: 'opus',
          runsOn: { model: 'claude-opus-5-5', effort: 'xhigh' },
        },
      }),
      {
        nucleus: 'Alpha Ceph',
        shells: [
          { id: 'a', number: 1, running: 'npm' },
          { id: 'b', number: 2 },
        ],
      },
    );
    expect(pairs(facts)).toEqual([
      ['Agent', 'Claude Code'],
      ['Model', 'Opus 5.5'],
      ['Effort', 'Xhigh'],
      ['Started', expect.stringMatching(/, by Alpha Ceph$/)],
      ['Shell 1', 'npm'],
    ]);
    expect(facts[1]?.tip).toContain('claude-opus-5-5');
  });
});

describe("a Hive workspace's", () => {
  const detail = (over: Partial<WorkspaceHiveDetail>): WorkspaceHiveDetail => ({
    branch: 'fix/x',
    step: 'checking',
    round: 2,
    rounds: 3,
    on: true,
    checks: [],
    reviews: [],
    tests: '',
    ...over,
  });

  it('reviewer, how it lands, what was pushed', () => {
    expect(pairs(hiveFacts(detail({})))).toEqual([['Lands by', 'The merge queue']]);
    const refused = hiveFacts(
      detail({
        reviews: [
          {
            round: 1,
            at: 'a'.repeat(40),
            verdict: 'changes',
            ms: 1,
            model: 'opus',
            effort: 'high',
            findings: [],
          },
        ],
        pushed: { ok: false, sha: 'b'.repeat(40), at: CREATED },
      }),
    );
    expect(pairs(refused)).toEqual([
      ['Reviewer', 'Opus, high'],
      ['Lands by', 'The merge queue'],
      ['Pushed', 'Refused'],
    ]);
    expect(refused[2]?.bad).toBe(true);
  });

  it('spend: the total of its budget, who spent it, over how long', () => {
    const spend = { total: 1.92, budget: 5, writer: 1.48, reviews: 0.44, reviewed: 1 };
    const now = Date.parse(CREATED) + (18 * 60 + 36) * 1000;
    expect(spendWords(spend, { created: CREATED, now })).toEqual({
      total: '$1.92',
      budget: '$5.00',
      share: 1.92 / 5,
      about: 'Writer $1.48, one review $0.44. 18:36 since the brief',
    });
    expect(
      spendWords(
        { total: 0, reviews: 0, reviewed: 0 },
        { created: CREATED, ended: new Date(now).toISOString(), end: 'landed', now: now + 5000 },
      ),
    ).toEqual({
      total: '$0.00',
      about: 'Writer not read, no review yet. 18:36 from the brief to landed',
    });
  });
});
