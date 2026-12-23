// A change's new tests on the code as it was (V120): one that passes there too says nothing of the
// change. The copy is put at the base, with the head's tests over it.
import { git, type NewTest } from '@symbiote/core';
import type { Box } from './to-check-box.js';
import type { BrowserTests } from './to-check-browser.js';
import { buildUnchecked, runCommand } from './to-check-project.js';
import type { ChangeRead } from './to-check-read.js';
import type { BrowserTest } from './to-check-report.js';
import { unitTests, type UnitFile, type VitestAt } from './to-check-unit.js';

/** What tests are made of beside themselves: their helpers, data, snapshots and configuration. */
const TESTS =
  /\.(test|spec)(-d)?\.[cm]?[jt]sx?$|(^|\/)(__tests__|__mocks__|tests?|e2e|fixtures|__fixtures__|__snapshots__)\/|(^|\/)(vitest|playwright)\.[^/]+$/;

export interface OldCodeRun {
  base: string;
  head: string;
  change: Pick<ChangeRead, 'fresh' | 'files'>;
  /** Each Vitest, with the files of the new tests it ran. */
  units: readonly { at: VitestAt; files: readonly string[] }[];
  workers: number;
  /** Each Playwright, with the new tests it ran. */
  browsers: readonly { tests: BrowserTests; fresh: readonly BrowserTest[] }[];
  /** The project's build, when these tests need what it builds. */
  build?: string;
  signal?: AbortSignal;
}

/** A case of a test: `it.each` has several at one line. */
interface Case {
  path: string;
  line: number;
  failed: boolean;
}

/** The new tests, each with whether it fails on the old code where that could be tried. */
export async function runOnOldCode(box: Box, asked: OldCodeRun): Promise<NewTest[]> {
  const { base, head, change, units, workers, browsers, build, signal } = asked;
  await box.checkout(base);
  await putTests(box, base, head);
  if (build) {
    buildUnchecked(box.copy, change.files);
    await runCommand(box, build);
    signal?.throwIfAborted();
  }
  const cases: Case[] = [];
  /** Files that do not load without the change: all their tests fail. */
  const whole = new Set<string>();
  for (const { at, files } of units) {
    if (files.length === 0) continue;
    const tests = unitTests(box, at, { workers, ...(signal ? { signal } : {}) });
    // The old code may not even start the new tests: then nothing is known of them.
    const run = await tests.base(undefined, [...files]).catch(() => undefined);
    signal?.throwIfAborted();
    for (const file of run?.files ?? []) {
      if (needsChange(file)) whole.add(file.path);
      for (const { line, state } of file.tests)
        if (line !== undefined && state !== 'skipped')
          cases.push({ path: file.path, line, failed: state === 'failed' });
    }
  }
  for (const { tests, fresh } of browsers) {
    if (fresh.length === 0) continue;
    const passed = await tests.passing(fresh);
    for (const { key, path, line } of fresh) {
      const passes = passed.get(key);
      if (passes !== undefined) cases.push({ path, line, failed: !passes });
    }
  }
  return change.fresh.map(({ name, path, line, end }) => {
    const mine = cases.filter((c) => c.path === path && c.line >= line && c.line <= end);
    const tried = whole.has(path) || mine.length > 0;
    const failsOnOld = whole.has(path) || mine.some((c) => c.failed);
    return { name, path, line, ...(tried ? { failsOnOld } : {}) };
  });
}

/** The head's tests, and what they are made of, over the base's code. */
async function putTests({ copy }: Box, base: string, head: string): Promise<void> {
  const args = ['--name-only', '--no-renames', '--diff-filter=AM', '-z', base, head, '--'];
  const over = (await git(copy, ['diff', ...args])).split('\0').filter((path) => TESTS.test(path));
  if (over.length > 0) await git(copy, ['checkout', '--quiet', head, '--', ...over]);
}

/** Whether a file does not load for want of the change's own code; a package that only the change
 * has, or one that is not built, says nothing of the old code. */
export const needsChange = ({ error, tests }: UnitFile) =>
  error !== undefined &&
  tests.length === 0 &&
  !/Cannot find package|resolve (?:import|entry for package) "[^."/]/.test(error);
