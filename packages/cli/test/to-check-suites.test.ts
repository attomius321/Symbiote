import { describe, expect, it } from 'vitest';
import { playwrightsIn, vitestsIn, whyNoVitest } from '../src/to-check-suites.js';

describe('vitestsIn', () => {
  const find = (files: Record<string, unknown>) =>
    vitestsIn(Object.keys(files), (path) => {
      const file = files[path];
      return typeof file === 'string' ? file : JSON.stringify(file);
    });
  const uses = { devDependencies: { vitest: '^5' } };
  const suites = (scripts: Record<string, string>) => find({ 'package.json': { scripts } });
  it('is the root’s, with the configuration its script names', () => {
    expect(find({ 'package.json': { scripts: { test: 'vitest run' } } })).toEqual([{ folder: '' }]);
    expect(
      find({ 'package.json': { scripts: { test: 'vitest --config=conf/unit.ts --run' } } }),
    ).toEqual([{ folder: '', config: 'conf/unit.ts' }]);
    // The root's runs the packages' too: they are its projects.
    const packages = {
      'packages/a/package.json': { scripts: { test: 'vitest' } },
      'packages/a/vitest.config.ts': '',
    };
    const all = { 'vitest.config.ts': "export default { test: { projects: ['packages/*'] } };" };
    expect(find({ 'package.json': uses, ...packages, ...all })).toEqual([{ folder: '' }]);
    expect(find({ 'package.json': uses, ...packages, 'vitest.workspace.ts': '' })).toEqual([
      { folder: '' },
    ]);
  });
  it('is what its test script runs: each with its configuration, arguments and variables', () => {
    // vite's: the first script that runs one has not its unit tests, and one suite runs twice.
    const scripts = {
      test: 'pnpm test-unit && pnpm test-serve && pnpm test-build',
      'test-serve': 'vitest run -c vitest.config.e2e.ts',
      'test-bundled': 'VITE_TEST_BUNDLED_DEV=1 vitest run -c vitest.config.e2e.ts',
      'test-build': 'VITE_TEST_BUILD=1 vitest run -c vitest.config.e2e.ts',
      'test-unit': 'vitest run',
      bench: 'vitest bench -c vitest.bench.ts',
      types: 'node_modules/.bin/vitest --config=types.config.ts --typecheck.only',
      lint: 'eslint vitest.config.lint.ts -c eslint.config.js',
    };
    const e2e = { folder: '', config: 'vitest.config.e2e.ts' };
    expect(suites(scripts)).toEqual([
      { folder: '' },
      e2e,
      { ...e2e, env: { VITE_TEST_BUILD: '1' } },
    ]);
    expect(
      suites({
        test: 'run-s build "test:*"',
        build: 'tsc',
        'test:unit': `cross-env TZ=UTC NODE_OPTIONS='--expose-gc --no-warnings' vitest run --project "my unit" src`,
        'test:dom': 'cd web && npx vitest --environment=jsdom --globals',
        'test:all': 'npm run test',
      }),
    ).toEqual([
      {
        folder: '',
        args: ['--project', 'my unit', 'src'],
        env: { TZ: 'UTC', NODE_OPTIONS: '--expose-gc --no-warnings' },
      },
      { folder: 'web', args: ['--environment=jsdom', '--globals'] },
    ]);
  });
  it('is one where scripts differ only in how its tests are run and shown', () => {
    expect(
      suites({
        test: 'npm run test:once -- --coverage && npm run cover && npm run watch',
        'test:once': 'vitest run --reporter dot --outputFile=out.xml --shard 1/3 --bail=1',
        cover: 'vitest run --coverage.provider v8 --passWithNoTests 2>&1 | tee log.txt',
        watch: 'vitest --watch --ui --config ./vitest.config.ts',
      }),
    ).toEqual([{ folder: '' }]);
  });
  it('is each configuration that a script names where its test script runs none', () => {
    const scripts = {
      unit: 'tsc && node node_modules/vitest/vitest.mjs run --config ./unit.ts --coverage',
      both: 'npm run unit; CI=1 vitest run --config "./more.ts" --pool forks',
    };
    expect(suites(scripts)).toEqual([
      { folder: '', config: 'unit.ts' },
      { folder: '', config: 'more.ts', args: ['--pool', 'forks'], env: { CI: '1' } },
    ]);
    // Tests that its test script leaves out may want a network, or an hour.
    const live = { 'test:live': 'vitest run --config vitest.live.config.ts' };
    expect(suites({ ...live, test: 'vitest run' })).toEqual([{ folder: '' }]);
    // Scripts that each run a part of it: all of it, with what they all set.
    expect(
      suites({
        unit: 'TZ=UTC vitest run --project unit',
        dom: 'TZ=UTC DOM=1 vitest run --project dom',
        other: 'vitest related --run src/a.ts',
        first: 'vitest --root packages/a',
      }),
    ).toEqual([{ folder: '', env: { TZ: 'UTC' } }, { folder: 'packages/a' }]);
    // A script that calls itself, a variable of the shell's, and a folder that is not the project's.
    expect(
      suites({
        test: 'npm run again',
        again: 'npm test && A=$B C=1 vitest',
        out: 'cd .. && vitest',
      }),
    ).toEqual([{ folder: '', env: { C: '1' } }]);
    expect(find({ 'package.json': { ...uses, scripts: { bench: 'vitest bench' } } })).toEqual([]);
  });
  it('is each package’s where only those are run', () => {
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
    // The root's file may be what theirs start from.
    const packages = {
      'package.json': { ...uses, scripts: { test: 'turbo test' } },
      'packages/a/package.json': { scripts: { test: 'vitest run' } },
      'packages/a/vitest.config.ts': "import base from '../../vitest.config';",
    };
    expect(find({ ...packages, 'vitest.config.ts': 'export default {}' })).toEqual([
      { folder: 'packages/a' },
    ]);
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

describe('playwrightsIn', () => {
  const find = (files: Record<string, unknown>) =>
    playwrightsIn(Object.keys(files), (path) => JSON.stringify(files[path]));
  it('is each folder whose own script runs it, with the configuration it names', () => {
    expect(
      find({
        'package.json': { scripts: { 'test:e2e': 'pnpm --filter app run test:e2e' } },
        'app/package.json': { scripts: { 'test:e2e': 'playwright test' } },
        'app/playwright.config.ts': '',
        'site/package.json': { scripts: { e2e: 'playwright test -c e2e/pw.config.mjs' } },
        'site/e2e/pw.config.mjs': '',
        'spikes/x/playwright.config.ts': '',
      }),
    ).toEqual([
      { folder: 'app', config: 'playwright.config.ts' },
      { folder: 'site', config: 'e2e/pw.config.mjs' },
    ]);
  });
  it('has the variables that its script sets, and is what the test script runs first', () => {
    const files = { 'playwright.config.ts': '', 'e2e/full.config.ts': '' };
    const scripts = {
      debug: 'PWDEBUG=1 playwright test',
      test: 'vitest && npm run e2e',
      e2e: 'cross-env BASE_PATH=/app npx playwright test -c e2e/full.config.ts',
    };
    expect(find({ 'package.json': { scripts }, ...files })).toEqual([
      { folder: '', config: 'e2e/full.config.ts', env: { BASE_PATH: '/app' } },
    ]);
  });
  it('is the root’s when only its check names it', () => {
    expect(
      find({
        'package.json': { scripts: { e2e: 'npx playwright test' } },
        'playwright.config.js': '',
      }),
    ).toEqual([{ folder: '', config: 'playwright.config.js' }]);
    // A script without a configuration beside it has nothing to run.
    expect(find({ 'package.json': { scripts: { e2e: 'playwright test' } } })).toEqual([]);
  });
});

describe('whyNoVitest', () => {
  const why = (manifest: object) =>
    whyNoVitest(['src/a.ts', 'package.json'], () => JSON.stringify(manifest));
  it('tells a project without one from one whose Vitest another program runs', () => {
    const none = 'The project has no Vitest of version 3 or later.';
    expect(why({ scripts: { test: 'jest' } })).toBe(none);
    expect(why({ devDependencies: { vitest: '^2.1.8' } })).toBe(none);
    expect(why({ scripts: { test: 'ng test' }, devDependencies: { vitest: '^4.0.8' } })).toBe(
      'No script of the project runs Vitest, and it has no configuration for it.',
    );
  });
});
