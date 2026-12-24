// What the runs of a change's tests say together (V120): one suite's after another's, whether some of
// them can say nothing, and whether any of them says something at all.
import { SymbioteError, type BrowserRun, type TestRun } from '@symbiote/core';
import { apartWords, endlessWords } from './to-check-text.js';

/** One suite's run to its kind's; `which` it is, of several: the others may well have run. */
export function addRun(to: TestRun, run: TestRun, which?: string): void {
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
export const hasSilent = ({ failed, unloaded, endless, apart, why }: TestRun) =>
  failed.length > 0 || [unloaded, endless, apart, why].some((what) => what !== undefined);

/** Where none of the project's tests passes here nothing is known: that none notices means nothing. */
export function mustPass(unit: TestRun, browser?: BrowserRun): void {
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
