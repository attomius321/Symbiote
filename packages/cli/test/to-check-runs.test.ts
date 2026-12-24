import type { BrowserRun, FailedTest, TestRun } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { addRun, hasSilent, mustPass } from '../src/to-check-runs.js';

const failed = (name: string, said?: string): FailedTest => ({
  name,
  path: 'test/db.test.ts',
  line: 3,
  ...(said === undefined ? {} : { said }),
});
const [ASKS, SAVES] = [failed('asks a database', 'no database'), failed('saves')];
const unloaded = (path: string) => ({ path, why: 'Cannot find zone.js' });
const none = (): TestRun => ({ tests: 0, failed: [] });

describe('the runs of a change’s tests (V120)', () => {
  it('puts the suites’ runs together, each of their lists whole', () => {
    const all = none();
    const a = {
      tests: 2,
      failed: [ASKS],
      unloaded: [unloaded('a/one.test.ts')],
      endless: ['a/two.test.ts'],
      apart: 1,
      why: 'Not all ran.',
    };
    addRun(all, a, 'packages/a');
    expect(all).toStrictEqual({ ...a, why: 'packages/a: Not all ran.' });
    const b = {
      tests: 3,
      failed: [SAVES],
      unloaded: [unloaded('b/one.test.ts')],
      endless: ['b/two.test.ts'],
      apart: 2,
      why: 'It did not start.',
    };
    addRun(all, b, 'packages/b');
    expect(all).toStrictEqual({
      tests: 5,
      failed: [ASKS, SAVES],
      unloaded: [unloaded('a/one.test.ts'), unloaded('b/one.test.ts')],
      endless: ['a/two.test.ts', 'b/two.test.ts'],
      apart: 3,
      why: 'packages/a: Not all ran.\npackages/b: It did not start.',
    });
  });

  it('names no suite where there is one, and says nothing of what it has not', () => {
    const all = none();
    addRun(all, { tests: 2, failed: [] });
    expect(all).toStrictEqual({ tests: 2, failed: [] });
    addRun(all, { ...none(), why: 'It did not start.' });
    expect(all).toStrictEqual({ tests: 2, failed: [], why: 'It did not start.' });
  });

  it('knows whether some of the tests can say nothing', () => {
    const run = { tests: 2, failed: [] };
    expect(hasSilent(run)).toBe(false);
    const some: Partial<TestRun>[] = [
      { failed: [ASKS] },
      { unloaded: [unloaded('one.test.ts')] },
      { endless: ['two.test.ts'] },
      { apart: 1 },
      { why: 'Not all ran.' },
    ];
    expect(some.filter((of) => hasSilent({ ...run, ...of }))).toEqual(some);
  });

  it('has an answer where a test passes, of either kind, and where there is no test', () => {
    const fails: TestRun = { tests: 1, failed: [ASKS] };
    const passes: TestRun = { tests: 2, failed: [ASKS] };
    for (const [unit, browser] of [[passes], [passes, fails], [fails, passes], [none()]] as const)
      expect(() => mustPass(unit, browser)).not.toThrow();
  });

  it('has none where no test passes, and says all that is wrong', () => {
    const why = (unit: TestRun, browser?: BrowserRun) => {
      try {
        mustPass(unit, browser);
      } catch (error) {
        return (error as Error).message.replace('None of the project’s tests passes here: ', '');
      }
      return undefined;
    };
    const asks = '1 of 1 unit test fails.\nasks a database (test/db.test.ts:3): no database';
    expect(why({ tests: 1, failed: [ASKS] })).toBe(asks);
    expect(why({ tests: 2, failed: [SAVES, ASKS] })).toBe(
      '2 of 2 unit tests fail.\nsaves (test/db.test.ts:3): It says nothing.',
    );
    const [one, two] = [unloaded('one.test.ts'), unloaded('two.test.ts')];
    expect(why({ ...none(), unloaded: [one] })).toBe(
      '1 test file does not load.\none.test.ts: Cannot find zone.js',
    );
    expect(why({ ...none(), unloaded: [one, two] })).toBe(
      '2 test files do not load.\none.test.ts: Cannot find zone.js',
    );
    expect(why({ tests: 1, failed: [ASKS], endless: ['two.test.ts'], apart: 1 })).toBe(
      `${asks}\n\n1 test file never ends, and was left out: two.test.ts.\n\n` +
        '1 test file was left out: Vitest runs it outside Node, such as in a browser.',
    );
    const late = 'The project does not build.';
    expect(why({ ...none(), why: late }, { tests: 1, failed: [ASKS], lacking: 1, why: late })).toBe(
      [
        late,
        '1 of 1 browser test fails.\nasks a database (test/db.test.ts:3): no database',
        'The browser of its tests is not installed.',
      ].join('\n\n'),
    );
  });
});
