// How the CLI runs other programs: without a shell, with what they wrote (`runProgram`), with
// input on their stdin (`runWithInput`), or through the shell as a terminal would (`runShell`).
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Socket } from 'node:net';
import { CHECK_MARK, stopCheckProcesses, type ProcessStopped } from './writer-processes.js';

/** A program's run: its exit code (null when it could not start) and what it wrote. */
export type Run = (
  command: string,
  args: string[],
  options: { cwd: string; timeoutMs: number },
) => Promise<{ code: number | null; stdout: string; stderr: string }>;

/** How long a program's output may close after it exits, at most: a service it starts may hold it.
 * */
const OUTPUT_AFTER_EXIT_MS = 1_000;

/**
 * Runs a program without a shell; resolves once its output has closed, with all it wrote — its
 * exit can come first: under load, Codex's `app-server daemon start` had answered 0 of its 252
 * bytes when its exit was taken. A background service the program starts may keep its output
 * open: then it resolves `OUTPUT_AFTER_EXIT_MS` after the exit, with what it wrote by then.
 */
export const runProgram: Run = (command, args, { cwd, timeoutMs }) =>
  new Promise((done) => {
    let stdout = '';
    let stderr = '';
    let answered = false;
    let afterExit: ReturnType<typeof setTimeout> | undefined;
    const child = spawn(command, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const timer = setTimeout(() => child.kill(), timeoutMs);
    const answer = (result: { code: number | null; stdout: string; stderr: string }) => {
      if (answered) return;
      answered = true;
      clearTimeout(timer);
      clearTimeout(afterExit);
      done(result);
    };
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    child.on('error', (error) => answer({ code: null, stdout, stderr: error.message }));
    child.on('close', (code) => answer({ code, stdout, stderr }));
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (answered) return;
      // Held by a service it started: its pipes stay open (closed, its next write would kill it).
      afterExit = setTimeout(() => answer({ code, stdout, stderr }), OUTPUT_AFTER_EXIT_MS);
    });
  });

/**
 * Runs a program with `input` on its stdin, without a shell; resolves when it exits. `onLine`:
 * each line of its stdout as it comes (V46b).
 */
export type RunWithInput = (
  command: string,
  args: string[],
  options: { cwd: string; input: string; timeoutMs: number; onLine?: (line: string) => void },
) => Promise<{ code: number | null; stdout: string; stderr: string }>;

export const runWithInput: RunWithInput = (command, args, { cwd, input, timeoutMs, onLine }) =>
  new Promise((done) => {
    let stdout = '';
    let stderr = '';
    let line = '';
    const child = spawn(command, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk;
      if (!onLine) return;
      const lines = (line + chunk).split('\n');
      line = lines.pop() ?? '';
      for (const each of lines) onLine(each);
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      done({ code: null, stdout, stderr: error.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (line !== '') onLine?.(line);
      done({ code, stdout, stderr });
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(input);
  });

/**
 * Runs one check command in `cwd` through the shell: its exit code and what it wrote, and what it
 * writes as it comes (`onOutput`, V46a); `timedOut` when it was ended for its time.
 */
export type RunCheck = (
  command: string,
  cwd: string,
  onOutput?: (chunk: string) => void,
) => Promise<{ code: number | null; output: string; timedOut?: true }>;

/** A check may take long (this repository's check, build and e2e: about 2.5 min). */
export const CHECK_MINUTES = 60;
const CHECK_TIMEOUT_MS = CHECK_MINUTES * 60_000;

/**
 * The shell's run of a command, its output and errors together, as a terminal shows them; what it
 * leaves running in `cwd` is stopped at its end (decision 1369). In this process's group: Ctrl+C
 * in the terminal of `symbiote view` ends it too.
 */
export const runShell: RunCheck = async (command, cwd, onOutput) => {
  const { code, output, timedOut } = await runCommand(command, cwd, {
    group: false,
    mark: randomUUID(),
    ...(onOutput ? { onOutput } : {}),
  }).done;
  return { code, output, ...(timedOut ? { timedOut } : {}) };
};

/** A command running in a process group of its own (HV2): its leader's pid, its end, and a stop. */
export interface GroupRun {
  pid: number | undefined;
  /**
   * Its exit code (null when it could not start, or was killed) and its output's end; ended for its
   * time (`timedOut`); with a `mark`, what it left running and was stopped (`left`).
   */
  done: Promise<{
    code: number | null;
    output: string;
    timedOut?: true;
    left?: ProcessStopped[];
  }>;
  /** Ends the whole group: SIGTERM, then SIGKILL after `graceMs`. */
  kill(graceMs?: number): void;
}

/** Starts a command in a process group of its own, `runShell`'s way; 60 minutes at most by default. */
export type RunGroup = (
  command: string,
  cwd: string,
  options?: {
    timeoutMs?: number;
    /** Its output and errors as they come (Hive's live log, decision 695). */
    onOutput?: (chunk: string) => void;
    /** Its environment; else this process's. */
    env?: Readonly<Record<string, string | undefined>>;
    /**
     * Its processes' mark (decision 1369): what it leaves running in `cwd`, out of its group too, is
     * stopped before its end is told.
     */
    mark?: string;
  },
) => GroupRun;

/**
 * How long a command's output may stay silent after its shell ended before it counts as held by
 * what the command left running (decision 1369), and how long at most.
 */
const HELD_SILENT_MS = 1_000;
const HELD_MS = 10_000;

/**
 * Starts a command through the shell, in a process group of its own or in this one's: the output's
 * end kept, a time limit, its stop. A server it leaves running with its output (`npm start &`) does
 * not keep it from ending: that lasted until its time ran out.
 */
function runCommand(
  command: string,
  cwd: string,
  {
    group,
    timeoutMs = CHECK_TIMEOUT_MS,
    onOutput,
    env,
    mark,
  }: { group: boolean } & NonNullable<Parameters<RunGroup>[2]>,
): GroupRun {
  let output = '';
  let timedOut = false;
  let lastOutput = 0;
  const marked = mark ? { env: { ...(env ?? process.env), [CHECK_MARK]: mark } } : { env };
  const child = spawn(command, {
    cwd,
    ...(marked.env ? marked : {}),
    shell: true,
    detached: group,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const signal = (name: NodeJS.Signals) => {
    if (child.pid === undefined) return;
    if (group) killGroup(child.pid, name);
    else child.kill(name);
  };
  const kill = (graceMs = 3_000) => {
    signal('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) signal('SIGKILL');
    }, graceMs).unref();
  };
  const timer = setTimeout(() => {
    timedOut = true;
    kill();
  }, timeoutMs);
  const keep = (chunk: string) => {
    lastOutput = Date.now();
    output += chunk;
    // Only the end is kept: a check can write megabytes.
    if (output.length > 1_000_000) output = output.slice(-200_000);
    onOutput?.(chunk);
  };
  const streams = [child.stdout, child.stderr];
  for (const stream of streams) stream.setEncoding('utf8').on('data', keep);
  const ended = new Promise<number | null>((resolve) => {
    let held: ReturnType<typeof setInterval> | undefined;
    const answer = (code: number | null) => {
      clearTimeout(timer);
      clearInterval(held);
      resolve(code);
    };
    child.on('error', (error) => {
      keep(`${error.message}\n`);
      answer(null);
    });
    child.on('close', answer);
    child.on('exit', (code) => {
      clearTimeout(timer);
      const at = Date.now();
      held = setInterval(() => {
        const now = Date.now();
        if (now - Math.max(at, lastOutput) >= HELD_SILENT_MS || now - at >= HELD_MS) answer(code);
      }, HELD_SILENT_MS / 4);
    });
  });
  const done = ended.then(async (code) => {
    let left: ProcessStopped[] = [];
    if (mark) {
      // What it started with `&` in its group, then what left the group, by its mark.
      if (group && child.pid !== undefined) killGroup(child.pid, 'SIGTERM');
      left = await stopCheckProcesses({ worktree: cwd, check: mark }).catch(() => []);
    }
    // A process it left that is spared may hold the pipes: open they stay, since a write to a
    // closed one would end it, but nothing here waits on them.
    for (const stream of streams) {
      stream.removeListener('data', keep);
      stream.resume();
      (stream as Partial<Socket>).unref?.();
    }
    return {
      code,
      output,
      ...(timedOut ? { timedOut: true as const } : {}),
      ...(left.length > 0 ? { left } : {}),
    };
  });
  return { pid: child.pid, done, kill };
}

/**
 * Runs a command through the shell in a process group of its own (HV2, decision 654): Hive's
 * check, which Hive off or a resume after a killed `symbiote view` ends whole, its children
 * (`pnpm`, `vitest`, a browser) with it.
 */
export const runGroup: RunGroup = (command, cwd, options = {}) =>
  runCommand(command, cwd, { ...options, group: true });

/** A program running in a process group of its own, its output and errors apart (HV3). */
export interface ProgramGroupRun {
  pid: number | undefined;
  /** Its exit code (null when it could not start, or was killed), its output and its errors. */
  done: Promise<{ code: number | null; stdout: string; stderr: string }>;
  /** Ends the whole group: SIGTERM, then SIGKILL after `graceMs`. */
  kill(graceMs?: number): void;
}

/**
 * Starts a program, without a shell, in a process group of its own, with `input` on its stdin and
 * each line of its stdout to `onLine` as it comes: Hive's running reviewer (HV3, decision 676),
 * which Hive off or a new runner after a killed `symbiote view` ends whole.
 */
export type SpawnGroup = (
  program: string,
  args: readonly string[],
  options: {
    cwd: string;
    input: string;
    timeoutMs: number;
    onLine?: (line: string) => void;
    env?: NodeJS.ProcessEnv;
  },
) => ProgramGroupRun;

export const spawnGroup: SpawnGroup = (program, args, { cwd, input, timeoutMs, onLine, env }) => {
  let stdout = '';
  let stderr = '';
  let line = '';
  const child = spawn(program, [...args], {
    cwd,
    detached: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    ...(env ? { env } : {}),
  });
  const kill = (graceMs = 3_000) => {
    if (child.pid === undefined) return;
    killGroup(child.pid, 'SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null)
        killGroup(child.pid ?? 0, 'SIGKILL');
    }, graceMs).unref();
  };
  const timer = setTimeout(() => kill(), timeoutMs);
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
    stdout += chunk;
    if (stdout.length > 4_000_000) stdout = stdout.slice(-1_000_000);
    if (!onLine) return;
    const lines = (line + chunk).split('\n');
    line = lines.pop() ?? '';
    for (const each of lines) onLine(each);
  });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk;
    if (stderr.length > 1_000_000) stderr = stderr.slice(-200_000);
  });
  const done = new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => {
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: `${stderr}${error.message}\n` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (line !== '') onLine?.(line);
      resolve({ code, stdout, stderr });
    });
  });
  child.stdin.on('error', () => undefined);
  child.stdin.end(input);
  return { pid: child.pid, done, kill };
};

/**
 * Sends `signal` to the process group `pid` leads (a `runGroup` run, perhaps one a killed process
 * started); false when there is none. On Windows, where there are no groups, the process alone.
 */
export function killGroup(pid: number, signal: NodeJS.Signals): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(process.platform === 'win32' ? pid : -pid, signal);
    return true;
  } catch {
    return false;
  }
}
