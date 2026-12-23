// Playwright's JSON report as `symbiote to-check` reads it (V120).
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { plainText } from './to-check-project.js';

/** A browser test as it ran with nothing broken. */
export interface BrowserTest {
  /** Its place, title and project: the same in every run. */
  key: string;
  name: string;
  path: string;
  line: number;
  /** Its worker, when it began and how long it took. */
  who: string;
  from: number;
  ms: number;
  state: 'passed' | 'failed' | 'skipped';
  /** Where it failed, as `<file>:<line>`: what it asked for there did not come. */
  at?: string;
  /** What it said as it failed. */
  said?: string;
  /** It did not run: the browser it needs is not installed here. */
  lacking?: true;
}

interface Result {
  parallelIndex: number;
  startTime: string;
  duration: number;
  errors?: { message?: string; location?: { file: string; line: number } }[];
}

interface Suite {
  title: string;
  file: string;
  specs?: {
    title: string;
    line: number;
    column: number;
    tests: {
      projectName: string;
      status: string;
      results: Result[];
    }[];
  }[];
  suites?: Suite[];
}

interface Report {
  config: { rootDir: string };
  suites: Suite[];
  errors?: { message?: string }[];
}

/** What Playwright says of a browser that is not on this machine. */
const NOT_INSTALLED = /Executable doesn't exist at|distribution '[^']+' is not found at/;

/** What a test said as it failed; Playwright shows the test's own code behind it, and its stack. */
const withoutCode = (message: string) =>
  plainText(message)
    .replace(/\n\s*(?:>\s*)?\d+ \|[^]*$/, '')
    .replace(/^\s+at .*\n?/gm, '')
    .slice(0, 600)
    .trim();

/** The tests of the report in `file`, their paths in `copy`; undefined when none was written. */
export function readReport(
  file: string,
  copy: string,
): { tests: BrowserTest[]; errors: string[] } | undefined {
  let report: Report;
  try {
    report = JSON.parse(readFileSync(file, 'utf8')) as Report;
  } catch {
    return undefined;
  }
  const tests: BrowserTest[] = [];
  const inCopy = (path: string) => relative(copy, path).split(sep).join('/');
  const walk = (suite: Suite, file: string, names: readonly string[]) => {
    const path = inCopy(join(report.config.rootDir, file));
    for (const { title, line, column, tests: runs } of suite.specs ?? [])
      for (const { projectName, status, results } of runs) {
        const last = results.at(-1);
        const place = last?.errors?.find((e) => e.location)?.location;
        const name = [...names, title].join(' › ');
        const lacking = last?.errors?.some((e) => NOT_INSTALLED.test(e.message ?? '')) ?? false;
        const state =
          !last || status === 'skipped' || lacking
            ? 'skipped'
            : status === 'unexpected'
              ? 'failed'
              : 'passed';
        const said = state === 'failed' ? withoutCode(last?.errors?.[0]?.message ?? '') : '';
        tests.push({
          key: [file, line, column, name, projectName].join('\t'),
          name,
          path,
          line,
          who: String(last?.parallelIndex ?? ''),
          from: last ? Date.parse(last.startTime) : 0,
          ms: last?.duration ?? 0,
          state,
          ...(said ? { said } : {}),
          ...(place && !lacking ? { at: `${inCopy(place.file)}:${place.line}` } : {}),
          ...(lacking ? { lacking } : {}),
        });
      }
    for (const inner of suite.suites ?? [])
      walk(inner, file, inner.title && inner.title !== file ? [...names, inner.title] : names);
  };
  for (const suite of report.suites) walk(suite, suite.file, []);
  return { tests, errors: (report.errors ?? []).map((e) => plainText(e.message ?? '')) };
}
