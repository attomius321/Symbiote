// `symbiote to-check` (V120): a change broken on purpose, one small slip at a time, in a copy of the
// project, and what none of its tests noticed: the code worth a person's eyes. Everything it says it
// saw itself.
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import {
  breakFile,
  checkPlaces,
  refusedBreaks,
  SymbioteError,
  type BrokenFile,
  type BrowserRun,
  type CheckFacts,
  type GitRepo,
  type NewTest,
  type TestPlace,
  type TestRun,
  type ToCheckAnswer,
  type ToCheckResult,
} from '@symbiote/core';
import { openBox, type Box } from './to-check-box.js';
import { browserTests, LONGEST_BROWSER_MS, type BrowserTests } from './to-check-browser.js';
import { forgetPackages, installPackages } from './to-check-install.js';
import { runOnOldCode, type OldCodeRun } from './to-check-old.js';
import { PRELUDE } from './to-check-planted.js';
import {
  buildApp,
  buildUnchecked,
  checkTypes,
  NoCheck,
  projectCommands,
  lastLines,
  type BuiltApp,
} from './to-check-project.js';
import { readChange, type ChangeRead } from './to-check-read.js';
import type { BrowserTest } from './to-check-report.js';
import {
  playwrightsIn,
  suiteName,
  vitestsIn,
  whyNoVitest,
  type VitestAt,
} from './to-check-suites.js';
import { apartWords, endlessWords } from './to-check-text.js';
import {
  isSound,
  unitTests,
  type UnitFile,
  type UnitResult,
  type UnitUsers,
} from './to-check-unit.js';

/** Where a running check is. */
export type ToCheckProgress = Required<Pick<ToCheckAnswer, 'step'>> & Pick<ToCheckAnswer, 'count'>;

export interface ToCheckRequest {
  repo: GitRepo;
  /** The two commits, whole. */
  base: string;
  head: string;
  /** Its box: the copy, kept from one check to the next, and what its runs write. */
  folder: string;
  env: Readonly<Record<string, string | undefined>>;
  /** bubblewrap; without it what is broken runs unconfined. */
  bwrap?: string;
  /** False: the unit tests alone. */
  browser?: boolean;
  /** How many tests run at once, and how many browsers; else what the machine has room for. */
  workers?: number;
  browsers?: number;
  /** How long the unit tests wait for one of their files to end (tests). */
  silentMs?: number;
  signal?: AbortSignal;
  onProgress?: (progress: ToCheckProgress) => void;
  /** Puts the packages in the copy, in place of the project's own command (tests). */
  install?: (copy: string) => Promise<void>;
}

/** Breaks `head`'s changes of `base` and says what no test noticed. */
export async function toCheck(request: ToCheckRequest): Promise<ToCheckResult> {
  const { repo, base, head, signal } = request;
  const started = Date.now();
  const change = await readChange(repo, base, head);
  const answer = ({ ran, change, ...found }: Checked): ToCheckResult => ({
    base,
    head,
    at: new Date().toISOString(),
    ms: Date.now() - started,
    ...found,
    expectations: change.expectations,
    expected: hashOf(change.expectations.map(({ gone, parts }) => [gone, parts])),
    facts: { ...ran, ...change.facts },
  });
  // Words, looks and configuration: nothing to break, and no test the change is about.
  if (change.broken.length === 0 && change.tests.size === 0) {
    const nothing = { places: [], lines: { check: 0, held: 0, quiet: 0 }, tests: [] };
    return answer({ ...nothing, change, ran: { unit: { tests: 0, failed: [] } } });
  }
  const vitests = vitestsIn(change.files, change.read);
  if (vitests.length === 0)
    throw new NoCheck(
      `Symbiote breaks code under Vitest’s tests. ${whyNoVitest(change.files, change.read)}`,
    );
  const box = await openBox(repo, request.folder, request);
  const { stop } = box;
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const checked = await inBox(request, box, change, vitests);
    if (isLame(checked.ran, request)) forgetPackages(box);
    return answer(checked);
  } catch (error) {
    if (!signal?.aborted && !(error instanceof NoCheck)) forgetPackages(box);
    throw error;
  } finally {
    signal?.removeEventListener('abort', stop);
    stop();
  }
}

/** Whether something did not start or load: for want of a package, it may be. */
const isLame = ({ unit, browser }: Checked['ran'], asked: ToCheckRequest) =>
  unit.unloaded !== undefined ||
  unit.why !== undefined ||
  (asked.browser !== false && browser?.why !== undefined && browser.tests === 0);

/** What a check finds by running the change. */
type Checked = Pick<ToCheckResult, 'places' | 'lines' | 'tests'> & {
  ran: Pick<CheckFacts, 'unit' | 'browser' | 'types'>;
  /** The change as it is read once the project has said which files are its tests. */
  change: ChangeRead;
};

async function inBox(
  request: ToCheckRequest,
  box: Box,
  read: ChangeRead,
  vitests: readonly VitestAt[],
): Promise<Checked> {
  const { repo, base, head, signal, onProgress, install } = request;
  const { copy } = box;
  const workers = request.workers ?? room(0.7, 8);
  const stopped = signal ? { signal } : {};
  const say = (step: ToCheckProgress['step'], done?: number, of?: number) => {
    signal?.throwIfAborted();
    const count = done === undefined || of === undefined ? {} : { count: { done, of } };
    onProgress?.({ step, ...count });
  };
  say('copy');
  if (install) {
    await box.checkout(head);
    await install(copy);
  } else await installPackages(box, { repo, base, head, env: request.env, ...stopped });
  let change = read;
  const commands = await projectCommands(change);
  if (commands.types) say('types');
  const types = await checkTypes(box, commands);
  signal?.throwIfAborted();

  const { files: all, texts } = breakAll(change);
  await box.write(texts);
  let files = all;
  const breaks = () => files.flatMap((f) => f.breaks);
  /** A file that the project ran as a test is one, whatever its name: none of the code to break,
   * unless it is code with tests of its own. */
  const own = new Set<string>();
  const learn = async (ran: ReadonlySet<string>) => {
    const found = files.filter(({ path }) => ran.has(path) && !own.has(path));
    if (found.length === 0) return;
    for (const { path } of found) own.add(path);
    change = await readChange(repo, base, head, own);
    const code = new Set(change.broken.map(({ path }) => path));
    files = files.filter(({ path }) => code.has(path));
  };
  const ends = new Map<number, UnitResult>();
  const left = () =>
    breaks()
      .map((b) => b.id)
      .filter((id) => ends.get(id)?.state !== 'held');
  const end = (id: number, result: UnitResult) => ends.set(id, together(ends.get(id), result));
  /** The TypeScript configurations that tell the build not to check. */
  let configs: readonly string[] = [];
  const buildBroken = async (): Promise<BuiltApp | undefined> => {
    if (!commands.build) return undefined;
    configs = await buildUnchecked(box, change.files);
    return buildApp(box, commands.build);
  };
  /** The project built with the breaks in it, once, if it builds anything. */
  let building: ReturnType<typeof buildBroken> | undefined;
  const build = () => (building ??= buildBroken());

  const played = playwrightsIn(change.files, change.read);
  const unit: TestRun = { tests: 0, failed: [] };
  const units: OldCodeRun['units'][number][] = [];
  let unitsBuild = false;
  const unheard = unheardTests();
  const { silentMs } = request;
  const limits = silentMs === undefined ? {} : { silentMs };
  for (const at of vitests) {
    const tests = unitTests(box, at, { workers, ...limits, ...stopped });
    const all = () => ({
      onProgress: (done: number, of: number) => say('unit', done, of),
      broken: files.map((f) => f.path),
      configs,
    });
    say('unit');
    let { run, files: loaded, users } = await tests.base(all());
    // Some projects' tests need what the project builds, their Vitest too, and there is nothing
    // built in a copy.
    const isWhole = () => run.why === undefined && !run.unloaded;
    if (!(isWhole() && run.failed.length === 0) && !building && commands.build) {
      const why = whyNotBuilt(await build());
      // What did not load may want a part that was built. Tests that fail want something else then.
      if (why === undefined || !isWhole()) {
        unitsBuild = true;
        ({ run, files: loaded, users } = await tests.base(all()));
        if (why !== undefined && !isWhole()) run.why = [run.why, why].filter(Boolean).join('\n');
      }
    }
    unheard.add(loaded, users);
    add(unit, run, vitests.length > 1 ? suiteName(at) : undefined);
    const ran = new Set(loaded.map((f) => f.path));
    await learn(ran);
    // Code with tests of its own cannot be put on the old code: it is what changed.
    const fresh = pathsOf(change.fresh).filter((path) => ran.has(path) && change.tests.has(path));
    units.push({ at, files: fresh });
    const asked = left();
    if (asked.length === 0) continue;
    let done = 0;
    say('breaks', done, asked.length);
    const onDone = () => say('breaks', ++done, asked.length);
    const found = await tests.breaks(asked, { own: change.tests, onDone });
    for (const [id, result] of found) end(id, result);
  }

  if (played.length === 0 || request.browser === false) mustPass(unit);

  // What the compiler refuses cannot be written by a slip.
  const open = new Set(left());
  for (const id of refusedBreaks(copy, files, (id) => open.has(id)))
    end(id, { state: 'held', tests: 0, refused: true });

  const browsers: { tests: BrowserTests; fresh: BrowserTest[] }[] = [];
  let browser: BrowserRun | undefined;
  if (played.length > 0) browser = { tests: 0, failed: [] };
  if (browser && request.browser === false) browser.why = 'They were not asked for.';
  else if (browser) {
    say('browser');
    const built = await build();
    const why = whyNotBuilt(built);
    if (why !== undefined) browser.why = why;
    const until = Date.now() + LONGEST_BROWSER_MS;
    for (const at of why === undefined ? played : []) {
      const tests = browserTests(box, at, {
        workers: request.browsers ?? room(1.2, 5),
        sideBySide: request.bwrap !== undefined,
        breaks: breaks(),
        ...(built ? { built } : {}),
        ...stopped,
      });
      const run = await tests.base((done, of) => say('browser', done, of), until);
      await learn(new Set(tests.tests().map((t) => t.path)));
      const fresh = tests.tests().filter((t) => change.fresh.some((f) => isAt(f, t)));
      browsers.push({ tests, fresh });
      const asked = left();
      let done = 0;
      if (run.why === undefined && asked.length > 0) {
        say('browser-breaks', done, asked.length);
        run.why = await tests.breaks(asked, {
          own: change.tests,
          until,
          onEnd: (id, result) => {
            end(id, result);
            say('browser-breaks', ++done, asked.length);
          },
        });
      }
      if (run.lacking) browser.lacking = (browser.lacking ?? 0) + run.lacking;
      add(browser, run, played.length > 1 ? at.folder || at.config : undefined);
    }
  }
  mustPass(unit, browser);

  const partly = browser?.why !== undefined || (browser?.lacking ?? 0) > 0;
  const silent = hasSilent(unit) || (!partly && browser !== undefined && hasSilent(browser));
  const absent = unheard.byFile();
  const { places, lines } = checkPlaces(files, ends, { partly, silent, absent });
  let tests: NewTest[] = change.fresh.map(({ name, path, line }) => ({ name, path, line }));
  if (tests.length > 0) {
    say('old-code');
    const built = unitsBuild || browsers.some((b) => b.fresh.length > 0);
    const old = { base, head, change, units, workers, browsers, ...stopped };
    tests = await runOnOldCode(box, {
      ...old,
      ...(built && commands.build ? { build: commands.build } : {}),
    });
  }
  signal?.throwIfAborted();
  const ran = { unit, ...(browser ? { browser } : {}), ...(types ? { types } : {}) };
  return { places, lines, tests, ran, change };
}

const pathsOf = (tests: readonly TestPlace[]) => [...new Set(tests.map((t) => t.path))];

const whyNotBuilt = (built?: BuiltApp) =>
  built && !built.ok
    ? `The project does not build (${built.command}):\n${lastLines(built.output)}`
    : undefined;

/** The test files that use each broken file and had no say, over all suites: one that a suite cannot
 * run may well run in another. */
function unheardTests() {
  const heard = new Set<string>();
  const by = new Map<string, string[]>();
  return {
    add(files: readonly UnitFile[], users: readonly UnitUsers[]) {
      for (const { path, tests } of files) if (tests.some(isSound)) heard.add(path);
      for (const { path, tests } of users) by.set(path, [...(by.get(path) ?? []), ...tests]);
    },
    byFile: () =>
      new Map([...by].map(([path, tests]) => [path, tests.filter((test) => !heard.has(test))])),
  };
}

/** Whether a browser test is one of the change's new ones. */
const isAt = ({ path, line, end }: ChangeRead['fresh'][number], test: BrowserTest) =>
  test.path === path && test.line >= line && test.line <= end;

/** One suite's run to its kind's; `which` it is, of several: the others may well have run. */
function add(to: TestRun, run: TestRun, which?: string): void {
  to.tests += run.tests;
  to.failed.push(...run.failed);
  if (run.unloaded) to.unloaded = [...(to.unloaded ?? []), ...run.unloaded];
  if (run.endless) to.endless = [...(to.endless ?? []), ...run.endless];
  if (run.apart) to.apart = (to.apart ?? 0) + run.apart;
  if (run.why === undefined) return;
  const why = which === undefined ? run.why : `${which}: ${run.why}`;
  to.why = to.why === undefined ? why : `${to.why}\n${why}`;
}

/** Whether some of these tests can say nothing: they fail with nothing broken, or did not run. */
const hasSilent = ({ failed, unloaded, endless, apart, why }: TestRun) =>
  failed.length > 0 || [unloaded, endless, apart, why].some((what) => what !== undefined);

/** Where none of the project's tests passes here nothing is known: that none notices means nothing. */
function mustPass(unit: TestRun, browser?: BrowserRun): void {
  const pass = ({ tests, failed }: TestRun) => tests > failed.length;
  if (pass(unit) || (browser && pass(browser))) return;
  const { unloaded = [] } = unit;
  const [file] = unloaded;
  const files = unloaded.length === 1 ? '1 test file does' : `${unloaded.length} test files do`;
  const fail = (kind: string, { tests, failed: [first] }: TestRun) =>
    first
      ? [
          `${tests} of ${tests} ${kind} ${tests === 1 ? 'test fails' : 'tests fail'}.\n` +
            `${first.name} (${first.path}:${first.line}): ${first.said ?? 'It says nothing.'}`,
        ]
      : [];
  const why = [
    ...fail('unit', unit),
    ...(file ? [`${files} not load.\n${file.path}: ${file.why}`] : []),
    ...(unit.why === undefined ? [] : [unit.why]),
    ...(unit.endless ? [`${endlessWords(unit.endless)}.`] : []),
    ...(unit.apart ? [`${apartWords(unit.apart)}.`] : []),
    ...(browser ? fail('browser', browser) : []),
    ...(browser?.lacking ? ['The browser of its tests is not installed.'] : []),
    ...(browser?.why === undefined ? [] : [browser.why]),
  ];
  // A project may have no test: then none notices anything, and that is the answer.
  if (why.length === 0) return;
  const each = [...new Set(why)].join('\n\n');
  throw new SymbioteError(`None of the project’s tests passes here: ${each}`);
}

/** Every changed line broken, and the text of each file with its breaks in it, all of them off. */
function breakAll({ broken }: ChangeRead): { files: BrokenFile[]; texts: Map<string, string> } {
  let first = 1;
  const texts = new Map<string, string>();
  const files = broken.map(({ path, text, lines }) => {
    const { breaks, text: rewritten } = breakFile(path, text, lines, { first, prelude: PRELUDE });
    first += breaks.length;
    if (breaks.length > 0) texts.set(path, rewritten);
    return { path, text, lines, breaks };
  });
  return { files, texts };
}

/** A break under some tests, then under others. */
function together(before: UnitResult | undefined, end: UnitResult): UnitResult {
  if (!before || end.state === 'held' || before.state === 'unrun') return end;
  if (end.state === 'unrun') return before;
  return { state: 'open', tests: before.tests + end.tests };
}

/** How many runs that take `gigabytes` each the machine has room for, beside what goes on in it. */
function room(gigabytes: number, most: number): number {
  const free = process.availableMemory() / 1024 ** 3 - 1.5;
  const cores = Math.floor(availableParallelism() / 3);
  return Math.max(1, Math.min(most, cores, Math.floor(free / gigabytes)));
}

const hashOf = (value: unknown) =>
  createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 12);
