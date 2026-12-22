// V93 (decision 883), V119: what New Workspace says will happen once it starts, from the choices made.
import { describe, expect, it } from 'vitest';
import { whatHappensNext } from '../src/workspaces/start-next.js';

describe('whatHappensNext', () => {
  it('plan first: your OK on the plan, your review, your Approve', () => {
    expect(whatHappensNext({ planFirst: true, into: 'main', kind: 'feature', agent: true })).toBe(
      'The agent waits for your OK on its plan. You review its commits, and your Approve merges them into main.',
    );
  });

  it('without a plan: the work, your review, your Approve into its branch', () => {
    expect(whatHappensNext({ planFirst: false, into: 'develop', kind: 'fix', agent: true })).toBe(
      'The agent starts at once. You review its commits, and your Approve merges them into develop.',
    );
  });

  it('a spike: its report to read, nothing to merge', () => {
    expect(whatHappensNext({ planFirst: false, into: 'main', kind: 'spike', agent: true })).toBe(
      'The agent answers with a report. Nothing merges.',
    );
    expect(whatHappensNext({ planFirst: true, into: 'main', kind: 'spike', agent: true })).toBe(
      'The agent waits for your OK on its plan, then answers with a report. Nothing merges.',
    );
  });

  it('no agent: the branch and its worktree, then the prompt is yours', () => {
    expect(whatHappensNext({ planFirst: true, into: 'main', kind: 'feature', agent: false })).toBe(
      'Symbiote makes the branch and its worktree. You give an agent its prompt.',
    );
  });
});
