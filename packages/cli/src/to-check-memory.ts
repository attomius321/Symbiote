// The machine's memory while a change is checked (V120). A break can make a loop go on for ever and
// take memory at every turn, and several of them run at once. A machine without memory crawls for
// minutes, and then Linux ends programs of its own choice. So Symbiote ends the largest of its runs
// while there is still room, and what it starts is the first in Linux's line. A test that fails while
// memory runs out says nothing of the code: it is asked again, with nothing beside it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';

const GB = 2 ** 30;

/** What the guard goes by, in bytes. */
export interface Memory {
  /** What programs can still take, with what Linux would free for them. */
  left: () => number;
  /** How many programs Linux itself has ended for want of memory, whoever's they were. */
  ended: () => number;
  /** There is too little when less is left. */
  least: number;
  /** A run that holds less is not what fills the machine. */
  much: number;
}
const MACHINE: Memory = {
  left: () => process.availableMemory(),
  ended: endedByLinux,
  least: GB,
  much: GB,
};

function endedByLinux(): number {
  try {
    return Number(/^oom_kill (\d+)$/m.exec(readFileSync('/proc/vmstat', 'latin1'))?.[1] ?? 0);
  } catch {
    // This system does not tell.
    return 0;
  }
}

/** How often it looks. A loop takes 1 to 5 GB a second. */
const EVERY_MS = 100;
/** How often a run that waits for memory asks again. */
const SHORT_MS = 500;

const TOO_LITTLE = 'The machine had too little memory left, so Symbiote ended this.';

/** What the guard needs of a run. */
interface Guarded {
  child: { pid?: number | undefined };
  done: Promise<unknown>;
  kill(why: string): void;
}

export interface MemoryGuard {
  /** Tells it that there is a new run. */
  watch: () => void;
  /** Whether there is too little left now. */
  isShort: () => boolean;
  /** How many programs it or Linux has ended for want of memory. What failed while this went up may
   * have failed for that alone. */
  shortages: () => number;
}

/** Looks after the runs in `live`. It knows nothing of memory on other systems than Linux. */
export function memoryGuard(live: ReadonlySet<Guarded>, memory: Memory = MACHINE): MemoryGuard {
  const isLinux = process.platform === 'linux';
  const before = isLinux ? memory.ended() : 0;
  let ended = 0;
  let looks = false;
  const isShort = () => isLinux && memory.left() < memory.least;
  const look = async () => {
    while (live.size > 0) {
      await pause(EVERY_MS, undefined, { ref: false });
      if (!isShort()) continue;
      const runs = [...live];
      const held = heldBy(runs.map(({ child }) => child.pid ?? 0));
      const most = Math.max(...held);
      const largest = runs[held.indexOf(most)];
      if (!largest || most < memory.much) continue;
      ended += 1;
      largest.kill(TOO_LITTLE);
      // What it held is free only then.
      await largest.done;
    }
    looks = false;
  };
  return {
    watch: () => {
      if (looks || !isLinux) return;
      looks = true;
      void look();
    },
    isShort,
    shortages: () => (isLinux ? ended + memory.ended() - before : 0),
  };
}

/** Runs that go side by side, but for one that has to go alone: it waits until those at work have
 * ended, and all others wait for it. None starts beside another while memory `isShort`. */
export function turns(isShort: () => boolean = () => false) {
  const atWork = new Set<Promise<unknown>>();
  let one: Promise<void> | undefined;
  async function beside<T>(task: () => Promise<T>): Promise<T> {
    while (one || (atWork.size > 0 && isShort())) await (one ?? pause(SHORT_MS));
    const run = task();
    atWork.add(run);
    try {
      return await run;
    } finally {
      atWork.delete(run);
    }
  }
  async function alone<T>(task: () => Promise<T>): Promise<T> {
    while (one) await one;
    let end = () => {};
    one = new Promise((done) => (end = done));
    try {
      await Promise.allSettled(atWork);
      return await task();
    } finally {
      one = undefined;
      end();
    }
  }
  return { beside, alone };
}

/** What each of these programs and all that they started hold for themselves, in bytes. */
export function heldBy(programs: readonly number[]): number[] {
  const all = new Map<number, { parent: number; own: number }>();
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const status = readFileSync(`/proc/${name}/status`, 'latin1');
      const line = (key: string) => Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(status)?.[1]);
      const own = (line('RssAnon') + line('VmSwap')) * 1024;
      all.set(Number(name), { parent: line('PPid'), own: Number.isNaN(own) ? 0 : own });
    } catch {
      // It has ended.
    }
  }
  const sums = new Map(programs.map((pid) => [pid, 0]));
  for (const [pid, { own }] of all) {
    let at = pid;
    while (at > 0 && !sums.has(at)) at = all.get(at)?.parent ?? 0;
    if (at > 0) sums.set(at, (sums.get(at) ?? 0) + own);
  }
  return programs.map((pid) => sums.get(pid) ?? 0);
}

/** Starts a program that stands, with all that it will start, ahead of others in the line that Linux
 * ends programs by when no memory is left: 1,000 is the front. This process goes there for the moment
 * and the program takes its place over. Told later, what it had started by then would stay behind. */
export function firstToGo<T>(score: number, start: () => T): T {
  const file = '/proc/self/oom_score_adj';
  let own: string | undefined;
  try {
    const now = readFileSync(file, 'utf8');
    writeFileSync(file, String(Math.max(score, Number(now))));
    own = now;
  } catch {
    // Another system, or one that does not let it: then it stands in line with the others.
  }
  try {
    return start();
  } finally {
    if (own !== undefined) writeFileSync(file, own);
  }
}
