// What a writer left running (HV7a, decisions 1095, 1096): the processes it started that outlived
// its session, stopped at Hive off and at each stop Hive makes. A process is the writer's when its
// working folder is in the workspace's worktree and its environment has one of the writer's
// sessions as `CLAUDE_CODE_SESSION_ID`, which Claude Code sets in every command it runs and a child
// inherits. The person's own processes there — a shell, an editor, their own Claude Code session —
// have no such session, or another, and are never stopped; nor is Symbiote's own process, its
// parents, pid 1, a process of another user (its `/proc` cannot be read), or any process outside
// the worktree. Linux only: elsewhere there is no `/proc` and nothing is found.
// What a check left running (decision 1369) is found the same way, by the mark its command ran with
// (`SYMBIOTE_CHECK_RUN`): a server that outlived its check holds the port the next one needs. One
// whose folder is elsewhere is spared: a build tool's daemon, say, that other work may share.
import { readdir, readFile, readlink, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';

/** A process as `/proc` shows it. */
export interface ProcessSeen {
  pid: number;
  ppid: number;
  /** Its working folder. */
  cwd: string;
  /** `CLAUDE_CODE_SESSION_ID` in its environment: the Claude Code session that ran it. */
  session?: string;
  /** `SYMBIOTE_CHECK_RUN` in its environment: the check that ran it (decision 1369). */
  check?: string;
  /** Its command line, its words joined by spaces, cut at 200 characters. */
  command: string;
}

/** A process stopped, as Hive's event records it. */
export interface ProcessStopped {
  pid: number;
  command: string;
}

const COMMAND_CHARS = 200;
const SESSION = 'CLAUDE_CODE_SESSION_ID=';

/** The variable a check's command runs with, inherited by all it starts (decision 1369). */
export const CHECK_MARK = 'SYMBIOTE_CHECK_RUN';

/** One process of `proc`, or null when it is gone or not ours to read. */
async function processAt(proc: string, pid: number): Promise<ProcessSeen | null> {
  const at = join(proc, String(pid));
  try {
    const [cwd, environ, cmdline, status] = await Promise.all([
      readlink(join(at, 'cwd')),
      readFile(join(at, 'environ'), 'utf8'),
      readFile(join(at, 'cmdline'), 'utf8'),
      readFile(join(at, 'status'), 'utf8'),
    ]);
    const pairs = environ.split('\0');
    const valueOf = (start: string) =>
      pairs.find((pair) => pair.startsWith(start))?.slice(start.length);
    const session = valueOf(SESSION);
    const check = valueOf(`${CHECK_MARK}=`);
    const ppid = Number(/^PPid:\s*(\d+)/m.exec(status)?.[1] ?? 0);
    const command = cmdline.split('\0').filter(Boolean).join(' ').slice(0, COMMAND_CHARS);
    return {
      pid,
      ppid,
      cwd,
      ...(session ? { session } : {}),
      ...(check ? { check } : {}),
      command,
    };
  } catch {
    return null;
  }
}

/** Every process of `proc` (`/proc`) this user can read; none where there is no such folder. */
export async function readProcesses(proc = '/proc'): Promise<ProcessSeen[]> {
  const names = await readdir(proc).catch(() => [] as string[]);
  const pids = names.filter((name) => /^\d+$/.test(name)).map(Number);
  const seen = await Promise.all(pids.map((pid) => processAt(proc, pid)));
  return seen.filter((p): p is ProcessSeen => p !== null);
}

/** `pid` and its parents, as `seen` shows them: never stopped. */
function lineOf(seen: readonly ProcessSeen[], pid: number): Set<number> {
  const byPid = new Map(seen.map((p) => [p.pid, p]));
  const line = new Set<number>([1]);
  for (let at: number | undefined = pid; at && !line.has(at); at = byPid.get(at)?.ppid) {
    line.add(at);
  }
  return line;
}

/** Those of `seen` in `worktree` (its real path) or a folder in it; never `self`, its parents or pid 1. */
function inWorktree(seen: readonly ProcessSeen[], worktree: string, self: number): ProcessSeen[] {
  const spared = lineOf(seen, self);
  const inside = (cwd: string) => cwd === worktree || cwd.startsWith(worktree + sep);
  return seen.filter((p) => !spared.has(p.pid) && inside(p.cwd));
}

/**
 * The writer's processes among `seen`: in `worktree` (its real path) or a folder in it, with one
 * of `sessions`; never `self`, its parents or pid 1.
 */
export const writersIn = (
  seen: readonly ProcessSeen[],
  { worktree, sessions, self }: { worktree: string; sessions: readonly string[]; self: number },
): ProcessSeen[] =>
  inWorktree(seen, worktree, self).filter(
    (p) => p.session !== undefined && sessions.includes(p.session),
  );

/** How a process is signalled (`process.kill`; signal 0 asks whether it lives). */
export type Kill = (pid: number, signal: NodeJS.Signals | 0) => void;

const alive = (kill: Kill, pid: number) => {
  try {
    kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const send = (kill: Kill, pid: number, signal: NodeJS.Signals) => {
  try {
    kill(pid, signal);
  } catch {
    // Gone meanwhile.
  }
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How a look at the processes and their end is made: `/proc`, this process, the signals. */
interface StopOptions {
  proc?: string;
  self?: number;
  kill?: Kill;
  waitMs?: number;
}

/**
 * Ends the processes `find` picks: SIGTERM to each, SIGKILL to those alive after `waitMs`, then one
 * look again for children started meanwhile. What it stopped, in the order found.
 */
async function stopFound(
  worktree: string,
  find: (inside: ProcessSeen[]) => ProcessSeen[],
  {
    proc = '/proc',
    self = process.pid,
    kill = (pid, signal) => void process.kill(pid, signal),
    waitMs = 3_000,
  }: StopOptions,
): Promise<ProcessStopped[]> {
  const folder = await realpath(worktree).catch(() => worktree);
  const stopped: ProcessStopped[] = [];
  for (let look = 0; look < 2; look++) {
    const found = find(inWorktree(await readProcesses(proc), folder, self)).filter(
      (p) => !stopped.some((s) => s.pid === p.pid),
    );
    if (found.length === 0) break;
    for (const p of found) send(kill, p.pid, 'SIGTERM');
    const until = Date.now() + waitMs;
    let left = found.filter((p) => alive(kill, p.pid));
    while (left.length > 0 && Date.now() < until) {
      await pause(Math.min(100, waitMs));
      left = left.filter((p) => alive(kill, p.pid));
    }
    for (const p of left) send(kill, p.pid, 'SIGKILL');
    stopped.push(...found.map(({ pid, command }) => ({ pid, command })));
  }
  return stopped;
}

/** Stops what the writer of `sessions` left running in `worktree` (decision 1096). */
export async function stopWriterProcesses({
  worktree,
  sessions,
  ...options
}: { worktree: string; sessions: readonly string[] } & StopOptions): Promise<ProcessStopped[]> {
  if (sessions.length === 0) return [];
  return stopFound(
    worktree,
    (seen) => seen.filter((p) => p.session !== undefined && sessions.includes(p.session)),
    options,
  );
}

/** Stops what the check marked `check` left running in `worktree` (decision 1369). */
export const stopCheckProcesses = ({
  worktree,
  check,
  ...options
}: { worktree: string; check: string } & StopOptions): Promise<ProcessStopped[]> =>
  stopFound(worktree, (seen) => seen.filter((p) => p.check === check), options);
