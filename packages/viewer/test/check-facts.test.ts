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
          unit: { tests: 3871, failed: [{ ...test('sums', 3), said: 'expected 1 to be 2\n+ 2' }] },
          browser: { tests: 505, failed: [test('a', 1), test('b', 2)] },
          types: {
            command: 'pnpm typecheck',
            ok: false,
            output: '\n> tsc\n\nsrc/cart.ts(4,7): error TS2322: Type x is not y.\nmore',
          },
          removed: [test('gone', 9), test('gone too', 10)],
          off: [test('skipped', 11)],
          steps: [test('pays', 12), test('waits', 13)],
          helpers: [
            test('a cart › PRICES', 2),
            { ...test('a cart › beforeEach', 4), gone: true },
            { ...test('beforeEach', 1), path: 'test/pay.test.ts' },
          ],
          data: ['e2e/look.spec.ts-snapshots/cart.png'],
          only: [test('a cart', 1)],
          settings: [
            { path: 'packages/a/tsconfig.json' },
            { path: 'vitest.config.ts', gone: true },
          ],
          copies: [{ ...at('sumOf()', 20), of: at('sum()', 5, 'src/sum.ts') }],
          unused: [at('label', 8), { ...at('sorted', 10), tests: true }, at('title', 9)],
          cycles: [['src/a.ts', 'src/b.ts']],
          packages: ['left-pad', 'is-odd'],
          reaches: [
            { ...at('rm(folder)', 12), kind: 'deletes' },
            { ...at('spawn(git)', 14), kind: 'runs' },
            { ...at('rm(file)', 16), kind: 'deletes' },
            { ...at('process.kill(pid)', 18), kind: 'ends' },
            { ...at('fetch(url)', 19), kind: 'network' },
            { ...at('process.env.VITEST', 20), kind: 'tests' },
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
      'idle: “only” leaves other tests out',
      'idle: 2 older tests changed, and expect the same',
      'idle: 3 test helpers changed',
      'idle: 1 file of test data changed',
      'idle: Settings of tests, types or lint changed',
      'idle: New code asks whether a test runs it',
      'idle: 1 function copied from another',
      'idle: 2 exports that nothing uses',
      'idle: 1 export that only tests use',
      'idle: New packages: left-pad, is-odd',
      'idle: 1 new import cycle',
      'idle: New code deletes files',
      'idle: New code starts a program',
      'idle: New code ends a program',
      'idle: New code calls the network',
      'idle: 1 type or lint check switched off',
      'idle: 31 lines of styles, not checked',
      'idle: 1 line of other files, not checked',
    ]);
    const of = (start: string) => facts.find((f) => f.words.includes(start));
    // What the first of them said, and each in its link's tooltip.
    expect(of('unit tests')).toMatchObject({ note: 'expected 1 to be 2', code: true });
    expect(of('unit tests')?.sites).toEqual([
      {
        words: 'sums',
        tip: 'expected 1 to be 2\n+ 2\n\ntest/cart.test.ts, line 3',
        at: { side: 'head', path: 'test/cart.test.ts', line: 3 },
      },
    ]);
    expect(of('browser tests')).not.toHaveProperty('note');
    expect(of('browser tests')?.sites?.[0]).not.toHaveProperty('tip');
    // An older test that is gone stands in the file as it was.
    expect(of('removed')?.sites?.[0]?.at).toEqual({
      side: 'base',
      path: 'test/cart.test.ts',
      line: 9,
    });
    // What tests share by its own name, with the file where two have one.
    expect(of('helpers')?.sites).toEqual([
      {
        words: 'PRICES',
        code: true,
        tip: 'a cart › PRICES\n\ntest/cart.test.ts, line 2',
        at: { side: 'head', path: 'test/cart.test.ts', line: 2 },
      },
      {
        words: 'beforeEach, cart.test.ts, removed',
        code: true,
        tip: 'a cart › beforeEach\n\ntest/cart.test.ts, line 4',
        at: { side: 'base', path: 'test/cart.test.ts', line: 4 },
      },
      {
        words: 'beforeEach, pay.test.ts',
        code: true,
        tip: 'beforeEach\n\ntest/pay.test.ts, line 1',
        at: { side: 'head', path: 'test/pay.test.ts', line: 1 },
      },
    ]);
    expect(of('test data')?.sites?.map((s) => s.words)).toEqual(['cart.png']);
    expect(of('“only”')?.sites?.map((s) => [s.words, s.at.side])).toEqual([['a cart', 'head']]);
    // By the whole path: which `tsconfig.json` it is, matters.
    expect(of('Settings')?.sites).toEqual([
      {
        words: 'packages/a/tsconfig.json',
        tip: 'packages/a/tsconfig.json',
        at: { side: 'head', path: 'packages/a/tsconfig.json', line: 1 },
      },
      {
        words: 'vitest.config.ts, removed',
        tip: 'vitest.config.ts',
        at: { side: 'base', path: 'vitest.config.ts', line: 1 },
      },
    ]);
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

  it('says one of a kind as one', () => {
    const one = checked({
      facts: {
        steps: [test('pays', 12)],
        helpers: [test('PRICES', 2)],
        data: ['a.json', 'b.json'],
      },
    });
    expect(words(one).slice(0, 4)).toEqual([
      'idle: No new test',
      'idle: 1 older test changed, and expects the same',
      'idle: 1 test helper changed',
      'idle: 2 files of test data changed',
    ]);
  });

  it('says that no older test is off only where none is left out, and what code reaches', () => {
    const said = (facts: Parameters<typeof checked>[0]) => words(checked(facts)).join('\n');
    const only = said({ facts: { only: [test('a cart', 1)] } });
    expect(only).toContain('idle: “only” leaves other tests out\n');
    expect(only).not.toMatch(/switched off/);
    // Code that asks for tests reaches out of nothing.
    const asks = said({ facts: { reaches: [{ ...at('process.env.VITEST', 9), kind: 'tests' }] } });
    expect(asks).toContain('idle: New code asks whether a test runs it\n');
    expect(asks).toContain('ok: No new deletes, programs or network calls');
  });

  it('says what of two is there, and not a word of the other', () => {
    const said = (facts: Parameters<typeof checked>[0]) => words(checked(facts)).join('\n');
    const only = said({ facts: { packages: ['left-pad'] } });
    expect(only).toContain('idle: New package: left-pad\n');
    expect(only).not.toMatch(/cycle/);
    const ring = said({ facts: { cycles: [['src/a.ts', 'src/b.ts']] } });
    expect(ring).toContain('idle: 1 new import cycle\n');
    expect(ring).not.toMatch(/package/);
    const passes = said({ tests: [{ ...test('adds', 40), failsOnOld: false }] });
    expect(passes).toContain('idle: 1 new test passes on the old code too\n');
    expect(passes).not.toMatch(/not tried/);
    // One test of a kind, alone and with others.
    const unit = { tests: 1, failed: [] };
    expect(said({ facts: { unit } })).toMatch(/^ok: 1 unit and 505 browser tests pass$/m);
    const { browser, ...rest } = checked({ facts: { unit } }).facts;
    expect(browser).toBeDefined();
    expect(words({ ...checked(), facts: rest })).toContain('ok: 1 unit test passes');
  });

  it('leads to what it speaks of, and names the command it ran', () => {
    const facts = checkFacts(
      checked({ facts: { unread: [{ path: 'src/in/cart.css', lines: 21 }] } }),
    );
    expect(facts.find((f) => f.words.startsWith('Types fit'))?.tip).toBe('pnpm typecheck');
    expect(facts.find((f) => f.words.includes('styles'))?.sites).toEqual([
      {
        words: 'cart.css, 21',
        tip: 'src/in/cart.css',
        at: { side: 'head', path: 'src/in/cart.css', line: 1 },
      },
    ]);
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
    // Symbiote's own words, not a program's, and what the program says is wrong.
    expect(facts[1]?.note).toBe('The app does not build: error TS1');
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

  it('says in which file a test is where another one has its name', () => {
    const failed = ['test/a.test.ts', 'test/in/b.test.ts'].map((path) => ({
      ...test('opens', 3),
      path,
    }));
    const unit = { tests: 9, failed: [...failed, test('sums', 3)] };
    expect(checkFacts(checked({ facts: { unit } }))[0]?.sites?.map((s) => s.words)).toEqual([
      'opens, a.test.ts',
      'opens, b.test.ts',
      'sums',
    ]);
  });

  it('says how many test files Vitest runs outside Node: they have no say here', () => {
    const facts = checkFacts(checked({ facts: { unit: { tests: 9, failed: [], apart: 2 } } }));
    expect(facts).toContainEqual({
      tone: 'idle',
      words: '2 test files were left out',
      note: 'Vitest runs them outside Node, such as in a browser',
    });
  });

  it('says which test files never end: the others ran without them', () => {
    const unit = { tests: 9, failed: [], endless: ['test/db.test.ts'] };
    const facts = checkFacts(checked({ facts: { unit } }));
    expect(facts[0]).toMatchObject({
      tone: 'error',
      words: '1 test file never ends',
      note: 'Left out after 10 minutes',
      sites: [{ words: 'db.test.ts', at: { path: 'test/db.test.ts', line: 1 } }],
    });
    expect(facts.map((f) => f.words).join('\n')).toMatch(/^9 unit and \d+ browser tests pass$/m);
  });

  it('says which test files do not load, and why, apart from the tests that fail', () => {
    const why = 'Error: Failed to resolve import "zone.js"\n  Plugin: vite';
    const unit = {
      tests: 12,
      failed: [test('sums', 3)],
      unloaded: ['src/a.spec.ts', 'src/in/b.spec.ts'].map((path) => ({ path, why })),
    };
    const facts = checkFacts(checked({ facts: { unit } }));
    expect(facts.slice(0, 2).map((f) => `${f.tone}: ${f.words}`)).toEqual([
      'error: 1 of 12 unit tests fails',
      'error: 2 test files do not load',
    ]);
    expect(facts[1]).toMatchObject({
      note: 'Error: Failed to resolve import "zone.js"',
      tip: why,
      sites: [
        { words: 'a.spec.ts', tip: 'src/a.spec.ts', at: { path: 'src/a.spec.ts', line: 1 } },
        { words: 'b.spec.ts', tip: 'src/in/b.spec.ts', at: { path: 'src/in/b.spec.ts' } },
      ],
    });
    // Its Vitest does not start: none of them ran, and the browser tests did.
    const none = `The project’s Vitest did not start:\nSome words.\nError: Cannot find module 'x'`;
    const off = (tests: number) =>
      checkFacts(checked({ facts: { unit: { tests, failed: [], why: none } } }));
    expect(off(0)[0]).toMatchObject({
      tone: 'error',
      words: 'The unit tests did not run',
      note: "The project’s Vitest did not start: Error: Cannot find module 'x'",
      tip: none,
    });
    expect(off(0).map((f) => f.words)).toContain('505 browser tests pass');
    // One of several packages' alone.
    expect(off(12)[0]?.words).toBe('Not all unit tests ran');
    expect(off(12).map((f) => f.words)).toContain('12 unit and 505 browser tests pass');
  });

  it('says what a program’s words end with where none of them is an error', () => {
    const noted = (why: string) => {
      const facts = checkFacts(checked({ facts: { browser: { tests: 0, failed: [], why } } }));
      return facts.find((f) => f.words.startsWith('Lines not tried'))?.note;
    };
    expect(noted('The project does not build (make):\none\n\ntwo\n')).toBe(
      'The project does not build (make): two',
    );
    expect(noted('The project does not build (make):\n')).toBe(
      'The project does not build (make):',
    );
    // Where one is, it is that one, whatever stands round it.
    expect(noted('The project does not build (make):\none\nmake: Error 2\nBye.')).toBe(
      'The project does not build (make): make: Error 2',
    );
    expect(noted('They were not asked for.')).toBe('They were not asked for.');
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
    const output = 'sh: 1: tsc: not found';
    const types = { command: 'pnpm run typecheck', ok: false, broken: true as const, output };
    expect(checkFacts(checked({ facts: { types } }))).toContainEqual({
      tone: 'idle',
      words: 'The type check did not run',
      note: output,
    });
    const turbo =
      '• turbo 2.9.12\n  x Missing tasks in project\n  `-> x Could not find task `types`';
    const missing = { ...types, output: turbo };
    expect(checkFacts(checked({ facts: { types: missing } }))).toContainEqual({
      tone: 'idle',
      words: 'The type check did not run',
      note: '`-> x Could not find task `types`',
      tip: turbo,
    });
    // One that ended without a word: nothing to say but that.
    const silent = { ...types, output: '' };
    expect(checkFacts(checked({ facts: { types: silent } }))).toContainEqual({
      tone: 'idle',
      words: 'The type check did not run',
    });
    // A compiler's words are code.
    const errors = { command: 'tsc', ok: false, output: two };
    expect(checkFacts(checked({ facts: { types: errors } }))[0]).toMatchObject({ code: true });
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
