// The unit tests' part of `symbiote to-check` (V120): the project's Vitests found, every test run
// once with nothing broken, then a break at a time under the tests that reach it, in a few warm
// runners (to-check-vitest.ts). A failure counts only when the same test passes without the break.
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SymbioteError, type BreakEnd, type TestPlace, type TestRun } from '@symbiote/core';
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
  /** It ran out of time: asked again before it counts. */
  slow?: true;
}

export interface UnitEnd {
  ran: number;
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

/** The Vitests of a project's `files`: the root's, which runs its packages' too, else each package's. */
export function vitestsIn(
  files: Iterable<string>,
  read: (path: string) => string | undefined,
): VitestAt[] {
  const all = new Set(files);
  const names = ['js', 'mjs', 'cjs', 'ts', 'mts', 'cts'];
  const has = (folder: string, stems: string[]) =>
    stems.some((stem) => names.some((ext) => all.has(posix.join(folder, `${stem}.${ext}`))));
  const at = (folder: string): VitestAt | undefined => {
    const manifest = manifestOf(read(posix.join(folder, 'package.json')));
    const uses = { ...manifest.dependencies, ...manifest.devDependencies }.vitest;
    if (isOld(uses)) return undefined;
    const runs = Object.values(manifest.scripts ?? {}).find(
      (script): script is string => typeof script === 'string' && /\bvitest\b/.test(script),
    );
    const config = /\bvitest\b[^&|;]*?\s(?:--config|-c)[ =](\S+)/.exec(runs ?? '')?.[1];
    if (config) return { folder, config };
    return runs !== undefined ||
      has(folder, ['vitest.config', 'vitest.workspace']) ||
      (uses !== undefined && has(folder, ['vite.config']))
      ? { folder }
      : undefined;
  };
  const root = at('');
  if (root) return [root];
  return [...all]
    .filter((path) => path.endsWith('/package.json') && !path.includes('node_modules/'))
    .map((path) => posix.dirname(path))
    .sort()
    .flatMap((folder) => at(folder) ?? []);
}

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
  ask(message: ToVitest, limitMs?: number): Promise<FromVitest | null>;
  stop(): void;
}

/** What a program said went wrong; where in its code is for its author. */
const withoutStack = (said: string) =>
  lastLines(said.replace(/^\s+at .*\n?/gm, '')).trim() || 'It says nothing.';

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
  const key = at.folder.replaceAll('/', '-') || 'root';
  let base: UnitBase = { files: [], reach: [], errors: [] };
  /** Whether a test passes with nothing broken where the breaks run, by its key. */
  const sound = new Map<string, Promise<boolean>>();

  async function open(
    name: string,
    count: number,
    onProgress?: (done: number, of: number) => void,
  ): Promise<Runner> {
    const argv = [root, box.copy, setup, String(count), at.config ?? ''];
    const run = box.start(name, [process.execPath, scriptPath('to-check-vitest'), ...argv], {
      cwd: root,
      ipc: true,
    });
    const next = (limitMs: number | undefined) =>
      new Promise<FromVitest | null>((resolve) => {
        const end = (answer: FromVitest | null) => {
          clearTimeout(timer);
          run.child.off('message', heard);
          resolve(answer);
        };
        const heard = (message: unknown) => {
          const said = message as FromVitest;
          if ('done' in said) onProgress?.(said.done, said.of);
          else end(said);
        };
        const timer =
          limitMs === undefined
            ? undefined
            : setTimeout(() => {
                run.kill();
                end(null);
              }, limitMs);
        run.child.on('message', heard);
        void run.done.then(() => end(null));
      });
    const first = await next(START_MS);
    signal?.throwIfAborted();
    if (!first || !('ready' in first)) {
      run.kill();
      const said = first && 'failed' in first ? first.failed : run.output();
      throw new SymbioteError(`The project’s Vitest did not start:\n${withoutStack(said)}`);
    }
    return {
      ask: (message, limitMs) => {
        const answer = next(limitMs);
        if (run.child.connected) run.child.send(message, () => undefined);
        return answer;
      },
      stop: run.kill,
    };
  }

  /** Every test once with nothing broken: the project's own result, and which test reaches what. */
  async function runBase(
    onProgress?: (done: number, of: number) => void,
    only?: string[],
  ): Promise<{ run: TestRun; files: UnitFile[] }> {
    const name = `unit-${key}`;
    const notes = join(box.out(name), 'notes');
    rmSync(notes, { recursive: true, force: true });
    mkdirSync(notes);
    await box.write(new Map([[posix.join(at.folder, SETUP_NAME), SETUP]]));
    sound.clear();
    const runner = await open(name, workers, onProgress);
    try {
      const said = await runner.ask({ notes, ...(only ? { only } : {}) });
      signal?.throwIfAborted();
      if (!said || !('base' in said)) {
        const why = said && 'failed' in said ? said.failed : 'It ended before its tests did.';
        throw new SymbioteError(`The project’s Vitest failed:\n${withoutStack(why)}`);
      }
      base = said.base;
      await tryAgain(runner);
    } finally {
      runner.stop();
    }
    const ran = base.files.flatMap((f) => f.tests.filter((t) => t.state !== 'skipped'));
    return { run: { tests: ran.length, failed: failures() }, files: base.files };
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
      const end = await runner.ask({ id: 0, files }, 60_000 + 4 * test.ms);
      signal?.throwIfAborted();
      if (!end) return;
      if ('ran' in end && !end.by && end.ran > 0)
        Object.assign(test, { state: 'passed', flaky: true });
    }
  }

  const failures = (): TestPlace[] =>
    base.files.flatMap((file) => [
      ...(file.error !== undefined && file.tests.length === 0
        ? [{ name: 'The file does not load', path: file.path, line: 1 }]
        : []),
      ...file.tests
        .filter((t) => t.state === 'failed')
        .map((t) => ({ name: t.name, path: file.path, line: t.line ?? 1 })),
    ]);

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
        const ms = file.ms + (some ?? sure).reduce((sum, t) => sum + t.ms, 0);
        // The change's own tests are the likeliest to notice.
        return { file: asked(file, some), ms, rank: own.has(file.path) ? ms / 3 : ms };
      };
      if (!tests) return [part(sure.length === ranOf(file) ? undefined : sure)];
      const [quick, rest] = halves([...known].sort((a, b) => a.ms - b.ms));
      return [part(quick), ...(rest.length > 0 ? [part(rest)] : [])];
    });
    parts.sort((a, b) => a.rank - b.rank);
    return {
      id,
      files: parts.map((p) => p.file),
      ms: parts.reduce((sum, p) => sum + p.ms, 0),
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
      /** A break under some files; null when the runner was lost over it. */
      const ask = async (id: number, files: AskedFile[], ms: number): Promise<UnitEnd | null> => {
        runner ??= await open(name, 1);
        const end = await runner.ask({ id, files }, graceMs + 4 * ms);
        signal?.throwIfAborted();
        if (end && 'ran' in end) return end;
        runner.stop();
        runner = undefined;
        return null;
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
    await Promise.all(Array.from({ length: count }, (_, i) => shard(`unit-${key}-${i}`)));
    return ends;
  }

  async function settle(job: Job, ask: Ask): Promise<UnitResult> {
    let files = job.files;
    let lost = 0;
    let ran = 0;
    while (files.length > 0) {
      const end = await ask(job.id, files, job.ms);
      if (!end) {
        // It never ends, or its runner died: twice, and it is the break and not the machine.
        lost += 1;
        if (lost < 2) continue;
        const [file] = files;
        const { project = '', path = '' } = file ?? {};
        return { state: 'held', tests: 0, by: { project, path, said: 'the tests never end' } };
      }
      const { by } = end;
      if (!by) return { state: 'open', tests: ran + end.ran };
      ran = Math.max(ran, end.ran - 1);
      const alone = files.filter((f) => f.project === by.project && f.path === by.path);
      const only = alone
        .map((f) => ({ ...f, ...(by.test ? { tests: [by.test] } : {}) }))
        .slice(0, 1);
      const slow = by.slow === true && !(await ask(job.id, only, job.ms))?.by;
      if (!slow && (await passes(by, only, ask))) return { state: 'held', tests: end.ran, by };
      files = without(files, by);
    }
    return { state: 'open', tests: ran };
  }

  /** Whether the test that failed passes, in the same place, with nothing broken; asked once. */
  function passes(by: UnitFailure, only: AskedFile[], ask: Ask): Promise<boolean> {
    const name = `${by.project}\t${by.path}\t${by.test?.id ?? ''}`;
    const known = sound.get(name);
    if (known) return known;
    const file = base.files.find((f) => f.project === by.project && f.path === by.path);
    const ms = file ? file.ms + file.tests.reduce((sum, t) => sum + t.ms, 0) : 0;
    const asking = ask(0, only, ms).then((end) => end !== null && !end.by);
    sound.set(name, asking);
    return asking;
  }

  /** The files without a test that proves nothing; without the file when no test is named. */
  function without(files: AskedFile[], by: UnitFailure): AskedFile[] {
    return files.flatMap((file) => {
      if (file.project !== by.project || file.path !== by.path) return [file];
      if (!by.test) return [];
      const all = base.files.find((f) => f.project === by.project && f.path === by.path);
      const tests = (file.tests ?? all?.tests.filter((t) => t.state === 'passed') ?? []).filter(
        (t) => t.id !== by.test?.id,
      );
      return tests.length > 0 ? [{ ...file, tests }] : [];
    });
  }

  return { base: runBase, breaks };
}

interface Job {
  id: number;
  files: AskedFile[];
  /** What its tests took with nothing broken. */
  ms: number;
}
type Ask = (id: number, files: AskedFile[], ms: number) => Promise<UnitEnd | null>;

const ranOf = (file: UnitFile) => file.tests.filter((t) => t.state !== 'skipped').length;

const asked = (file: UnitFile, tests?: readonly UnitTest[]): AskedFile => ({
  project: file.project,
  path: file.path,
  of: ranOf(file),
  ...(file.together ? { together: true } : {}),
  ...(tests
    ? { tests: tests.map(({ id, line }) => ({ id, ...(line === undefined ? {} : { line }) })) }
    : {}),
});

/** The first few, and the rest: most breaks are noticed by the first. */
const halves = <T>(list: T[]): [T[], T[]] => [list.slice(0, 4), list.slice(4)];
