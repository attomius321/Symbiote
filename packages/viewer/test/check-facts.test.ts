import type { TestPlace } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { checkFacts, checkingWords } from '../src/diff/check-facts.js';
import { checked } from './check-data.js';

const test = (name: string, line: number): TestPlace => ({ name, path: 'test/cart.test.ts', line });
const at = (code: string, line: number, path = 'src/cart.ts') => ({ code, line, path });
const words = (result = checked()) => checkFacts(result).map((f) => `${f.tone}: ${f.words}`);

describe('what Symbiote checked, in words (V120, decision 1307)', () => {
  it('is seven short lines when all is well', () => {
    const tests = [{ ...test('counts', 30), failsOnOld: true }];
    expect(words(checked({ tests }))).toEqual([
      'ok: 3,871 unit and 505 browser tests pass',
      'ok: Types fit, at every caller',
      'ok: New tests fail on the old code',
      'ok: No older test removed or switched off',
      'ok: No copied or unused code',
      'ok: No new package or import cycle',
      'ok: No new deletes, programs or network calls',
    ]);
  });

  it('has what is wrong first, then what deserves a look, then what is well', () => {
    const facts = checkFacts(
      checked({
        tests: [
          { ...test('counts', 30), failsOnOld: true },
          { ...test('adds', 40), failsOnOld: false },
          { ...test('opens the page', 50) },
        ],
        facts: {
          unit: { tests: 3871, failed: [test('sums', 3)] },
          browser: { tests: 505, failed: [test('a', 1), test('b', 2)] },
          types: {
            command: 'pnpm typecheck',
            ok: false,
            output: '\n> tsc\n\nsrc/cart.ts(4,7): error TS2322: Type x is not y.\nmore',
          },
          removed: [test('gone', 9), test('gone too', 10)],
          off: [test('skipped', 11)],
          copies: [{ ...at('sumOf()', 20), of: at('sum()', 5, 'src/sum.ts') }],
          unused: [at('label', 8), at('title', 9)],
          cycles: [['src/a.ts', 'src/b.ts']],
          packages: ['left-pad', 'is-odd'],
          reaches: [
            { ...at('rm(folder)', 12), kind: 'deletes' },
            { ...at('spawn(git)', 14), kind: 'runs' },
            { ...at('rm(file)', 16), kind: 'deletes' },
            { ...at('process.kill(pid)', 18), kind: 'ends' },
            { ...at('fetch(url)', 19), kind: 'network' },
          ],
          silenced: [at('// @ts-expect-error', 21)],
          unread: [
            { path: 'src/cart.css', lines: 21 },
            { path: 'src/page.scss', lines: 10 },
            { path: 'tools/count.py', lines: 1 },
          ],
        },
      }),
    );
    expect(facts.map((f) => `${f.tone}: ${f.words}`)).toEqual([
      'error: 1 of 3,871 unit tests fails',
      'error: 2 of 505 browser tests fail',
      'error: The types do not fit',
      'idle: 1 new test passes on the old code too',
      'idle: 1 new test not tried on the old code',
      'idle: 2 older tests removed',
      'idle: 1 older test switched off',
      'idle: 1 function copied from another',
      'idle: 2 exports that nothing uses',
      'idle: New packages: left-pad, is-odd',
      'idle: 1 new import cycle',
      'idle: New code deletes files',
      'idle: New code starts a program',
      'idle: New code ends a program',
      'idle: New code calls the network',
      'idle: 1 type or lint check switched off',
      'idle: 31 lines of styles, not checked',
      'idle: 1 line in another language, not checked',
    ]);
    const of = (start: string) => facts.find((f) => f.words.includes(start));
    expect(of('unit tests')?.sites).toEqual([
      { words: 'sums', at: { side: 'head', path: 'test/cart.test.ts', line: 3 } },
    ]);
    // An older test that is gone stands in the file as it was.
    expect(of('removed')?.sites?.[0]?.at).toEqual({
      side: 'base',
      path: 'test/cart.test.ts',
      line: 9,
    });
    expect(of('deletes')?.sites).toEqual([
      { words: 'rm(folder)', code: true, at: { side: 'head', path: 'src/cart.ts', line: 12 } },
      { words: 'rm(file)', code: true, at: { side: 'head', path: 'src/cart.ts', line: 16 } },
    ]);
    expect(of('copied')?.sites?.[0]?.words).toBe('sumOf()');
    expect(of('copied')?.sites?.[0]?.tip).toBe('A copy of sum(), sum.ts line 5');
    expect(of('styles')?.sites?.map((s) => s.words)).toEqual(['cart.css, 21', 'page.scss, 10']);
    expect(of('do not fit')?.note).toBe('src/cart.ts(4,7): error TS2322: Type x is not y.');
    expect(of('import cycle')).toMatchObject({ note: 'src/a.ts, src/b.ts', code: true });
    expect(of('old code too')?.item).toBe('new');
    expect(of('not tried')?.item).toBe('new');
  });

  it('says that nothing ran, that there is nothing to run, and why browser tests say nothing', () => {
    const { types, ...none } = checked().facts;
    expect(types).toBeDefined();
    const facts = checkFacts({
      ...checked(),
      facts: {
        ...none,
        unit: { tests: 0, failed: [] },
        browser: { tests: 0, failed: [], why: 'The app does not build:\nerror TS1' },
      },
    });
    expect(facts.slice(0, 4).map((f) => `${f.tone}: ${f.words}`)).toEqual([
      'idle: No test ran',
      'idle: Lines not tried with browser tests',
      'idle: No type check to run',
      'idle: No new test',
    ]);
    // Symbiote's own words, not a program's.
    expect(facts[1]?.note).toBe('The app does not build:');
    expect(facts[1]).not.toHaveProperty('code');
    expect(facts[1]?.tip).toBe('The app does not build:\nerror TS1');
    // One suite of two ran: what it says is said, and why the other did not.
    const some = checked({
      facts: { browser: { tests: 40, failed: [], lacking: 2, why: 'app: Its server ends.' } },
    });
    expect(words(some)).toContain('ok: 3,871 unit and 40 browser tests pass');
    expect(words(some).slice(0, 2)).toEqual([
      'idle: 2 browser tests did not run',
      'idle: Lines not tried with browser tests',
    ]);
    expect(checkFacts(some)[0]?.note).toBe('Their browser is not installed');
    // Only one kind there: the other is not spoken of.
    const { browser, ...unit } = checked().facts;
    expect(browser).toBeDefined();
    expect(words({ ...checked(), facts: unit })).toContain('ok: 3,871 unit tests pass');
    const one = checked({ facts: { browser: { tests: 505, failed: [test('a', 1)] } } });
    expect(words(one).slice(0, 2)).toEqual([
      'error: 1 of 505 browser tests fails',
      'idle: No new test',
    ]);
    expect(words(one)).toContain('ok: 3,871 unit tests pass');
  });

  it('says how many type errors there are, where there is more than the one it shows', () => {
    const words = (output: string) => {
      const types = { command: 'tsc', ok: false, output };
      const [first] = checkFacts(checked({ facts: { types } }));
      return [first?.words, first?.note];
    };
    const one = 'src/a.ts(4,7): error TS2322: No.';
    expect(words(`> tsc\n${one}\n  Because.`)).toEqual(['The types do not fit', one]);
    const two = `${one}\nsrc/b.ts:9:1 - error TS2554: Expected 2 arguments, but got 1.\n\n9 f(1)`;
    expect(words(two)).toEqual(['The types do not fit, 2 errors', one]);
    expect(words('tsc: not found')).toEqual(['The types do not fit', 'tsc: not found']);
  });

  it('speaks of one new test as one', () => {
    const one = [{ ...test('counts', 30), failsOnOld: true }];
    expect(words(checked({ tests: one }))).toContain('ok: New tests fail on the old code');
    const passes = [{ ...test('counts', 30), failsOnOld: false }];
    expect(words(checked({ tests: passes }))).toContain(
      'idle: 1 new test passes on the old code too',
    );
  });
});

describe('what a check does now, in words (V120)', () => {
  it('is its step, and how much of it is done where that is counted', () => {
    expect(checkingWords({ state: 'waiting' })).toBe('It starts in a moment.');
    expect(checkingWords({ state: 'running' })).toBe('Starting.');
    expect(checkingWords({ state: 'running', step: 'types' })).toBe(
      'Step 2 of 7: checking its types.',
    );
    const count = { done: 1024, of: 3871 };
    expect(checkingWords({ state: 'running', step: 'unit', count })).toBe(
      'Step 3 of 7: running the unit tests, 1,024 of 3,871.',
    );
    expect(checkingWords({ state: 'running', step: 'old-code' })).toBe(
      'Step 7 of 7: running the new tests on the old code.',
    );
  });
});
