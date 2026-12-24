// The unit tests' part of `symbiote to-check` (V120): the project's Vitests found, every test run
// once with nothing broken, then a break at a time under the tests that reach it, in a few warm
// runners (to-check-vitest.ts). A failure counts only when the same test passes without the break, and
// fails with it again.
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SymbioteError, type BreakEnd, type FailedTest, type TestRun } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import { SETUP, SETUP_NAME } from './to-check-planted.js';
import { lastLines } from './to-check-project.js';

/** What its runner is asked: every test once (`only`: those of these files), or one break (0: none)
 * under some files. */
export type ToVitest = { notes: string; only?: string[] } | { id: number; files: AskedFile[] };

export type FromVitest =
  | { ready: string }
  | { done: number; of: number }
  | { base: UnitBase }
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
  /** It passed at a second try. */
  flaky?: true;
}

export interface UnitFile {
  project: string;
  path: string;
  /** What it takes before its first test. */
  ms: number;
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

/** A folder whose Vitest runs, `''` the root, and the configuration its script names. */
export interface VitestAt {
  folder: string;
  config?: string;
}

/** What is read of a `package.json`. */
export interface Manifest {
  scripts?: Record<string, unknown>;
  dependencies?: Record<string, unknown>;
  devDependencies?: Record<string, unknown>;
}

/** The Vitests of a project's `files`: the root's, which runs its packages' too, else each package's;
 * in a folder, one for each configuration that its scripts name. */
export function vitestsIn(
  files: Iterable<string>,
  read: (path: string) => string | undefined,
): VitestAt[] {
  const all = new Set(files);
  const names = ['js', 'mjs', 'cjs', 'ts', 'mts', 'cts'];
  const has = (folder: string, stems: string[]) =>
    stems.some((stem) => names.some((ext) => all.has(posix.join(folder, `${stem}.${ext}`))));
  const at = (folder: string): VitestAt[] => {
    const manifest = manifestOf(read(posix.join(folder, 'package.json')));
    const uses = { ...manifest.dependencies, ...manifest.devDependencies }.vitest;
    if (isOld(uses)) return [];
    const scripts = Object.values(manifest.scripts ?? {}).filter((s) => typeof s === 'string');
    const configs = new Set(scripts.flatMap(configsRun));
    if (configs.size > 0)
      return [...configs]
        .sort((a, b) => Number(a !== '') - Number(b !== ''))
        .map((config) => ({ folder, ...(config === '' ? {} : { config }) }));
    // None that only measures or checks types: a configuration alone says that there are tests.
    const isUsed =
      has(folder, ['vitest.config', 'vitest.workspace']) ||
      (uses !== undefined && has(folder, ['vite.config']));
    return isUsed ? [{ folder }] : [];
  };
  const root = at('');
  if (root.length > 0) return root;
  return [...all]
    .filter((path) => path.endsWith('/package.json') && !path.includes('node_modules/'))
    .map((path) => posix.dirname(path))
    .sort()
    .flatMap(at);
}

/** The configuration of each Vitest that a script runs tests with, `''` where it names none. */
const configsRun = (script: string): string[] =>
  script.split(/&&|\|\||[;|&]/).flatMap((command) => {
    const asked = /(?:^|[\s/])vitest(?:\.mjs)?(?=\s|$)(.*)$/s.exec(command)?.[1];
    if (asked === undefined || /^\s+(bench|list|init)\b|--typecheck\.only/.test(asked)) return [];
    return [/\s(?:--config|-c)[ =]["']?([^\s"']+)/.exec(asked)?.[1] ?? ''];
  });

/** Whether a range allows only a Vitest before 3, whose API is another; `catalog:` does not say. */
function isOld(range: unknown): boolean {
  if (typeof range !== 'string' || /[<>*:]|\s-\s/.test(range)) return false;
  return range.split('||').every((part) => Number(/^[\sv^~=]*(\d+)/.exec(part)?.[1]) < 3);
}

export function manifestOf(text: string | undefined): Manifest {
  try {
    return (JSON.parse(text ?? '{}') ?? {}) as Manifest;
  } catch {
    return {};
  }
}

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
  onDone?: ((done: number, of: number) => void) | undefined;
}

/** What a program said went wrong; where in its code is for its author. */
const withoutStack = (said: string) =>
  lastLines(said.replace(/^\s+at .*\n?/gm, '')).trim() || 'It says nothing.';

/** A Vitest that does not start, or ends before its tests do: `message` says why. */
class NoRun extends SymbioteError {
  override name = 'NoRun';
}

/** How long a Vitest may take to start. */
const START_MS = 180_000;

export interface UnitOptions {
  /** How many tests run at once. */
  workers: number;
  signal?: AbortSignal;
}

/** The unit tests of one Vitest, in a box whose copy has the breaks in it. */
export function unitTests(box: Box, at: VitestAt, { workers, signal }: UnitOptions) {
  const root = join(box.copy, at.folder);
  const setup = join(root, SETUP_NAME);
  const key = [at.folder, at.config ?? ''].join('-').replace(/[^\w.-]/g, '-') || 'root';
  let base: UnitBase = { files: [], reach: [], errors: [] };
  /** The tests that fail with nothing broken where the breaks run. */
  const unsound = new Set<string>();

  async function open(name: string, count: number): Promise<Runner> {
    const argv = [root, box.copy, setup, String(count), at.config ?? ''];
    const run = box.start(name, [process.execPath, scriptPath('to-check-vitest'), ...argv], {
      cwd: root,
      ipc: true,
    });
    const next = ({ limitMs, onDone }: Waiting = {}) =>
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
            run.kill();
            end(null);
          }, limitMs(done));
        };
        const heard = (message: unknown) => {
          const said = message as FromVitest;
          if (!('done' in said)) return end(said);
          onDone?.(said.done, said.of);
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

  /** Every test once with nothing broken: the project's own result, and which test reaches what.
   * With a `why` none ran. */
  async function runBase(
    onProgress?: (done: number, of: number) => void,
    only?: string[],
  ): Promise<{ run: TestRun; files: UnitFile[] }> {
    base = { files: [], reach: [], errors: [] };
    try {
      await runAll(onProgress, only);
    } catch (error) {
      if (!(error instanceof NoRun)) throw error;
      return { run: { tests: 0, failed: [], why: error.message }, files: [] };
    }
    const { files } = base;
    const ran = files.flatMap((f) => f.tests.filter((t) => t.state !== 'skipped'));
    const unloaded = files.flatMap(({ path, error, tests }) =>
      error !== undefined && tests.length === 0 ? [{ path, why: withoutStack(error) }] : [],
    );
    const run = {
      tests: ran.length,
      failed: failures(),
      ...(unloaded.length > 0 ? { unloaded } : {}),
    };
    return { run, files };
  }

  async function runAll(
    onProgress: ((done: number, of: number) => void) | undefined,
    only: string[] | undefined,
  ): Promise<void> {
    const name = `unit-${key}`;
    const notes = join(box.out(name), 'notes');
    rmSync(notes, { recursive: true, force: true });
    mkdirSync(notes);
    await box.write(new Map([[posix.join(at.folder, SETUP_NAME), SETUP]]));
    unsound.clear();
    const runner = await open(name, workers);
    try {
      const said = await runner.ask({ notes, ...(only ? { only } : {}) }, { onDone: onProgress });
      signal?.throwIfAborted();
      if (!said || !('base' in said)) {
        const why = said && 'failed' in said ? said.failed : 'It ended before its tests did.';
        throw new NoRun(`The project’s Vitest failed:\n${withoutStack(why)}`);
      }
      base = said.base;
      await tryAgain(runner);
    } finally {
      runner.stop();
    }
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
        Object.assign(test, { state: 'passed', flaky: true });
    }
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
      const sure = file.tests.filter((t) => t.state === 'passed' && !t.flaky);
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
    const shard = async (name: string) => {
      let runner: Runner | undefined;
      await box.ownFiles(name);
      const ask: Ask = async (id, files) => {
        runner ??= await open(name, 1);
        let at = 0;
        const waiting = {
          limitMs: (done: number) => graceMs + 4 * (files[done]?.ms ?? 0),
          onDone: (done: number) => (at = done),
        };
        const end = await runner.ask({ id, files }, waiting);
        signal?.throwIfAborted();
        if (end && 'ran' in end) return end;
        // The file it was at never ended, or took its runner with it.
        runner.stop();
        runner = undefined;
        const { project = '', path = '' } = files[at] ?? {};
        const by = { project, path, said: 'Its tests never end.', slow: true as const };
        return { ran: files.slice(0, at).reduce((sum, f) => sum + testsIn(f), 0), at, by };
      };
      try {
        for (let job = queue.shift(); job; job = queue.shift()) {
          ends.set(job.id, await settle(job, ask));
          onDone?.();
        }
      } finally {
        runner?.stop();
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
