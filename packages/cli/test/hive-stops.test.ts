// Hive's stops (fix/hive-night-problems): each says its kind on the workspace's card (decision
// 1361) and keeps what the writer still had to do (1366), which a stop once lost with its message.
import { describe, expect, it } from 'vitest';
import { hiveSummary, readHive } from '../src/hive-record.js';
import {
  ONE_FINDING,
  ONE_TEST,
  repository,
  settle,
  setup,
  stepOf,
  type Setup,
} from './hive-harness.js';

/** Runs `branch`'s rounds until Hive stops it, `turn` writing each round's files. */
async function untilStuck(
  s: Setup,
  branch: string,
  worktree: string,
  turn: (round: number) => Record<string, string>,
) {
  const runner = s.runner();
  let round = 0;
  await s.fake.endTurn(worktree, { files: turn(++round) });
  await settle(
    runner,
    s,
    async () => {
      const record = await readHive(s.where, branch);
      if (record?.step === 'stuck') return true;
      // The last round's check runs once more before the stop (decision 1405).
      if (record?.paused?.reason === 'check') s.skip(10 * 60_000);
      if (record?.step === 'writing' && record.round > round) {
        round = record.round;
        await s.fake.endTurn(worktree, { files: turn(round) });
      }
      return false;
    },
    'stopped',
  );
  const stuck = await readHive(s.where, branch);
  if (!stuck) throw new Error('no record');
  return { runner, stuck };
}

describe('What a stop keeps', () => {
  it('rounds spent on a failing check: the kind, and the last failure the writer was never sent', async () => {
    const s = await setup(repository(['echo "3 tests fail" && test -f fixed.txt']));
    await s.turn(true);
    const worktree = await s.start('feature/cap');
    const { stuck } = await untilStuck(s, 'feature/cap', worktree, (round) => ({
      [`r${round}.txt`]: `${round}\n`,
    }));
    expect(stuck).toMatchObject({ step: 'stuck', stop: 'rounds', round: 3 });
    expect(stuck.open).toMatchObject({ key: 'hive.check' });
    expect(stuck.open?.text).toContain('3 tests fail');
    expect(stuck.open?.text).toContain('(round 3 of 3)');
    // The card says the kind and when, not the text: a list of workspaces is read all the time.
    const card = hiveSummary(stuck, true);
    expect(card).toMatchObject({ step: 'stuck', stop: 'rounds', stopped: stuck.since });
    expect(card).not.toHaveProperty('open');
    // Two of three failures were sent.
    expect(s.fake.resume).toHaveBeenCalledTimes(2);
  });

  it("rounds spent on a review: the last review's findings", async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    const worktree = await s.start('feature/uno');
    s.reviewer.answers([
      {
        write: { 'test/one.test.sh': ONE_TEST },
        answer: { summary: 'Still uno.', ran: 'test/one.test.sh', findings: [ONE_FINDING] },
      },
    ]);
    const { runner, stuck } = await untilStuck(s, 'feature/uno', worktree, (round) => ({
      'one.txt': `uno ${round}\n`,
    }));
    expect(stuck).toMatchObject({ stop: 'rounds', open: { key: 'hive.review' } });
    expect(stuck.open?.text).toContain('one.txt says uno, not one');

    // The person's message starts the rounds again: the kind goes, what is open stays until the
    // turn ends.
    await s.service.reply({ branch: 'feature/uno', text: 'Say one.' });
    await runner.tick();
    const again = await readHive(s.where, 'feature/uno');
    expect(again).toMatchObject({ step: 'writing', round: 1, open: { key: 'hive.review' } });
    expect(again).not.toHaveProperty('stop');
    s.reviewer.answers([{}]);
    await s.fake.endTurn(worktree, { files: { 'one.txt': 'one\n' } });
    await settle(runner, s, async () => (await stepOf(s, 'feature/uno')) === 'landing', 'reviewed');
    expect(await readHive(s.where, 'feature/uno')).not.toHaveProperty('open');
  });

  it('a writer that asks for the person mid-round: what it was working on, not the answer it got', async () => {
    const s = await setup(repository(['echo "3 tests fail" && test -f fixed.txt']));
    await s.turn(true);
    const worktree = await s.start('feature/asks');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
    await settle(
      runner,
      s,
      async () => (await readHive(s.where, 'feature/asks'))?.message?.sent === true,
      'the failure sent',
    );
    for (let ask = 0; ask < 4; ask++) {
      Object.assign(s.fake.sessionIn(worktree) ?? {}, {
        state: 'blocked',
        status: 'waiting',
        waitingFor: 'permission prompt',
      });
      await runner.tick();
    }
    const stuck = await readHive(s.where, 'feature/asks');
    expect(stuck).toMatchObject({ step: 'stuck', stop: 'asked', open: { key: 'hive.check' } });
    expect(stuck?.open?.text).toContain('3 tests fail');
  });
});
