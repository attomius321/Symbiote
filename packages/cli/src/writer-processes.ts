// What a writer left running (HV7a, decisions 1095, 1096): the processes it started that outlived
// its session, stopped at Hive off and at each stop Hive makes. A process is the writer's when its
// working folder is in the workspace's worktree and its environment has one of the writer's
// sessions as `CLAUDE_CODE_SESSION_ID`, which Claude Code sets in every command it runs and a child
// inherits. The person's own processes there — a shell, an editor, their own Claude Code session —
// have no such session, or another, and are never stopped; nor is Symbiote's own process, its
// parents, pid 1, a process of another user (its `/proc` cannot be read), or any process outside
// the worktree. Linux only: elsewhere there is no `/proc` and nothing is found.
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
    const session = environ
      .split('\0')
      .find((pair) => pair.startsWith(SESSION))
      ?.slice(SESSION.length);
    const ppid = Number(/^PPid:\s*(\d+)/m.exec(status)?.[1] ?? 0);
    const command = cmdline.split('\0').filter(Boolean).join(' ').slice(0, COMMAND_CHARS);
    return { pid, ppid, cwd, ...(session ? { session } : {}), command };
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

/**
 * The writer's processes among `seen`: in `worktree` (its real path) or a folder in it, with one
 * of `sessions`; never `self`, its parents or pid 1.
 */
export function writersIn(
  seen: readonly ProcessSeen[],
  { worktree, sessions, self }: { worktree: string; sessions: readonly string[]; self: number },
): ProcessSeen[] {
  const spared = lineOf(seen, self);
  const inside = (cwd: string) => cwd === worktree || cwd.startsWith(worktree + sep);
  return seen.filter(
    (p) =>
      !spared.has(p.pid) &&
      p.session !== undefined &&
      sessions.includes(p.session) &&
      inside(p.cwd),
  );
}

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

/**
 * Stops what the writer of `sessions` left running in `worktree` (decision 1096): SIGTERM to each,
 * SIGKILL to those alive after `waitMs`, then one look again for children started meanwhile.
 * What it stopped, in the order found.
 */
export async function stopWriterProcesses({
  worktree,
  sessions,
  proc = '/proc',
  self = process.pid,
  kill = (pid, signal) => void process.kill(pid, signal),
  waitMs = 3_000,
}: {
  worktree: string;
  sessions: readonly string[];
  proc?: string;
  self?: number;
  kill?: Kill;
  waitMs?: number;
}): Promise<ProcessStopped[]> {
  if (sessions.length === 0) return [];
  const folder = await realpath(worktree).catch(() => worktree);
  const stopped: ProcessStopped[] = [];
  for (let look = 0; look < 2; look++) {
    const found = writersIn(await readProcesses(proc), { worktree: folder, sessions, self }).filter(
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
