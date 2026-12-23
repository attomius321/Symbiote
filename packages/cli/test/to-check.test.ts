import { existsSync, readFileSync } from 'node:fs';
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
const browser = 'bwrap' in sandbox && existsSync(chromium.executablePath());

let repo: TestRepo | undefined;
afterEach(() => {
  repo?.cleanup();
  repo = undefined;
});

/** A change's check, its packages those of this repository. */
async function check(
  base: Record<string, string> = BASE,
  head: Record<string, string> = HEAD,
  options: Partial<ToCheckRequest> = {},
): Promise<{ result: ToCheckResult; steps: ToCheckStep[]; copy: string }> {
  const made = project(base, head);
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
    expect(result.lines).toEqual({ check: 4, held: 1, quiet: 3 });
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
      unused: [{ code: 'label' }],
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
    expect(result.lines).toEqual({ check: 4, held: 1, quiet: 3 });
    expect(result.tests.map((t) => t.failsOnOld)).toEqual([true]);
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
        failed: [{ name: 'was wrong already', path: 'e2e/page.spec.ts', line: 10 }],
      });
      expect(result.tests.map((t) => [t.name, t.failsOnOld])).toEqual([
        ['counts on', true],
        ['starts at none', false],
      ]);
    },
    120_000,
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
});

describe('the copy a check leaves', () => {
  it('is the next one’s: its packages stay', async () => {
    const { copy } = await check();
    expect(existsSync(join(copy, 'node_modules/vitest'))).toBe(true);
    expect(readFileSync(join(copy, 'src/cart.ts'), 'utf8')).not.toBe('');
  }, 60_000);
});
