// A failure that is the machine's, not the change's (fix/hive-night-problems, decisions 1360, 1365,
// 1368): a failed command runs once more before it counts; one that fails where the writer changed
// nothing waits and runs again, with no round spent on it, and stops Hive as what it is; so does one
// in the last round, where nobody is left to ask (1405). In one
// night a test database that never answered had been sent to the writer as a problem of its code.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { hiveLogPath } from '../src/hive-live.js';
import { hiveSummary, readHive } from '../src/hive-record.js';
import type { RunGroup } from '../src/programs.js';
import { CHECK_MARK } from '../src/writer-processes.js';
import {
  alive,
  cache,
  counted,
  events,
  prompts,
  repository,
  runsOf,
  setChecks,
  settle,
  setup,
  stepOf,
  until,
  type Setup,
} from './hive-harness.js';

const MINUTE = 60_000;

/** Two looks and what they started: a check that failed is held, or sent, by the look after it. */
async function look(runner: ReturnType<Setup['runner']>) {
  for (let i = 0; i < 2; i++) {
    await runner.tick();
    await runner.idle();
  }
}

describe('A check that fails runs once more before it counts (decision 1360)', () => {
  it('failed, then passed: no round, nothing sent, and the check says it took two tries', async () => {
    const runs = join(cache, 'runs.txt');
    const flag = join(cache, 'once');
    const s = await setup(
      repository([
        'echo first',
        `${counted(runs)}; test -f '${flag}' || { touch '${flag}'; echo no answer; exit 1; }`,
      ]),
    );
    await s.turn(true);
    const worktree = await s.start('feature/once');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'o.txt': 'o\n' } });
    await look(runner);
    const record = await readHive(s.where, 'feature/once');
    expect(record).toMatchObject({ step: 'landing', round: 1, checks: [{ ok: true, round: 1 }] });
    expect(record?.checks[0]?.steps).toMatchObject([
      { ok: true },
      { ok: true, first: expect.any(Number) as number },
    ]);
    expect(record?.checks[0]?.steps?.[0]).not.toHaveProperty('first');
    expect(runsOf(runs)).toBe(2);
    expect(s.fake.resume).not.toHaveBeenCalled();
    // Its log keeps the first try's words, in the command's own step.
    const log = await readFile(
      hiveLogPath(s.where, 'feature/once', record?.checks[0]?.log ?? ''),
      'utf8',
    );
    expect(log).toContain('no answer');
    expect(log).toContain('Symbiote runs it once more');
    expect(log.match(/"step":"check"/g)).toHaveLength(2);
  });

  it('failed twice: sent once, saying so, and what to do when the change is not the cause', async () => {
    const runs = join(cache, 'runs.txt');
    const s = await setup(repository([`${counted(runs)}; echo no answer; exit 1`]));
    await s.turn(true);
    const worktree = await s.start('feature/twice');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 't.txt': 't\n' } });
    await look(runner);
    expect(runsOf(runs)).toBe(2);
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
    const text = s.fake.resume.mock.calls[0]?.[0].text ?? '';
    expect(text).toMatch(/^Symbiote ran the check on feature\/twice at \w+ \(round 1 of 3\): /);
    expect(text).toContain('failed twice in a row');
    expect(text).toContain('change nothing');
    const record = await readHive(s.where, 'feature/twice');
    expect(record).toMatchObject({ step: 'writing', round: 2 });
    expect(record?.checks).toMatchObject([
      { ok: false, steps: [{ ok: false, first: expect.any(Number) as number }] },
    ]);
  });

  it('ended for its time: not run a second time, and said to the writer as that', async () => {
    const s = await setup(repository(['pnpm test']));
    await s.turn(true);
    const worktree = await s.start('feature/hangs');
    const run = vi.fn<RunGroup>(() => ({
      pid: undefined,
      done: Promise.resolve({ code: null, output: 'waiting…\n', timedOut: true as const }),
      kill: () => undefined,
    }));
    const runner = s.runner({ run });
    await s.fake.endTurn(worktree, { files: { 'h.txt': 'h\n' } });
    await look(runner);
    expect(run).toHaveBeenCalledTimes(1);
    const text = s.fake.resume.mock.calls[0]?.[0].text ?? '';
    expect(text).toContain('`pnpm test` did not end within 60 minutes');
    expect(text).not.toContain('twice in a row');
  });
});

/**
 * A workspace whose check fails while `flag` is missing, saying `says`; its writer told once. Each
 * failed check is two runs of its command.
 */
async function failing(says = 'echo no answer', rounds = 3) {
  const runs = join(cache, 'runs.txt');
  const flag = join(cache, 'answers');
  const repo = repository([]);
  setChecks(repo, [`${counted(runs)}; test -f '${flag}' || { ${says}; exit 1; }`], rounds);
  const s = await setup(repo);
  await s.turn(true);
  const branch = 'feature/machine';
  const worktree = await s.start(branch);
  const runner = s.runner();
  await s.fake.endTurn(worktree, { files: { 'm.txt': 'm\n' } });
  await look(runner);
  const record = () => readHive(s.where, branch);
  expect(await record()).toMatchObject({ step: 'writing', round: 2 });
  expect(runsOf(runs)).toBe(2);
  return { s, runner, worktree, branch, record, runs: () => runsOf(runs), flag };
}

describe('A check that fails where nothing changed waits (decision 1365)', () => {
  it('the same failure is not sent again: 10 minutes, then 20; once it passes, its round is given back', async () => {
    const { s, runner, worktree, branch, record, runs, flag } = await failing();
    // "Not mine": the turn ends with nothing new, and the check runs again at once.
    await s.fake.endTurn(worktree);
    await look(runner);
    expect(runs()).toBe(4);
    const held = await record();
    expect(held).toMatchObject({
      step: 'checking',
      round: 2,
      paused: { reason: 'check', why: expect.stringContaining('exit 1') as unknown },
    });
    const last = held?.checks.at(-1);
    expect(Date.parse(held?.paused?.until ?? '')).toBe(
      Date.parse(last?.started ?? '') + (last?.ms ?? 0) + 10 * MINUTE,
    );
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
    // Its card says it: held, until when.
    expect(hiveSummary(held ?? (null as never), true).pause).toMatchObject({ reason: 'check' });
    await look(runner);
    expect(runs()).toBe(4);

    s.skip(10 * MINUTE);
    await look(runner);
    expect(runs()).toBe(6);
    const again = await record();
    expect(again).toMatchObject({ step: 'checking', paused: { reason: 'check' } });
    expect(Date.parse(again?.paused?.until ?? '') - Date.parse(again?.paused?.since ?? '')).toBe(
      20 * MINUTE,
    );
    writeFileSync(flag, '');
    s.skip(10 * MINUTE);
    await look(runner);
    expect(runs()).toBe(6);
    s.skip(10 * MINUTE);
    await look(runner);
    const done = await record();
    // Passed on the commit it had failed on: the round it cost is the workspace's again.
    expect(done).toMatchObject({ step: 'landing', round: 2, rounds: 4 });
    expect(done).not.toHaveProperty('paused');
    expect(done?.checks.map((c) => c.ok)).toEqual([false, false, false, true]);
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
    expect(events(s.where, branch).filter((k) => k === 'paused' || k === 'goes-on')).toEqual([
      'paused',
      'goes-on',
      'paused',
      'goes-on',
    ]);
  });

  it('still failing after the last wait: stopped as a check, not as rounds, with what is open', async () => {
    const { s, runner, worktree, record, runs } = await failing();
    await s.fake.endTurn(worktree);
    await look(runner);
    for (const minutes of [10, 20, 40]) {
      s.skip(minutes * MINUTE);
      await look(runner);
    }
    expect(runs()).toBe(10);
    const stuck = await record();
    expect(stuck).toMatchObject({
      step: 'stuck',
      stop: 'check',
      round: 2,
      open: { key: 'hive.check' },
    });
    expect(stuck?.note).toMatch(
      /^the check failed 5 times on the same commit, with nothing changed: /,
    );
    expect(stuck?.open?.text).toContain('no answer');
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
  });

  it('another failure on the same commit is sent, in the same round; the next check still waits', async () => {
    const other = join(cache, 'other');
    const { s, runner, worktree, record, runs, flag } = await failing(
      `test -f '${other}' && echo 2 tests fail || echo no answer`,
    );
    writeFileSync(other, '');
    await s.fake.endTurn(worktree);
    await look(runner);
    // The database answers now, and two tests fail: the writer hears of it.
    expect(s.fake.resume).toHaveBeenCalledTimes(2);
    expect(s.fake.resume.mock.calls[1]?.[0].text).toContain('2 tests fail');
    expect(await record()).toMatchObject({ step: 'writing', round: 2 });
    expect(runs()).toBe(4);
    await s.fake.endTurn(worktree);
    await look(runner);
    expect(await record()).toMatchObject({ step: 'checking', paused: { reason: 'check' } });
    expect(runs()).toBe(4);
    writeFileSync(flag, '');
    s.skip(10 * MINUTE);
    await look(runner);
    expect(await record()).toMatchObject({ step: 'landing', round: 2, rounds: 4 });
  });

  it('a new commit meanwhile is checked at once, as a commit of its own', async () => {
    const { s, runner, worktree, record, runs, flag } = await failing();
    await s.fake.endTurn(worktree);
    await look(runner);
    expect(runs()).toBe(4);
    writeFileSync(flag, '');
    await s.fake.endTurn(worktree, { files: { 'n.txt': 'n\n' } });
    await look(runner);
    expect(runs()).toBe(5);
    const record2 = await record();
    expect(record2).toMatchObject({ step: 'landing', round: 2, rounds: 3 });
    expect(record2).not.toHaveProperty('paused');
  });

  it("the person's message meanwhile starts the rounds again, and the next check runs at once", async () => {
    const { s, runner, worktree, branch, record, runs, flag } = await failing();
    await s.fake.endTurn(worktree);
    await look(runner);
    await s.service.reply({ branch, text: 'The database is up again.' });
    await look(runner);
    const taken = await record();
    expect(taken).toMatchObject({ step: 'writing', round: 1 });
    expect(taken).not.toHaveProperty('paused');
    writeFileSync(flag, '');
    await s.fake.endTurn(worktree);
    await look(runner);
    expect(runs()).toBe(5);
    expect(await record()).toMatchObject({ step: 'landing', round: 1, rounds: 3 });
    expect((await prompts(s.where, branch)).at(-1)?.text).toBe('The database is up again.');
  });

  it('Hive off and on again while it waits: it still waits until then', async () => {
    const { s, runner, worktree, record, runs, flag } = await failing();
    await s.fake.endTurn(worktree);
    await look(runner);
    const due = (await record())?.paused?.until;
    await s.turn(false, runner);
    await look(runner);
    await s.turn(true, runner);
    await look(runner);
    expect(due).toBeDefined();
    expect((await record())?.paused?.until).toBe(due);
    expect(runs()).toBe(4);
    writeFileSync(flag, '');
    s.skip(10 * MINUTE);
    await look(runner);
    expect(await stepOf(s, 'feature/machine')).toBe('landing');
  });
});

describe('A check that fails where no round is left to ask the agent in (decision 1405)', () => {
  /** A workspace on its only round, whose check fails while `flag` is missing: looked at once. */
  async function lastRound(says = 'echo no answer') {
    const runs = join(cache, 'runs.txt');
    const flag = join(cache, 'answers');
    const repo = repository([]);
    setChecks(repo, [`${counted(runs)}; test -f '${flag}' || { ${says}; exit 1; }`], 1);
    const s = await setup(repo);
    await s.turn(true);
    const branch = 'feature/last';
    const worktree = await s.start(branch);
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'l.txt': 'l\n' } });
    await look(runner);
    expect(runsOf(runs)).toBe(2);
    return {
      ...{ s, runner, worktree, branch, flag },
      record: () => readHive(s.where, branch),
      runs: () => runsOf(runs),
    };
  }

  it('runs again after 10 minutes; passed, the workspace goes on', async () => {
    const { s, runner, branch, record, runs, flag } = await lastRound();
    const held = await record();
    expect(held).toMatchObject({
      ...{ step: 'checking', round: 1, rounds: 1 },
      paused: { reason: 'check', why: expect.stringContaining('exit 1') as unknown },
    });
    const first = held?.checks[0];
    expect(Date.parse(held?.paused?.until ?? '')).toBe(
      Date.parse(first?.started ?? '') + (first?.ms ?? 0) + 10 * MINUTE,
    );
    s.skip(5 * MINUTE);
    await look(runner);
    expect(runs()).toBe(2);
    writeFileSync(flag, '');
    s.skip(5 * MINUTE);
    await look(runner);
    expect(runs()).toBe(3);
    const done = await record();
    expect(done).toMatchObject({ step: 'landing', round: 1, rounds: 1 });
    expect(done).not.toHaveProperty('paused');
    expect(events(s.where, branch)).not.toContain('stuck');
    expect(s.fake.resume).not.toHaveBeenCalled();
  });

  it('failed again, it stops: its rounds are spent, and its words say that it waited', async () => {
    const other = join(cache, 'other');
    const { s, runner, record, runs } = await lastRound(
      `test -f '${other}' && echo 2 tests fail || echo no answer`,
    );
    writeFileSync(other, '');
    s.skip(10 * MINUTE);
    await look(runner);
    expect(runs()).toBe(4);
    const stuck = await record();
    expect(stuck).toMatchObject({ step: 'stuck', stop: 'rounds', round: 1, rounds: 1 });
    expect(stuck).not.toHaveProperty('paused');
    expect(stuck?.note).toMatch(/^the check failed in round 1 of 1, and once more after a wait: /);
    // What the next agent is told is the failure as it is now.
    expect(stuck?.open).toMatchObject({ key: 'hive.check' });
    expect(stuck?.open?.text).toContain('2 tests fail');
    await look(runner);
    expect(runs()).toBe(4);
    expect(s.fake.resume).not.toHaveBeenCalled();
  });

  it('not one the agent was asked about the round before: checked at once, then the longer waits', async () => {
    const { s, runner, worktree, record, runs } = await failing('echo no answer', 2);
    await s.fake.endTurn(worktree);
    await look(runner);
    expect(runs()).toBe(4);
    for (const [minutes, ran] of [
      [10, 6],
      [20, 8],
    ] as const) {
      expect(await record()).toMatchObject({ step: 'checking', round: 2, rounds: 2 });
      expect(await record()).toHaveProperty('paused');
      s.skip(minutes * MINUTE);
      await look(runner);
      expect(runs()).toBe(ran);
    }
    expect((await record())?.step).toBe('checking');
  });

  it("the person's message ends the wait, and the rounds start again", async () => {
    const { s, runner, branch, record, runs } = await lastRound();
    await s.service.reply({ branch, text: 'The database is back.' });
    await look(runner);
    const again = await record();
    expect(again).toMatchObject({ step: 'writing', round: 1, run: 2 });
    expect(again).not.toHaveProperty('paused');
    expect(runs()).toBe(2);
  });

  it('a new commit is checked at once, and waits for its own failure', async () => {
    const { s, runner, worktree, record, runs } = await lastRound();
    await s.fake.endTurn(worktree, { files: { 'l.txt': 'again\n' } });
    await look(runner);
    expect(runs()).toBe(4);
    const held = await record();
    expect(held).toMatchObject({ step: 'checking', round: 1, paused: { reason: 'check' } });
    const second = held?.checks[1];
    expect(second?.at).not.toBe(held?.checks[0]?.at);
    expect(Date.parse(held?.paused?.until ?? '')).toBe(
      Date.parse(second?.started ?? '') + (second?.ms ?? 0) + 10 * MINUTE,
    );
    expect(s.fake.resume).not.toHaveBeenCalled();
  });
});

describe("A landing's check that fails is treated alike (decision 1368)", () => {
  /** A check that passes in the worktree, and on the merge only from its `n`th run on. */
  const onMerge = (runs: string, n: number, says = 'flaky e2e') =>
    `case "$PWD" in */merge) ${counted(runs)}; test "$(wc -l < '${runs}')" -ge ${n} || { echo ${says}; exit 1; };; esac`;

  /**
   * A workspace whose merge's check fails while `flag` is missing, on a commit of its own each time:
   * twice the writer was asked, and no third merge is left to ask it for.
   */
  async function lastMerge(branch: string) {
    const runs = join(cache, 'merge-runs.txt');
    const flag = join(cache, 'answers');
    const check = `case "$PWD" in */merge) ${counted(runs)}; test -f '${flag}' || { echo no answer; exit 1; };; esac`;
    const s = await setup(repository([check]), { land: true });
    await s.turn(true);
    const worktree = await s.start(branch);
    const runner = s.runner();
    const read = () => readHive(s.where, branch);
    for (const merges of [0, 1, 2]) {
      await s.fake.endTurn(worktree, { files: { [`m${merges}.txt`]: 'm\n' } });
      const failed = async () => {
        const record = await read();
        const last = record?.landings?.at(-1);
        return record?.landings?.length === merges + 1 && last?.outcome === 'check-failed';
      };
      await settle(runner, s, failed, `landing ${merges + 1} failed`);
      await look(runner);
    }
    return { s, runner, worktree, read, flag, runs: () => runsOf(runs) };
  }

  it("failed once on Hive's merge, then passed: it lands, and the writer is not asked", async () => {
    const runs = join(cache, 'merge-runs.txt');
    const s = await setup(repository([onMerge(runs, 2)]), { land: true });
    await s.turn(true);
    const worktree = await s.start('feature/lands');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'l.txt': 'l\n' } });
    await settle(runner, s, async () => (await stepOf(s, 'feature/lands')) === 'landed', 'landed');
    expect(runsOf(runs)).toBe(2);
    expect(s.fake.resume).not.toHaveBeenCalled();
    expect((await readHive(s.where, 'feature/lands'))?.landings).toHaveLength(1);
  });

  it('failing on, with nothing changed: asked once, then landed again after a wait, no merge counted', async () => {
    const runs = join(cache, 'merge-runs.txt');
    // Two runs a landing: the first two landings fail, the third passes.
    const s = await setup(repository([onMerge(runs, 5)]), { land: true });
    await s.turn(true);
    const worktree = await s.start('feature/holds');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'h.txt': 'h\n' } });
    const read = () => readHive(s.where, 'feature/holds');
    await settle(runner, s, async () => (await read())?.message?.sent === true, 'the writer asked');
    expect(s.fake.resume.mock.calls.at(-1)?.[0].text).toContain('the check failed on the merge');
    await s.fake.endTurn(worktree);
    await settle(runner, s, async () => (await read())?.paused !== undefined, 'held');
    expect(await read()).toMatchObject({ step: 'landing', merges: 1, paused: { reason: 'check' } });
    expect(runsOf(runs)).toBe(4);
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
    await look(runner);
    expect(runsOf(runs)).toBe(4);
    s.skip(10 * MINUTE);
    await settle(runner, s, async () => (await read())?.step === 'landed', 'landed');
    expect(runsOf(runs)).toBe(5);
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
  });

  it('failing after the last wait too: stopped as a check, with the message it would have sent', async () => {
    const runs = join(cache, 'merge-runs.txt');
    const s = await setup(repository([onMerge(runs, 1_000)]), { land: true });
    await s.turn(true);
    const worktree = await s.start('feature/never');
    const runner = s.runner();
    await s.fake.endTurn(worktree, { files: { 'n.txt': 'n\n' } });
    const read = () => readHive(s.where, 'feature/never');
    await settle(runner, s, async () => (await read())?.message?.sent === true, 'the writer asked');
    await s.fake.endTurn(worktree);
    for (const wait of [10, 20, 40]) {
      await settle(runner, s, async () => (await read())?.paused !== undefined, `${wait} minutes`);
      s.skip(wait * MINUTE);
      const { landings } = (await read()) ?? {};
      await settle(
        runner,
        s,
        async () => ((await read())?.landings?.length ?? 0) > (landings?.length ?? 0),
        'landed again',
      );
    }
    await settle(runner, s, async () => (await read())?.step === 'stuck', 'stopped');
    const stuck = await read();
    expect(stuck).toMatchObject({ stop: 'check', merges: 1, open: { key: 'hive.land' } });
    expect(stuck?.note).toMatch(
      /^the check failed on its merge into main 5 times, with nothing changed: /,
    );
    expect(stuck?.landings).toHaveLength(5);
    expect(s.fake.resume).toHaveBeenCalledTimes(1);
  });

  it('failing for the first time on the last merge: landed again after a wait, not stopped (decision 1405)', async () => {
    const { s, runner, read, runs, flag } = await lastMerge('feature/third');
    expect(await read()).toMatchObject({ step: 'landing', paused: { reason: 'check' } });
    expect(runs()).toBe(6);
    await look(runner);
    expect(runs()).toBe(6);
    writeFileSync(flag, '');
    s.skip(10 * MINUTE);
    await settle(runner, s, async () => (await read())?.step === 'landed', 'landed');
    expect(runs()).toBe(7);
    expect(s.fake.resume).toHaveBeenCalledTimes(2);
  });

  it('failing there again: stopped as a landing, with the message it would have sent', async () => {
    const { s, runner, read, runs } = await lastMerge('feature/fourth');
    s.skip(10 * MINUTE);
    await settle(runner, s, async () => (await read())?.step === 'stuck', 'stopped');
    expect(runs()).toBe(8);
    const stuck = await read();
    expect(stuck).toMatchObject({ stop: 'landing', open: { key: 'hive.land' } });
    expect(stuck?.note).toMatch(
      /^could not land in main 3 times, nor once more after a wait: the check failed on /,
    );
    expect(stuck?.landings).toHaveLength(4);
    expect(s.fake.resume).toHaveBeenCalledTimes(2);
  });

  it("failing after the person's message as well: no merge is counted past the last one", async () => {
    const { s, runner, worktree, read } = await lastMerge('feature/fifth');
    const stopped = async () => (await read())?.step === 'stuck';
    s.skip(10 * MINUTE);
    await settle(runner, s, stopped, 'stopped');
    await s.service.reply({ branch: 'feature/fifth', text: 'Try once more.' });
    await s.fake.endTurn(worktree, { files: { 'again.txt': 'a\n' } });
    const held = async () => (await read())?.paused !== undefined;
    await settle(runner, s, held, 'the new commit failed there, and waits');
    s.skip(10 * MINUTE);
    await settle(runner, s, stopped, 'stopped again');
    const stuck = await read();
    expect(stuck?.landings).toHaveLength(6);
    expect(stuck?.open?.text).toContain('Hive asks this 2 times at most; this is time 3.');
  });
});

describe.runIf(process.platform === 'linux')('a check whose Symbiote was killed', () => {
  it('is ended with the server it had started, before it runs again (decision 1369)', async () => {
    const pidFile = join(cache, 'server.pid');
    // A server in a session of its own, as a daemon does: ending the check's group misses it.
    const server = `(setsid sh -c 'echo $$ > "${pidFile}"; exec sleep 30' >/dev/null 2>&1 &)`;
    const repo = repository([`${server}; sleep 30`]);
    const s = await setup(repo);
    await s.turn(true);
    const worktree = await s.start('feature/server');
    // Its Symbiote is killed: nothing of it is left to end what the check started.
    const first = s.runner({
      run: (command, cwd, { mark } = {}) => {
        const env = { ...process.env, [CHECK_MARK]: mark };
        const child = spawn(command, { cwd, env, shell: true, detached: true, stdio: 'ignore' });
        child.unref();
        return { pid: child.pid, done: new Promise(() => undefined), kill: () => undefined };
      },
    });
    await s.fake.endTurn(worktree, { files: { 's.txt': 's\n' } });
    await first.tick();
    const pid = () => Number(readFileSync(pidFile, { encoding: 'utf8', flag: 'a+' }).trim());
    const record = () => readHive(s.where, 'feature/server');
    await until(async () => pid() > 0 && (await record())?.check !== undefined, 'the server');
    first.abandon();
    const served = pid();
    expect(alive(served)).toBe(true);

    setChecks(repo, ['true']);
    const next = s.runner();
    await next.tick();
    await until(() => !alive(served), 'the server to be stopped');
    await next.idle();
    expect(await record()).toMatchObject({ step: 'landing', checks: [{ ok: true }] });
    expect(events(s.where, 'feature/server')).toContain('processes-stopped');
  });
});
