import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { openRepo, type ToCheckResult, type ToCheckStep } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import { toCheck, type ToCheckRequest } from '../src/to-check.js';
import { NoCheck } from '../src/to-check-project.js';
import { APP, BASE, HEAD, installFrom, MANIFEST, PAGE, project } from './to-check-project.js';

const sandbox = await findSandbox(process.env);
const { chromium } = createRequire(import.meta.url)('@playwright/test') as {
  chromium: { executablePath(): string };
};
const bwrap = 'bwrap' in sandbox ? sandbox.bwrap : undefined;
const browser = bwrap !== undefined && existsSync(chromium.executablePath());

let repo: TestRepo | undefined;
afterEach(() => {
  repo?.cleanup();
  repo = undefined;
});

/** A change's check, its packages those of this repository. */
async function check(
  base: Record<string, string> = BASE,
  head: Record<string, string> = HEAD,
  { removed, ...options }: Partial<ToCheckRequest> & { removed?: string[] } = {},
): Promise<{ result: ToCheckResult; steps: ToCheckStep[]; copy: string }> {
  const made = project(base, head, removed);
  repo = made.repo;
  const folder = join(tempDir(), 'box');
  const steps: ToCheckStep[] = [];
  const result = await toCheck({
    repo: await openRepo(repo.root),
    base: made.base,
    head: made.head,
    folder,
    env: process.env,
    workers: 2,
    install: (copy) => {
      installFrom(copy, ['vitest', 'typescript']);
      return Promise.resolve();
    },
    onProgress: ({ step }) => {
      if (steps.at(-1) !== step) steps.push(step);
    },
    ...options,
  });
  return { result, steps, copy: join(folder, 'copy') };
}

describe('toCheck (V120)', () => {
  it('says what no test holds, what was checked, and leaves the repository as it was', async () => {
    const { result, steps } = await check();
    expect(steps).toEqual(['copy', 'unit', 'breaks', 'old-code']);
    expect(
      result.places.map(({ name, from, to, gist, tries }) => ({ name, from, to, gist, tries })),
    ).toEqual([
      {
        name: 'label',
        from: 8,
        to: 11,
        gist: 'label()',
        tries: [{ code: 'label()', said: 'does nothing', tests: 0 }],
      },
      {
        name: 'total',
        from: 4,
        to: 4,
        gist: 'sum > 100',
        tries: [{ code: 'sum > 100', said: 'with >= for >', tests: 2 }],
      },
    ]);
    expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
    expect(result.tests).toEqual([
      {
        name: 'takes the discount off over 100',
        path: 'test/cart.test.ts',
        line: 6,
        failsOnOld: true,
      },
    ]);
    expect(result.expectations).toEqual([]);
    expect(result.facts).toMatchObject({
      unit: { tests: 2, failed: [] },
      unused: [],
    });
    expect(result.facts.browser).toBeUndefined();
    expect(result.facts.types).toBeUndefined();
    expect(repo?.git('status', '--porcelain')).toBe('');
    expect(repo?.git('worktree', 'list').split('\n')).toHaveLength(1);
  }, 60_000);

  it('knows a new test that passes on the old code: it says nothing of the change', async () => {
    const { result } = await check(BASE, {
      ...HEAD,
      'test/more.test.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it.each([
  [[1], 1],
  [[2, 2], 4],
])('adds %j', (prices, sum) => { expect(total(prices)).toBe(sum); });
it('says a sum', async () => {
  const { label } = await import('../src/cart');
  expect(label(1)).toBe('1.00');
});
`,
    });
    expect(result.tests.map((t) => [t.name, t.failsOnOld])).toEqual([
      ['takes the discount off over 100', true],
      ['adds %j', false],
      ['says a sum', true],
    ]);
  }, 60_000);

  it('breaks code whose tests stand in the same file, and tries these on it', async () => {
    const { result } = await check(
      {
        ...BASE,
        'vitest.config.ts': `export default { test: { includeSource: ['src/**/*.ts'] } };\n`,
      },
      {
        'src/size.ts': `export function size(n: number): string {
  return n < 10 ? 'small' : 'fits';
}

if (import.meta.vitest) {
  const { expect, it } = import.meta.vitest;
  const small = 9;
  it('is small', () => expect(size(small)).toBe('small'));
  it('fits', () => expect(size(11)).toBe('fits'));
}
`,
      },
    );
    expect(result.places.map((p) => [p.from, p.gist, p.tries.map((t) => t.said)])).toEqual([
      [2, 'n < 10', ['with <= for <']],
    ]);
    // The tests' own lines count nowhere.
    expect(result.lines).toEqual({ check: 1, held: 0, quiet: 3 });
    // They cannot stand in the old file without the new code beside them.
    expect(result.tests.map((t) => [t.name, t.failsOnOld])).toEqual([
      ['is small', undefined],
      ['fits', undefined],
    ]);
  }, 60_000);

  it('asks the compiler before a person, and the project’s own type check', async () => {
    const manifest = JSON.stringify({
      ...(JSON.parse(MANIFEST) as object),
      scripts: { test: 'vitest run', typecheck: 'node_modules/typescript/bin/tsc --noEmit' },
    });
    const { result, steps } = await check(
      {
        ...BASE,
        'package.json': manifest,
        'tsconfig.json': JSON.stringify({
          compilerOptions: { strict: true, target: 'es2022', module: 'preserve', types: [] },
          include: ['src'],
        }),
      },
      {
        ...HEAD,
        'src/cart.ts': `${HEAD['src/cart.ts'] ?? ''}
export const first = (names?: string[]): string => (names ? names.join() : 'none');
`,
      },
    );
    expect(steps.slice(0, 3)).toEqual(['copy', 'types', 'unit']);
    // The compiler refuses `names` turned round; that it does nothing is still to be looked at.
    expect(result.places.map((p) => p.tries.map((t) => `${t.code} ${t.said}`))).toEqual([
      ['label() does nothing'],
      ['first() does nothing'],
      ['sum > 100 with >= for >'],
    ]);
    expect(result.facts.types).toEqual({ command: 'npm run typecheck', ok: true });
  }, 60_000);

  it.skipIf(!('bwrap' in sandbox))(
    'builds before it says that the types do not fit, and leaves nothing built for the tests',
    async () => {
      const files = {
        ...BASE,
        '.gitignore': 'node_modules\ndist\n',
        'package.json': JSON.stringify({
          ...(JSON.parse(MANIFEST) as object),
          scripts: {
            test: 'vitest run',
            typecheck: 'node_modules/typescript/bin/tsc --noEmit --pretty false',
            build: 'mkdir -p dist && cp src/cart.ts dist/cart.ts',
          },
        }),
        'tsconfig.json': JSON.stringify({
          compilerOptions: { strict: true, target: 'es2022', module: 'preserve', types: [] },
          include: ['src'],
        }),
        'src/use.ts': "export { total } from '../dist/cart';\n",
        'test/cart.test.ts': (BASE['test/cart.test.ts'] ?? '').replace('src/cart', 'dist/cart'),
      };
      const head = {
        ...HEAD,
        'test/cart.test.ts': (HEAD['test/cart.test.ts'] ?? '').replace('src/cart', 'dist/cart'),
      };
      const use = 'bwrap' in sandbox ? { bwrap: sandbox.bwrap } : {};
      const { result } = await check(files, head, use);
      expect(result.facts.types).toEqual({ command: 'npm run typecheck', ok: true });
      // The tests run on a build that has the breaks in it, not on that one.
      expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
      repo?.cleanup();
      const wrong = { 'src/use.ts': "export { total, tax } from '../dist/cart';\n" };
      const { result: other } = await check(files, { ...head, ...wrong }, use);
      expect(other.facts.types).toEqual({
        command: 'npm run typecheck',
        ok: false,
        output: expect.stringMatching(
          /^src\/use\.ts\(1,17\): error TS2305: Module '"[^"]*"' has no exported member 'tax'\./,
        ) as string,
      });
    },
    60_000,
  );

  it('says which tests of a place did not pass in its copy, by what they import', async () => {
    const files = {
      'vitest.config.ts': `import { resolve } from 'node:path';
export default { resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } } };
`,
      'src/shop.ts': "export { label } from '@/cart';\n",
      // What it needs is not here, as a database is not.
      'test/shop.test.ts': `import { beforeEach, expect, it } from 'vitest';
import { label } from '@/shop';
beforeEach(() => { throw new Error('connect ECONNREFUSED 127.0.0.1:27017'); });
it('says free', () => { expect(label(0)).toBe('free'); });
`,
      'test/gone.test.ts': "import '@/tax';\nimport './no-such-helper';\n",
      'test/other.test.ts':
        "import { it } from 'vitest';\nit('fails', () => { throw new Error('no'); });\n",
      'src/tax.ts': 'export const tax = 1;\n',
    };
    const { result } = await check(
      { ...BASE, ...files },
      { ...HEAD, 'src/tax.ts': 'export const tax = (sum: number) => sum * 0.2;\n' },
    );
    expect(result.places.every((p) => p.silent)).toBe(true);
    expect(result.places.map((p) => [p.path, p.gist, p.absent])).toEqual([
      ['src/cart.ts', 'label()', ['test/shop.test.ts']],
      ['src/cart.ts', 'sum > 100', ['test/shop.test.ts']],
      ['src/tax.ts', 'tax()', ['test/gone.test.ts']],
    ]);
  }, 60_000);

  it('says that some tests had no say, also where none of them uses the file', async () => {
    const asks = `import { it } from 'vitest';
it('asks a database', () => { throw new Error('no database'); });
`;
    const { result } = await check({ ...BASE, 'test/db.test.ts': asks }, HEAD);
    expect(result.facts.unit).toMatchObject({ tests: 3, failed: [{ name: 'asks a database' }] });
    const heard = result.places.map(({ silent, absent }) => ({ silent, absent }));
    expect(new Set(heard.map((h) => JSON.stringify(h)))).toEqual(new Set(['{"silent":true}']));
  }, 60_000);

  it('says that an older test is off where its file has no test’s name now, and none ran it', async () => {
    const test = (name: string) =>
      `import { expect, it } from 'vitest';\nit('${name}', () => { expect(1).toBe(1); });\n`;
    const { result } = await check(
      {
        ...BASE,
        'vitest.config.js': `export default { test: { include: ['test/*.test.ts', 'test/all/*.ts'] } };\n`,
        'test/old.test.ts': test('runs no more'),
        'test/all/kept.test.ts': test('runs by its folder'),
      },
      {
        ...HEAD,
        'test/old.off.ts': test('runs no more'),
        'test/all/kept.ts': test('runs by its folder'),
      },
      { removed: ['test/old.test.ts', 'test/all/kept.test.ts'] },
    );
    expect(result.facts.unit).toEqual({ tests: 3, failed: [] });
    expect(result.facts.off).toEqual([{ name: 'runs no more', path: 'test/old.off.ts', line: 2 }]);
    expect(result.facts.removed).toEqual([]);
  }, 60_000);

  it('runs each Vitest that the project’s test script runs', async () => {
    const scripts = {
      test: 'vitest run && npm run test:limits && npm run test:none',
      'test:limits': 'vitest run -c vitest.limits.js',
      'test:none': 'vitest run -c vitest.none.js',
    };
    const limits = "export default { test: { include: ['limits/*.check.ts'] } };\n";
    const { result } = await check(
      {
        ...BASE,
        'package.json': JSON.stringify({ ...(JSON.parse(MANIFEST) as object), scripts }),
        'vitest.limits.js': limits,
        'vitest.none.js': "import './no-such-preset.js';\n",
      },
      {
        ...HEAD,
        'limits/cart.check.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('takes nothing off at 100', () => {
  expect(total([100], 10)).toBe(100);
});
`,
      },
    );
    expect(result.places.map((p) => p.tries.map((t) => `${t.code} ${t.said}`))).toEqual([
      ['label() does nothing'],
    ]);
    expect(result.lines).toEqual({ check: 3, held: 3, quiet: 2 });
    expect(result.facts.unit).toEqual({
      tests: 3,
      failed: [],
      why: expect.stringMatching(
        /^vitest\.none\.js: The project’s Vitest did not start:/,
      ) as string,
    });
    expect(result.tests.map((t) => [t.path, t.failsOnOld])).toEqual([
      ['limits/cart.check.ts', false],
      ['test/cart.test.ts', true],
    ]);
  }, 60_000);

  it('runs its tests as the project’s own script does: its files, options and variables', async () => {
    const files = {
      'package.json': JSON.stringify({
        ...(JSON.parse(MANIFEST) as object),
        scripts: {
          test: 'npm run unit && LOUD=1 npm run unit',
          unit: 'vitest run --globals test/',
        },
      }),
      'test/label.test.ts': `import { label } from '../src/cart';
declare const it: (name: string, test: () => void) => void, expect: (value: unknown) => any;
it('is loud where it is asked to be', () => {
  if (process.env.LOUD) expect(label(0)).toBe('free');
});
`,
      // No part of what the script runs.
      'other/wrong.test.ts': "import '../src/gone';\n",
    };
    const { result } = await check({ ...BASE, ...files }, HEAD);
    // Three tests at either run.
    expect(result.facts.unit).toEqual({ tests: 6, failed: [] });
    expect(result.places.map((p) => p.tries.map((t) => `${t.code} ${t.said}`))).toEqual([
      ['sum > 100 with >= for >'],
      ['return sum.toFixed(2) gives nothing'],
    ]);
  }, 60_000);

  it('says which test files did not run for want of a browser of Vitest’s', async () => {
    const { result } = await check(
      {
        ...BASE,
        'vitest.config.ts': `// Whatever Vitest asks of it, it has a function for.
const none = new Proxy(() => none, {
  get: (_, name) => (name === 'plugins' ? [] : name === 'then' ? undefined : none),
});
const provider = { name: 'none', options: {}, serverFactory: async () => none };
export default {
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/*.test.ts'] } },
      {
        test: {
          name: 'page',
          include: ['page/*.test.ts'],
          browser: { enabled: true, provider, instances: [{ browser: 'chromium' }] },
        },
      },
    ],
  },
};
`,
        'page/cart.test.ts': "import '../src/cart';\n",
      },
      HEAD,
    );
    expect(result.facts.unit).toEqual({ tests: 2, failed: [], apart: 1 });
    expect(result.places[0]?.absent).toEqual(['page/cart.test.ts']);
  }, 60_000);

  it('goes on without a test file that never ends, and says where it might have noticed', async () => {
    const waits = "import { label } from '../src/cart';\nlabel(1);\nawait new Promise(() => {});\n";
    const { result } = await check({ ...BASE, 'test/waits.test.ts': waits }, HEAD, {
      // Vitest starts within this on a busy machine too.
      silentMs: 8_000,
    });
    expect(result.facts.unit).toEqual({ tests: 2, failed: [], endless: ['test/waits.test.ts'] });
    expect(result.places[0]).toMatchObject({ silent: true, absent: ['test/waits.test.ts'] });
    expect(result.lines.held).toBeGreaterThan(0);
  }, 90_000);

  it('builds first when the tests need what the project builds', async () => {
    const manifest = JSON.stringify({
      ...(JSON.parse(MANIFEST) as object),
      scripts: { test: 'vitest run', build: 'mkdir -p dist && cp src/cart.ts dist/cart.ts' },
    });
    const from = (files: Record<string, string>) => ({
      ...files,
      '.gitignore': 'node_modules\ndist\n',
      'package.json': manifest,
      'test/cart.test.ts': (files['test/cart.test.ts'] ?? '').replace(
        '../src/cart',
        '../dist/cart',
      ),
    });
    const { result } = await check(from(BASE), from(HEAD));
    expect(result.facts.unit).toEqual({ tests: 2, failed: [] });
    expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
    expect(result.tests.map((t) => t.failsOnOld)).toEqual([true]);
  }, 60_000);

  it.runIf(bwrap)(
    'counts no test as failed that reads a TypeScript configuration, which the build is told in',
    async () => {
      const scripts = { test: 'vitest run', build: 'mkdir -p dist && cp src/cart.ts dist/cart.ts' };
      const read = (path: string) => `JSON.parse(readFileSync('${path}', 'utf8'))`;
      const { result } = await check(
        {
          ...BASE,
          '.gitignore': 'node_modules\ndist\n',
          'package.json': JSON.stringify({ ...(JSON.parse(MANIFEST) as object), scripts }),
          'tsconfig.json': '{ "compilerOptions": { "strict": true } }',
          'test/broken/tsconfig.json': '{ "compilerOptions": }',
          'test/built.test.ts': `import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../dist/cart';
it('adds', () => { expect(total([1, 2])).toBe(3); });
it('is strict', () => {
  expect(${read('tsconfig.json')}).toEqual({ compilerOptions: { strict: true } });
});
`,
          'test/broken.test.ts': `import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../dist/cart';
it('has a broken one', () => {
  expect(total([1])).toBe(1);
  expect(() => ${read('test/broken/tsconfig.json')}).toThrow(/token '}'/);
});
`,
        },
        HEAD,
        { ...(bwrap ? { bwrap } : {}) },
      );
      expect(result.facts.unit).toEqual({ tests: 5, failed: [] });
    },
    60_000,
  );

  it('asks the compiler also where it built the project, which it does without checking', async () => {
    const strict = { strict: true, target: 'es2022', module: 'preserve', types: [] };
    const files = {
      'package.json': JSON.stringify({
        ...(JSON.parse(MANIFEST) as object),
        scripts: { test: 'vitest run', build: 'mkdir -p dist && cp src/none.ts dist/none.ts' },
      }),
      '.gitignore': 'node_modules\ndist\n',
      'tsconfig.json': JSON.stringify({ compilerOptions: strict, include: ['src'] }),
      'test/none.test.ts': `import { expect, it } from 'vitest';
import { isNone } from '../dist/none';
it('knows an empty list', () => { expect([isNone([]), isNone(['a'])]).toEqual([true, false]); });
`,
      'src/none.ts': "export const isNone = (names?: string[]): boolean => names?.join() === '';\n",
    };
    const checks = 'names !== undefined && names.length === 0';
    const { result } = await check(files, {
      ...files,
      'src/none.ts': `export const isNone = (names?: string[]): boolean => ${checks};\n`,
    });
    expect(result.facts.unit).toEqual({ tests: 1, failed: [] });
    // No test has no list, and without that half it does not compile.
    expect(result.places).toEqual([]);
    expect(result.lines).toEqual({ check: 0, held: 1, quiet: 0 });
  }, 60_000);

  it('builds first when a test fails for want of it: it may start what the project builds', async () => {
    const cli = (...lines: string[]) => ({
      'src/cli.mjs': ['const [a, b] = process.argv.slice(2).map(Number);', ...lines, ''].join('\n'),
    });
    const { result } = await check(
      {
        ...cli('process.stdout.write(String(a));'),
        '.gitignore': 'node_modules\ndist\n',
        'package.json': JSON.stringify({
          ...(JSON.parse(MANIFEST) as object),
          scripts: { test: 'vitest run', build: 'mkdir -p dist && cp src/cli.mjs dist/cli.mjs' },
        }),
        'test/cli.test.ts': `import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('prints the sum', () => {
  const said = execFileSync(process.execPath, ['dist/cli.mjs', '1', '2'], { encoding: 'utf8' });
  expect(said).toBe('3');
});
`,
      },
      cli('let sum = a + b;', 'if (a > 100) sum = 100;', 'process.stdout.write(String(sum));'),
    );
    expect(result.facts.unit).toEqual({ tests: 1, failed: [] });
    expect(result.places.map((p) => p.tries.map((t) => [t.code, t.tests]))).toEqual([
      [
        ['a > 100', 1],
        ['sum = 100', 0],
      ],
    ]);
    expect(result.lines).toEqual({ check: 1, held: 2, quiet: 0 });
  }, 60_000);

  it('builds first when the project’s Vitest itself starts only on what the project builds', async () => {
    const manifest = JSON.stringify({
      ...(JSON.parse(MANIFEST) as object),
      scripts: { test: 'vitest run', build: 'mkdir -p dist && cp conf.js dist/conf.js' },
    });
    const from = (files: Record<string, string>) => ({
      ...files,
      '.gitignore': 'node_modules\ndist\n',
      'package.json': manifest,
      'conf.js': "export default { test: { include: ['test/**/*.test.ts'] } };\n",
      'vitest.config.js': "export { default } from './dist/conf.js';\n",
    });
    const { result, steps } = await check(from(BASE), from(HEAD));
    expect(steps).toEqual(['copy', 'unit', 'breaks', 'old-code']);
    expect(result.facts.unit).toEqual({ tests: 2, failed: [] });
    expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
    expect(result.tests.map((t) => t.failsOnOld)).toEqual([true]);
  }, 60_000);

  it('runs the tests once where the project does not build, unless some do not load', async () => {
    const manifest = JSON.stringify({
      ...(JSON.parse(MANIFEST) as object),
      scripts: { test: 'vitest run', build: 'echo no DATABASE_URL && exit 3' },
    });
    const ran = join(tempDir(), 'ran');
    const files = {
      'package.json': manifest,
      'test/other.test.ts': `import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
appendFileSync(${JSON.stringify(ran)}, 'x');
it('wants a database', () => { throw new Error('no'); });
`,
    };
    const { result } = await check({ ...BASE, ...files }, HEAD);
    // Once, and what failed once more.
    expect(readFileSync(ran, 'utf8')).toBe('xx');
    expect(result.facts.unit).toMatchObject({ tests: 3, failed: [{ name: 'wants a database' }] });
    expect(result.facts.unit).not.toHaveProperty('why');
  }, 60_000);

  it.runIf(bwrap)(
    'counts no test as failed that reads the code, and finds Symbiote’s breaks in it',
    async () => {
      const reads = `import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
const text = readFileSync('src/cart.ts', 'utf8');
it('keeps its limit', () => { expect(text).toMatch(/if \\(sum > 100\\) sum -= discount;/); });
it('fails anyway', () => { expect(text).toBe(''); });
`;
      // This one does not even load.
      const strict = `import { readFileSync } from 'node:fs';
import { it } from 'vitest';
if (!readFileSync('src/cart.ts', 'utf8').startsWith('export')) throw new Error('no export');
it('starts with its exports', () => {});
`;
      const { result } = await check(
        BASE,
        { ...HEAD, 'test/reads.test.ts': reads, 'test/strict.test.ts': strict },
        { ...(bwrap ? { bwrap } : {}) },
      );
      expect(result.facts.unit).toEqual({
        tests: 5,
        failed: [expect.objectContaining({ name: 'fails anyway', path: 'test/reads.test.ts' })],
      });
      expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
    },
    60_000,
  );

  it('breaks a pattern for HTML comments so that Vite still reads the file', async () => {
    const { result } = await check(BASE, {
      ...HEAD,
      'src/text.ts': `export const clean = (text: string) => text.replace(/<!--.*?-->/g, '');
export const isDraft = (text: string) => /<!-- draft/.test(text);
`,
      'test/text.test.ts': `import { expect, it } from 'vitest';
import { clean, isDraft } from '../src/text';
it('takes comments out', () => { expect(clean('a<!-- b -->c')).toBe('ac'); });
it('knows a draft', () => { expect(isDraft('<!-- draft -->')).toBe(true); });
`,
    });
    expect(result.facts.unit).toEqual({ tests: 4, failed: [] });
    expect(result.places.some((p) => p.path === 'src/text.ts')).toBe(false);
    expect(result.lines).toEqual({ check: 4, held: 4, quiet: 2 });
  }, 60_000);

  it('says which tests do not load, and why, and goes on with the others', async () => {
    const { result } = await check(BASE, {
      ...HEAD,
      'test/gone.test.ts': "import '../src/gone';\n",
    });
    expect(result.facts.unit).toEqual({
      tests: 2,
      failed: [],
      unloaded: [{ path: 'test/gone.test.ts', why: expect.stringContaining('src/gone') as string }],
    });
    expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
  }, 60_000);

  it('goes on with the other packages’ tests where one’s Vitest does not start', async () => {
    const vitest = { devDependencies: { vitest: '*' }, scripts: { test: 'vitest run' } };
    const inA = (files: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(files).map(([path, text]) => [
          path.startsWith('.') ? path : `packages/a/${path}`,
          text,
        ]),
      );
    const { result } = await check(
      {
        ...inA(BASE),
        'package.json': JSON.stringify({ type: 'module', workspaces: ['packages/*'] }),
        'packages/b/package.json': JSON.stringify(vitest),
        'packages/b/vitest.config.mjs': "import './no-such-preset.mjs';\nexport default {};\n",
      },
      inA(HEAD),
    );
    expect(result.facts.unit).toEqual({
      tests: 2,
      failed: [],
      why: expect.stringMatching(
        /^packages\/b: The project’s Vitest did not start:\n[^]*no-such-preset/,
      ) as string,
    });
    expect(result.lines).toEqual({ check: 4, held: 2, quiet: 2 });
  }, 60_000);

  it('gives no answer where no test runs at all: that none notices would mean nothing', async () => {
    const setup = {
      'vitest.config.js': "export default { test: { setupFiles: ['test/setup.ts'] } };\n",
      'test/setup.ts': "import 'zone.js';\n",
    };
    const ended = check({ ...BASE, ...setup }, HEAD);
    await expect(ended).rejects.toThrow(
      /^None of the project’s tests passes here: 1 test file does not load\.\ntest\/cart\.test\.ts: [^]*zone\.js/,
    );
  }, 60_000);

  it('gives none where every test fails anyway', async () => {
    const setup = {
      'vitest.config.js': "export default { test: { setupFiles: ['test/setup.ts'] } };\n",
      'test/setup.ts': `import { beforeEach } from 'vitest';
beforeEach(() => { throw new Error('getaddrinfo EAI_AGAIN api.test'); });
`,
    };
    const ended = check({ ...BASE, ...setup }, HEAD);
    await expect(ended).rejects.toThrow(
      'None of the project’s tests passes here: 2 of 2 unit tests fail.\n' +
        'adds the prices (test/cart.test.ts:3): getaddrinfo EAI_AGAIN api.test',
    );
  }, 60_000);

  /** The page, with a unit test beside its browser tests. */
  const page = {
    ...PAGE,
    'package.json': JSON.stringify({
      name: 'page',
      type: 'module',
      scripts: { test: 'vitest run', e2e: 'playwright test' },
    }),
    'vitest.config.js': "export default { test: { include: ['test/*.test.js'] } };\n",
    'src/app.mjs': `const out = document.querySelector('output');
document.querySelector('button').addEventListener('click', () => {
  out.textContent = '1';
});
`,
    'test/words.test.js': `import { expect, it } from 'vitest';
import { greeting } from '../src/words.mjs';
it('greets', () => expect(greeting('you')).toBe('Hello you'));
`,
  };
  const twice = `test('counts on', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button').click({ clickCount: 2 });
  await expect(page.getByRole('status')).toHaveText('2');
});
test('starts at none', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('0');
});
`;
  const change = {
    'src/app.mjs': APP,
    'e2e/page.spec.ts': `${PAGE['e2e/page.spec.ts'] ?? ''}${twice}`,
  };
  const withPlaywright = (copy: string) => {
    installFrom(copy, ['vitest', '@playwright/test']);
    return Promise.resolve();
  };

  it.skipIf(!browser)(
    'asks the browser tests about what no unit test noticed, the new ones on the old code too',
    async () => {
      const { result, steps } = await check(page, change, {
        ...sandbox,
        install: withPlaywright,
      });
      expect(steps).toEqual(['copy', 'unit', 'breaks', 'browser', 'browser-breaks', 'old-code']);
      expect(result.places.map((p) => p.tries.map((t) => [t.code, t.said, t.tests]))).toEqual([
        [
          ['count > 100', 'with >= for >', 2],
          ["out.textContent = 'many'", 'left out', 0],
        ],
        [['never()', 'does nothing', 0]],
      ]);
      expect(result.facts.unit).toEqual({ tests: 1, failed: [] });
      expect(result.facts.browser).toEqual({
        tests: 5,
        failed: [
          {
            ...{ name: 'was wrong already', path: 'e2e/page.spec.ts', line: 10 },
            said: expect.stringMatching(/^Error: expect\(locator\)\.toHaveText/) as string,
          },
        ],
      });
      expect(result.tests.map((t) => [t.name, t.failsOnOld])).toEqual([
        ['counts on', true],
        ['starts at none', false],
      ]);
    },
    120_000,
  );

  it.skipIf(!browser)(
    'tries what only the project’s build runs: the pages that it makes',
    async () => {
      const made = {
        ...page,
        'package.json': JSON.stringify({
          name: 'page',
          type: 'module',
          scripts: { test: 'vitest run', e2e: 'playwright test', build: 'node build.mjs' },
        }),
        'playwright.config.ts':
          PAGE['playwright.config.ts']?.replace('node build.mjs && ', '') ?? '',
        'build.mjs': `import { cpSync, writeFileSync } from 'node:fs';
import { heading, tip } from './src/heading.mjs';
cpSync('src/app.mjs', 'dist/app.mjs');
writeFileSync('dist/heading.txt', heading(['Shop', 'Cart']) + tip());
`,
        'src/heading.mjs': "export const heading = () => '';\nexport const tip = () => '';\n",
        'server.mjs':
          PAGE['server.mjs']?.replace(
            "'<button>",
            "readFileSync('dist/heading.txt', 'utf8') + '<button>",
          ) ?? '',
      };
      const { result } = await check(
        made,
        {
          'src/heading.mjs': `export function heading(words) {
  return '<h1>' + words.join('/') + '</h1>';
}
export function tip() {
  return '<i>new</i>';
}
`,
          'e2e/page.spec.ts': `${PAGE['e2e/page.spec.ts'] ?? ''}test('names the shop', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading')).toHaveText('Shop/Cart');
});
`,
        },
        { ...sandbox, install: withPlaywright },
      );
      // Two of the three tests that pass see it, and one asks for something else: all were asked.
      expect(result.places.map((p) => p.tries.map((t) => [t.code, t.said, t.tests]))).toEqual([
        [['tip()', 'does nothing', 3]],
      ]);
    },
    120_000,
  );

  it.skipIf(!browser)(
    'says once that the project does not build where no test runs for it',
    async () => {
      const manifest = JSON.parse(page['package.json']) as { scripts: object };
      const scripts = { ...manifest.scripts, build: 'echo No such theme >&2; exit 1' };
      const said = await check(
        {
          ...page,
          'package.json': JSON.stringify({ ...manifest, scripts }),
          'test/words.test.js': "import '../dist/words.mjs';\n",
        },
        change,
        { ...sandbox, install: withPlaywright },
      ).then(
        () => 'an answer',
        (error: unknown) => (error as Error).message,
      );
      expect(said).toMatch(
        /^None of the project’s tests passes here: 1 test file does not load\.\ntest\/words\.test\.js: /,
      );
      expect(said.match(/^The project does not build \(npm run build\):$/gm)).toHaveLength(1);
    },
    60_000,
  );

  it.skipIf(!browser)(
    'says why the browser tests did not run, and goes on',
    async () => {
      const without = { ...sandbox, install: withPlaywright };
      const { result } = await check(
        { ...page, 'server.mjs': "throw new Error('no such port');\n" },
        change,
        without,
      );
      expect(result.facts.browser).toEqual({
        tests: 0,
        failed: [],
        why: expect.stringContaining('webServer') as string,
      });
      expect(result.places[0]?.tries[0]?.tests).toBe(0);
      const { steps, result: off } = await check(page, change, { ...without, browser: false });
      expect(steps).toEqual(['copy', 'unit', 'breaks', 'old-code']);
      expect(off.facts.browser).toEqual({ tests: 0, failed: [], why: 'They were not asked for.' });
    },
    120_000,
  );

  it('has an answer where no unit test is there, and the browser tests were not asked for', async () => {
    const none = Object.entries(page).filter(([path]) => path !== 'test/words.test.js');
    const { result } = await check(
      Object.fromEntries(none),
      { 'src/app.mjs': APP },
      { browser: false },
    );
    expect(result.facts.unit).toEqual({ tests: 0, failed: [] });
    expect(result.facts.browser?.why).toBe('They were not asked for.');
    expect(result.lines).toMatchObject({ held: 0 });
    expect(result.places.map((p) => [p.unit, p.tries[0]?.tests])).toEqual([
      [true, 0],
      [true, 0],
    ]);
  }, 60_000);

  it('has nothing to break where no code changed, and runs nothing', async () => {
    const { result, steps } = await check(BASE, { 'README.md': 'words\n' });
    expect(steps).toEqual([]);
    expect(result.places).toEqual([]);
    expect(result.facts.unit).toEqual({ tests: 0, failed: [] });
  });

  it('says why there is no check: no Vitest, or packages that do not install', async () => {
    const plain = { 'package.json': '{}', 'src/a.ts': 'export const a = 1;\n' };
    const change = { 'src/a.ts': 'export const a = (n: number) => n + 1;\n' };
    await expect(check(plain, change)).rejects.toThrow(NoCheck);
    await expect(check(plain, change)).rejects.toThrow(/Vitest/);
    const failing = () => Promise.reject(new Error('no such package'));
    await expect(check(BASE, HEAD, { install: failing })).rejects.toThrow('no such package');
  });

  it('stops when it is told to, and leaves nothing running', async () => {
    const stop = new AbortController();
    const ended = check(BASE, HEAD, {
      signal: stop.signal,
      onProgress: ({ step }) => {
        if (step === 'unit') stop.abort();
      },
    });
    await expect(ended).rejects.toThrow(/abort/i);
  }, 30_000);

  it.runIf(bwrap)(
    'begins nothing more once it is told to: no build for types that did not end',
    async () => {
      const [stop, folder] = [new AbortController(), join(tempDir(), 'box')];
      const begun = join(folder, 'runs/project/home/begun');
      const scripts = {
        test: 'vitest run',
        typecheck: 'echo types >> "$HOME/begun"; sleep 60',
        build: 'echo build >> "$HOME/begun"',
      };
      const manifest = JSON.stringify({
        type: 'module',
        scripts,
        devDependencies: { vitest: '*' },
      });
      const options = { signal: stop.signal, folder, ...(bwrap ? { bwrap } : {}) };
      const ended = check({ ...BASE, 'package.json': manifest }, HEAD, options);
      await expect.poll(() => existsSync(begun), { timeout: 20_000 }).toBe(true);
      stop.abort();
      await expect(ended).rejects.toThrow(/abort/i);
      expect(readFileSync(begun, 'utf8')).toBe('types\n');
    },
    30_000,
  );
});

describe('the copy a check leaves', () => {
  it('is the next one’s: its packages stay', async () => {
    const { copy } = await check();
    expect(existsSync(join(copy, 'node_modules/vitest'))).toBe(true);
    expect(readFileSync(join(copy, 'src/cart.ts'), 'utf8')).not.toBe('');
  }, 60_000);

  // A run may write in them: a package manager that found no network once left none.
  it.each([
    ['stay where all went well', {}, true],
    ['go where a test file does not load', { 'test/gone.test.ts': "import 'gone';\n" }, false],
    ['go where Vitest does not start', { 'vitest.config.js': "import 'gone';\n" }, false],
  ])(
    'has packages that %s',
    async (_, more, stay) => {
      const folder = join(tempDir(), 'box');
      const noted = join(folder, 'installed.json');
      const install = (copy: string) => {
        installFrom(copy, ['vitest', 'typescript']);
        writeFileSync(noted, '{}');
        return Promise.resolve();
      };
      await check(BASE, { ...HEAD, ...more }, { folder, install }).catch(() => undefined);
      expect(existsSync(noted)).toBe(stay);
    },
    60_000,
  );
});
