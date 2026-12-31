// A writer's turn Hive cannot see (fix/hive-night-problems, decisions 1362, 1364): Claude Code took
// Hive's message into a copy of the session whose hooks record nothing, or its hooks record nothing
// at all. In one night Hive stopped five workspaces for it at once, two of them for hours, while
// their writers worked on and committed.
import { describe, expect, it } from 'vitest';
import { readHive, writeHive } from '../src/hive-record.js';
import type { HiveRunner } from '../src/hive-runner.js';
import { events, repository, settle, setup, stepOf, type Setup } from './hive-harness.js';

/** Looks at the workspaces `n` times; the clock moves a second at each read of it. */
async function look(runner: HiveRunner, n: number) {
  for (let i = 0; i < n; i++) {
    await runner.tick();
    await runner.idle();
  }
}

/** A writer whose check failed, Hive's message on its way to it, from here on unrecorded. */
async function unrecorded(s: Setup, branch: string, unseenMs = 10_000) {
  const worktree = await s.start(branch);
  const runner = s.runner({ unseenMs });
  await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
  s.fake.deafen();
  await runner.tick();
  await runner.idle();
  return { worktree, runner };
}

describe('A message Claude Code took into a copy (decision 1362)', () => {
  it('goes into one with the workspace’s settings instead, and the round goes on', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const worktree = await s.start('feature/copied');
    const runner = s.runner();
    s.fake.copies();
    await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
    await runner.tick();
    await runner.idle();
    expect(await readHive(s.where, 'feature/copied')).toMatchObject({
      step: 'writing',
      round: 2,
      message: { key: 'hive.check', sent: true },
    });
    // The copy without the settings was ended; the session at work is the one with them.
    expect(s.fake.listed.map((x) => x.id)).toEqual(['s1', 's3']);
    const { entries } = await s.service.thread('feature/copied');
    expect(entries.findLast((e) => e.kind === 'prompt')).toMatchObject({
      session: 'session-3',
      from: 'hive',
      key: 'hive.check',
    });
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await settle(
      runner,
      s,
      async () => (await stepOf(s, 'feature/copied')) === 'landing',
      'landing',
    );
    expect(events(s.where, 'feature/copied')).not.toContain('stuck');
  });

  it("the person's message to a writer lost in one brings it back into sight, and Hive goes on", async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const worktree = await s.start('feature/lost');
    // As an older Symbiote left it: stopped as unseen, its writer in a copy that records nothing.
    await s.fake.endTurn(worktree, { files: { 'a.txt': 'a\n' } });
    s.fake.copies({ said: false });
    await s.service.reply({ branch: 'feature/lost', text: 'unseen' });
    const record = await readHive(s.where, 'feature/lost');
    if (!record) throw new Error('no record');
    await writeHive(s.where, {
      ...record,
      step: 'stuck',
      since: s.now().toISOString(),
      note: "the writer's turn cannot be seen",
    });
    const runner = s.runner();
    await runner.tick();
    expect(await stepOf(s, 'feature/lost')).toBe('stuck');
    await s.service.reply({ branch: 'feature/lost', text: 'Go on', stop: true });
    await runner.tick();
    expect(await readHive(s.where, 'feature/lost')).toMatchObject({ step: 'writing', round: 1 });
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await settle(runner, s, async () => (await stepOf(s, 'feature/lost')) === 'landing', 'landing');
  });
});

describe('A turn nobody recorded (decision 1364)', () => {
  it('is watched while its writer works, however long, and never stopped', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const { runner } = await unrecorded(s, 'feature/works');
    for (let i = 0; i < 3; i++) {
      s.skip(20 * 60_000);
      await look(runner, 2);
    }
    expect(await readHive(s.where, 'feature/works')).toMatchObject({
      step: 'writing',
      round: 2,
      message: { key: 'hive.check' },
    });
    expect(events(s.where, 'feature/works').slice(-2)).toEqual(['message', 'taken']);
  });

  it('has its commit checked once the writer rests: a commit is a commit', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const { worktree, runner } = await unrecorded(s, 'feature/deaf');
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    // Not at the first look: it may only have paused.
    await runner.tick();
    expect(await stepOf(s, 'feature/deaf')).toBe('writing');
    await settle(runner, s, async () => (await stepOf(s, 'feature/deaf')) === 'landing', 'landing');
    const record = await readHive(s.where, 'feature/deaf');
    expect(record?.checks.map((c) => c.ok)).toEqual([false, true]);
    expect(record?.reviews.map((r) => r.verdict)).toEqual(['approved']);
    const kinds = events(s.where, 'feature/deaf');
    expect(kinds).not.toContain('stuck');
    expect(kinds.filter((k) => k === 'turn-ended')).toHaveLength(2);
    // Nothing was sent twice.
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
  });

  it('is asked to commit what it left, as after any turn', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const { worktree, runner } = await unrecorded(s, 'feature/left');
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' }, commit: false });
    await settle(
      runner,
      s,
      async () => (await readHive(s.where, 'feature/left'))?.message?.key === 'hive.commit',
      'asked to commit',
    );
    expect((await readHive(s.where, 'feature/left'))?.message?.text).toContain('fixed.txt');
  });

  it('that did nothing is asked the same again, once; then Hive stops, with what is open', async () => {
    const s = await setup(repository(['echo "1 test fails" && test -f fixed.txt']));
    await s.turn(true);
    const { worktree, runner } = await unrecorded(s, 'feature/nothing');
    const first = (await readHive(s.where, 'feature/nothing'))?.message;
    await s.fake.endTurn(worktree);
    await settle(
      runner,
      s,
      () => Promise.resolve(s.fake.resume.mock.calls.length === 2),
      'asked again',
    );
    expect(s.fake.resume.mock.calls.at(-1)?.[0].text).toBe(first?.text);
    // The same round: nothing was tried in it.
    expect(await readHive(s.where, 'feature/nothing')).toMatchObject({ step: 'writing', round: 2 });
    await s.fake.endTurn(worktree);
    await settle(runner, s, async () => (await stepOf(s, 'feature/nothing')) === 'stuck', 'stuck');
    const stuck = await readHive(s.where, 'feature/nothing');
    expect(stuck).toMatchObject({ stop: 'unseen', round: 2, open: { key: 'hive.check' } });
    expect(stuck?.open?.text).toContain('1 test fails');
    expect(stuck?.note).toMatch(
      /^the writer's turn cannot be seen: no prompt recorded after Hive's message at \d\d:\d\d, sent twice, and nothing new on its branch$/,
    );
    expect(s.fake.resume).toHaveBeenCalledTimes(2);
  });

  it('is seen again where the second message is recorded', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const { worktree, runner } = await unrecorded(s, 'feature/back');
    await s.fake.endTurn(worktree);
    s.fake.undeafen();
    await settle(
      runner,
      s,
      async () => (await readHive(s.where, 'feature/back'))?.message?.sent === true,
      'the message seen',
    );
    await s.fake.endTurn(worktree, { files: { 'fixed.txt': 'yes\n' } });
    await settle(runner, s, async () => (await stepOf(s, 'feature/back')) === 'landing', 'landing');
  });

  it("the writer's first: its commits are checked", async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    s.fake.deafen();
    const worktree = await s.start('feature/first');
    const runner = s.runner({ unseenMs: 10_000 });
    await s.fake.endTurn(worktree, { files: { 'one.txt': 'one\n' } });
    await settle(
      runner,
      s,
      async () => (await stepOf(s, 'feature/first')) === 'landing',
      'landing',
    );
  });

  it("the writer's first with nothing done: started again once, then stopped", async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    s.fake.deafen();
    const worktree = await s.start('feature/silent');
    const runner = s.runner({ unseenMs: 10_000 });
    await s.fake.endTurn(worktree);
    await settle(
      runner,
      s,
      () => Promise.resolve(s.fake.start.mock.calls.length === 2),
      'started again',
    );
    expect(await readHive(s.where, 'feature/silent')).toMatchObject({
      step: 'writing',
      restarted: 1,
    });
    await s.fake.endTurn(worktree);
    await settle(runner, s, async () => (await stepOf(s, 'feature/silent')) === 'stuck', 'stuck');
    const stuck = await readHive(s.where, 'feature/silent');
    expect(stuck).toMatchObject({ stop: 'unseen', round: 1 });
    expect(stuck?.note).toMatch(
      /^the writer's turn cannot be seen: no prompt recorded since its turn began at \d\d:\d\d, and nothing new on its branch$/,
    );
    expect(s.fake.start).toHaveBeenCalledTimes(2);
  });

  it('whose writer waits for the person is answered, as any other', async () => {
    const s = await setup(repository(['test -f fixed.txt']));
    await s.turn(true);
    const { worktree, runner } = await unrecorded(s, 'feature/asks');
    Object.assign(s.fake.sessionIn(worktree) ?? {}, {
      state: 'blocked',
      status: 'waiting',
      waitingFor: 'permission prompt',
    });
    s.fake.undeafen();
    await settle(
      runner,
      s,
      async () => (await readHive(s.where, 'feature/asks'))?.message?.key === 'hive.decide',
      'answered',
    );
    expect(await readHive(s.where, 'feature/asks')).toMatchObject({ open: { key: 'hive.check' } });
  });

  it('a record an older runner marked sent, with no prompt after it, is asked again', async () => {
    const s = await setup(repository(['true']));
    await s.turn(true);
    const worktree = await s.start('feature/old');
    const runner = s.runner({ unseenMs: 10_000 });
    await s.fake.endTurn(worktree, { files: { 'o.txt': 'o\n' } });
    await settle(runner, s, async () => (await stepOf(s, 'feature/old')) === 'landing', 'landing');
    const record = await readHive(s.where, 'feature/old');
    if (!record) throw new Error('no record');
    const since = s.now().toISOString();
    await writeHive(s.where, {
      ...record,
      step: 'writing',
      round: 2,
      since,
      message: { key: 'hive.review', text: 'Fix the defects.', at: since, sent: true },
    });
    await settle(
      runner,
      s,
      () => Promise.resolve(s.fake.resume.mock.calls.length === 1),
      'asked again',
    );
    expect(s.fake.resume.mock.calls.at(-1)?.[0].text).toBe('Fix the defects.');
  });
});
