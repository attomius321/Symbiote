// The browser tests' part of `symbiote to-check` (V120): the project's Playwright, its app built with
// every break in it. All its tests run once with nothing broken; then what no unit test noticed runs
// under the browser tests that reach it: the likeliest few alone, and what is left of the breaks
// together over all the rest, for a group in which nothing fails has none that is noticed.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserRun, CodeBreak } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import { CONFIG_NAME, DOOR, PAGES_NAME, playwrightConfig } from './to-check-planted.js';
import { readReport, type BrowserTest } from './to-check-report.js';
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

/** Breaks to try at once, `most` in a group and no two of one function: the one hides the other. */
export function groupsOf<T extends Pick<CodeBreak, 'path' | 'name'>>(
  breaks: readonly T[],
  most: number,
): T[][] {
  const groups: { names: Set<string>; list: T[] }[] = [];
  for (const b of breaks) {
    const name = `${b.path}\t${b.name ?? ''}`;
    let group = groups.find((g) => g.list.length < most && !g.names.has(name));
    if (!group) groups.push((group = { names: new Set(), list: [] }));
    group.names.add(name);
    group.list.push(b);
  }
  return groups.map((g) => g.list);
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
  const byItself = new Map<string, Promise<Set<string> | null>>();
  const lines = async (test: BrowserTest, slot: string) => {
    const { error, failed } = await alone('off', test, slot);
    if (error !== undefined) return null;
    const before = own.get(test.key);
    return new Set([
      ...(before === undefined ? [] : [before]),
      ...(failed ? [placeOf(failed)] : []),
    ]);
  };
  return async (id: number, test: BrowserTest, slot: string): Promise<boolean> => {
    let asking = byItself.get(test.key);
    if (!asking) byItself.set(test.key, (asking = lines(test, slot)));
    const chance = await asking;
    const at = placeOf(test);
    if (!chance || chance.has(at)) return false;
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
  apart: boolean;
  /** The project's own build ran: its server's command need not. */
  built: boolean;
  breaks: readonly CodeBreak[];
  signal?: AbortSignal;
}

/** One run: its breaks (`off`: none; `note`: none, noting which are reached) and its tests. */
interface Attempt {
  on: readonly number[] | 'off' | 'note';
  tests: readonly BrowserTest[] | 'all';
  workers: number;
  /** Ends it at the first failure. */
  stop?: boolean;
  /** One file's tests run side by side too, whatever the project says: what fails is tried alone. */
  each?: boolean;
  onOutput?: (chunk: string) => void;
}

interface Outcome {
  tests: BrowserTest[];
  failed: BrowserTest[];
  /** No test ran: the app does not start, or the run never ended. */
  error?: string;
}

/** The app does not start with nothing broken in it. */
class NoStart extends Error {}

export type BrowserTests = ReturnType<typeof browserTests>;
type OnEnd = (id: number, end: UnitResult) => void;

/** How many tests a break has alone, in two waves, before it joins a group. */
const WAVES = [3, 9];
const ALONE = WAVES.reduce((sum, n) => sum + n, 0);
/** How many breaks a group has at most. */
const TOGETHER = 12;

/** The browser tests of one Playwright, in a box whose copy is built with the breaks in it. */
export function browserTests(
  box: Box,
  at: PlaywrightAt,
  { workers, apart, built, breaks: all, signal }: BrowserOptions,
) {
  const root = join(box.copy, at.folder);
  const key = at.folder.replaceAll('/', '-') || 'root';
  const out = join(box.folder, 'browser', key);
  const notes = join(out, 'notes');
  const door = join(out, 'door.mjs');
  const config = join(root, posix.dirname(at.config), CONFIG_NAME);
  const byId = new Map(all.map((b) => [b.id, b]));
  /** Runs side by side, each with a server of its own. */
  const slots = apart ? workers : 1;
  let isBuilt = built;
  let tests: BrowserTest[] = [];
  let reached = new Map<number, BrowserTest[]>();
  let isBreaks = heard(alone);

  /** What the runs load, in the box and beside the project's configuration. */
  function prepare(): void {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(notes, { recursive: true });
    writeFileSync(door, DOOR);
    writeFileSync(config, playwrightConfig(posix.basename(at.config)));
    isBreaks = heard(alone);
  }

  async function attempt(slot: string, asked: Attempt): Promise<Outcome> {
    const { on, tests: some, workers: count, stop, each, onOutput } = asked;
    const report = join(out, `${slot}.json`);
    rmSync(report, { force: true });
    const known = some === 'all' ? [] : some;
    const longest = Math.max(0, ...known.map((t) => t.ms));
    const sum = known.reduce((ms, t) => ms + t.ms, 0);
    const cli = createRequire(join(root, 'package.json')).resolve('@playwright/test/cli');
    const run = box.start(
      `browser-${key}-${slot}`,
      [
        ...[process.execPath, cli, 'test', '--config', config, `--workers=${count}`],
        ...(stop ? ['-x'] : []),
        ...new Set(known.map((t) => `/${escaped(t.path)}:${t.line}`)),
      ],
      {
        cwd: root,
        env: {
          SYMBIOTE_BREAK: on === 'off' ? 'off' : on === 'note' ? '0' : on.join('_'),
          SYMBIOTE_BREAK_REPORT: report,
          SYMBIOTE_BREAK_OUT: join(out, slot),
          NODE_OPTIONS:
            `${process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(door).href}`.trim(),
          ...(each ? { SYMBIOTE_BREAK_EACH: '1' } : {}),
          ...(on === 'note' ? { SYMBIOTE_BREAK_DOOR: notes } : {}),
          ...(isBuilt ? { SYMBIOTE_BREAK_BUILT: '1' } : {}),
          // What waits for something broken waits in vain: a test has five times its own time.
          ...(some === 'all' ? {} : { SYMBIOTE_BREAK_LIMIT: String(10_000 + 5 * longest) }),
        },
        ...(some === 'all'
          ? {}
          : { timeoutMs: 90_000 + (6 * sum + 10_000 * known.length) / count }),
        ...(onOutput ? { onOutput } : {}),
      },
    );
    const { output } = await run.done;
    signal?.throwIfAborted();
    const read = readReport(report, box.copy);
    const ran = read?.tests.filter((t) => t.state !== 'skipped') ?? [];
    const said = output.trim().split('\n').slice(-20).join('\n');
    const error =
      ran.length > 0 ? undefined : ((read ? read.errors[0] : said) ?? 'None of them ran.');
    return {
      tests: read?.tests ?? [],
      failed: ran.filter((t) => t.state === 'failed'),
      ...(error === undefined ? {} : { error: error || 'They never end.' }),
    };
  }

  /** Every test once with nothing broken: the project's own result, and which test reaches what.
   * With a `why` nothing can be broken under them. */
  async function base(onProgress?: (done: number, of: number) => void): Promise<BrowserRun> {
    prepare();
    const run = await attempt('base', {
      on: 'note',
      tests: 'all',
      workers,
      onOutput: (chunk) => {
        const [, done, of] = [...chunk.matchAll(/\[(\d+)\/(\d+)\]/g)].at(-1) ?? [];
        if (done && of) onProgress?.(Number(done), Number(of));
      },
    });
    if (run.error !== undefined) return { tests: 0, failed: [], why: run.error };
    isBuilt = true;
    tests = run.tests;
    // What failed once more, a few at a time and without notes: a busy machine starves a sound one.
    if (run.failed.length > 0 && run.failed.length <= 40) {
      const few = { on: 'off', tests: run.failed, workers: Math.min(2, workers) } as const;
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
    const written = readdirSync(notes).filter((name) => name.endsWith('.txt'));
    reached = reachedBy(
      tests,
      written.map((name) => ({
        who: name.slice(0, -4),
        text: readFileSync(join(notes, name), 'utf8'),
      })),
    );
    return {
      tests: tests.filter((t) => t.state !== 'skipped').length,
      failed: tests
        .filter((t) => t.state === 'failed')
        .map(({ name, path, line }) => ({ name, path, line })),
      // No page came by a server with the door in it: what none noted may be reached all the same.
      ...(existsSync(join(notes, PAGES_NAME))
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

  /** Each break under the tests that reach it, told to `onEnd` as it ends; `own` are the test files
   * the change touches. When not all could be tried, why. */
  async function breaks(
    ids: readonly number[],
    { own = new Set(), onEnd }: { own?: ReadonlySet<string>; onEnd: OnEnd },
  ): Promise<string | undefined> {
    try {
      await each(ids, own, onEnd);
      return undefined;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof NoStart) return error.message;
      throw error;
    }
  }

  async function each(ids: readonly number[], own: ReadonlySet<string>, end: OnEnd): Promise<void> {
    const reach = new Map(ids.map((id) => [id, ranked(id, own)]));
    const testsOf = (id: number) => reach.get(id) ?? [];
    const queue = ids.filter((id) => {
      if (testsOf(id).length > 0) return true;
      end(id, { state: reached.has(id) ? 'open' : 'unrun', tests: 0 });
      return false;
    });
    const cost = (id: number) =>
      testsOf(id)
        .slice(0, ALONE)
        .reduce((sum, t) => sum + t.ms, 0);
    queue.sort((a, b) => cost(b) - cost(a));
    const later: number[] = [];
    await inTurn(queue, slots, async (id, slot) => {
      let from = 0;
      for (const size of WAVES) {
        const by = await noticed(slot, id, testsOf(id).slice(from, from + size));
        if (by) return end(id, by);
        from += size;
      }
      if (testsOf(id).length <= from) end(id, { state: 'open', tests: testsOf(id).length });
      else later.push(id);
    });
    const rest = later.flatMap((id) => byId.get(id) ?? []);
    for (const group of groupsOf(rest, TOGETHER))
      await together(
        new Map(group.map(({ id }) => [id, new Set(testsOf(id).slice(ALONE))])),
        (id, by) => end(id, by ?? { state: 'open', tests: testsOf(id).length }),
      );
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
      if (!test || (!failed && !(await starts(slot, test)))) throw new NoStart(run.error);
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
      const run = await attempt(slot, { on: 'off', tests: [test], workers: 1 });
      if (run.error === undefined) return true;
    }
    return false;
  }

  /** One test alone, with a break in it or nothing broken. */
  async function alone(...[on, test, slot]: Parameters<Alone>): ReturnType<Alone> {
    const run = await attempt(slot, {
      on: on === 'off' ? on : [on],
      tests: [test],
      workers: 1,
    });
    const [failed] = run.failed;
    return {
      ...(failed ? { failed } : {}),
      ...(run.error === undefined ? {} : { error: run.error }),
    };
  }

  /** Breaks tried at once, each with the tests left to it. Where none fails, none is noticed; a
   * failure is put to each break its test reaches, and what failed runs again without those it
   * belongs to. */
  async function together(
    reach: ReadonlyMap<number, ReadonlySet<BrowserTest>>,
    end: (id: number, by?: UnitResult) => void,
  ): Promise<void> {
    let members = [...reach.keys()];
    let asked = [...new Set(members.flatMap((id) => [...(reach.get(id) ?? [])]))];
    while (members.length > 0 && asked.length > 0) {
      const run = await attempt('group', { on: members, tests: asked, workers, each: true });
      const failed = new Set(run.failed.map((t) => t.key));
      if (failed.size === 0 && run.error === undefined) break;
      const held = new Set<number>();
      await inTurn(members, slots, async (id, slot) => {
        const mine = [...(reach.get(id) ?? [])];
        // An app that does not start says nothing of which: each break then runs all of its own.
        const some = run.error === undefined ? mine.filter((t) => failed.has(t.key)) : mine;
        const by = await noticed(slot, id, some);
        if (!by) return;
        held.add(id);
        end(id, by);
      });
      members = members.filter((id) => !held.has(id));
      if (held.size === 0 || run.error !== undefined) break;
      asked = asked.filter((t) => failed.has(t.key) && members.some((id) => reach.get(id)?.has(t)));
    }
    for (const id of members) end(id);
  }

  /** Tests of the base run, tried on other code in the copy, a file at a time: whether each passes
   * there, by its key. One that could not be tried is not in it. */
  async function passing(asked: readonly BrowserTest[]): Promise<Map<string, boolean>> {
    prepare();
    const passed = new Map<string, boolean>();
    await inTurn([...new Set(asked.map((t) => t.path))], slots, async (path, slot) => {
      const mine = asked.filter((t) => t.path === path);
      const run = await attempt(slot, { on: 'off', tests: mine, workers: 1 });
      for (const { key, state } of run.tests)
        if (state !== 'skipped') passed.set(key, state === 'passed');
      // What it imports of the change is not there yet.
      if (/Cannot find module '?[./]|not provide an export/.test(run.error ?? ''))
        for (const { key } of mine) passed.set(key, false);
    });
    return passed;
  }

  return { base, breaks, passing, tests: () => tests };
}

/** Runs `task` for each of `list`, `count` at a time, each with the name of its slot. One that fails
 * ends them all, once those that run have ended. */
async function inTurn<T>(
  list: readonly T[],
  count: number,
  task: (item: T, slot: string) => Promise<void>,
): Promise<void> {
  const queue = [...list];
  const ends = await Promise.allSettled(
    Array.from({ length: Math.min(count, queue.length) }, async (_, i) => {
      try {
        for (let item = queue.shift(); item !== undefined; item = queue.shift())
          await task(item, String(i));
      } catch (error) {
        queue.length = 0;
        throw error;
      }
    }),
  );
  const failed = ends.find((end) => end.status === 'rejected');
  if (failed) throw failed.reason;
}

const escaped = (path: string) => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
