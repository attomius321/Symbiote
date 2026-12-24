// The changes' checks under `symbiote view` (V120d): one by itself once a workspace's agent is done,
// any branch's at a press. One at a time, each in a process of its own; its answer is in the store,
// where the next `symbiote view` finds it.
import type { ToCheckAnswer, ToCheckResult, WorkspaceCheck } from '@symbiote/core';
import type { Logger } from '@symbiote/log';
import type { Pair } from './diffs.js';
import type { AgentFirst } from './to-check-agent.js';
import type { RunCheck } from './to-check-runner.js';
import type { KeptAnswer, ToCheckStore } from './to-check-store.js';

/** A workspace as its summary read it. */
export interface SeenChange {
  branch: string;
  /** Its review's commits. */
  pair: Pair;
  /** Its agent's turn ended, with commits. */
  done: boolean;
  /** When it ended. */
  at?: string;
  /** Whether the person's last verdict is on this very commit: asked only when it matters. */
  judged: () => Promise<boolean>;
  /** Their review's marks: what they answered before is among them. */
  marks: () => Promise<Readonly<Record<string, string>>>;
}

/** What a review that opens asks of its branch's workspace. */
export interface OpenedChange {
  hive: boolean;
  done: boolean;
  judged: boolean;
}

export interface ToCheckService {
  /**
   * Asked as a workspace is read: its check begins by itself when its agent is done, in the same
   * read, so that the card is never ready first. `holds`: the card says Checking until it ends.
   */
  seen(change: SeenChange): Promise<{ check: WorkspaceCheck; holds: boolean } | null>;
  /** A review opened: an agent's finished change nobody checked yet is checked now. */
  opened(branch: string, pair: Pair, read: () => Promise<OpenedChange | null>): Promise<void>;
  /** Where a change's check is; of a branch, with what its agent said of the places (V120f). */
  answer(pair: Pair, branch?: string): Promise<ToCheckAnswer>;
  /** The person's press: checked next, again if it was. */
  start(branch: string, pair: Pair): Promise<ToCheckAnswer>;
  stop(pair: Pair): Promise<ToCheckAnswer>;
  /** Whether an agent's change is checked by itself (`review.check`). */
  byItself(): boolean;
  /** Who is told as a check began, ended or was dropped: once its job is gone, not as its answer is
   * written, for until then the card still says that it runs. */
  onChange: (told: () => void) => void;
  /** Its workspace is cleaned up: nobody waits for its check, and what its agent was asked goes. */
  forget(branch: string): Promise<void>;
  /** Stops what runs; the next `symbiote view` takes it up. */
  close(): Promise<void>;
}

export interface ToCheckServiceOptions {
  store: ToCheckStore;
  run: RunCheck;
  /** Whether an agent's change is checked by itself (`review.check`). */
  byItself: () => boolean;
  /** Why this change cannot be checked here: no sandbox, no Vitest; null when it can. */
  unable: (pair: Pair) => Promise<string | null>;
  /** The merger or Hive runs the project's own check: nothing starts meanwhile. */
  busy: () => Promise<boolean>;
  /** The agent before the person (V120f): a check that began by itself is done, its card not let go. */
  agent?: AgentFirst;
  /** How long an agent is quiet before its change is checked: many go on at once. */
  quietMs?: number;
  /** How often a check that waits for the merger or Hive looks again. */
  everyMs?: number;
  /** How long a check may take, once it is its turn on this machine. */
  longestMs?: number;
  log?: Logger;
}

interface Job {
  branch: string;
  pair: Pair;
  /** It began by itself: its card waits for it. */
  own: boolean;
  /** Asked for by the person: before the others. */
  first: boolean;
  /** Not before. */
  from: number;
  since: string;
  now: Omit<ToCheckAnswer, 'since'>;
  stop: AbortController;
}

/** What of a check waits for the person, but for what they called right (the viewer's `to-check.ts`). */
function leftToCheck(
  { places, expectations, expected }: ToCheckResult,
  marks: Readonly<Record<string, string>>,
): number {
  const waits = (id: string, hash: string) => marks[`place:${id}`] !== `right:${hash}`;
  const older = expectations.length > 0 && waits('older', expected) ? 1 : 0;
  return places.filter(({ id, hash }) => waits(id, hash)).length + older;
}

/** How long a check may take: its card waits for it. */
const LONGEST_MS = 3 * 3_600_000;
/** One said to run since then has nobody at it: it may have waited for another. */
const GONE_MS = 2 * LONGEST_MS;

const same = (a: Pair, b: Pair) => a.base === b.base && a.head === b.head;
const short = ({ base, head }: Pair) => `${base.slice(0, 7)}..${head.slice(0, 7)}`;

export function toCheckService({
  store,
  run,
  byItself,
  unable,
  busy,
  agent,
  quietMs = 10_000,
  everyMs = 3_000,
  longestMs = LONGEST_MS,
  log,
}: ToCheckServiceOptions): ToCheckService {
  const started = Date.now();
  const jobs = new Map<string, Job>();
  const closing = new AbortController();
  let current: Job | undefined;
  let draining: Promise<void> | undefined;
  let timer: NodeJS.Timeout | undefined;
  let changed: () => void = () => undefined;

  const jobOf = (pair: Pair) => [...jobs.values()].find((job) => same(job.pair, pair));
  const answerOf = ({ now, since }: Job): ToCheckAnswer => ({ ...now, since });

  /** What was kept of a change; under way, only while another process is at it. */
  async function keptOf(pair: Pair): Promise<{ kept: KeptAnswer | null; left: boolean }> {
    const kept = await store.read(pair.base, pair.head);
    if (kept?.state !== 'waiting' && kept?.state !== 'running') return { kept, left: false };
    const age = Date.now() - Date.parse(kept.since ?? '');
    const theirs = kept.pid !== undefined && kept.pid !== process.pid && isAlive(kept.pid);
    return theirs && age < GONE_MS ? { kept, left: false } : { kept: null, left: true };
  }

  async function begin(
    branch: string,
    pair: Pair,
    { own, first = false }: { own: boolean; first?: boolean },
  ): Promise<Job> {
    const job: Job = {
      branch,
      pair,
      own,
      first,
      from: Date.now() + (first ? 0 : quietMs),
      since: new Date().toISOString(),
      now: { state: 'waiting' },
      stop: new AbortController(),
    };
    jobs.set(branch, job);
    await keep(job);
    changed();
    kick();
    return job;
  }

  /** What a restart needs to know of a check under way. */
  const keep = ({ pair, now: { state }, since }: Job) =>
    store.write(pair.base, pair.head, { state, since, pid: process.pid });

  /** Ends a check nobody needs any more; what it was at is forgotten. */
  async function drop(job: Job): Promise<void> {
    if (jobs.get(job.branch) === job) jobs.delete(job.branch);
    job.stop.abort();
    await store.remove(job.pair.base, job.pair.head);
    changed();
  }

  function kick(): void {
    clearTimeout(timer);
    if (closing.signal.aborted || draining) return;
    draining = drain()
      .catch((error: unknown) => log?.error({ err: error }, 'the checks stopped'))
      .finally(() => {
        draining = undefined;
        const next = Math.min(...[...jobs.values()].map((job) => job.from));
        if (closing.signal.aborted || !Number.isFinite(next)) return;
        timer = setTimeout(kick, Math.max(0, next - Date.now()));
      });
  }

  async function drain(): Promise<void> {
    for (;;) {
      const due = [...jobs.values()]
        .filter((job) => job.from <= Date.now())
        .sort((a, b) => Number(b.first) - Number(a.first) || a.from - b.from);
      const [job] = due;
      if (!job || closing.signal.aborted) return;
      if (await busy().catch(() => false)) {
        await pause(everyMs, closing.signal);
        continue;
      }
      if (jobs.get(job.branch) !== job) continue;
      await check(job);
    }
  }

  async function check(job: Job): Promise<void> {
    const { branch, pair, stop } = job;
    current = job;
    job.now = { state: 'running' };
    job.since = new Date().toISOString();
    const began = Date.now();
    const late = new AbortController();
    let tooLong: NodeJS.Timeout | undefined;
    await keep(job);
    changed();
    log?.info({ branch, pair: short(pair) }, 'check started');
    try {
      await run(pair, {
        signal: AbortSignal.any([stop.signal, late.signal]),
        onProgress: (progress) => {
          const isTurn = progress !== 'waiting';
          job.now = isTurn ? { state: 'running', ...progress } : { state: 'waiting' };
          if (isTurn) tooLong ??= setTimeout(() => late.abort(), longestMs);
        },
      });
      const kept = await store.read(pair.base, pair.head);
      if (kept?.state !== 'done') throw new Error('The check ended without an answer.');
      const { result } = kept;
      const ms = Date.now() - began;
      log?.info({ branch, pair: short(pair), ms, lines: result?.lines }, 'check done');
      if (job.own && result && !stop.signal.aborted) {
        await agent?.checked(branch, result).catch((error: unknown) => {
          log?.warn({ branch, err: error }, 'the agent was not asked for tests');
        });
      }
    } catch (error) {
      // Dropped, its record is gone already; closing, the next `symbiote view` takes it up.
      if (stop.signal.aborted) return;
      const said = error instanceof Error ? error.message : String(error);
      const why = late.signal.aborted ? 'The check took too long, and Symbiote stopped it.' : said;
      log?.warn({ branch, pair: short(pair), why }, 'check failed');
      const kept = await store.read(pair.base, pair.head);
      if (kept?.state !== 'done') await store.write(pair.base, pair.head, { state: 'failed', why });
    } finally {
      clearTimeout(tooLong);
      current = undefined;
      if (jobs.get(branch) === job) jobs.delete(branch);
      if (!closing.signal.aborted) changed();
    }
  }

  async function answer(pair: Pair, branch?: string): Promise<ToCheckAnswer> {
    const job = jobOf(pair);
    if (job) return answerOf(job);
    const { kept } = await keptOf(pair);
    if (kept) {
      const said = { ...kept };
      delete said.pid;
      return branch === undefined || !agent ? said : agent.told(branch, said);
    }
    const why = await unable(pair);
    return why === null ? { state: 'idle' } : { state: 'off', why };
  }

  return {
    async seen({ branch, pair, done, at, judged, marks }) {
      const job = jobs.get(branch);
      if (job) {
        const gone = !same(job.pair, pair) || (!done && current !== job && job.own);
        if (gone || (job.own && (await judged()))) await drop(job);
        else {
          const { state, since } = answerOf(job);
          const check = { state: state as 'waiting' | 'running', ...(since ? { since } : {}) };
          return { check, holds: job.own && done };
        }
      }
      if (!done) return null;
      const { kept, left } = await keptOf(pair);
      if (kept) {
        const { state, since, result } = kept;
        if (state === 'idle' || state === 'off') return null;
        const under = state === 'waiting' || state === 'running';
        const check: WorkspaceCheck = {
          state,
          ...(under && since ? { since } : {}),
          ...(result ? { left: leftToCheck(result, await marks()) } : {}),
        };
        return { check, holds: under };
      }
      // What was done before this process started is not all checked at once, but for what it was at.
      if (!left && !(at !== undefined && Date.parse(at) >= started)) return null;
      if (!byItself() || (await judged()) || (await unable(pair)) !== null) return null;
      const already = jobs.get(branch);
      const { since } = already ?? (await begin(branch, pair, { own: true }));
      return { check: { state: 'waiting', since }, holds: true };
    },

    async opened(branch, pair, read) {
      if (!byItself() || jobs.has(branch) || (await answer(pair)).state !== 'idle') return;
      const work = await read();
      if (!work?.done || work.hive || work.judged || jobs.has(branch)) return;
      await begin(branch, pair, { own: false, first: true });
    },

    answer,

    async start(branch, pair) {
      const job = jobs.get(branch);
      if (job && same(job.pair, pair)) {
        job.first = true;
        job.from = 0;
        kick();
        return answerOf(job);
      }
      const why = await unable(pair);
      if (why !== null) return { state: 'off', why };
      if (job) await drop(job);
      return answerOf(await begin(branch, pair, { own: false, first: true }));
    },

    async stop(pair) {
      const job = jobOf(pair);
      if (job) await drop(job);
      return answer(pair);
    },

    byItself,

    onChange: (told) => {
      changed = told;
    },

    async forget(branch) {
      const job = jobs.get(branch);
      if (job) await drop(job);
      await agent?.forget(branch);
    },

    async close() {
      closing.abort();
      clearTimeout(timer);
      current?.stop.abort();
      await draining;
    },
  };
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
