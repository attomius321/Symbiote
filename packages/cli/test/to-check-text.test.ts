import type { CheckPlace, ToCheckResult } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { toCheckText } from '../src/to-check-text.js';

const place = (more: Partial<CheckPlace>): CheckPlace => ({
  id: 'x',
  path: 'src/cart.ts',
  from: 4,
  to: 4,
  around: [1, 6],
  lines: 1,
  gist: '',
  tries: [],
  marks: [],
  hash: 'h',
  ...more,
});
const result = (more: Partial<ToCheckResult> = {}): ToCheckResult => ({
  base: '1111111111111111111111111111111111111111',
  head: '2222222222222222222222222222222222222222',
  at: '2026-12-23T10:00:00.000Z',
  ms: 12_400,
  lines: { check: 1, held: 0, quiet: 0 },
  expected: 'none',
  places: [],
  expectations: [],
  tests: [],
  ...more,
  facts: {
    unit: { tests: 12, failed: [] },
    removed: [],
    off: [],
    only: [],
    settings: [],
    steps: [],
    helpers: [],
    data: [],
    copies: [],
    unused: [],
    cycles: [],
    packages: [],
    reaches: [],
    silenced: [],
    unread: [],
    ...more.facts,
  },
});

describe('toCheckText (V120)', () => {
  it('names the first few of many tests that say the same', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ name: `t${i}`, path: 'a.ts', line: 1 }));
    const three = 't0 (a.ts:1), t1 (a.ts:1), t2 (a.ts:1)';
    const text = toCheckText(
      result({
        facts: {
          ...result().facts,
          unit: { tests: 735, failed: many(14) },
          removed: many(5),
          off: many(3),
        },
        tests: many(12).map((t) => ({ ...t, failsOnOld: false })),
      }),
    );
    expect(text.split('\n').filter((line) => line.startsWith('- '))).toEqual([
      `- 14 of 735 unit tests fail: ${three}, and 11 more`,
      `- 12 new tests pass on the old code too: ${three}, and 9 more`,
      `- 5 older tests are gone: ${three}, and 2 more`,
      `- 3 older tests are switched off: ${three}`,
    ]);
  });

  it('has a line for each place, file by file, with what was broken and how many tests ran', () => {
    const text = toCheckText(
      result({
        lines: { check: 5, held: 7, quiet: 30 },
        places: [
          place({
            name: 'total',
            tries: [
              { code: 'sum > 100', said: 'with >= for >', tests: 2 },
              { code: 'count(sum)', said: 'left out', tests: 1 },
            ],
          }),
          place({
            name: 'label',
            from: 8,
            to: 11,
            tries: [{ code: 'label()', said: 'does nothing', tests: 0 }],
            function: true,
          }),
          place({
            path: 'src/tax.ts',
            from: 1,
            to: 40,
            file: true,
            gist: 'No test runs this file',
            reason: 'Generated.',
          }),
        ],
      }),
    );
    expect(text)
      .toBe(`1111111..2222222: 5 lines to check, 7 held by tests, 30 words, types and looks (12 s)

src/cart.ts
- line 4, total: \`sum > 100\` with >= for >, 2 tests ran; \`count(sum)\` left out, 1 test ran
- lines 8–11, label: no test runs it

src/tax.ts
- lines 1–40: no test runs it. The agent: Generated.

Symbiote checked
- 12 unit tests pass
`);
  });

  it('says which test files never end', () => {
    const facts = (endless: string[]) => ({
      ...result().facts,
      unit: { tests: 2, failed: [], endless },
    });
    const all = ['a', 'b', 'c', 'd'].map((name) => `test/${name}.test.ts`);
    expect(toCheckText(result({ facts: facts(all) }))).toContain(`Symbiote checked
- 4 test files never end, and were left out: test/a.test.ts, test/b.test.ts, test/c.test.ts, and 1 more
- 2 unit tests pass
`);
    expect(toCheckText(result({ facts: facts(all.slice(0, 1)) }))).toContain(
      '- 1 test file never ends, and was left out: test/a.test.ts\n',
    );
  });

  it('says which test files do not load, and why', () => {
    const why = 'Error: Failed to resolve import "zone.js"\n  Plugin: vite';
    const facts = (names: string[]) => ({
      ...result().facts,
      unit: { tests: 2, failed: [], unloaded: names.map((n) => ({ path: `src/${n}.ts`, why })) },
    });
    expect(toCheckText(result({ facts: facts(['a', 'b', 'c', 'd']) }))).toContain(`Symbiote checked
- 4 test files do not load: src/a.ts, src/b.ts, src/c.ts, and 1 more
    Error: Failed to resolve import "zone.js"
      Plugin: vite
- 2 unit tests pass
`);
    expect(toCheckText(result({ facts: facts(['a']) }))).toContain(
      '- 1 test file does not load: src/a.ts\n    Error:',
    );
    // A whole suite that does not start, of several or the only one beside browser tests.
    const off = (tests: number) => {
      const unit = { tests, failed: [], why: 'The project’s Vitest did not start:\nError: No x.' };
      return toCheckText(result({ facts: { ...result().facts, unit } }));
    };
    expect(off(2)).toContain(
      '- Not all unit tests ran: The project’s Vitest did not start:\n    Error: No x.\n- 2 unit',
    );
    expect(off(0)).toContain('- The unit tests did not run: The project’s Vitest did not start:\n');
  });

  it('has the end of what a program wrote: the page and --json have more of it', () => {
    const lines = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => `line ${from + i}`);
    const output = lines(1, 60).join('\n');
    const why = `The project does not build (npm run build):\n${output}`;
    const text = toCheckText(
      result({
        facts: {
          ...result().facts,
          browser: { tests: 0, failed: [], why },
          types: { command: 'tsc', ok: false, output: lines(1, 12).join('\n') },
        },
      }),
    );
    const under = (some: string[]) => some.map((line) => `    ${line}\n`).join('');
    expect(text).toContain(
      `the browser tests: The project does not build (npm run build):\n    …\n${under(lines(49, 60))}- `,
    );
    // It is whole where it is no longer than that.
    expect(text).toContain(`- The types do not fit (tsc):\n${under(lines(1, 12))}- `);
    const types = { command: 'tsc', ok: false, broken: true as const, output: 'tsc: not found' };
    expect(toCheckText(result({ facts: { ...result().facts, types } }))).toContain(
      '- The type check did not run (tsc):\n    tsc: not found\n',
    );
  });

  it('names the code that no test runs, where that is a part of its lines', () => {
    const nobody = (...codes: string[]) =>
      codes.map((code) => ({ code, said: 'left out', tests: 0 }));
    const said = (more: Partial<CheckPlace>) => toCheckText(result({ places: [place(more)] }));
    expect(said({ tries: nobody('?? 0') })).toContain('- line 4: no test runs `?? 0`\n');
    expect(said({ tries: nobody('?? 0', '|| b'), unit: true })).toContain(
      '- line 4: no unit test runs `?? 0`, `|| b`\n',
    );
    // So many are the lines themselves.
    expect(said({ tries: nobody('a()', 'b()', 'c()', 'd()') })).toContain(
      '- line 4: no test runs it\n',
    );
  });

  it('speaks of the unit tests alone where only they had their say', () => {
    const tries = [{ code: 'label()', said: 'does nothing', tests: 0 }];
    const said = (more: Partial<CheckPlace>) =>
      toCheckText(result({ places: [place({ function: true, ...more })] }));
    expect(said({ tries, unit: true })).toContain('- line 4: no unit test runs it\n');
    expect(said({ tries })).toContain('- line 4: no test runs it\n');
    const silent = true as const;
    const absent = ['test/in/a.test.ts', 'test/b.test.ts'];
    const away =
      'tests that use this file did not pass in Symbiote’s copy (test/in/a.test.ts, test/b.test.ts)';
    expect(said({ tries, silent })).toContain('- line 4: no passing test runs it\n');
    expect(said({ tries, silent, absent })).toContain(
      `- line 4: no passing test runs it; ${away}\n`,
    );
    const [some, none] = [
      { code: 'a', said: 'left out', tests: 2 },
      { code: 'b', said: 'left out', tests: 0 },
    ];
    expect(said({ tries: [some, none], silent, absent })).toContain(
      `- line 4: \`a\` left out, 2 tests ran; \`b\` left out, no passing test runs it; ${away}\n`,
    );
  });

  it('says when nothing is left, and what stands out beside it', () => {
    const at = (code: string, line: number) => ({ path: 'src/a.ts', line, code });
    const test = (name: string, line: number) => ({ name, path: 'test/a.test.ts', line });
    const text = toCheckText(
      result({
        lines: { check: 0, held: 3, quiet: 1 },
        expectations: [
          {
            parts: [
              { kind: 'same', text: 'toBe(' },
              { kind: 'old', text: '1' },
              { kind: 'new', text: '2' },
              { kind: 'same', text: ')' },
            ],
            tests: [test('adds', 3), test('adds more', 9)],
          },
        ],
        tests: [
          { ...test('new', 12), failsOnOld: true },
          { ...test('says nothing', 15), failsOnOld: false },
          test('in a page', 20),
        ],
        facts: {
          ...result().facts,
          unit: { tests: 12, failed: [{ ...test('breaks', 30), said: 'expected 1 to be 2' }] },
          browser: {
            tests: 0,
            failed: [],
            lacking: 3,
            why: 'The project does not build:\nerror TS1',
          },
          types: { command: 'pnpm typecheck', ok: false, output: 'src/a.ts(1,1): error' },
          removed: [test('gone', 40)],
          steps: [test('pays', 50), test('pays twice', 60)],
          helpers: [test('a cart › PRICES', 2), { ...test('beforeEach', 7), gone: true }],
          data: ['test/cart.json'],
          only: [test('a cart', 1), test('adds', 5)],
          settings: [{ path: 'tsconfig.json' }, { path: 'vitest.config.ts', gone: true }],
          copies: [{ ...at('sum()', 1), of: { path: 'src/b.ts', line: 5, code: 'add()' } }],
          unused: [at('label', 8), { ...at('sorted', 11), tests: true }],
          cycles: [['src/a.ts', 'src/b.ts']],
          packages: ['left-pad'],
          reaches: [
            { ...at('rm(folder)', 9), kind: 'deletes' },
            { ...at('process.env.VITEST', 9), kind: 'tests' },
          ],
          silenced: [at('// @ts-expect-error', 10)],
          unread: [
            { path: 'src/a.css', lines: 12 },
            { path: 'src/b.css', lines: 1 },
          ],
        },
      }),
    );
    expect(text)
      .toBe(`1111111..2222222: nothing to check, 3 lines held by tests, 1 of words, types and looks (12 s)

Older tests expect something else now
- toBe([-1-]{+2+}): adds (test/a.test.ts:3), adds more (test/a.test.ts:9)

Symbiote checked
- 1 of 12 unit tests fails: breaks (test/a.test.ts:30)
    expected 1 to be 2
- 3 browser tests did not run: their browser is not installed (npx playwright install)
- Lines were not tried with the browser tests: The project does not build:
    error TS1
- The types do not fit (pnpm typecheck):
    src/a.ts(1,1): error
- This new test passes on the old code too: says nothing (test/a.test.ts:15)
- This new test was not tried on the old code: in a page (test/a.test.ts:20)
- An older test is gone: gone (test/a.test.ts:40)
- \`only\` leaves other tests out: a cart (test/a.test.ts:1), adds (test/a.test.ts:5)
- 2 older tests changed, and expect the same: pays (test/a.test.ts:50), pays twice (test/a.test.ts:60)
- 2 test helpers changed: a cart › PRICES (test/a.test.ts:2), beforeEach (test/a.test.ts:7, removed)
- Test data changed: test/cart.json
- Settings of tests, types or lint changed: tsconfig.json, vitest.config.ts (removed)
- A copy of \`add()\` (src/b.ts:5): \`sum()\` (src/a.ts:1)
- Nothing uses \`label\` (src/a.ts:8)
- Only tests use \`sorted\` (src/a.ts:11)
- These files import each other now: src/a.ts, src/b.ts
- A new package: left-pad
- New code deletes files: \`rm(folder)\` (src/a.ts:9)
- New code asks whether a test runs it: \`process.env.VITEST\` (src/a.ts:9)
- A check is switched off: \`// @ts-expect-error\` (src/a.ts:10)
- 13 lines are not checked: src/a.css (12), src/b.css (1)
- 1 new test fails on the old code
`);
  });
});
