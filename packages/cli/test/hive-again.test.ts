// A writer started again (fix/hive-night-problems, decision 1390): besides its brief it is told of
// the work its branch holds, why Hive stopped, and what was still open. After one night Alpha Ceph
// had sent the open findings itself: the brief alone reads as a start from nothing.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repository, settle, setup, type Setup } from './hive-harness.js';
import { readHive } from '../src/hive-record.js';

/** The prompt the last agent of `s` was started with. */
const lastStart = (s: Setup) => s.fake.start.mock.calls.at(-1)?.[0].prompt ?? '';

/** A workspace that Hive stopped after its rounds, its check failing in each. */
async function stopped(branch: string) {
  const repo = repository(['echo "expected 3, got 4"; false']);
  const s = await setup(repo);
  await s.turn(true);
  const worktree = await s.start(branch);
  const runner = s.runner();
  for (let round = 1; round <= 3; round++) {
    await s.fake.endTurn(worktree, { files: { [`r${round}.txt`]: 'r\n' } });
    await runner.tick();
    await runner.idle();
  }
  // The last round's check runs once more before the stop (decision 1405).
  s.skip(10 * 60_000);
  await runner.tick();
  await runner.idle();
  expect((await readHive(s.where, branch))?.step).toBe('stuck');
  return { s, runner, worktree, branch };
}

describe('A writer started again', () => {
  it('by the person or Alpha Ceph: its brief, the work there, why Hive stopped, what was open', async () => {
    const { s, worktree, branch } = await stopped('feature/again');
    writeFileSync(join(worktree, 'half.txt'), 'half\n');
    const first = s.fake.start.mock.calls[0]?.[0].prompt ?? '';
    expect(first).not.toContain('had an agent before you');
    await s.service.startAgent(branch);
    const again = lastStart(s);
    // All it was told at first, then what came since.
    expect(again.startsWith(first.trimEnd())).toBe(true);
    const more = again.slice(first.trimEnd().length);
    expect(more).toMatch(/had an agent before you\. On its branch: 3 commits since [0-9a-f]{7}, /);
    expect(more).toMatch(/the last “[^”]+”, and 1 file not committed\./);
    expect(more).toContain('Do not start over');
    expect(more).toContain('Hive stopped it: the check failed in round 3 of 3, and once more ');
    expect(more).toContain('expected 3, got 4');
    expect(more).toMatch(
      /Symbiote ran the check on feature\/again at [0-9a-f]{7} \(round 3 of 3\)/,
    );
  });

  it('by Hive, after it failed: the same, with what Hive had last asked of it', async () => {
    const s = await setup(repository(['echo "no such table"; false']));
    await s.turn(true);
    const worktree = await s.start('feature/fails');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
    await runner.tick();
    await runner.idle();
    const session = s.fake.sessionIn(worktree);
    Object.assign(session ?? {}, { state: 'failed' });
    delete session?.status;
    await settle(runner, s, () => Promise.resolve(s.fake.start.mock.calls.length === 2), 'restart');
    expect(lastStart(s)).toMatch(/On its branch: 1 commit since [0-9a-f]{7}, “[^”]+”\./);
    // Not the check's words alone: its command has them, and the brief has the command.
    expect(lastStart(s)).toMatch(
      /Symbiote ran the check on feature\/fails at [0-9a-f]{7} \(round 1 of 3\)/,
    );
    expect(lastStart(s)).not.toContain('Hive stopped it');
  });

  it('with nothing done yet: its brief as at first', async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    const worktree = await s.start('feature/nothing');
    const runner = s.runner();
    const session = s.fake.sessionIn(worktree);
    Object.assign(session ?? {}, { state: 'failed' });
    delete session?.status;
    await settle(runner, s, () => Promise.resolve(s.fake.start.mock.calls.length === 2), 'restart');
    expect(lastStart(s)).toBe(s.fake.start.mock.calls[0]?.[0].prompt);
  });

  it('in normal mode: its brief as at first, whatever its branch holds', async () => {
    const s = await setup(repository(['true']));
    const worktree = await s.start('feature/mine');
    await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
    await s.service.startAgent('feature/mine');
    expect(lastStart(s)).toBe(s.fake.start.mock.calls[0]?.[0].prompt);
  });
});
