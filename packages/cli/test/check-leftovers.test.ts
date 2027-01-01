// What a check leaves running (fix/hive-night-problems, decision 1369): a server that outlived a
// stopped check held the port the next one needed, and that one failed. A command's processes are
// marked, and those left in its folder are stopped at its end, whatever group they moved to.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { runGroup, runShell } from '../src/programs.js';

let dir: string;
let worktree: string;
const children: ChildProcess[] = [];
beforeEach(() => {
  dir = tempDir();
  worktree = join(dir, 'worktree');
  mkdirSync(worktree);
});
afterEach(() => {
  for (const child of children.splice(0)) child.kill('SIGKILL');
  rmSync(dir, { recursive: true, force: true });
});

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    // A child of a shell that is gone, dead and not reaped yet, still answers.
    return !/^State:\tZ/m.test(readFileSync(`/proc/${pid}/status`, 'utf8'));
  } catch {
    return false;
  }
};
const pidIn = (name: string) => Number(readFileSync(join(dir, name), 'utf8').trim());

/** A shell line that starts a server in a session of its own, as a daemon does, its pid in `name`. */
const daemon = (name: string, where = worktree) =>
  `(cd '${where}' && setsid sh -c 'echo $$ > "${join(dir, name)}"; exec sleep 30' >/dev/null 2>&1 &) && sleep 0.3`;

describe.runIf(process.platform === 'linux')('what a check leaves running', () => {
  it('in its folder, out of its group too, is stopped at its end; what it stopped is said', async () => {
    const run = runGroup(`${daemon('server')}; echo tested; exit 3`, worktree, { mark: 'check-1' });
    const { code, output, left } = await run.done;
    expect({ code, output }).toEqual({ code: 3, output: 'tested\n' });
    expect(left?.map((p) => p.pid)).toEqual([pidIn('server')]);
    expect(left?.[0]?.command).toContain('sleep 30');
    expect(alive(pidIn('server'))).toBe(false);
  });

  it('outside its folder is spared, as are processes it did not start', async () => {
    const theirs = spawn('sleep', ['30'], { cwd: worktree, detached: true });
    children.push(theirs);
    const { left } = await runGroup(daemon('elsewhere', dir), worktree, { mark: 'check-2' }).done;
    expect(left).toBeUndefined();
    expect(alive(pidIn('elsewhere'))).toBe(true);
    expect(theirs.exitCode ?? theirs.signalCode).toBeNull();
    process.kill(pidIn('elsewhere'));
  });

  it('is stopped with a check that is stopped', async () => {
    const run = runGroup(`${daemon('server')}; sleep 30`, worktree, { mark: 'check-3' });
    for (let i = 0; i < 100 && !alive(pidOr('server')); i++) await pause(50);
    expect(alive(pidIn('server'))).toBe(true);
    run.kill();
    expect((await run.done).code).toBeNull();
    expect(alive(pidIn('server'))).toBe(false);
  });

  it('does not keep it from ending by holding its output', async () => {
    const began = Date.now();
    const { code, output } = await runGroup('sleep 30 & echo tested', worktree, {
      mark: 'check-4',
    }).done;
    expect({ code, output }).toEqual({ code: 0, output: 'tested\n' });
    expect(Date.now() - began).toBeLessThan(8_000);
  });

  it("is stopped after a merge's check too", async () => {
    expect(await runShell(`${daemon('server')}; echo tested`, worktree)).toEqual({
      code: 0,
      output: 'tested\n',
    });
    expect(alive(pidIn('server'))).toBe(false);
  });

  it('without a mark, everything is left as it was', async () => {
    const { left } = await runGroup(daemon('server'), worktree).done;
    expect(left).toBeUndefined();
    expect(alive(pidIn('server'))).toBe(true);
    process.kill(pidIn('server'));
  });
});

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const pidOr = (name: string) => {
  try {
    return pidIn(name) || -1;
  } catch {
    return -1;
  }
};

describe('a command', () => {
  it('says when its time ran out; one that failed by itself does not', async () => {
    expect(await runGroup('echo slow; sleep 30', worktree, { timeoutMs: 300 }).done).toEqual({
      code: null,
      output: 'slow\n',
      timedOut: true,
    });
    expect(await runGroup('echo no; exit 2', worktree).done).toEqual({ code: 2, output: 'no\n' });
  });

  it('keeps all it wrote, however much, and its environment', async () => {
    writeFileSync(join(worktree, 'big.txt'), `${'x'.repeat(99)}\n`.repeat(8_000));
    const { output } = await runGroup('cat big.txt; echo "$SAYS"', worktree, {
      env: { ...process.env, SAYS: 'the end' },
      mark: 'check-5',
    }).done;
    expect(output).toHaveLength(800_000 + 'the end\n'.length);
    expect(output.endsWith('the end\n')).toBe(true);
    // One that cannot start says why.
    expect(await runGroup('true', join(dir, 'gone')).done).toMatchObject({
      code: null,
      output: expect.stringContaining('ENOENT') as unknown,
    });
  });
});
