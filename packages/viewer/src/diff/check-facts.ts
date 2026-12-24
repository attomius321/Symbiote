// What Symbiote checked of a change by itself (V120, decision 1307), in words for the inspector: what
// is wrong first, then what deserves a look or was not checked, then what is well. Never what an
// agent says. And what a check that goes on does now. Pure: `test/check-facts.test.ts`.
import type {
  BrowserRun,
  ChangedHelper,
  CodeSite,
  TestPlace,
  TestRun,
  ToCheckAnswer,
  ToCheckResult,
  ToCheckStep,
} from '@symbiote/core';
import { plural } from '../ui/plural.js';
import type { Anchor } from './comments.js';
import { fileName, fileNames } from './to-check.js';

export interface CheckFact {
  /** Wrong; not wrong, but worth a look, or not checked; well. */
  tone: 'error' | 'idle' | 'ok';
  words: string;
  /** One line more of it. */
  note?: string;
  /** That line is code: a compiler's words, files. */
  code?: true;
  tip?: string;
  /** Where it is, a link to each. */
  sites?: CheckSite[];
  /** It is said on the page: this item has it. */
  item?: 'new';
}

export interface CheckSite {
  words: string;
  /** The words are code. */
  code?: true;
  tip?: string;
  at: Pick<Anchor, 'side' | 'path' | 'line'>;
}

const count = (n: number) => n.toLocaleString('en-US');
const firstLine = (text: string) => text.split('\n')[0] ?? '';

/** Tests by their names, with the file where several have one. */
function testSites(side: 'base' | 'head', tests: readonly TestPlace[]): CheckSite[] {
  const isShared = (name: string) => tests.filter((test) => test.name === name).length > 1;
  return tests.map(({ name, path, line }) => ({
    words: isShared(name) ? `${name}, ${fileName(path)}` : name,
    at: { side, path, line },
  }));
}
/** What tests share, by its own name, with the file where several have one. */
function helperSites(helpers: readonly ChangedHelper[]): CheckSite[] {
  const own = (name: string) => name.split(' › ').at(-1) ?? name;
  return helpers.map(({ name, path, line, gone }) => ({
    words: [
      own(name),
      ...(helpers.filter((other) => own(other.name) === own(name)).length > 1
        ? [fileName(path)]
        : []),
      ...(gone ? ['removed'] : []),
    ].join(', '),
    code: true,
    tip: `${name}\n\n${path}, line ${line}`,
    at: { side: gone ? 'base' : 'head', path, line },
  }));
}
const codeSite = ({ code, path, line }: CodeSite): CheckSite => ({
  words: code,
  code: true,
  at: { side: 'head', path, line },
});

/** A fact of code at some places; none where there are none. */
const found = (words: (n: number) => string, sites: CheckSite[]): CheckFact[] =>
  sites.length > 0 ? [{ tone: 'idle', words: words(sites.length), sites }] : [];

const STYLES = /\.(css|scss|sass|less|styl)$/;
const REACHES = {
  deletes: 'New code deletes files',
  runs: 'New code starts a program',
  ends: 'New code ends a program',
  network: 'New code calls the network',
  tests: 'New code asks whether a test runs it',
} as const;

export function checkFacts({ facts, tests }: ToCheckResult): CheckFact[] {
  const { unit, browser, types, unread } = facts;
  const styles = unread.filter((file) => STYLES.test(file.path));
  const others = unread.filter((file) => !STYLES.test(file.path));
  const reaches = (kind: keyof typeof REACHES) =>
    found(() => REACHES[kind], facts.reaches.filter((r) => r.kind === kind).map(codeSite));
  const out = (['deletes', 'runs', 'ends', 'network'] as const).flatMap(reaches);
  const all: CheckFact[] = [
    ...testRuns(unit, browser),
    types === undefined
      ? { tone: 'idle', words: 'No type check to run' }
      : types.ok
        ? { tone: 'ok', words: 'Types fit, at every caller', tip: types.command }
        : types.broken
          ? { tone: 'idle', words: 'The type check did not run', ...ended(types.output) }
          : { tone: 'error', ...typeErrors(types.output) },
    ...newTests(tests),
    ...(facts.removed.length + facts.off.length + facts.only.length === 0
      ? [{ tone: 'ok' as const, words: 'No older test removed or switched off' }]
      : [
          ...found((n) => `${plural(n, 'older test')} removed`, testSites('base', facts.removed)),
          ...found((n) => `${plural(n, 'older test')} switched off`, testSites('head', facts.off)),
          ...found(() => '“only” leaves other tests out', testSites('head', facts.only)),
        ]),
    ...found(
      (n) => `${plural(n, 'older test')} changed, and ${n === 1 ? 'expects' : 'expect'} the same`,
      testSites('head', facts.steps),
    ),
    ...found((n) => `${plural(n, 'test helper')} changed`, helperSites(facts.helpers)),
    ...found((n) => `${plural(n, 'file')} of test data changed`, filesAt(facts.data)),
    ...found(() => 'Settings of tests, types or lint changed', settingSites(facts.settings)),
    ...reaches('tests'),
    ...(facts.copies.length + facts.unused.length === 0
      ? [{ tone: 'ok' as const, words: 'No copied or unused code' }]
      : [
          ...found(
            (n) =>
              n === 1 ? '1 function copied from another' : `${n} functions copied from others`,
            facts.copies.map(({ of, ...copy }) => ({
              ...codeSite(copy),
              tip: `A copy of ${of.code}, ${fileName(of.path)} line ${of.line}`,
            })),
          ),
          ...found(
            (n) => `${plural(n, 'export')} that nothing uses`,
            facts.unused.filter((site) => !site.tests).map(codeSite),
          ),
          ...found(
            (n) => `${plural(n, 'export')} that only tests use`,
            facts.unused.filter((site) => site.tests).map(codeSite),
          ),
        ]),
    ...(facts.packages.length + facts.cycles.length === 0
      ? [{ tone: 'ok' as const, words: 'No new package or import cycle' }]
      : [
          ...(facts.packages.length > 0
            ? [
                {
                  tone: 'idle' as const,
                  words: `New ${facts.packages.length === 1 ? 'package' : 'packages'}: ${facts.packages.join(', ')}`,
                },
              ]
            : []),
          ...(facts.cycles.length > 0
            ? [
                {
                  tone: 'idle' as const,
                  words: plural(facts.cycles.length, 'new import cycle'),
                  ...said(facts.cycles.map((files) => files.join(', ')).join('\n')),
                  code: true as const,
                },
              ]
            : []),
        ]),
    ...(out.length === 0
      ? [{ tone: 'ok' as const, words: 'No new deletes, programs or network calls' }]
      : out),
    ...found(
      (n) => `${plural(n, 'type or lint check')} switched off`,
      facts.silenced.map(codeSite),
    ),
    ...notChecked(styles, (n) => `${plural(n, 'line')} of styles, not checked`),
    ...notChecked(others, (n) => `${plural(n, 'line')} of other files, not checked`),
  ];
  const of = (tone: CheckFact['tone']) => all.filter((fact) => fact.tone === tone);
  return [...of('error'), ...of('idle'), ...of('ok')];
}

/** The tests as they ran with nothing broken: all of them in one line when none failed. */
function testRuns(unit: TestRun, browser: BrowserRun | undefined): CheckFact[] {
  const runs = [
    { kind: 'unit', run: unit },
    ...(browser ? [{ kind: 'browser', run: browser }] : []),
  ].filter(({ run }) => run.tests > 0);
  const lacking = browser?.lacking ?? 0;
  const untried: CheckFact[] = [
    ...unloaded(unit),
    ...(lacking > 0
      ? [{ ...LACKING, words: `${plural(lacking, 'browser test')} did not run` }]
      : []),
    ...(browser?.why === undefined
      ? []
      : [
          {
            tone: 'idle' as const,
            words: 'Lines not tried with browser tests',
            ...said(browser.why),
          },
        ]),
  ];
  if (runs.length === 0) return [{ tone: 'idle', words: 'No test ran' }, ...untried];
  const passing = runs.filter(({ run }) => run.failed.length === 0);
  if (passing.length === runs.length) {
    const words = runs.map(({ kind, run }) => `${count(run.tests)} ${kind}`).join(' and ');
    const only = runs.length === 1 && runs[0]?.run.tests === 1;
    return [{ tone: 'ok', words: `${words} ${only ? 'test passes' : 'tests pass'}` }, ...untried];
  }
  return [
    ...runs.map(({ kind, run }): CheckFact => {
      const { tests, failed } = run;
      const word = tests === 1 ? `${kind} test` : `${kind} tests`;
      return failed.length === 0
        ? { tone: 'ok', words: `${count(tests)} ${word} ${tests === 1 ? 'passes' : 'pass'}` }
        : {
            tone: 'error',
            words: `${count(failed.length)} of ${count(tests)} ${word} ${failed.length === 1 ? 'fails' : 'fail'}`,
            ...(failed[0]?.said ? { note: firstLine(failed[0].said), code: true } : {}),
            sites: testSites('head', failed).map((site, i) => {
              const said = failed[i]?.said;
              const { path, line } = site.at;
              return said ? { ...site, tip: `${said}\n\n${path}, line ${line}` } : site;
            }),
          };
    }),
    ...untried,
  ];
}

/** Files to open, each by its shortest name that is its own. */
function filesAt(paths: readonly string[]): NonNullable<CheckFact['sites']> {
  const names = fileNames([...paths]);
  return paths.map((path, i) => ({
    words: names[i] ?? path,
    tip: path,
    at: { side: 'head', path, line: 1 },
  }));
}

/** Settings by their whole path: which `tsconfig.json` it is, matters. */
const settingSites = (files: ToCheckResult['facts']['settings']) =>
  files.map(({ path, gone }): CheckSite => ({
    words: gone ? `${path}, removed` : path,
    tip: path,
    at: { side: gone ? 'base' : 'head', path, line: 1 },
  }));

/** The unit tests that did not run, and why. */
function unloaded({
  tests,
  unloaded: files = [],
  endless = [],
  apart = 0,
  why,
}: TestRun): CheckFact[] {
  const [first] = files;
  return [
    ...(first
      ? [
          {
            tone: 'error' as const,
            words: `${plural(files.length, 'test file')} ${files.length === 1 ? 'does' : 'do'} not load`,
            ...said(first.why),
            sites: filesAt(files.map(({ path }) => path)),
          },
        ]
      : []),
    ...(endless.length === 0
      ? []
      : [
          {
            tone: 'error' as const,
            words: `${plural(endless.length, 'test file')} never ${endless.length === 1 ? 'ends' : 'end'}`,
            note: 'Left out after 10 minutes',
            sites: filesAt(endless),
          },
        ]),
    ...(why === undefined
      ? []
      : [
          {
            tone: 'error' as const,
            words: tests > 0 ? 'Not all unit tests ran' : 'The unit tests did not run',
            ...said(why),
          },
        ]),
    ...(apart === 0
      ? []
      : [
          {
            tone: 'idle' as const,
            words: `${plural(apart, 'test file')} ${apart === 1 ? 'was' : 'were'} left out`,
            note: `Vitest runs ${apart === 1 ? 'it' : 'them'} outside Node, such as in a browser`,
          },
        ]),
  ];
}

const LACKING = {
  tone: 'idle' as const,
  ...{ note: 'Their browser is not installed', tip: 'To install it: npx playwright install' },
};

/** Whether the change's tests notice the change: each should fail on the code as it was. */
function newTests(tests: ToCheckResult['tests']): CheckFact[] {
  if (tests.length === 0) return [{ tone: 'idle', words: 'No new test' }];
  const passes = tests.filter((test) => test.failsOnOld === false).length;
  const untried = tests.filter((test) => test.failsOnOld === undefined).length;
  if (passes + untried === 0)
    return [{ tone: 'ok', words: 'New tests fail on the old code', item: 'new' }];
  const some = (n: number, words: string): CheckFact[] =>
    n > 0 ? [{ tone: 'idle', words: `${plural(n, 'new test')} ${words}`, item: 'new' }] : [];
  return [
    ...some(passes, `${passes === 1 ? 'passes' : 'pass'} on the old code too`),
    ...some(untried, 'not tried on the old code'),
  ];
}

/** Files nothing was broken in, with their changed lines. */
function notChecked(
  files: ToCheckResult['facts']['unread'],
  words: (lines: number) => string,
): CheckFact[] {
  if (files.length === 0) return [];
  return [
    {
      tone: 'idle',
      words: words(files.reduce((sum, file) => sum + file.lines, 0)),
      sites: files.map(({ path, lines }) => ({
        words: `${fileName(path)}, ${lines}`,
        tip: path,
        at: { side: 'head', path, line: 1 },
      })),
    },
  ];
}

/** A program's words: their first line, the whole in the tooltip when there is more. A first line of
 * Symbiote's own that leads to them has the one that says what is wrong behind it. */
function said(text: string): Pick<CheckFact, 'note' | 'tip'> {
  const [first = '', ...rest] = text.trim().split('\n');
  const wrong = first.endsWith(':') ? wrongLine(rest) : undefined;
  return noted(wrong === undefined ? first : `${first} ${wrong}`, text);
}

/** The words of a program that ended before it did what it is for: the line that says why. */
const ended = (text = '') => noted(wrongLine(text.split('\n')) ?? '', text);

/** The line of a program's words that says what is wrong: most say it last. */
const wrongLine = (lines: string[]) =>
  (
    lines.find((line) => /error/i.test(line)) ?? lines.findLast((line) => line.trim() !== '')
  )?.trim();

function noted(note: string, text: string): Pick<CheckFact, 'note' | 'tip'> {
  const whole = text.trim();
  return { ...(note ? { note } : {}), ...(whole !== note ? { tip: whole } : {}) };
}

/** A type check's output from its first error on: before it is what the script printed. */
function typeErrors(output = ''): Pick<CheckFact, 'words' | 'note' | 'tip' | 'code'> {
  const lines = output.split('\n');
  const at = lines.findIndex((line) => /\berror\b/i.test(line));
  const errors = lines.filter((line) => /\berror TS\d+:/.test(line)).length;
  return {
    words: `The types do not fit${errors > 1 ? `, ${errors} errors` : ''}`,
    ...said(lines.slice(Math.max(0, at)).join('\n')),
    code: true,
  };
}

/** A check's steps, in their order. */
const STEPS: [ToCheckStep, string][] = [
  ['copy', 'copying the change'],
  ['types', 'checking its types'],
  ['unit', 'running the unit tests'],
  ['breaks', 'breaking its code under the unit tests'],
  ['browser', 'running the browser tests'],
  ['browser-breaks', 'breaking what is left under the browser tests'],
  ['old-code', 'running the new tests on the old code'],
];

/** What a check that goes on does now: "Step 3 of 7: running the unit tests, 24 of 58." */
export function checkingWords({ state, step, count: counted }: ToCheckAnswer): string {
  if (state === 'waiting') return 'It starts in a moment.';
  const at = STEPS.findIndex(([name]) => name === step);
  const [, words] = STEPS[at] ?? [];
  if (words === undefined) return 'Starting.';
  const far = counted ? `, ${count(counted.done)} of ${count(counted.of)}` : '';
  return `Step ${at + 1} of ${STEPS.length}: ${words}${far}.`;
}
