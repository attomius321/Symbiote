// To Check (V120): a change whose code Symbiote broke on purpose, one small slip at a time, and what
// no test noticed. What `symbiote to-check` and `symbiote view` answer and the viewer reads. Types only.

/** Where a change's check is. */
export type ToCheckState =
  /** Nobody asked for it yet. */
  | 'idle'
  /** It waits for another check, a merge or Hive to end. */
  | 'waiting'
  | 'running'
  /** It could not be made: `why`. */
  | 'failed'
  | 'done'
  /** There can be none here: no sandbox, no Vitest, no code changed. `why` says which. */
  | 'off';

/** What a running check does. */
export type ToCheckStep =
  /** The copy, and its packages. */
  | 'copy'
  /** The project's own type check, before anything is broken. */
  | 'types'
  /** The unit tests that reach the change, nothing broken. */
  | 'unit'
  /** Each break under its unit tests. */
  | 'breaks'
  /** The app built, and its browser tests, nothing broken. */
  | 'browser'
  /** What is left, under its browser tests. */
  | 'browser-breaks'
  /** The change's new tests on the code as it was. */
  | 'old-code';

export interface ToCheckAnswer {
  state: ToCheckState;
  why?: string;
  /** While it runs: the step, how much of it is done where that is counted, and since when. */
  step?: ToCheckStep;
  count?: { done: number; of: number };
  since?: string;
  /** Once Symbiote gave the list to its agent (decision 1308): it is at it now, or it has other
   * commits since, and this is no longer the last word. */
  agent?: 'working' | 'moved';
  /** Once it is done. */
  result?: ToCheckResult;
}

/** What `symbiote/config.json` says of checks (decision 1311), and what this machine lacks. */
export interface ToCheckSetting {
  /** `review.check`: an agent's change is checked by itself once it is done. */
  check: boolean;
  /** `review.agentFirst`: what no test holds goes to the agent before the person. */
  agentFirst: boolean;
  /** Why no change can be checked here: no sandbox. */
  why?: string;
}

/** Either switch, or both. */
export type ToCheckSettingChange = Partial<Pick<ToCheckSetting, 'check' | 'agentFirst'>>;

export interface ToCheckResult {
  /** The two commits, whole. */
  base: string;
  head: string;
  /** When it ended, and how long it took. */
  at: string;
  ms: number;
  lines: CheckLines;
  places: CheckPlace[];
  /** What older tests expect now that they did not before. */
  expectations: ChangedExpectation[];
  /** A hash of that: the person's answer to it holds while it is the same. */
  expected: string;
  tests: NewTest[];
  facts: CheckFacts;
}

/** The changed lines of code. */
export interface CheckLines {
  /** Broken, and no test failed; and all the code of a function where nobody notices any of it. */
  check: number;
  /** Broken, and a test failed or the compiler refused it. */
  held: number;
  /** Nothing to break: words, types, looks, brackets. */
  quiet: number;
}

/** One place to look at: broken code that no test noticed. */
export interface CheckPlace {
  /** The same place in the next round has the same id, wherever its lines went. */
  id: string;
  path: string;
  /** The function, a method with its class; absent at a file's top level. */
  name?: string;
  /** The lines broken, 1-based, in the head's file; of a function all of it, its first line marked. */
  from: number;
  to: number;
  /** The lines worth showing round them. */
  around: [number, number];
  /** How many changed lines it stands for: its share of `CheckLines.check`, which the places' add up
   * to. */
  lines: number;
  /** Its code in a few words: a list's row. */
  gist: string;
  tries: CheckTry[];
  marks: CheckMark[];
  /** The code round it, as a hash: an answer holds while it is the same. */
  hash: string;
  /** A whole function: nobody notices when it does nothing. */
  function?: true;
  /** A whole file that no test runs: `from` to `to` are its first and last changed line. */
  file?: true;
  /** Only the unit tests had their say: a browser test that was not tried may well notice. */
  unit?: true;
  /** Some tests had no say: they fail with nothing broken, or did not run here. One may well notice. */
  silent?: true;
  /** The test files among those that use its file, by what they import, the nearest first. */
  absent?: string[];
  /** Its agent was asked for a test here, and ended its turn since (decision 1308). */
  asked?: true;
  /** Why it needs none, in the agent's words. */
  reason?: string;
}

/** What Symbiote did at a place, and how many tests ran on it; none of them failed. */
export interface CheckTry {
  code: string;
  said: string;
  tests: number;
}

/** Broken code on a line: its columns, from 0, the end not in it. */
export interface CheckMark {
  line: number;
  from: number;
  to: number;
}

/** Where a test stands. */
export interface TestPlace {
  /** Its title, with the blocks round it: `Settings › saves`. */
  name: string;
  path: string;
  line: number;
}

/** An expectation of tests that were there before, as one small difference. */
export interface ChangedExpectation {
  /** It is expected no more, and nothing in its place. */
  gone?: true;
  parts: { kind: 'same' | 'old' | 'new'; text: string }[];
  /** The tests whose expectation changed this way. */
  tests: TestPlace[];
}

/** A constant, a helper, a hook or a mock of tests that were there before: by its name. */
export interface ChangedHelper extends TestPlace {
  /** It is there no more: its place is the base's. */
  gone?: true;
}

export interface NewTest extends TestPlace {
  /** Whether it fails on the code as it was; absent when it could not be tried there. */
  failsOnOld?: boolean;
}

/** A test that failed with nothing broken, and what it said. */
export interface FailedTest extends TestPlace {
  said?: string;
}

/** Tests as they ran with nothing broken. */
export interface TestRun {
  tests: number;
  /** Those that failed. */
  failed: FailedTest[];
  /** Files whose tests did not run: they do not load here. Absent: none. */
  unloaded?: { path: string; why: string }[];
  /** Files that were left out because they never end: they wait for what is not here. */
  endless?: string[];
  /** How many more files were left out: Vitest runs them outside Node, such as in a browser. */
  apart?: number;
  /** Why they do not run here, all or one of several suites: nothing was broken under these. */
  why?: string;
}

/** The browser tests; `why` also where which of them runs what is not known. */
export interface BrowserRun extends TestRun {
  /** How many did not run: the browser they need is not installed. */
  lacking?: number;
}

/** Code at a line, in a few words. */
export interface CodeSite {
  path: string;
  line: number;
  code: string;
}

/** What Symbiote saw itself: never what an agent says. */
export interface CheckFacts {
  unit: TestRun;
  /** Absent: the project has no Playwright. */
  browser?: BrowserRun;
  /** The project's own type check; absent: it has none. */
  types?: {
    command: string;
    ok: boolean;
    output?: string;
    /** It ended before it said anything of the types. */
    broken?: true;
  };
  /** Older tests taken out, and those switched off. */
  removed: TestPlace[];
  off: TestPlace[];
  /** Tests and blocks that have `only` now: the others do not run. */
  only: TestPlace[];
  /** Files that say which tests run and how, what types must be and what lint looks at, changed. */
  settings: { path: string; gone?: true }[];
  /** Older tests that do something else now, and expect the same. */
  steps: TestPlace[];
  /** What older tests share that is another one now. */
  helpers: ChangedHelper[];
  /** Changed files that older tests read or compare with, and that Symbiote does not: data, pictures. */
  data: string[];
  /** New functions that are another one's copy. */
  copies: (CodeSite & { of: CodeSite })[];
  /** New exports that nothing uses; `tests`: but for tests. */
  unused: (CodeSite & { tests?: true })[];
  /** New rings of files that import each other. */
  cycles: string[][];
  /** Packages the change adds, by the name in `package.json`. */
  packages: string[];
  /** New code that deletes files, starts programs, ends them, calls the network, or asks whether it
   * runs in a test. */
  reaches: (CodeSite & { kind: 'deletes' | 'runs' | 'ends' | 'network' | 'tests' })[];
  /** A type or lint check switched off for a line. */
  silenced: CodeSite[];
  /** Changed lines of files Symbiote does not break: styles, and code in other languages. */
  unread: { path: string; lines: number }[];
}
