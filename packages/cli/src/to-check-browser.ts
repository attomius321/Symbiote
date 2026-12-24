// The browser tests' part of `symbiote to-check` (V120): the project's Playwright, its app built with
// every break in it. All its tests run once with nothing broken; then what no unit test noticed runs
// under the browser tests that reach it: the likeliest few alone, and what is left of the breaks
// together over all the rest (`to-check-together.ts`).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserRun, CodeBreak } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import { turns } from './to-check-memory.js';
import {
  BUILDS_NAME,
  CONFIG_NAME,
  DOOR,
  PAGES_NAME,
  playwrightConfig,
} from './to-check-planted.js';
import { plainText, type BuiltApp } from './to-check-project.js';
import { readReport, type BrowserTest } from './to-check-report.js';
import { inTurn, together, type GroupRun } from './to-check-together.js';
import type { PlaywrightAt } from './to-check-suites.js';
import type { UnitResult } from './to-check-unit.js';

/** What the workers of a run noted, each its own (`to-check-planted.ts` says how). */
type Notes = readonly { who: string; text: string }[];

/** The tests that have to do with a break. */
export interface Reach {
  /** It ran in them, or stands in a program that they asked something. */
  tests: readonly BrowserTest[];
  /** It ran before them, in a program that was gone then: it built their app. */
  made: readonly BrowserTest[];
}

const linesOf = (text: string) => text.split('\n').map((line) => line.split('\t'));

/** When each test was over. A worker has one at a time: when it starts the next, or another worker
 * takes its place. How long Playwright says it took leaves out its browser's start, and the hooks
 * that several tests share. Of a worker's last test no end is known but its last note. */
function endsOf(inOrder: readonly BrowserTest[], notes: Notes): Map<BrowserTest, number> {
  const ends = new Map<BrowserTest, number>();
  for (const who of new Set(inOrder.map((t) => t.who))) {
    const mine = inOrder.filter((t) => t.who === who);
    const lines = notes.filter((n) => n.who === who).flatMap(({ text }) => linesOf(text));
    const last = lines.reduce((most, [time]) => Math.max(most, Number(time)), 0);
    const loads = lines.filter(([, said]) => said === 'tests').map(([time]) => Number(time));
    for (const [i, test] of mine.entries()) {
      const next = mine[i + 1]?.from ?? Math.max(test.from + test.ms, last) + 1_500;
      ends.set(test, Math.min(next, ...loads.filter((at) => at > test.from)));
    }
  }
  return ends;
}

/** Which tests reached each break, by when each worker's notes were written (`-`: a server that all
 * the workers share). */
export function reachedBy(tests: readonly BrowserTest[], notes: Notes): Map<number, Reach> {
  const inOrder = tests.filter((t) => t.from > 0).sort((a, b) => a.from - b.from);
  const ends = endsOf(inOrder, notes);
  const reached = new Map<number, { tests: Set<BrowserTest>; made: Set<BrowserTest> }>();
  const reach = (id: number) => {
    const by = reached.get(id) ?? { tests: new Set(), made: new Set() };
    reached.set(id, by);
    return by;
  };
  /** By a program: what stands in it, and since when; and when each test last asked it. */
  const programs = new Map<
    string,
    { stands: [number, number][]; asked: Map<BrowserTest, number> }
  >();
  const program = (pid: string) => {
    const of = programs.get(pid) ?? { stands: [], asked: new Map<BrowserTest, number>() };
    programs.set(pid, of);
    return of;
  };
  const before: { id: number; pid: string | undefined; after: BrowserTest[] }[] = [];
  for (const { who, text } of notes) {
    const mine = inOrder.filter((t) => who === '-' || t.who === who);
    for (const [time = '', said = '', pid] of linesOf(text)) {
      if (time === '') continue;
      const at = Number(time);
      // Between two tests of some milliseconds it is either's.
      const by = mine.filter((t) => t.from <= at + 5 && at <= (ends.get(t) ?? 0) + 5);
      if (pid !== undefined && (said === '*' || said === 'tests')) {
        // What a worker loads its own tests use, all that come after.
        const { asked } = program(pid);
        if (said === '*') for (const test of by) asked.set(test, at);
        else for (const test of mine) if (test.from >= at) asked.set(test, Infinity);
        continue;
      }
      for (const word of said.split(',')) {
        const id = Number.parseInt(word, 10);
        const { tests: during } = reach(id);
        for (const test of by) during.add(test);
        if (pid !== undefined && word.endsWith('!')) program(pid).stands.push([id, at]);
        if (by.length === 0) before.push({ id, pid, after: mine.filter((t) => t.from > at) });
      }
    }
  }
  for (const { stands, asked } of programs.values())
    for (const [test, last] of asked)
      for (const [id, from] of stands) if (from <= last) reach(id).tests.add(test);
  for (const { id, pid, after } of before)
    if (pid === undefined || program(pid).asked.size === 0)
      for (const test of after) reach(id).made.add(test);
  return new Map(
    [...reached].map(([id, by]) => [id, { tests: [...by.tests], made: [...by.made] }]),
  );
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
  /** The project's build, once it ran with the breaks in it. */
  built?: BuiltApp;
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
  /** What its tests reached, if it was to note it. */
  notes: Notes;
  /** No test ran: the app does not start, or the run never ended. */
  error?: string;
  /** Its time was up. */
  isLate?: true;
  /** Memory ran out meanwhile. */
  isShort: boolean;
}

/** The app does not start with nothing broken in it, or the time is up. */
class NoMore extends Error {}

/** How long the browser tests may run for one change: one of some thousand lines would keep the
 * machine at it for a day. */
export const LONGEST_BROWSER_MS = 60 * 60_000;
const TIME_IS_UP = 'Symbiote stops after an hour of browser tests.';

export type BrowserTests = ReturnType<typeof browserTests>;
type OnEnd = (id: number, end: UnitResult) => void;

/** The Playwright of the project in `root`: its program, and the module its tests import. Some have
 * `playwright` alone, which brings its test runner too. */
function playwrightOf(root: string): { cli: string; module: string } | undefined {
  // Up its folders, and nowhere else: NODE_PATH may name Symbiote's own (pnpm's shims set one).
  for (const name of ['@playwright/test', 'playwright'])
    for (let folder = root; ; folder = dirname(folder)) {
      const cli = join(folder, 'node_modules', name, 'cli.js');
      if (existsSync(cli)) return { cli, module: name === 'playwright' ? 'playwright/test' : name };
      if (dirname(folder) === folder) break;
    }
  return undefined;
}

/** The browser tests of one Playwright, in a box whose copy is built with the breaks in it. */
export function browserTests(
  box: Box,
  at: PlaywrightAt,
  { workers, sideBySide, breaks: all, built, signal }: BrowserOptions,
) {
  const root = join(box.copy, at.folder);
  const key = at.folder.replaceAll('/', '-') || 'root';
  const runName = (slot: string) => `browser-${key}-${slot}`;
  const door = join(box.folder, `door-${key}.mjs`);
  const config = posix.join(at.folder, posix.dirname(at.config), CONFIG_NAME);
  const playwright = playwrightOf(root);
  const byId = new Map(all.map((b) => [b.id, b]));
  /** Runs side by side, each with a server of its own. */
  const slots = sideBySide ? workers : 1;
  /** Its server's own command ran once, whole: what it builds stands there for the runs after. */
  let isBuilt = false;
  /** That command builds the app, and is not only its server. */
  let builds = false;
  /** How long it took until the first test. */
  let startMs = 0;
  /** Runs have files of their own: what is broken, and what runs beside others. */
  let isApart = false;
  /** The app is made and started anew with the breaks of a run on. */
  let isMade = false;
  let tests: BrowserTest[] = [];
  const inTurns = turns(box.isShort);
  let reached = new Map<number, Reach>();
  /** The breaks that ran as the server's own command built the app. */
  let ranThere = new Set<number>();
  /** The breaks that the app in some files was made with, by whose files they are; `''` the copy. */
  const madeWith = new Map<string, string>();
  let isBreaks = heard(alone);

  /** What the runs load, in the box and beside the project's configuration. */
  async function prepare(): Promise<void> {
    writeFileSync(door, DOOR);
    const own = posix.basename(at.config);
    await box.write(new Map([[config, playwrightConfig(own, playwright?.module)]]));
    isBreaks = heard(alone);
  }

  async function apart<T>(task: () => Promise<T>): Promise<T> {
    isApart = true;
    try {
      return await task();
    } finally {
      isApart = false;
      await box.dropFiles();
      for (const name of madeWith.keys()) if (name !== '') madeWith.delete(name);
    }
  }

  /** A run. What fails while memory runs out says nothing, for it may be others that took it: it goes
   * again alone, with half the browsers, and what it says then stands. What fails with nothing
   * broken is tried again anyway. */
  async function attempt(slot: string, asked: Attempt): Promise<Outcome> {
    const run = await inTurns.beside(() => runOnce(slot, asked));
    const isWhole = run.error === undefined && (asked.tests === 'all' || run.failed.length === 0);
    if (!run.isShort || isWhole) return run;
    const fewer = Math.max(1, Math.floor(asked.workers / 2));
    return inTurns.alone(() => runOnce(slot, { ...asked, workers: fewer }));
  }

  async function runOnce(slot: string, asked: Attempt): Promise<Outcome> {
    const { on, tests: some, workers: count, notes, stop, each, until, onOutput } = asked;
    if (!playwright)
      return {
        ...{ tests: [], failed: [], notes: [], isShort: false },
        error: 'Playwright is not installed in the project.',
      };
    const wanted = isMade ? on.join('-') : '';
    const name = runName(wanted === '' ? slot : `with-${wanted}`);
    const files = isApart && (await box.ownFiles(name)) ? name : '';
    const stands = madeWith.get(files) ?? madeWith.get('') ?? '';
    // To know which of several breaks ran, all of it runs again: one may hide another.
    const anew = wanted !== stands || (wanted !== '' && notes === true);
    const isBuilds = (id: number) => built?.ran.has(id) === true && !(builds && ranThere.has(id));
    const again = anew && (wanted === '' || on.some(isBuilds)) ? built : undefined;
    const out = box.out(name);
    const report = join(out, 'report.json');
    rmSync(report, { force: true });
    const folder = join(out, 'notes');
    if (notes) {
      rmSync(folder, { recursive: true, force: true });
      mkdirSync(folder);
    }
    const before = box.shortages();
    const known = some === 'all' ? [] : some;
    const longest = Math.max(0, ...known.map((t) => t.ms));
    const sum = known.reduce((ms, t) => ms + t.ms, 0);
    const run = box.start(
      name,
      [
        ...(again ? ['sh', '-c', `(cd "$1" && ${again.command}) && shift && exec "$@"`, 'sh'] : []),
        ...(again ? [box.copy] : []),
        ...[process.execPath, playwright.cli, 'test', '--config', join(box.copy, config)],
        `--workers=${count}`,
        ...(stop ? ['-x'] : []),
        ...new Set(known.map((t) => `/${escaped(t.path)}:${t.line}`)),
      ],
      {
        cwd: root,
        env: {
          ...at.env,
          SYMBIOTE_BREAK: [...(notes ? [0] : []), ...on].join('_') || 'off',
          SYMBIOTE_BREAK_REPORT: report,
          SYMBIOTE_BREAK_OUT: join(out, 'results'),
          NODE_OPTIONS:
            `${at.env?.NODE_OPTIONS ?? process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(door).href}`.trim(),
          ...(each ? { SYMBIOTE_BREAK_EACH: '1' } : {}),
          ...(notes ? { SYMBIOTE_BREAK_DOOR: folder } : {}),
          ...(isBuilt && !anew ? { SYMBIOTE_BREAK_BUILT: '1' } : {}),
          // What waits for something broken waits in vain: a test has five times its own time.
          ...(some === 'all' ? {} : { SYMBIOTE_BREAK_LIMIT: String(10_000 + 5 * longest) }),
        },
        ...(some === 'all'
          ? until === undefined
            ? {}
            : { timeoutMs: Math.max(0, until - Date.now()) }
          : {
              timeoutMs:
                90_000 +
                (6 * sum + 10_000 * known.length) / count +
                (anew ? 5 * (startMs + (again?.ms ?? 0)) : 0),
            }),
        ...(onOutput ? { onOutput } : {}),
      },
    );
    const { output, isLate } = await run.done;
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
    if (anew) madeWith.set(files, error === undefined ? wanted : '?');
    return {
      tests: read?.tests ?? [],
      failed: ran.filter((t) => t.state === 'failed'),
      notes: notes ? notesIn(folder) : [],
      ...(error === undefined ? {} : { error: error || 'They never end.' }),
      ...(isLate ? { isLate } : {}),
      isShort: box.shortages() > before,
    };
  }

  /** Every test once with nothing broken: the project's own result, and which test reaches what.
   * With a `why` nothing can be broken under them. */
  async function base(
    onProgress?: (done: number, of: number) => void,
    until?: number,
  ): Promise<BrowserRun> {
    await prepare();
    const from = Date.now();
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
    if (run.error !== undefined)
      return { tests: 0, failed: [], why: run.isLate ? TIME_IS_UP : run.error };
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
    const marks = join(box.out(runName('base')), 'notes');
    reached = reachedBy(tests, run.notes);
    builds = existsSync(join(marks, BUILDS_NAME));
    startMs = Math.max(0, Math.min(...tests.filter((t) => t.from > 0).map((t) => t.from)) - from);
    ranThere = new Set([...reached].filter(([, { made }]) => made.length > 0).map(([id]) => id));
    // A page that the project's build makes: which of the tests open it, nothing says.
    for (const id of built?.ran ?? [])
      reached.set(id, { tests: reached.get(id)?.tests ?? [], made: tests });
    const lacking = tests.filter((t) => t.lacking).length;
    const count = tests.filter((t) => t.state !== 'skipped').length;
    return {
      tests: count,
      failed: tests
        .filter((t) => t.state === 'failed')
        .map(({ name, path, line, said }) => ({ name, path, line, ...(said ? { said } : {}) })),
      ...(lacking > 0 ? { lacking } : {}),
      // No page came by a server with the door in it: what none noted may be reached all the same.
      ...(existsSync(join(marks, PAGES_NAME)) || lacking > 0
        ? {}
        : { why: 'Symbiote cannot see which code their pages run.' }),
    };
  }

  /** The tests that a break is tried under, the likeliest to notice it first: the change's own,
   * those that reach much of its file, the quick ones. */
  function ranked(id: number, own: ReadonlySet<string>): BrowserTest[] {
    const path = byId.get(id)?.path;
    const near = all.filter((b) => b.path === path && reached.has(b.id));
    const share = (test: BrowserTest) =>
      near.filter((b) => reached.get(b.id)?.tests.includes(test)).length / Math.max(1, near.length);
    const rank = (test: BrowserTest) =>
      ((test.ms + 2_000) * (own.has(test.path) ? 0.3 : 1)) / (0.1 + share(test));
    return ((isMade ? reached.get(id)?.made : reached.get(id)?.tests) ?? [])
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
    { own = new Set(), waves = [3, 9], until = Infinity, onEnd }: Trying,
  ): Promise<void> {
    const inTime = () => {
      if (Date.now() >= until) throw new NoMore(TIME_IS_UP);
    };
    const alone = waves.reduce((sum, n) => sum + n, 0);
    /** What has no end yet: the tests that ran on each, and did not notice it. */
    const left = new Map(ids.map((id) => [id, new Set<string>()]));
    /** What runs as the app is made has a second turn, on one made with it. That takes the whole
     * machine: one run at a time, and as few as can be. */
    async function turn(): Promise<void> {
      const reach = new Map([...left.keys()].map((id) => [id, ranked(id, own)]));
      const testsOf = (id: number) => reach.get(id) ?? [];
      const end = (id: number, by?: UnitResult) => {
        const { tests: during = [], made = [] } = reached.get(id) ?? {};
        const ran = new Set([...(left.get(id) ?? []), ...testsOf(id).map((t) => t.key)]);
        left.set(id, ran);
        if (!by && !isMade && made.length > 0) return;
        left.delete(id);
        const state = during.length + made.length > 0 ? 'open' : 'unrun';
        onEnd(id, by ?? { state, tests: ran.size });
      };
      const cost = (id: number) =>
        testsOf(id)
          .slice(0, alone)
          .reduce((sum, t) => sum + t.ms, 0);
      const queue: number[] = [];
      for (const id of [...left.keys()])
        if (testsOf(id).length > 0) queue.push(id);
        else end(id);
      queue.sort((a, b) => cost(b) - cost(a));
      /** Which of its tests each break has not been tried under yet. */
      const later = new Map<number, readonly BrowserTest[]>();
      const slotsNow = isMade ? 1 : slots;
      await inTurn(queue, slotsNow, async (id, slot) => {
        const isNew = left.get(id)?.size === 0;
        let from = 0;
        for (const size of isMade ? (isNew && alone > 0 ? [alone] : []) : waves) {
          inTime();
          const by = await noticed(slot, id, testsOf(id).slice(from, from + size));
          if (by) return end(id, by);
          from += size;
        }
        if (testsOf(id).length <= from) end(id);
        else later.set(id, testsOf(id).slice(from));
      });
      await together(later, {
        slots: slotsNow,
        run: (group, asked) => {
          inTime();
          return groupRun(group, asked);
        },
        noticed: (id, asked, slot) => noticed(slot, id, asked),
        end,
      });
    }
    await turn();
    isMade = true;
    try {
      await turn();
    } finally {
      isMade = false;
    }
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
    const by = reachedBy(run.tests, run.notes);
    const keys = ({ tests, made }: Reach) =>
      new Set((isMade ? [...tests, ...made] : tests).map((t) => t.key));
    return {
      passed: run.tests.filter((t) => t.state === 'passed'),
      failed: run.failed,
      reached: new Map([...by].map(([id, reach]) => [id, keys(reach)])),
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
      const count = isMade ? workers : 1;
      const run = await attempt(slot, { on: [id], tests: left, workers: count, stop: true });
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
    madeWith.clear();
    if (first !== undefined) await tryFile(first, '0');
    isBuilt = true;
    await apart(() => inTurn(files, slots, tryFile));
    return passed;
  }

  return { base, breaks, passing, tests: () => tests };
}

/** What the workers noted in a folder, a file each. */
function notesIn(folder: string): Notes {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.txt'))
    .map((name) => ({ who: name.slice(0, -4), text: readFileSync(join(folder, name), 'utf8') }));
}

const escaped = (path: string) => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
