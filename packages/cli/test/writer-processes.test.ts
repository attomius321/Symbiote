import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { readProcesses, stopWriterProcesses, writersIn } from '../src/writer-processes.js';

// HV7a (decisions 1095, 1096): what a writer left running is stopped at Hive off and at a stop. A
// process is the writer's when its working folder is in the workspace's worktree and its
// environment has one of the writer's sessions as `CLAUDE_CODE_SESSION_ID`, which Claude Code sets
// in every command it runs. The person's are not: no session, or another.

let dir: string;
let proc: string;
let worktree: string;
beforeEach(() => {
  dir = tempDir();
  proc = join(dir, 'proc');
  worktree = join(dir, 'repo.worktrees', 'feature-a');
  mkdirSync(join(worktree, 'packages'), { recursive: true });
  mkdirSync(proc);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A process in the fake `/proc`: its folder, parent, environment and command line. */
function fake(
  pid: number,
  {
    cwd,
    ppid = 1,
    env = {},
    command = ['sleep', '60'],
  }: {
    cwd: string;
    ppid?: number;
    env?: Record<string, string>;
    command?: string[];
  },
) {
  const at = join(proc, String(pid));
  mkdirSync(at);
  symlinkSync(cwd, join(at, 'cwd'));
  const environ = Object.entries({ PATH: '/usr/bin', ...env }).map(([k, v]) => `${k}=${v}`);
  writeFileSync(join(at, 'environ'), `${environ.join('\0')}\0`);
  writeFileSync(join(at, 'cmdline'), `${command.join('\0')}\0`);
  writeFileSync(join(at, 'status'), `Name:\tsleep\nPPid:\t${ppid}\nUid:\t1000\n`);
}

const writer = { CLAUDE_CODE_SESSION_ID: 'session-1', CLAUDECODE: '1' };

describe("the writer's processes", () => {
  it("are those in its worktree with one of its sessions; never the person's, ours or another folder's", async () => {
    fake(101, { cwd: worktree, env: writer, command: ['node', 'symbiote', 'view'] });
    fake(102, { cwd: join(worktree, 'packages'), env: { CLAUDE_CODE_SESSION_ID: 'session-2' } });
    // The person's shell in the worktree, and their own Claude Code session there.
    fake(103, { cwd: worktree, command: ['bash'] });
    fake(104, { cwd: worktree, env: { CLAUDE_CODE_SESSION_ID: 'theirs' } });
    // The writer's, but outside the worktree; a folder whose name only starts like it.
    fake(105, { cwd: dir, env: writer });
    mkdirSync(`${worktree}-b`);
    fake(106, { cwd: `${worktree}-b`, env: writer });
    // Symbiote's own process and its parent, even with the writer's session.
    fake(200, { cwd: worktree, env: writer, ppid: 201 });
    fake(201, { cwd: worktree, env: writer });
    const seen = await readProcesses(proc);
    expect(seen.map((p) => p.pid).sort()).toEqual([101, 102, 103, 104, 105, 106, 200, 201]);
    expect(seen.find((p) => p.pid === 101)).toMatchObject({
      session: 'session-1',
      command: 'node symbiote view',
    });
    const found = writersIn(seen, {
      worktree,
      sessions: ['session-1', 'session-2'],
      self: 200,
    });
    expect(found.map((p) => p.pid)).toEqual([101, 102]);
  });

  it('a process gone or unreadable is left out', async () => {
    fake(101, { cwd: worktree, env: writer });
    mkdirSync(join(proc, '102'));
    mkdirSync(join(proc, 'self'));
    expect((await readProcesses(proc)).map((p) => p.pid)).toEqual([101]);
    expect(await readProcesses(join(dir, 'no-proc'))).toEqual([]);
  });

  it('are told to stop, killed when alive after the wait, then looked for again', async () => {
    fake(101, { cwd: worktree, env: writer });
    fake(102, { cwd: worktree, env: writer });
    const alive = new Set([101, 102]);
    const signals: string[] = [];
    const stopped = await stopWriterProcesses({
      worktree,
      sessions: ['session-1'],
      proc,
      self: 999,
      waitMs: 50,
      kill: (pid, signal) => {
        if (signal !== 0) signals.push(`${pid} ${String(signal)}`);
        if (!alive.has(pid)) throw Object.assign(new Error('gone'), { code: 'ESRCH' });
        // 101 ends at SIGTERM; 102 only at SIGKILL.
        if (signal === 'SIGKILL' || (signal === 'SIGTERM' && pid === 101)) {
          alive.delete(pid);
          rmSync(join(proc, String(pid)), { recursive: true });
        }
      },
    });
    expect(stopped.map((p) => p.pid)).toEqual([101, 102]);
    expect(signals).toEqual(['101 SIGTERM', '102 SIGTERM', '102 SIGKILL']);
  });

  it('none without a session to look for', async () => {
    fake(101, { cwd: worktree, env: writer });
    expect(await stopWriterProcesses({ worktree, sessions: [], proc })).toEqual([]);
  });
});

describe.runIf(process.platform === 'linux')('real processes', () => {
  const children: ChildProcess[] = [];
  afterEach(() => {
    for (const child of children.splice(0)) child.kill('SIGKILL');
  });
  const sleep = (env: Record<string, string>) => {
    const child = spawn('sleep', ['30'], {
      cwd: worktree,
      env: { PATH: process.env.PATH, ...env },
    });
    children.push(child);
    return new Promise<ChildProcess>((resolve) => child.once('spawn', () => resolve(child)));
  };
  const ended = (child: ChildProcess) =>
    child.exitCode !== null || child.signalCode !== null
      ? Promise.resolve()
      : new Promise<void>((resolve) => child.once('exit', () => resolve()));

  it("stops the writer's sleep in the worktree and leaves the person's", async () => {
    const session = `writer-${process.pid}-${Date.now()}`;
    const left = await sleep({ CLAUDE_CODE_SESSION_ID: session });
    const theirs = await sleep({});
    const stopped = await stopWriterProcesses({ worktree, sessions: [session] });
    expect(stopped.map((p) => p.pid)).toEqual([left.pid]);
    await ended(left);
    expect(left.signalCode).toBe('SIGTERM');
    expect(theirs.exitCode).toBeNull();
    expect(theirs.signalCode).toBeNull();
  });
});
