// What each running review of a branch is asked to look at (fix/hive-night-problems, decision
// 1391). In the records of this machine 32 of 52 later reviews found defects again, most of them
// small cases in code the first review had been through: rounds ran out with nothing serious left.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { approvalOf } from '../src/hive-forge.js';
import { hiveEventsPath, readHive } from '../src/hive-record.js';
import { smallOnes } from '../src/hive-request.js';
import {
  gitIn,
  lastVerdict,
  ONE_FINDING,
  ONE_TEST,
  repository,
  setup,
  type Setup,
} from './hive-harness.js';

/** A defect that Symbiote's rerun proves on any commit. */
const found = {
  write: { 'test/one.test.sh': ONE_TEST },
  answer: { summary: 'one.txt says uno.', ran: 'test/one.test.sh', findings: [ONE_FINDING] },
};

/** A workspace whose first review found a defect, its writer at work again. */
async function reviewedOnce(branch: string, next: object = {}, land = false) {
  const repo = repository(['true']);
  const s = await setup(repo, { land });
  await s.turn(true);
  const worktree = await s.start(branch);
  s.reviewer.answers([found, next]);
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

  it('names small defects in the rest of the change: kept, said in the approval, not sent', async () => {
    const small = 'A name of 200 letters is cut without a sign.';
    const answer = { summary: 'Fixed.', ran: 'all', findings: [], minor: [small] };
    const { s, worktree, runner } = await reviewedOnce('feature/small', { answer }, true);
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await look(runner);
    const record = await readHive(s.where, 'feature/small');
    expect(record).toMatchObject({ step: 'landing', round: 2 });
    expect(record?.reviews[1]).toMatchObject({ verdict: 'approved', minor: [small] });
    const lines = readFileSync(hiveEventsPath(s.where, 'feature/small'), 'utf8').trim().split('\n');
    const told = lines.map((line) => JSON.parse(line) as { kind: string });
    expect(told.findLast((event) => event.kind === 'review')).toMatchObject({ minor: 1 });
    // The approval that Hive writes says it, with each one's words.
    await look(runner);
    expect(approvalOf(record!, record!.reviews[1]!.at)).toMatch(
      /reviewed \(approved, round 2\); 1 small defect named, not sent to the agent\.$/,
    );
    expect(smallOnes(record!)).toEqual([`Round 2: ${small}`]);
    const verdict = await lastVerdict(s, 'feature/small');
    expect(verdict?.summary).toContain(`named, not sent to the agent:\n\n- Round 2: ${small}`);
  });

  it('takes twenty defects, the most serious first; one past them goes to the writer unproven', async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    const worktree = await s.start('feature/many');
    const findings = Array.from({ length: 21 }, (_, i) => ({
      ...ONE_FINDING,
      defect: `Defect ${i + 1}`,
    }));
    s.reviewer.answers([{ ...found, answer: { ...found.answer, findings } }]);
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'one.txt': 'uno\n' } });
    await look(runner);
    expect(s.reviewer.calls()[0]?.input).toContain('the most serious first');
    const record = await readHive(s.where, 'feature/many');
    const taken = record?.reviews[0]?.findings ?? [];
    expect(taken.filter((f) => f.kept)).toHaveLength(20);
    const why = 'it is past the first 20 findings';
    expect(taken[20]).toMatchObject({ defect: 'Defect 21', kept: false, unproven: true, why });
    // Symbiote ran no test of that one, so the writer is not told that it did.
    expect(record?.message?.text).toContain(`Not proven: ${why}`);
    expect(record?.message?.text).not.toContain('when Symbiote ran them');
  });

  it('goes through all of a branch whose history was written anew', async () => {
    const { s, worktree, runner } = await reviewedOnce('feature/amended');
    gitIn(worktree, 'commit', '-q', '--amend', '-m', 'Another first commit');
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await look(runner);
    expect(s.reviewer.calls()[1]?.input).toContain('This is the first review of this change');
  });
});
