// What `symbiote to-check` prints (V120): the places no test holds, a line each, and what stands out
// beside them. For the terminal, and for an agent that reads it.
import type {
  BrowserRun,
  CheckPlace,
  CodeSite,
  TestPlace,
  TestRun,
  ToCheckResult,
} from '@symbiote/core';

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

const testAt = ({ name, path, line }: TestPlace) => `${name} (${path}:${line})`;
const codeAt = ({ code, path, line }: CodeSite) => `\`${code}\` (${path}:${line})`;

function placeLine({ from, to, name, tries, reason }: CheckPlace): string {
  const at = `${from === to ? `line ${from}` : `lines ${from}–${to}`}${name ? `, ${name}` : ''}`;
  const what = tries.every((t) => t.tests === 0)
    ? 'no test runs it'
    : tries
        .map(({ code, said, tests }) => {
          const ran = tests === 0 ? 'no test runs it' : `${plural(tests, 'test')} ran`;
          return `\`${code}\` ${said}, ${ran}`;
        })
        .join('; ');
  return `${at}: ${what}${reason ? `. The agent: ${reason}` : ''}`;
}

/** What Symbiote saw beside the places: what is not fine first. */
function facts({ facts, tests }: ToCheckResult): string[] {
  const { unit, browser, types } = facts;
  const old = tests.filter((t) => t.failsOnOld === false);
  const fresh = tests.filter((t) => t.failsOnOld).length;
  const unread = facts.unread.reduce((sum, f) => sum + f.lines, 0);
  const reached = {
    deletes: 'New code deletes files',
    runs: 'New code starts a program',
    ends: 'New code ends a program',
    network: 'New code calls the network',
  };
  const wrong = [
    ...failing('unit', unit),
    ...(browser ? failing('browser', browser) : []),
    ...untried(browser),
    ...(types && !types.ok
      ? [`The types do not fit (${types.command}):${under(types.output ?? '')}`]
      : []),
    ...old.map((t) => `This new test passes on the old code too: ${testAt(t)}`),
    ...facts.removed.map((t) => `An older test is gone: ${testAt(t)}`),
    ...facts.off.map((t) => `An older test is switched off: ${testAt(t)}`),
    ...facts.copies.map((c) => `A copy of ${codeAt(c.of)}: ${codeAt(c)}`),
    ...facts.unused.map((u) => `Nothing uses ${codeAt(u)}`),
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

/** How many failing tests are named: the project's own run has them all. */
const NAMED = 3;

function failing(kind: string, { tests, failed }: TestRun): string[] {
  if (failed.length === 0) return [];
  const count = `${failed.length} of ${plural(tests, `${kind} test`)}`;
  const names = failed.slice(0, NAMED).map(testAt);
  if (failed.length > NAMED) names.push(`and ${failed.length - NAMED} more`);
  return [`${count} ${failed.length === 1 ? 'fails' : 'fail'}: ${names.join(', ')}`];
}

/** What the browser tests could not say. */
function untried({ lacking = 0, why }: Partial<BrowserRun> = {}): string[] {
  const absent = `their browser is not installed (npx playwright install)`;
  return [
    ...(lacking > 0 ? [`${plural(lacking, 'browser test')} did not run: ${absent}`] : []),
    ...(why === undefined ? [] : [`Lines were not tried with the browser tests: ${indented(why)}`]),
  ];
}

const indented = (text: string) => text.trimEnd().split('\n').join('\n    ');
const under = (text: string) => (text.trim() ? `\n    ${indented(text)}` : '');
