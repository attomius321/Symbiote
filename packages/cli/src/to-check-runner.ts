// How `symbiote view` checks a change (V120d): `symbiote to-check` in a process of its own, after all
// else the machine does. It tells each step on its channel and leaves its result in the store.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { SymbioteError } from '@symbiote/core';
import type { Pair } from './diffs.js';
import type { ToCheckProgress } from './to-check.js';

/** What the check's process tells `symbiote view`; `waiting`: another one runs on this machine. */
export interface CheckMessage {
  check: ToCheckProgress | 'waiting';
}

/** Runs a change's check to its end; rejects with why there is none. */
export type RunCheck = (
  pair: Pair,
  options: { signal: AbortSignal; onProgress: (progress: CheckMessage['check']) => void },
) => Promise<void>;

/** Where memory runs out, Linux ends the check and what it runs before the agents and the editor. */
function firstToGo(pid: number): void {
  if (process.platform !== 'linux') return;
  try {
    writeFileSync(`/proc/${pid}/oom_score_adj`, '800');
  } catch {
    // It has ended, or this system does not let it: then it stands in line with the others.
  }
}

/** How long a check that is stopped has to end by itself: it takes its sandbox's programs with it. */
const STOP_MS = 10_000;

export function checkRunner({
  command,
  cwd,
  env,
  stopMs = STOP_MS,
}: {
  /** The CLI: node and its script. */
  command: readonly string[];
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  stopMs?: number;
}): RunCheck {
  return ({ base, head }, { signal, onProgress }) =>
    new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const [file = '', ...args] = [
        ...(process.platform === 'win32' ? [] : ['nice', '-n', '19']),
        ...command,
        ...['to-check', base, head, '--no-merge-base'],
      ];
      const child = spawn(file, args, { cwd, env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      if (child.pid !== undefined) firstToGo(child.pid);
      let stderr = '';
      child.stderr?.on(
        'data',
        (chunk: Buffer) => (stderr = (stderr + String(chunk)).slice(-65_536)),
      );
      child.on('message', (message: Partial<CheckMessage> | null) => {
        if (message?.check) onProgress(message.check);
      });
      let late: NodeJS.Timeout | undefined;
      const stop = () => {
        child.kill('SIGTERM');
        // In the compiler it hears nothing. The sandbox's programs die with it.
        late = setTimeout(() => child.kill('SIGKILL'), stopMs);
      };
      signal.addEventListener('abort', stop, { once: true });
      child.once('error', reject);
      child.once('close', (code, killed) => {
        signal.removeEventListener('abort', stop);
        clearTimeout(late);
        if (code === 0) return resolve();
        // What it says of itself comes last, all of its lines: a command's output stands in it.
        const own = /(?:^|\n)symbiote: ([\s\S]+)$/.exec(stderr)?.[1]?.trim();
        // A fault of Symbiote's own is in the logs whole. Killed from outside, it says nothing: most
        // often the machine had no memory left.
        const fault = /^\w*Error(?: \[\w+\])?: (.+)$/m.exec(stderr)?.[1];
        const end = killed === null ? `exit code ${code}` : killed;
        const how = `The check’s process ended with ${end}${fault ? `: ${fault}` : '.'}`;
        reject(new SymbioteError(own ?? how));
      });
    });
}
