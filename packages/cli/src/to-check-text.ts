// What `symbiote to-check` prints (V120): the places no test holds, a line each, and what stands out
// beside them. For the terminal, and for an agent that reads it.
import type {
  BrowserRun,
  ChangedHelper,
  CheckPlace,
  CodeSite,
  TestPlace,
  TestRun,
  ToCheckResult,
} from '@symbiote/core';
import { firstOf, noTest, notHeard, partsOf } from './to-check-ask.js';

export function toCheckText(result: ToCheckResult): string {
  const { base, head, lines, ms, places, expectations } = result;
  const counts =
    lines.check > 0
      ? `${plural(lines.check, 'line')} to check, ${lines.held} held by tests, ${lines.quiet} words, types and looks`
      : `nothing to check, ${plural(lines.held, 'line')} held by tests, ${lines.quiet} of words, types and looks`;
  const files = [...new Set(places.map((p) => p.path))];
  const parts = [
    `${base.slice(0, 7)}..${head.slice(0, 7)}: ${counts} (${Math.round(ms / 1000)} s)`,
    ...files.map((path) => section(path, places.filter((p) => p.path === path).map(placeLine))),
    section(
      'Older tests expect something else now',
      expectations.map(
        ({ parts, tests }) => `${parts.map(piece).join('')}: ${tests.map(testAt).join(', ')}`,
      ),
    ),
    section('Symbiote checked', facts(result)),
  ];
  return `${parts.filter((part) => part !== '').join('\n\n')}\n`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const section = (title: string, lines: readonly string[]) =>
  lines.length === 0 ? '' : [title, ...lines.map((line) => `- ${line}`)].join('\n');

const piece = ({ kind, text }: { kind: 'same' | 'old' | 'new'; text: string }) =>
  kind === 'same' ? text : kind === 'old' ? `[-${text}-]` : `{+${text}+}`;

const testAt = ({ name, path, line, gone }: TestPlace & Pick<ChangedHelper, 'gone'>) =>
  `${name} (${path}:${line}${gone ? ', removed' : ''})`;
const codeAt = ({ code, path, line }: CodeSite) => `\`${code}\` (${path}:${line})`;

function placeLine(place: CheckPlace): string {
  const { from, to, name, tries, unit, silent, reason } = place;
  const at = `${from === to ? `line ${from}` : `lines ${from}–${to}`}${name ? `, ${name}` : ''}`;
  const none = noTest({ ...(unit ? { unit } : {}), ...(silent ? { silent } : {}) });
  const what = tries.every((t) => t.tests === 0)
    ? [noTest({ ...place, code: partsOf(place) })]
    : tries.map(
        ({ code, said, tests }) =>
          `\`${code}\` ${said}, ${tests === 0 ? none : `${plural(tests, 'test')} ran`}`,
      );
  const said = [...what, ...notHeard(place)].join('; ');
  return `${at}: ${said}${reason ? `. The agent: ${reason}` : ''}`;
}

/** What Symbiote saw beside the places: what is not fine first. */
function facts({ facts, tests }: ToCheckResult): string[] {
  const { unit, browser, types } = facts;
  const old = tests.filter((t) => t.failsOnOld === false);
  const untold = tests.filter((t) => t.failsOnOld === undefined);
  const fresh = tests.filter((t) => t.failsOnOld).length;
  const unread = facts.unread.reduce((sum, f) => sum + f.lines, 0);
  const reached = {
    deletes: 'New code deletes files',
    runs: 'New code starts a program',
    ends: 'New code ends a program',
    network: 'New code calls the network',
    tests: 'New code asks whether a test runs it',
  };
  const wrong = [
    ...failing('unit', unit),
    ...unloaded(unit),
    ...(browser ? failing('browser', browser) : []),
    ...untried(browser),
    ...(types && !types.ok
      ? [
          `${types.broken ? 'The type check did not run' : 'The types do not fit'} (${types.command}):${under(types.output ?? '')}`,
        ]
      : []),
    ...named(old, 'This new test passes on the old code too', 'new tests pass on the old code too'),
    ...named(
      untold,
      'This new test was not tried on the old code',
      'new tests were not tried on the old code',
    ),
    ...named(facts.removed, 'An older test is gone', 'older tests are gone'),
    ...named(facts.off, 'An older test is switched off', 'older tests are switched off'),
    ...(facts.only.length > 0
      ? [`\`only\` leaves other tests out: ${firstOf(facts.only.map(testAt))}`]
      : []),
    ...named(
      facts.steps,
      'An older test changed, and expects the same',
      'older tests changed, and expect the same',
    ),
    ...named(facts.helpers, 'A test helper changed', 'test helpers changed'),
    ...(facts.data.length > 0 ? [`Test data changed: ${firstOf(facts.data)}`] : []),
    ...(facts.settings.length > 0
      ? [
          `Settings of tests, types or lint changed: ${firstOf(
            facts.settings.map(({ path, gone }) => `${path}${gone ? ' (removed)' : ''}`),
          )}`,
        ]
      : []),
    ...facts.copies.map((c) => `A copy of ${codeAt(c.of)}: ${codeAt(c)}`),
    ...facts.unused.map((u) => `${u.tests ? 'Only tests use' : 'Nothing uses'} ${codeAt(u)}`),
    ...facts.cycles.map((files) => `These files import each other now: ${files.join(', ')}`),
    ...facts.packages.map((name) => `A new package: ${name}`),
    ...facts.reaches.map((r) => `${reached[r.kind]}: ${codeAt(r)}`),
    ...facts.silenced.map((s) => `A check is switched off: ${codeAt(s)}`),
    ...(unread > 0
      ? [
          `${plural(unread, 'line')} ${unread === 1 ? 'is' : 'are'} not checked: ${facts.unread
            .map((f) => `${f.path} (${f.lines})`)
            .join(', ')}`,
        ]
      : []),
  ];
  const passing = (kind: string, run: TestRun | undefined) =>
    run && run.tests > 0 && run.failed.length === 0
      ? [`${plural(run.tests, `${kind} test`)} ${run.tests === 1 ? 'passes' : 'pass'}`]
      : [];
  return [
    ...wrong,
    ...passing('unit', unit),
    ...passing('browser', browser),
    ...(types?.ok ? [`The types fit (${types.command})`] : []),
    ...(fresh > 0
      ? [`${plural(fresh, 'new test')} ${fresh === 1 ? 'fails' : 'fail'} on the old code`]
      : []),
  ];
}

/** Tests of which one thing is said, in a line: `one` of a single one, `many` behind their count.
 * The page and `--json` have them all. */
const named = (tests: readonly TestPlace[], one: string, many: string): string[] =>
  tests.length === 0
    ? []
    : [`${tests.length === 1 ? one : `${tests.length} ${many}`}: ${firstOf(tests.map(testAt))}`];

/** The tests that fail with nothing broken, and what the first of them said. */
const failing = (kind: string, { tests, failed }: TestRun): string[] =>
  named(
    failed,
    `1 of ${plural(tests, `${kind} test`)} fails`,
    `of ${plural(tests, `${kind} test`)} fail`,
  ).map((line) => line + under(failed[0]?.said ?? ''));

/** The unit tests that did not run, and why. */
function unloaded({ tests, unloaded: files = [], endless, apart, why }: TestRun): string[] {
  const paths = firstOf(files.map(({ path }) => path));
  const [first] = files;
  return [
    ...(first
      ? [
          `${plural(files.length, 'test file')} ${files.length === 1 ? 'does' : 'do'} not load: ${paths}${under(first.why)}`,
        ]
      : []),
    ...(endless ? [endlessWords(endless)] : []),
    ...(apart ? [apartWords(apart)] : []),
    ...(why === undefined
      ? []
      : [
          `${tests > 0 ? 'Not all unit tests ran' : 'The unit tests did not run'}: ${indented(why)}`,
        ]),
  ];
}

/** Test files that wait for what never comes. */
export const endlessWords = (files: readonly string[]) =>
  `${files.length === 1 ? '1 test file never ends, and was' : `${files.length} test files never end, and were`} left out: ${firstOf(files)}`;

/** Test files that Vitest runs outside Node. */
export const apartWords = (files: number) =>
  files === 1
    ? '1 test file was left out: Vitest runs it outside Node, such as in a browser'
    : `${files} test files were left out: Vitest runs them outside Node, such as in a browser`;

/** What the browser tests could not say. */
function untried({ lacking = 0, why }: Partial<BrowserRun> = {}): string[] {
  const absent = `their browser is not installed (npx playwright install)`;
  return [
    ...(lacking > 0 ? [`${plural(lacking, 'browser test')} did not run: ${absent}`] : []),
    ...(why === undefined ? [] : [`Lines were not tried with the browser tests: ${indented(why)}`]),
  ];
}

/** How much is shown of what a program wrote: the page and `--json` have more of it. */
const SHOWN = 12;

/** A text that starts in a line and goes on under it: its first line, and its end. */
function indented(text: string): string {
  const [first = '', ...rest] = text.trimEnd().split('\n');
  return [first, ...lastOf(rest)].join('\n    ');
}

const under = (text: string) =>
  text.trim() ? `\n    ${lastOf(text.trimEnd().split('\n')).join('\n    ')}` : '';

const lastOf = (lines: string[]) => (lines.length > SHOWN ? ['…', ...lines.slice(-SHOWN)] : lines);
