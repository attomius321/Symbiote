// The unit tests' part of `symbiote to-check` (V120): the project's Vitests found, every test run
// once with nothing broken, then a break at a time under the tests that reach it, in a few warm
// runners (to-check-vitest.ts). A failure counts only when the same test passes without the break, and
// fails with it again.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, posix } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SymbioteError, type BreakEnd, type FailedTest, type TestRun } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import { turns } from './to-check-memory.js';
import { SETUP, SETUP_NAME } from './to-check-planted.js';
import { lastLines } from './to-check-project.js';
import type { VitestAt } from './to-check-suites.js';

/** What its runner is asked: every test once (`only`: those of these files; `without`: not those);
 * which of the `broken` files each test file uses that had no say, `idle` and those that run outside
 * Node; or one break (0: none) under some files. */
export type ToVitest =
  | { notes: string; only?: string[]; without?: string[] }
  | { idle: string[]; broken: string[] }
  | { id: number; files: AskedFile[] };

export type FromVitest =
  | { ready: string }
  /** `at`: the test files it is at. */
  | { done: number; of: number; at?: string[] }
  | { base: UnitBase }
  | { users: UnitUsers[] }
  | ({ id: number; ms: number } & UnitEnd)
  | { failed: string };

/** A test file to run, whole or some of its tests; its path in the repository. */
export interface AskedFile {
  project: string;
  path: string;
  /** What it took with nothing broken. */
  ms: number;
  tests?: AskedTest[];
  /** How many tests ran of it with nothing broken. */
  of: number;
  /** Some of its tests run at the same time. */
  together?: true;
}

export interface AskedTest {
  id: string;
  line?: number;
}

export interface UnitTest extends AskedTest {
  name: string;
  ms: number;
  state: 'passed' | 'failed' | 'skipped';
  /** What it said as it failed, or the hook that kept it from running. */
  said?: string;
  /** It passes, but failed once with the breaks in the code and none of them on: by chance, or for
   * it reads the code's text. It says nothing of a break. */
  shaky?: true;
}

export interface UnitFile {
  project: string;
  path: string;
  /** What it takes before its first test. */
  ms: number;
  /** What it took in all, its hooks too. */
  took: number;
  tests: UnitTest[];
  /** Some of its tests run at the same time: which of them reaches a break is not known. */
  together?: true;
  /** Why it did not load. */
  error?: string;
}

/** Which tests reach a break: `file` is an index in the run's files; no `tests`: all of them. */
export interface UnitReach {
  id: number;
  files: { file: number; tests?: string[] }[];
}

export interface UnitBase {
  files: UnitFile[];
  reach: UnitReach[];
  errors: string[];
  /** How many files Vitest runs outside Node, such as in a browser: they have no say here. */
  apart: number;
}

/** The test files that use a broken file and had no say, the nearest first. */
export interface UnitUsers {
  path: string;
  tests: string[];
}

export interface UnitFailure {
  project: string;
  path: string;
  said: string;
  test?: AskedTest & { name: string };
  /** It ran out of time. */
  slow?: true;
}

/** A break under some files, up to the first failure, `by`: which of the files it is in, and how many
 * tests ran in those before it. */
export interface UnitEnd {
  ran: number;
  at?: number;
  by?: UnitFailure;
}

/** What became of a break, and the test that noticed it. */
export type UnitResult = BreakEnd & { by?: UnitFailure };

/** Symbiote's script `name`, compiled or, in its own tests, as it is written. */
export function scriptPath(name: string): string {
  const [built = '', source = ''] = ['js', 'ts'].map((ext) =>
    fileURLToPath(new URL(`./${name}.${ext}`, import.meta.url)),
  );
  return existsSync(built) ? built : source;
}

/** A Vitest that waits for work. */
interface Runner {
  /** Its answer; null when it gave none in time, or died: it is gone then. */
  ask(message: ToVitest, waiting?: Waiting): Promise<FromVitest | null>;
  stop(): void;
}

interface Waiting {
  /** How long it may take for its next file, once so many are done. */
  limitMs?: (done: number) => number;
  onDone?: ((done: number, of: number, at?: readonly string[]) => void) | undefined;
  /** It took longer, and was ended for that. */
  onLate?: () => void;
}

/** What a program said went wrong; where in its code is for its author. */
const withoutStack = (said: string) =>
  lastLines(said.replace(/^\s+at .*\n?/gm, '')).trim() || 'It says nothing.';

/** A Vitest that does not start, or ends before its tests do: `message` says why. */
class NoRun extends SymbioteError {
  override name = 'NoRun';
}

/** What a test said while memory ran out: nothing, for beside others it may be they who took it. */
class Unheard extends Error {}

/** How long a Vitest may take to start. */
const START_MS = 180_000;
/** How often one that did start before is started, when a busy machine keeps it from coming up. */
const STARTS = 3;
/** What the program of a broken test file may keep in its heap: as much as Node gives it on a machine
 * of 8 GB. A break can make a loop fill all there is. */
const HEAP_MB = 2_048;
/** How long its test files may go on without one that ends: they wait for what never comes. */
const SILENT_MS = 10 * 60_000;
/** How long it may look for what the tests without a say use. */
const USERS_MS = 60_000;
/** How long what failed may take on the change as it is written, by what it took before. */
const WRITTEN_MS = 20_000;
/** Puts the files that it is given back as the commit has them. */
const AS_WRITTEN = 'for path do git cat-file --filters "HEAD:$path" > "$path"; done';

export interface UnitOptions {
  /** How many tests run at once. */
  workers: number;
  signal?: AbortSignal;
  silentMs?: number;
  heapMb?: number;
}

const TOO_LITTLE = 'The machine has too little memory left for the project’s tests.';

const NOTHING: UnitBase = { files: [], reach: [], errors: [], apart: 0 };

/** Whether a test can tell a break. */
export const isSound = (test: UnitTest) => test.state === 'passed' && !test.shaky;

interface BaseOptions {
  onProgress?: (done: number, of: number) => void;
  only?: string[];
  broken?: readonly string[];
  /** The configurations that Symbiote wrote in. */
  configs?: readonly string[];
}

interface UnitRun {
  /** With a `why` none ran. */
  run: TestRun;
  files: UnitFile[];
  users: UnitUsers[];
}

/** The unit tests of one Vitest, in a box whose copy has the breaks in it. */
export function unitTests(
  box: Box,
  at: VitestAt,
  { workers, signal, silentMs = SILENT_MS, heapMb = HEAP_MB }: UnitOptions,
) {
  const root = join(box.copy, at.folder);
  const setup = join(root, SETUP_NAME);
  const suite = createHash('sha1').update(JSON.stringify(at)).digest('hex').slice(0, 8);
  const key = `${at.folder.replaceAll('/', '-') || 'root'}-${suite}`;
  let base: UnitBase = NOTHING;
  let users: UnitUsers[] = [];
  /** The tests that fail with nothing broken where the breaks run. */
  const unsound = new Set<string>();
  /** The test files that never end. */
  const endless = new Set<string>();

  async function open(name: string, count: number, heap?: number): Promise<Runner> {
    const argv = [root, box.copy, setup, String(count), at.config ?? '', ...(at.args ?? [])];
    const run = box.start(name, [process.execPath, scriptPath('to-check-vitest'), ...argv], {
      cwd: root,
      ipc: true,
      env: { ...at.env, ...(heap ? { SYMBIOTE_BREAK_HEAP: String(heap) } : {}) },
    });
    const next = ({ limitMs, onDone, onLate }: Waiting = {}) =>
      new Promise<FromVitest | null>((resolve) => {
        let timer: NodeJS.Timeout | undefined;
        const end = (answer: FromVitest | null) => {
          clearTimeout(timer);
          run.child.off('message', heard);
          resolve(answer);
        };
        const wait = (done: number) => {
          clearTimeout(timer);
          if (!limitMs) return;
          timer = setTimeout(() => {
            onLate?.();
            run.kill();
            end(null);
          }, limitMs(done));
        };
        const heard = (message: unknown) => {
          const said = message as FromVitest;
          if (!('done' in said)) return end(said);
          onDone?.(said.done, said.of, said.at);
          wait(said.done);
        };
        wait(0);
        run.child.on('message', heard);
        void run.done.then(() => end(null));
      });
    const first = await next({ limitMs: () => START_MS });
    signal?.throwIfAborted();
    if (!first || !('ready' in first)) {
      run.kill();
      const said = first && 'failed' in first ? first.failed : run.output();
      throw new NoRun(`The project’s Vitest did not start:\n${withoutStack(said)}`);
    }
    return {
      ask: (message, waiting) => {
        const answer = next(waiting);
        if (run.child.connected) run.child.send(message, () => undefined);
        return answer;
      },
      stop: run.kill,
    };
  }

  /** A runner for breaks, one test file at a time. The project's Vitest did start before. */
  async function openAgain(name: string): Promise<Runner> {
    for (let tries = 1; ; tries++) {
      try {
        return await open(name, 1, heapMb);
      } catch (error) {
        if (!(error instanceof NoRun) || tries === STARTS) throw error;
        await pause(tries * 1_000, undefined, signal ? { signal } : {});
      }
    }
  }

  /** Every test once with nothing broken (`only`: those of these files): the project's own result,
   * and which test reaches what; and which tests that had no say use the `broken` files. */
  async function runBase(asked: BaseOptions = {}): Promise<UnitRun> {
    base = NOTHING;
    users = [];
    try {
      await runAll(asked);
    } catch (error) {
      if (!(error instanceof NoRun)) throw error;
      return { run: { tests: 0, failed: [], why: error.message }, files: [], users };
    }
    const { files, apart } = base;
    const ran = files.flatMap((f) => f.tests.filter((t) => t.state !== 'skipped'));
    const unloaded = files.flatMap(({ path, error, tests }) =>
      error !== undefined && tests.length === 0 ? [{ path, why: withoutStack(error) }] : [],
    );
    const run = {
      tests: ran.length,
      failed: failures(),
      ...(unloaded.length > 0 ? { unloaded } : {}),
      ...(endless.size > 0 ? { endless: [...endless] } : {}),
      ...(apart > 0 ? { apart } : {}),
    };
    return { run, files, users };
  }

  async function runAll(asked: BaseOptions): Promise<void> {
    const { broken = [], configs = [] } = asked;
    await box.write(new Map([[posix.join(at.folder, SETUP_NAME), SETUP]]));
    unsound.clear();
    let count = workers;
    let runner = await open(`unit-${key}`, count);
    try {
      for (let tries = 1; ;) {
        const { said, running, isShort } = await runEvery(runner, asked);
        if (said) {
          base = said;
          break;
        }
        if (isShort) {
          if (count === 1) throw new NoRun(TOO_LITTLE);
          count = Math.floor(count / 2);
        } else {
          // The others without them.
          for (const path of running) endless.add(path);
          if (running.length === 0 || tries++ === 3)
            throw new NoRun('The project’s tests never end.');
        }
        runner = await open(`unit-${key}`, count);
      }
      await tryAgain(runner);
      users = await usersOf(runner, broken);
    } finally {
      runner.stop();
    }
    await tryWritten([...broken, ...configs]);
  }

  /** Every test once, but for the files that never end; without what it `said`, those `running` have
   * now been at it for too long, or memory ran out. */
  async function runEvery(runner: Runner, { only, onProgress }: BaseOptions) {
    const notes = join(box.out(`unit-${key}`), 'notes');
    rmSync(notes, { recursive: true, force: true });
    mkdirSync(notes);
    let running: readonly string[] = [];
    let isLate = false;
    const onDone = (done: number, of: number, now: readonly string[] = []) => {
      running = now;
      onProgress?.(done, of);
    };
    const asked = { notes, ...(only ? { only } : {}), without: [...endless] };
    const before = box.shortages();
    const onLate = () => (isLate = true);
    const said = await runner.ask(asked, { limitMs: () => silentMs, onDone, onLate });
    signal?.throwIfAborted();
    const isShort = box.shortages() > before;
    if (said && 'base' in said) return { said: said.base, running, isShort };
    if (!said && (isShort || isLate)) return { running, isShort };
    const why = said && 'failed' in said ? said.failed : 'It ended before its tests did.';
    throw new NoRun(`The project’s Vitest failed:\n${withoutStack(why)}`);
  }

  /** What failed once more, a test at a time: many at once can starve one that is sound. */
  async function tryAgain(runner: Runner): Promise<void> {
    const failed = base.files.flatMap((file) =>
      file.tests.filter((t) => t.state === 'failed').map((test) => ({ file, test })),
    );
    // So many are the project's own trouble, not a busy machine's.
    if (failed.length > 40) return;
    for (const { file, test } of failed) {
      const files = [asked(file, [test])];
      const limitMs = () => 60_000 + 4 * test.ms;
      const end = await runner.ask({ id: 0, files }, { limitMs });
      signal?.throwIfAborted();
      if (!end) return;
      if ('ran' in end && !end.by && end.ran > 0)
        Object.assign(test, { state: 'passed', shaky: true });
    }
  }

  /** What still fails once more, with the `changed` files as the change has them: a test that reads
   * the code's text finds Symbiote's breaks in it. The quickest first: one that waits for a database
   * waits again. */
  async function tryWritten(changed: readonly string[]): Promise<void> {
    let ms = 0;
    const again = base.files
      .filter((f) => f.error !== undefined || f.tests.some((t) => t.state === 'failed'))
      .sort((a, b) => a.took - b.took)
      .filter((f) => (ms += f.took) <= WRITTEN_MS);
    const name = `unit-${key}-written`;
    if (changed.length === 0 || again.length === 0 || !(await box.ownFiles(name))) return;
    try {
      const put = ['sh', '-c', AS_WRITTEN, 'sh', ...changed];
      if ((await box.start(name, put, { cwd: box.copy }).done).code !== 0) return;
      const notes = join(box.out(name), 'notes');
      mkdirSync(notes, { recursive: true });
      const runner = await open(name, workers);
      const only = again.map((f) => f.path);
      const said = await runner.ask({ notes, only }, { limitMs: () => 6 * WRITTEN_MS });
      signal?.throwIfAborted();
      for (const file of said && 'base' in said ? said.base.files : []) {
        const was = again.find((f) => f.project === file.project && f.path === file.path);
        if (!was) continue;
        const now = new Map(file.tests.map((t) => [t.id, t]));
        const shaken = (test: UnitTest): UnitTest =>
          test.state === 'passed' ? { ...test, shaky: true } : test;
        // One that did not load had none.
        was.tests =
          was.tests.length === 0
            ? file.tests.map(shaken)
            : was.tests.map((t) => (t.state === 'failed' ? shaken(now.get(t.id) ?? t) : t));
        if (file.error === undefined) delete was.error;
        else was.error = file.error;
      }
    } catch (error) {
      // It started with the breaks in the code: what it said then stands.
      if (!(error instanceof NoRun)) throw error;
    } finally {
      await box.dropFiles();
    }
  }

  /** The tests with no say that use each of the `broken` files: one of those may well notice. */
  async function usersOf(runner: Runner, broken: readonly string[]): Promise<UnitUsers[]> {
    const mute = base.files.filter(
      (f) => (f.tests.length > 0 || f.error !== undefined) && !f.tests.some(isSound),
    );
    const idle = [...endless, ...mute.map((f) => f.path)];
    if (broken.length === 0 || idle.length + base.apart === 0) return [];
    const said = await runner.ask({ idle, broken: [...broken] }, { limitMs: () => USERS_MS });
    signal?.throwIfAborted();
    return said && 'users' in said ? said.users : [];
  }

  const failures = (): FailedTest[] =>
    base.files.flatMap(({ path, tests }) =>
      tests
        .filter((t) => t.state === 'failed')
        .map(({ name, line = 1, said }) => ({
          ...{ name, path, line },
          ...(said ? { said: withoutStack(said) } : {}),
        })),
    );

  /** The files that reach a break, the quickest first; a slow file's quickest tests before the rest. */
  function jobOf(id: number, own: ReadonlySet<string>): Job | undefined {
    const reach = base.reach.find((r) => r.id === id);
    if (!reach) return undefined;
    const parts = reach.files.flatMap(({ file: index, tests }) => {
      const file = base.files[index];
      if (!file) return [];
      const sure = file.tests.filter(isSound);
      const known = tests ? sure.filter((t) => tests.includes(t.id)) : sure;
      if (known.length === 0) return [];
      const part = (some: UnitTest[] | undefined) => {
        const part = asked(file, some);
        // The change's own tests are the likeliest to notice.
        return { file: part, rank: own.has(file.path) ? part.ms / 3 : part.ms };
      };
      if (!tests) return [part(sure.length === ranOf(file) ? undefined : sure)];
      const [quick, rest] = halves([...known].sort((a, b) => a.ms - b.ms));
      return [part(quick), ...(rest.length > 0 ? [part(rest)] : [])];
    });
    parts.sort((a, b) => a.rank - b.rank);
    return {
      id,
      files: parts.map((p) => p.file),
      ms: parts.reduce((sum, p) => sum + p.file.ms, 0),
    };
  }

  /** Each break under the tests that reach it; `own` are the test files the change touches. */
  async function breaks(
    ids: readonly number[],
    {
      own = new Set(),
      onDone,
      graceMs = 25_000,
    }: { own?: ReadonlySet<string>; onDone?: () => void; graceMs?: number } = {},
  ): Promise<Map<number, UnitResult>> {
    const ends = new Map<number, UnitResult>();
    const queue: Job[] = [];
    for (const id of ids) {
      const job = jobOf(id, own);
      if (job && job.files.length > 0) queue.push(job);
      // Only tests that fail anyway run it: none holds it, and none is asked.
      else ends.set(id, { state: job ? 'open' : 'unrun', tests: 0 });
    }
    queue.sort((a, b) => b.ms - a.ms);
    const { beside, alone } = turns(box.isShort);
    const shard = async (name: string) => {
      let runner: Runner | undefined;
      await box.ownFiles(name);
      const stop = () => {
        runner?.stop();
        runner = undefined;
      };
      const asking =
        (isAlone: boolean): Ask =>
        async (id, files) => {
          runner ??= await openAgain(name);
          const before = box.shortages();
          let at = 0;
          const waiting = {
            limitMs: (done: number) => graceMs + 4 * (files[done]?.ms ?? 0),
            onDone: (done: number) => (at = done),
          };
          const end = await runner.ask({ id, files }, waiting);
          signal?.throwIfAborted();
          const ended = end && 'ran' in end ? end : undefined;
          if (!ended) stop();
          else if (!ended.by) return ended;
          const isShort = box.shortages() > before;
          if (isShort && !isAlone) throw new Unheard();
          if (ended) return ended;
          // The file it was at never ended, or took its runner with it.
          const { project = '', path = '' } = files[at] ?? {};
          const said = isShort ? 'It takes more memory than there is.' : 'Its tests never end.';
          const by = { project, path, said, slow: true as const };
          return { ran: files.slice(0, at).reduce((sum, f) => sum + testsIn(f), 0), at, by };
        };
      try {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const now = job;
          // Until it is its turn, its runner takes no room either.
          if (box.isShort()) stop();
          const end = await beside(() => settle(now, asking(false))).catch((error: unknown) => {
            if (!(error instanceof Unheard)) throw error;
            return alone(() => settle(now, asking(true)));
          });
          ends.set(now.id, end);
          onDone?.();
        }
      } finally {
        stop();
      }
    };
    const count = Math.min(workers, queue.length);
    try {
      await Promise.all(Array.from({ length: count }, (_, i) => shard(`unit-${key}-${i}`)));
    } finally {
      await box.dropFiles();
    }
    return ends;
  }

  /** A break under its files, one after another, up to a failure that is its own. */
  async function settle({ id, files }: Job, ask: Ask): Promise<UnitResult> {
    let left = files;
    let tests = 0;
    while (left.length > 0) {
      const { ran, at = 0, by } = await ask(id, left);
      tests += ran;
      const file = left[at];
      if (!by || !file) break;
      if (await isBreaks(id, file, by, ask)) return { state: 'held', tests: tests + 1, by };
      // By chance: it passed after all.
      if (!unsound.has(nameOf(by))) tests += by.test ? 1 : testsIn(file);
      left = [...without(file, by), ...left.slice(at + 1)];
    }
    return { state: 'open', tests };
  }

  /**
   * Whether a failure is the break's: its test passes without the break, and fails with it again,
   * alone or after the others of its file. In this order: a bad moment of the machine, which fails
   * what is sound, is then no two failures with nothing between them.
   */
  async function isBreaks(id: number, file: AskedFile, by: UnitFailure, ask: Ask) {
    if (unsound.has(nameOf(by))) return false;
    const alone = by.test ? { ...file, tests: [by.test] } : file;
    const failure = async (on: number, some: AskedFile) => (await ask(on, [some])).by;
    if ((await failure(0, alone)) && (await failure(0, alone))) {
      unsound.add(nameOf(by));
      return false;
    }
    if (await failure(id, alone)) return true;
    if (by.slow || alone === file) return false;
    const again = await failure(id, file);
    return again !== undefined && nameOf(again) === nameOf(by);
  }

  /** A file without the test that says nothing; none of it when no test is named. */
  function without(file: AskedFile, by: UnitFailure): AskedFile[] {
    if (!by.test) return [];
    const all = base.files.find((f) => f.project === by.project && f.path === by.path);
    const tests = (file.tests ?? all?.tests.filter((t) => t.state === 'passed') ?? []).filter(
      (t) => t.id !== by.test?.id,
    );
    return tests.length > 0 ? [{ ...file, tests }] : [];
  }

  return { base: runBase, breaks };
}

interface Job {
  id: number;
  files: AskedFile[];
  /** What its tests took with nothing broken. */
  ms: number;
}
type Ask = (id: number, files: AskedFile[]) => Promise<UnitEnd>;

const nameOf = ({ project, path, test }: UnitFailure) => `${project}\t${path}\t${test?.id ?? ''}`;

const ranOf = (file: UnitFile) => file.tests.filter((t) => t.state !== 'skipped').length;
const testsIn = ({ tests, of }: AskedFile) => tests?.length ?? of;

const asked = (file: UnitFile, tests?: readonly UnitTest[]): AskedFile => ({
  project: file.project,
  path: file.path,
  ms: (tests ?? file.tests).reduce((sum, t) => sum + t.ms, file.ms),
  of: ranOf(file),
  ...(file.together ? { together: true } : {}),
  ...(tests
    ? { tests: tests.map(({ id, line }) => ({ id, ...(line === undefined ? {} : { line }) })) }
    : {}),
});

/** The first few, and the rest: most breaks are noticed by the first. */
const halves = <T>(list: T[]): [T[], T[]] => [list.slice(0, 4), list.slice(4)];
