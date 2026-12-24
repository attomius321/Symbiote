import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { breakFile, openRepo, type CodeBreak } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { openBox, type Box } from '../src/to-check-box.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import { PRELUDE } from '../src/to-check-planted.js';
import { unitTests, vitestsIn } from '../src/to-check-unit.js';
import { BASE, HEAD, installFrom, project } from './to-check-project.js';

const sandbox = await findSandbox(process.env);
const bwrap = 'bwrap' in sandbox ? sandbox.bwrap : undefined;

let repo: TestRepo | undefined;
let box: Box | undefined;
afterEach(() => {
  box?.stop();
  repo?.cleanup();
  repo = box = undefined;
});

/** The change's copy with every line of `path` broken, and its unit tests. */
async function broken(head = HEAD, use?: string) {
  const path = 'src/cart.ts';
  const made = project(BASE, head);
  repo = made.repo;
  box = await openBox(await openRepo(repo.root), join(tempDir(), 'box'), {
    env: process.env,
    ...(use ? { bwrap: use } : {}),
  });
  await box.checkout(made.head);
  installFrom(box.copy);
  const text = readFileSync(join(box.copy, path), 'utf8');
  const lines = new Set(text.split('\n').map((_, i) => i + 1));
  const { breaks, text: rewritten } = breakFile(path, text, lines, { prelude: PRELUDE });
  writeFileSync(join(box.copy, path), rewritten);
  return { breaks, tests: unitTests(box, { folder: '' }, { workers: 2 }) };
}
/** A test file that holds what `label` says of nothing, and does something wrong at those of its runs. */
const badAt = (
  runs: number[],
  wrong: string,
) => `import { appendFileSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { label } from '../src/cart';
it('says free', () => {
  label(2);
  appendFileSync('runs', 'x');
  if (${JSON.stringify(runs)}.includes(readFileSync('runs', 'utf8').length)) ${wrong};
  expect(label(0)).toBe('free');
});
`;
const words = (breaks: CodeBreak[], ids: Iterable<number>) =>
  [...ids].map((id) => breaks.find((b) => b.id === id)).map((b) => `${b?.code} ${b?.said}`);

describe('vitestsIn', () => {
  const find = (files: Record<string, unknown>) =>
    vitestsIn(Object.keys(files), (path) => {
      const file = files[path];
      return typeof file === 'string' ? file : JSON.stringify(file);
    });
  const uses = { devDependencies: { vitest: '^5' } };
  it('is the root’s, with the configuration its script names', () => {
    expect(find({ 'package.json': { scripts: { test: 'vitest run' } } })).toEqual([{ folder: '' }]);
    expect(
      find({ 'package.json': { scripts: { test: 'vitest --config=conf/unit.ts --run' } } }),
    ).toEqual([{ folder: '', config: 'conf/unit.ts' }]);
    // The root's runs the packages' too: they are its projects.
    expect(
      find({
        'package.json': uses,
        'vitest.config.ts': '',
        'packages/a/package.json': { scripts: { test: 'vitest' } },
        'packages/a/vitest.config.ts': '',
      }),
    ).toEqual([{ folder: '' }]);
  });
  it('is each configuration that its scripts name, its own before those', () => {
    // vite's: the first script that runs one has not its unit tests.
    const scripts = {
      test: 'pnpm test-unit && pnpm test-serve && pnpm test-build',
      'test-serve': 'vitest run -c vitest.config.e2e.ts',
      'test-build': 'VITE_TEST_BUILD=1 vitest run -c vitest.config.e2e.ts',
      'test-unit': 'vitest run',
      bench: 'vitest bench -c vitest.bench.ts',
      types: 'node_modules/.bin/vitest --config=types.config.ts --typecheck.only',
      lint: 'eslint vitest.config.lint.ts -c eslint.config.js',
    };
    expect(find({ 'package.json': { scripts } })).toEqual([
      { folder: '' },
      { folder: '', config: 'vitest.config.e2e.ts' },
    ]);
    const some = {
      unit: 'tsc && node node_modules/vitest/vitest.mjs run --config ./unit.ts --coverage',
      both: 'npm run unit; cross-env CI=1 vitest run --config "./more.ts"',
    };
    expect(find({ 'package.json': { scripts: some } })).toEqual([
      { folder: '', config: './unit.ts' },
      { folder: '', config: './more.ts' },
    ]);
    expect(find({ 'package.json': { ...uses, scripts: { bench: 'vitest bench' } } })).toEqual([]);
  });
  it('is each package’s where the root has none', () => {
    expect(
      find({
        'package.json': { ...uses, scripts: { test: 'pnpm -r test' } },
        'packages/a/package.json': { scripts: { test: 'vitest' } },
        'packages/b/package.json': uses,
        'packages/b/vite.config.ts': '',
        'packages/c/package.json': {},
        'packages/c/vite.config.ts': '',
      }),
    ).toEqual([{ folder: 'packages/a' }, { folder: 'packages/b' }]);
    expect(find({ 'package.json': { scripts: { test: 'jest' } } })).toEqual([]);
  });
  it('is none before version 3, where the project says so', () => {
    const at = (vitest: string, more = {}) =>
      find({
        'package.json': { scripts: { test: 'vitest' }, devDependencies: { vitest } },
        ...more,
      });
    for (const old of ['^2.1.8', '~1.6.0', '0.34.6', '2.x', '^1.0.0 || ^2.0.0'])
      expect(at(old), old).toEqual([]);
    for (const good of ['^3.0.0', '5.1.1', '^2.0.0 || ^3.0.0', '>=2', 'latest', 'catalog:', '*'])
      expect(at(good), good).toEqual([{ folder: '' }]);
    // A package may have a newer one of its own.
    const own = { scripts: { test: 'vitest' }, devDependencies: { vitest: '^4.1.0' } };
    expect(at('^2.1.8', { 'packages/a/package.json': own })).toEqual([{ folder: 'packages/a' }]);
  });
});

describe('unitTests (V120)', () => {
  it('says why the project’s Vitest does not start, without where in its code', async () => {
    const config = `import preset from './no-such-preset.js';\nexport default preset;\n`;
    const { tests } = await broken({ ...HEAD, 'vitest.config.ts': config });
    const { run, files } = await tests.base();
    expect(files).toEqual([]);
    expect(run).toMatchObject({ tests: 0, failed: [] });
    expect(run.why).toMatch(/^The project’s Vitest did not start:\n/);
    expect(run.why).toContain('no-such-preset');
    expect(run.why).not.toMatch(/^\s+at /m);
  });

  it.each(bwrap ? [undefined, bwrap] : [undefined])(
    'runs every test once, then each break under the tests that reach it (sandbox: %s)',
    async (use) => {
      const { breaks, tests } = await broken(HEAD, use);
      const base = await tests.base();
      expect(base.run).toEqual({ tests: 2, failed: [] });
      const ends = await tests.breaks(breaks.map((b) => b.id));
      const by = (state: string) =>
        words(
          breaks,
          [...ends].filter(([, end]) => end.state === state).map(([id]) => id),
        );
      expect(by('open')).toEqual(['sum > 100 with >= for >']);
      expect(by('unrun')).toEqual(
        words(
          breaks,
          breaks.filter((b) => b.name === 'label').map((b) => b.id),
        ),
      );
      expect(by('held')).toHaveLength(breaks.length - by('open').length - by('unrun').length);
      const discount = breaks.find((b) => b.code === 'sum -= discount' && b.kind === 'line');
      expect(ends.get(discount?.id ?? 0)).toMatchObject({
        state: 'held',
        by: { path: 'test/cart.test.ts', test: { name: 'takes the discount off over 100' } },
      });
    },
    60_000,
  );

  it('counts no failure that comes without the break too', async () => {
    const { breaks, tests } = await broken({
      ...HEAD,
      // Fails before the change is broken, and the second one at its second run only.
      'test/bad.test.ts': `import { existsSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { label } from '../src/cart';
it('was wrong already', () => { expect(label(1)).toBe('1'); });
it('fails later on', () => {
  const again = existsSync('ran');
  writeFileSync('ran', 'x');
  if (again) expect(label(2)).toBe('never');
  label(0);
});
`,
      'test/gone.test.ts': `import '../src/gone';\n`,
    });
    const base = await tests.base();
    expect(base.run.tests).toBe(4);
    expect(base.run.failed.map((t) => `${t.path}:${t.line} ${t.name}`)).toEqual([
      'test/bad.test.ts:4 was wrong already',
    ]);
    expect(base.run.unloaded).toEqual([
      { path: 'test/gone.test.ts', why: expect.stringContaining('src/gone') as string },
    ]);
    const label = breaks.filter((b) => b.name === 'label').map((b) => b.id);
    const ends = await tests.breaks(label);
    expect([...ends.values()].map((end) => end.state)).toEqual(label.map(() => 'open'));
  }, 60_000);

  it('has the tests that a failing hook keeps from running among those that fail, and why', async () => {
    const { tests } = await broken({
      ...HEAD,
      'test/hook.test.ts': `import { afterAll, beforeAll, describe, expect, it } from 'vitest';
describe('a > b', () => {
  beforeAll(() => { throw new Error('no such place'); });
  describe('within', () => {
    it('never runs', () => {});
  });
});
describe('after', () => {
  afterAll(() => { throw new Error('too late'); });
  it('runs', () => {});
  it.skip('is skipped', () => {});
});
it('fails', () => { throw new Error('No\\nway'); });
`,
    });
    const { run } = await tests.base();
    const path = 'test/hook.test.ts';
    expect(run).toEqual({
      tests: 5,
      failed: [
        { name: 'a > b › within › never runs', path, line: 5, said: 'no such place' },
        { name: 'fails', path, line: 13, said: 'No\nway' },
      ],
    });
  }, 60_000);

  it.each([
    ['fails once', [2], "expect(label(2)).toBe('never')"],
    ['fails for a while', [2, 3], "expect(label(2)).toBe('never')"],
    ['hangs for a while', [2, 3], 'for (;;);'],
  ])(
    'is not taken in by a test that %s by itself, and believes it later',
    async (_, runs, wrong) => {
      const { breaks, tests } = await broken({ ...HEAD, 'test/label.test.ts': badAt(runs, wrong) });
      await tests.base();
      const idOf = (code: string) => breaks.find((b) => b.code === code)?.id ?? 0;
      // Nothing asks what it says of two.
      const two = idOf('return sum.toFixed(2)');
      const quick = { graceMs: 1_500 };
      expect(await tests.breaks([two], quick)).toEqual(
        new Map([[two, { state: 'open', tests: 1 }]]),
      );
      const none = idOf("return 'free'");
      expect((await tests.breaks([none], quick)).get(none)).toMatchObject({
        state: 'held',
        by: { path: 'test/label.test.ts', test: { name: 'says free' } },
      });
    },
    60_000,
  );

  it('names the test that notices, not one before it that failed by itself', async () => {
    const own = `it('says two', () => expect(label(2)).toBe('2.00'));\n`;
    const file = badAt([2], "expect(label(2)).toBe('never')") + own;
    const { breaks, tests } = await broken({ ...HEAD, 'test/label.test.ts': file });
    await tests.base();
    const ids = breaks.filter((b) => b.code === 'return sum.toFixed(2)').map((b) => b.id);
    const [end] = (await tests.breaks(ids)).values();
    expect(end).toMatchObject({ state: 'held', tests: 2, by: { test: { name: 'says two' } } });
  }, 60_000);

  it('counts each test that ran on a break once, whatever failed by itself', async () => {
    const { breaks, tests } = await broken({
      ...HEAD,
      'test/first.test.ts': `import { it } from 'vitest';
import { label } from '../src/cart';
it('runs it', () => void label(2));
it('runs it again', () => void label(3));
`,
      'test/late.test.ts': `import { appendFileSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { label } from '../src/cart';
it('fails later on', () => {
  appendFileSync('ran', 'x');
  expect(label(2)).toBe(readFileSync('ran', 'utf8') === 'x' ? '2.00' : 'never');
});
it('runs it too', () => void label(2));
`,
    });
    await tests.base();
    const ids = breaks.filter((b) => b.code === 'return sum.toFixed(2)').map((b) => b.id);
    expect(ids).toHaveLength(1);
    const own = new Set(['test/first.test.ts']);
    const ends = await tests.breaks(ids, { own });
    expect([...ends.values()]).toEqual([{ state: 'open', tests: 3 }]);
  }, 60_000);

  it.skipIf(!bwrap)(
    'tries breaks side by side under tests that write in the project',
    async () => {
      const { breaks, tests } = await broken(
        {
          ...HEAD,
          // As vite's: it makes a folder of the project anew, and looks at what it put there.
          'test/label.test.ts': `import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { label } from '../src/cart';
it('has the folder to itself', async () => {
  const mine = String(process.pid) + performance.now();
  rmSync('made', { recursive: true, force: true });
  mkdirSync('made');
  writeFileSync('made/who', mine);
  await new Promise((done) => setTimeout(done, 300));
  expect(readFileSync('made/who', 'utf8')).toBe(mine);
  expect([label(0), label(2)]).toEqual(['free', '2.00']);
});
`,
        },
        bwrap,
      );
      await tests.base();
      const ids = breaks.filter((b) => b.name === 'label').map((b) => b.id);
      const ends = await tests.breaks(ids);
      expect(ids.length).toBeGreaterThan(3);
      expect(
        words(
          breaks,
          [...ends].filter(([, { state }]) => state !== 'held').map(([id]) => id),
        ),
      ).toEqual([]);
    },
    60_000,
  );

  it('has a global setup prepare for every test file, whichever runs first', async () => {
    const { breaks, tests } = await broken({
      ...HEAD,
      'vitest.config.ts': `export default { test: { globalSetup: './prepare.ts' } };\n`,
      // As vite's: it runs once in a Vitest, and makes what the files of its run need.
      'prepare.ts': `import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
export default ({ vitest }) => {
  rmSync('ready', { recursive: true, force: true });
  mkdirSync('ready');
  for (const path of vitest.state.getPaths()) writeFileSync('ready/' + basename(path), '');
};
`,
      'test/limit.test.ts': `import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('takes nothing off at 100', async () => {
  expect(existsSync('ready/limit.test.ts')).toBe(true);
  await new Promise((done) => setTimeout(done, 300));
  expect(total([100], 10)).toBe(100);
});
`,
    });
    expect((await tests.base()).run).toEqual({ tests: 3, failed: [] });
    const limit = breaks.find((b) => b.said === 'with >= for >');
    const ends = await tests.breaks([limit?.id ?? 0]);
    expect([...ends.values()]).toMatchObject([
      { state: 'held', by: { path: 'test/limit.test.ts' } },
    ]);
  }, 60_000);

  it('takes a break that never ends as noticed, and goes on', async () => {
    const { breaks, tests } = await broken({
      ...HEAD,
      'src/cart.ts': `export function total(prices: number[]): number {
  let at = 0;
  let sum = 0;
  while (at < prices.length) {
    sum += prices[at] ?? 0;
    at += 1;
  }
  return sum;
}
`,
      'test/cart.test.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', async () => {
  await new Promise((done) => setTimeout(done, 300));
  expect(total([1, 2])).toBe(3);
});
`,
      'test/empty.test.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('is nothing for no prices', () => expect(total([])).toBe(0));
`,
    });
    await tests.base();
    const step = breaks.find((b) => b.code === 'at += 1' && b.kind === 'line');
    const ends = await tests.breaks(
      breaks.map((b) => b.id),
      { graceMs: 1_500, own: new Set(['test/empty.test.ts']) },
    );
    // The first file ends: it is the second that does not.
    expect(ends.get(step?.id ?? 0)).toMatchObject({
      state: 'held',
      by: { path: 'test/cart.test.ts' },
    });
    expect(ends.size).toBe(breaks.length);
  }, 60_000);
});
