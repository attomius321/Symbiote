// The browser tests' part of `symbiote to-check` (V120): the project's Playwright, its app built with
// every break in it. All its tests run once with nothing broken; then what no unit test noticed runs
// under the browser tests that reach it: the likeliest few alone, and what is left of the breaks
// together over all the rest (`to-check-together.ts`).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserRun, CodeBreak } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import { CONFIG_NAME, DOOR, PAGES_NAME, playwrightConfig } from './to-check-planted.js';
import { plainText } from './to-check-project.js';
import { readReport, type BrowserTest } from './to-check-report.js';
import { inTurn, together, type GroupRun } from './to-check-together.js';
import { manifestOf, type UnitResult } from './to-check-unit.js';

/** A folder whose Playwright runs, `''` the root, and its configuration there. */
export interface PlaywrightAt {
  folder: string;
  config: string;
}

/** The Playwrights of a project's `files`: the folders whose own script runs one. */
export function playwrightsIn(
  files: Iterable<string>,
  read: (path: string) => string | undefined,
): PlaywrightAt[] {
  const all = new Set(files);
  return [...all]
    .filter((path) => /(^|\/)package\.json$/.test(path) && !path.includes('node_modules/'))
    .map((path) => (path === 'package.json' ? '' : posix.dirname(path)))
    .sort()
    .flatMap((folder) => {
      const { scripts = {} } = manifestOf(read(posix.join(folder, 'package.json')));
      const script = Object.values(scripts).find(
        (s): s is string => typeof s === 'string' && /\bplaywright\s+test\b/.test(s),
      );
      if (script === undefined) return [];
      const named = /\bplaywright\s+test\b[^&|;]*?\s(?:--config|-c)[ =](\S+)/.exec(script)?.[1];
      const config = [
        ...(named ? [named] : []),
        ...['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].map((ext) => `playwright.config.${ext}`),
      ].find((name) => all.has(posix.join(folder, name)));
      return config ? [{ folder, config: posix.normalize(config) }] : [];
    });
}

/** Which tests reached each break, by when each worker's notes were written (`-`: a server that all
 * the workers share). */
export function reachedBy(
  tests: readonly BrowserTest[],
  notes: readonly { who: string; text: string }[],
): Map<number, BrowserTest[]> {
  const reached = new Map<number, Set<BrowserTest>>();
  for (const { who, text } of notes) {
    const mine = tests.filter((t) => who === '-' || t.who === who).sort((a, b) => a.from - b.from);
    for (const line of text.split('\n')) {
      const [time = '', ids = ''] = line.split('\t');
      if (time === '') continue;
      // A page may write a moment after its test: its last note leaves as it goes.
      const at = Number(time);
      const ran = mine.filter((t) => t.from <= at + 5 && at <= t.from + t.ms + 1_500);
      for (const id of ids.split(',').map(Number)) {
        const by = reached.get(id) ?? new Set();
        reached.set(id, by);
        for (const test of who === '-' ? ran : ran.slice(-1)) by.add(test);
      }
    }
  }
  return new Map([...reached].map(([id, by]) => [id, [...by]]));
}

/** A test run alone, with a break in it or, `off`, with nothing broken. */
export type Alone = (
  on: number | 'off',
  test: BrowserTest,
  slot: string,
) => Promise<{ failed?: BrowserTest; error?: string }>;

/**
 * Whether a test's failure is a break's: it passes without the break, and fails with it again. Many
 * a browser test fails by itself now and then, on a busy machine most of all: where it did (`own`,
 * by its key) it says nothing, and elsewhere it is heard when it fails at the same line twice.
 */
export function heard(alone: Alone, own: ReadonlyMap<string, string> = new Map()) {
  /** Where each test failed by itself, by its key. */
  const byItself = new Map([...own].map(([key, at]) => [key, new Set([at])]));
  return async (id: number, test: BrowserTest, slot: string): Promise<boolean> => {
    const chance = byItself.get(test.key) ?? new Set();
    byItself.set(test.key, chance);
    const at = placeOf(test);
    if (chance.has(at)) return false;
    // In between, each time: a bad moment of the machine is then not both failures.
    const without = await alone('off', test, slot);
    if (without.error !== undefined) return false;
    if (without.failed) chance.add(placeOf(without.failed));
    if (chance.has(at)) return false;
    const { error, failed } = await alone(id, test, slot);
    if (error !== undefined) return true;
    if (!failed) chance.add(at);
    return !!failed && (chance.size === 0 || placeOf(failed) === at);
  };
}

const placeOf = ({ at = '' }: BrowserTest) => at;

export interface BrowserOptions {
  /** How many browsers run at once. */
  workers: number;
  /** Each run has a network of its own: several apps may take the same port at once. */
  sideBySide: boolean;
  breaks: readonly CodeBreak[];
  signal?: AbortSignal;
}

/** How breaks are tried. */
interface Trying {
  /** When it is enough: what was not tried by then has no end. */
  until?: number;
  /** The test files the change touches. */
  own?: ReadonlySet<string>;
  /** How many tests a break has alone, wave by wave, before it joins others. */
  waves?: readonly number[];
  /** Told of each break as it ends. */
  onEnd: OnEnd;
}

/** One run: its breaks and its tests. */
interface Attempt {
  on: readonly number[];
  tests: readonly BrowserTest[] | 'all';
  workers: number;
  /** Has it note what its tests reach, of all the breaks. */
  notes?: boolean;
  /** Ends it at the first failure. */
  stop?: boolean;
  /** One file's tests run side by side too, whatever the project says: what fails is tried alone. */
  each?: boolean;
  /** When it is stopped. */
  until?: number;
  onOutput?: (chunk: string) => void;
}

interface Outcome {
  tests: BrowserTest[];
  failed: BrowserTest[];
  /** No test ran: the app does not start, or the run never ended. */
  error?: string;
}

/** The app does not start with nothing broken in it, or the time is up. */
class NoMore extends Error {}

/** How long the browser tests may run for one change: one of some thousand lines would keep the
 * machine at it for a day. */
export const LONGEST_BROWSER_MS = 60 * 60_000;
const TIME_IS_UP = 'Symbiote stops after an hour of browser tests.';

export type BrowserTests = ReturnType<typeof browserTests>;
type OnEnd = (id: number, end: UnitResult) => void;

/** The browser tests of one Playwright, in a box whose copy is built with the breaks in it. */
export function browserTests(
  box: Box,
  at: PlaywrightAt,
  { workers, sideBySide, breaks: all, signal }: BrowserOptions,
) {
  const root = join(box.copy, at.folder);
  const key = at.folder.replaceAll('/', '-') || 'root';
  const runName = (slot: string) => `browser-${key}-${slot}`;
  const notesOf = (slot: string) => join(box.out(runName(slot)), 'notes');
  const door = join(box.folder, `door-${key}.mjs`);
  const config = posix.join(at.folder, posix.dirname(at.config), CONFIG_NAME);
  const byId = new Map(all.map((b) => [b.id, b]));
  /** Runs side by side, each with a server of its own. */
  const slots = sideBySide ? workers : 1;
  /** Its server's own command ran once, whole: what it builds stands there for the runs after. */
  let isBuilt = false;
  /** Runs have files of their own: what is broken, and what runs beside others. */
  let isApart = false;
  let tests: BrowserTest[] = [];
  let reached = new Map<number, BrowserTest[]>();
  let isBreaks = heard(alone);

  /** What the runs load, in the box and beside the project's configuration. */
  async function prepare(): Promise<void> {
    writeFileSync(door, DOOR);
    await box.write(new Map([[config, playwrightConfig(posix.basename(at.config))]]));
    isBreaks = heard(alone);
  }

  async function apart<T>(task: () => Promise<T>): Promise<T> {
    isApart = true;
    try {
      return await task();
    } finally {
      isApart = false;
      await box.dropFiles();
    }
  }

  async function attempt(slot: string, asked: Attempt): Promise<Outcome> {
    const { on, tests: some, workers: count, notes, stop, each, until, onOutput } = asked;
    if (isApart) await box.ownFiles(runName(slot));
    const out = box.out(runName(slot));
    const report = join(out, 'report.json');
    rmSync(report, { force: true });
    if (notes) {
      rmSync(notesOf(slot), { recursive: true, force: true });
      mkdirSync(notesOf(slot));
    }
    const known = some === 'all' ? [] : some;
    const longest = Math.max(0, ...known.map((t) => t.ms));
    const sum = known.reduce((ms, t) => ms + t.ms, 0);
    const cli = createRequire(join(root, 'package.json')).resolve('@playwright/test/cli');
    const run = box.start(
      runName(slot),
      [
        ...[process.execPath, cli, 'test', '--config', join(box.copy, config)],
        `--workers=${count}`,
        ...(stop ? ['-x'] : []),
        ...new Set(known.map((t) => `/${escaped(t.path)}:${t.line}`)),
      ],
      {
        cwd: root,
        env: {
          SYMBIOTE_BREAK: [...(notes ? [0] : []), ...on].join('_') || 'off',
          SYMBIOTE_BREAK_REPORT: report,
          SYMBIOTE_BREAK_OUT: join(out, 'results'),
          NODE_OPTIONS:
            `${process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(door).href}`.trim(),
          ...(each ? { SYMBIOTE_BREAK_EACH: '1' } : {}),
          ...(notes ? { SYMBIOTE_BREAK_DOOR: notesOf(slot) } : {}),
          ...(isBuilt ? { SYMBIOTE_BREAK_BUILT: '1' } : {}),
          // What waits for something broken waits in vain: a test has five times its own time.
          ...(some === 'all' ? {} : { SYMBIOTE_BREAK_LIMIT: String(10_000 + 5 * longest) }),
        },
        ...(some === 'all'
          ? until === undefined
            ? {}
            : { timeoutMs: Math.max(0, until - Date.now()) }
          : { timeoutMs: 90_000 + (6 * sum + 10_000 * known.length) / count }),
        ...(onOutput ? { onOutput } : {}),
      },
    );
    const { output } = await run.done;
    signal?.throwIfAborted();
    const read = readReport(report, box.copy);
    const ran = read?.tests.filter((t) => t.state !== 'skipped') ?? [];
    const lines = plainText(output).trim().split('\n');
    const said = lines.slice(-20).join('\n');
    // Playwright says that the server did not start, and the server why.
    const server = lines.filter((line) => line.startsWith('[WebServer]')).slice(-15);
    // Tests that were asked for and skipped themselves are no sign of an app that does not start.
    const skipped =
      read?.errors.length === 0 &&
      (some === 'all' ? read.tests.some((t) => t.lacking) : read.tests.length > 0);
    const error =
      ran.length > 0 || skipped
        ? undefined
        : read
          ? [read.errors[0] ?? 'None of them ran.', ...server].join('\n')
          : said;
    return {
      tests: read?.tests ?? [],
      failed: ran.filter((t) => t.state === 'failed'),
      ...(error === undefined ? {} : { error: error || 'They never end.' }),
    };
  }

  /** Every test once with nothing broken: the project's own result, and which test reaches what.
   * With a `why` nothing can be broken under them. */
  async function base(
    onProgress?: (done: number, of: number) => void,
    until?: number,
  ): Promise<BrowserRun> {
    await prepare();
    const run = await attempt('base', {
      on: [],
      tests: 'all',
      workers,
      notes: true,
      ...(until === undefined ? {} : { until }),
      onOutput: (chunk) => {
        const [, done, of] = [...chunk.matchAll(/\[(\d+)\/(\d+)\]/g)].at(-1) ?? [];
        if (done && of) onProgress?.(Number(done), Number(of));
      },
    });
    if (run.error !== undefined) {
      const isUp = until !== undefined && Date.now() >= until;
      return { tests: 0, failed: [], why: isUp ? TIME_IS_UP : run.error };
    }
    isBuilt = true;
    tests = run.tests;
    // What failed once more, a few at a time and without notes: a busy machine starves a sound one.
    if (run.failed.length > 0 && run.failed.length <= 40) {
      const few = { on: [], tests: run.failed, workers: Math.min(2, workers) };
      const again = await attempt('again', few);
      const passed = new Set(again.tests.filter((t) => t.state === 'passed').map((t) => t.key));
      const chance = new Map<string, string>();
      for (const test of tests) {
        if (!passed.has(test.key)) continue;
        test.state = 'passed';
        chance.set(test.key, placeOf(test));
      }
      isBreaks = heard(alone, chance);
    }
    const notes = notesOf('base');
    reached = reachedBy(tests, notesIn(notes));
    const lacking = tests.filter((t) => t.lacking).length;
    const count = tests.filter((t) => t.state !== 'skipped').length;
    return {
      tests: count,
      failed: tests
        .filter((t) => t.state === 'failed')
        .map(({ name, path, line, said }) => ({ name, path, line, ...(said ? { said } : {}) })),
      ...(lacking > 0 ? { lacking } : {}),
      // No page came by a server with the door in it: what none noted may be reached all the same.
      ...(existsSync(join(notes, PAGES_NAME)) || lacking > 0
        ? {}
        : { why: 'Symbiote cannot see which code their pages run.' }),
    };
  }

  /** The tests that reach a break, the likeliest to notice it first: the change's own, those that
   * reach much of its file, the quick ones. */
  function ranked(id: number, own: ReadonlySet<string>): BrowserTest[] {
    const path = byId.get(id)?.path;
    const near = all.filter((b) => b.path === path && reached.has(b.id));
    const share = (test: BrowserTest) =>
      near.filter((b) => reached.get(b.id)?.includes(test)).length / Math.max(1, near.length);
    const rank = (test: BrowserTest) =>
      ((test.ms + 2_000) * (own.has(test.path) ? 0.3 : 1)) / (0.1 + share(test));
    return (reached.get(id) ?? [])
      .filter((t) => t.state === 'passed')
      .map((test) => ({ test, rank: rank(test) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ test }) => test);
  }

  /** Each break under the tests that reach it. When not all could be tried, why. */
  async function breaks(ids: readonly number[], trying: Trying): Promise<string | undefined> {
    try {
      await apart(() => each(ids, trying));
      return undefined;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof NoMore) return error.message;
      throw error;
    }
  }

  async function each(
    ids: readonly number[],
    { own = new Set(), waves = [3, 9], until = Infinity, onEnd: end }: Trying,
  ): Promise<void> {
    const inTime = () => {
      if (Date.now() >= until) throw new NoMore(TIME_IS_UP);
    };
    const alone = waves.reduce((sum, n) => sum + n, 0);
    const reach = new Map(ids.map((id) => [id, ranked(id, own)]));
    const testsOf = (id: number) => reach.get(id) ?? [];
    const queue = ids.filter((id) => {
      if (testsOf(id).length > 0) return true;
      end(id, { state: reached.has(id) ? 'open' : 'unrun', tests: 0 });
      return false;
    });
    const cost = (id: number) =>
      testsOf(id)
        .slice(0, alone)
        .reduce((sum, t) => sum + t.ms, 0);
    queue.sort((a, b) => cost(b) - cost(a));
    const later: number[] = [];
    await inTurn(queue, slots, async (id, slot) => {
      let from = 0;
      for (const size of waves) {
        inTime();
        const by = await noticed(slot, id, testsOf(id).slice(from, from + size));
        if (by) return end(id, by);
        from += size;
      }
      if (testsOf(id).length <= from) end(id, { state: 'open', tests: testsOf(id).length });
      else later.push(id);
    });
    await together(new Map(later.map((id) => [id, testsOf(id).slice(alone)])), {
      slots,
      run: (group, asked) => {
        inTime();
        return groupRun(group, asked);
      },
      noticed: (id, asked, slot) => noticed(slot, id, asked),
      end: (id, by) => end(id, by ?? { state: 'open', tests: testsOf(id).length }),
    });
  }

  /** Some breaks at once, up to the first failure, and which of them each test reached. */
  async function groupRun(
    ids: readonly number[],
    asked: readonly BrowserTest[],
  ): Promise<GroupRun> {
    const run = await attempt('group', {
      on: ids,
      tests: asked,
      workers,
      notes: true,
      stop: true,
      each: true,
    });
    const by = reachedBy(run.tests, notesIn(notesOf('group')));
    return {
      passed: run.tests.filter((t) => t.state === 'passed'),
      failed: run.failed,
      reached: new Map([...by].map(([id, tests]) => [id, new Set(tests.map((t) => t.key))])),
      ...(run.error === undefined ? {} : { error: run.error }),
    };
  }

  /** A break alone under some tests, one after another: the one that notices it. */
  async function noticed(
    slot: string,
    id: number,
    asked: readonly BrowserTest[],
  ): Promise<UnitResult | undefined> {
    let left = asked;
    while (left.length > 0) {
      const run = await attempt(slot, { on: [id], tests: left, workers: 1, stop: true });
      const [failed] = run.failed;
      if (!failed && run.error === undefined) return undefined;
      const test = failed ?? left[0];
      if (!test || (!failed && !(await starts(slot, test)))) throw new NoMore(run.error);
      if (await isBreaks(id, test, slot)) {
        const { key, name, path, line } = test;
        const by = { project: '', path, said: run.error ?? '', test: { id: key, name, line } };
        return { state: 'held', tests: 0, by };
      }
      left = left.filter((t) => t.key !== test.key);
    }
    return undefined;
  }

  /** Whether the app starts with nothing broken; asked twice, for a machine may be busy. */
  async function starts(slot: string, test: BrowserTest): Promise<boolean> {
    for (let tries = 0; tries < 2; tries++) {
      const run = await attempt(slot, { on: [], tests: [test], workers: 1 });
      if (run.error === undefined) return true;
    }
    return false;
  }

  /** One test alone, with a break in it or nothing broken. */
  async function alone(...[on, test, slot]: Parameters<Alone>): ReturnType<Alone> {
    const run = await attempt(slot, { on: on === 'off' ? [] : [on], tests: [test], workers: 1 });
    const [failed] = run.failed;
    return {
      ...(failed ? { failed } : {}),
      ...(run.error === undefined ? {} : { error: run.error }),
    };
  }

  /** Tests of the base run, tried on other code in the copy, a file at a time: whether each passes
   * there, by its key. One that could not be tried is not in it. */
  async function passing(asked: readonly BrowserTest[]): Promise<Map<string, boolean>> {
    await prepare();
    const passed = new Map<string, boolean>();
    const tryFile = async (path: string, slot: string) => {
      const mine = asked.filter((t) => t.path === path);
      const run = await attempt(slot, { on: [], tests: mine, workers: 1 });
      for (const { key, state } of run.tests)
        if (state !== 'skipped') passed.set(key, state === 'passed');
      // What it imports of the change is not there yet.
      if (/Cannot find module '?[./]|not provide an export/.test(run.error ?? ''))
        for (const { key } of mine) passed.set(key, false);
    };
    // The first alone: its server builds the other code.
    const [first, ...files] = new Set(asked.map((t) => t.path));
    isBuilt = false;
    if (first !== undefined) await tryFile(first, '0');
    isBuilt = true;
    await apart(() => inTurn(files, slots, tryFile));
    return passed;
  }

  return { base, breaks, passing, tests: () => tests };
}

/** What the workers noted in a folder, a file each. */
function notesIn(folder: string): { who: string; text: string }[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.txt'))
    .map((name) => ({ who: name.slice(0, -4), text: readFileSync(join(folder, name), 'utf8') }));
}

const escaped = (path: string) => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
