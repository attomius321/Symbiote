// What each running review of a branch is asked to look at (fix/hive-night-problems, decision
// 1391). In the records of this machine 32 of 52 later reviews found defects again, most of them
// small cases in code the first review had been through: rounds ran out with nothing serious left.
import { describe, expect, it } from 'vitest';
import { gitIn, ONE_FINDING, ONE_TEST, repository, setup, type Setup } from './hive-harness.js';

/** A defect that Symbiote's rerun proves on any commit. */
const found = {
  write: { 'test/one.test.sh': ONE_TEST },
  answer: { summary: 'one.txt says uno.', ran: 'test/one.test.sh', findings: [ONE_FINDING] },
};

/** A workspace whose first review found a defect, its writer at work again. */
async function reviewedOnce(branch: string) {
  const repo = repository(['true']);
  const s = await setup(repo);
  await s.turn(true);
  const worktree = await s.start(branch);
  s.reviewer.answers([found, {}]);
  const runner = s.runner();
  await s.fake.endTurn(worktree, { files: { 'one.txt': 'uno\n' } });
  await look(runner);
  expect(s.reviewer.calls()).toHaveLength(1);
  return { s, repo, worktree, runner };
}

async function look(runner: ReturnType<Setup['runner']>) {
  await runner.tick();
  await runner.idle();
}

describe('A running review', () => {
  it('is told what changed since the last one: the writer’s commits, not what a merge brought', async () => {
    const { s, repo, worktree, runner } = await reviewedOnce('feature/scope');
    expect(s.reviewer.calls()[0]?.input).toContain('This is the first review of this change');
    const at = gitIn(worktree, 'rev-parse', '--short=7', 'HEAD').trim();
    repo.write({ 'theirs.txt': 'theirs\n' });
    repo.commit('Theirs, on main');
    gitIn(worktree, 'merge', '-q', '--no-edit', 'main');
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await look(runner);
    const prompt = s.reviewer.calls()[1]?.input ?? '';
    expect(prompt).toContain(`An earlier review went through this change at ${at}`);
    expect(prompt).toMatch(/- [0-9a-f]{7,} wrote fixed\.txt/);
    expect(prompt).toMatch(/- [0-9a-f]{7,} Merge branch 'main'/);
    expect(prompt).toMatch(/Files: fixed\.txt\./);
    expect(prompt).not.toContain('Theirs, on main');
    expect(prompt).not.toMatch(/Files: .*theirs\.txt/);
  });

  it('goes through all of a branch whose history was written anew', async () => {
    const { s, worktree, runner } = await reviewedOnce('feature/amended');
    gitIn(worktree, 'commit', '-q', '--amend', '-m', 'Another first commit');
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await look(runner);
    expect(s.reviewer.calls()[1]?.input).toContain('This is the first review of this change');
  });
});
