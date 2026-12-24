import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { breakFile, openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import {
  browserTests,
  heard,
  playwrightsIn,
  reachedBy,
  type Alone,
} from '../src/to-check-browser.js';
import { openBox, type Box } from '../src/to-check-box.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import type { BrowserTest } from '../src/to-check-report.js';
import { playwrightConfig, PRELUDE } from '../src/to-check-planted.js';
import type { UnitResult } from '../src/to-check-unit.js';
import { APP, installFrom, PAGE, project } from './to-check-project.js';

const sandbox = await findSandbox(process.env);
const bwrap = 'bwrap' in sandbox ? sandbox.bwrap : undefined;
const { chromium } = createRequire(import.meta.url)('@playwright/test') as {
  chromium: { executablePath(): string };
};
const browser = existsSync(chromium.executablePath());

let repo: TestRepo | undefined;
let box: Box | undefined;
afterEach(() => {
  box?.stop();
  repo?.cleanup();
  repo = box = undefined;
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

const test = (name: string, more: Partial<BrowserTest> = {}): BrowserTest => ({
  key: name,
  name,
  path: 'e2e/a.spec.ts',
  line: 1,
  who: '0',
  from: 0,
  ms: 100,
  state: 'passed',
  ...more,
});

describe('reachedBy', () => {
  it('gives a note to the test its worker ran then, and one without a worker to all that ran', () => {
    const a = test('a', { from: 1_000 });
    const b = test('b', { from: 5_000 });
    const c = test('c', { who: '1', from: 900, ms: 5_000 });
    const reached = reachedBy(
      [a, b, c],
      [
        { who: '0', text: '1050\t1,2\n5050\t2\n20000\t9\n' },
        { who: '1', text: '950\t3\n' },
        // The server the whole run shares: whoever was at work.
        { who: '-', text: '1060\t4\n' },
      ],
    );
    const names = (id: number) => (reached.get(id) ?? []).map((t) => t.name).sort();
    expect([1, 2, 3, 4, 9].map(names)).toEqual([['a'], ['a', 'b'], ['c'], ['a', 'c'], []]);
  });
});

describe('heard: whose a failure is', () => {
  const failed = (at: string) => test('opens', { state: 'failed', at });
  const fails = (at: string) => ({ failed: failed(at) });
  /** What the test does alone, in turn: with nothing broken, and with a break in it. */
  function told(off: Awaited<ReturnType<Alone>>[], on: Awaited<ReturnType<Alone>>[]) {
    const alone = vi.fn<Alone>((id) => Promise.resolve((id === 'off' ? off : on).shift() ?? {}));
    return { alone, isBreaks: heard(alone) };
  }

  it('is the break’s when the test passes without it and fails with it again', async () => {
    const { alone, isBreaks } = told([], [fails('a:20'), {}, fails('a:9')]);
    expect(await isBreaks(1, failed('a:12'), '0')).toBe(true);
    // Only once with it: chance, or a busy machine.
    expect(await isBreaks(2, failed('a:12'), '0')).toBe(false);
    // Without the break in between, each time: one bad moment of the machine is not both failures.
    expect(alone.mock.calls.map(([id]) => id)).toEqual(['off', 1, 'off', 2]);
    // Where it failed by chance it says nothing any more, and is not asked again.
    expect(await isBreaks(3, failed('a:12'), '0')).toBe(false);
    expect(alone).toHaveBeenCalledTimes(4);
  });

  it('is nobody’s where the test turns out to fail by itself, however often it was heard', async () => {
    const { isBreaks } = told([{}, fails('a:12')], [fails('a:12'), fails('a:12')]);
    expect(await isBreaks(1, failed('a:12'), '0')).toBe(true);
    expect(await isBreaks(2, failed('a:12'), '0')).toBe(false);
  });

  it('hears a test that fails by itself now and then, at another line and twice there', async () => {
    const own = fails('a:249');
    const { isBreaks } = told([own], [fails('a:237'), fails('a:240')]);
    expect(await isBreaks(1, failed('a:249'), '0')).toBe(false);
    expect(await isBreaks(1, failed('a:237'), '0')).toBe(true);
    expect(await isBreaks(2, failed('a:237'), '0')).toBe(false);
  });

  it('is the break’s when the app does not start with it, never when it does not without it', async () => {
    const gone = { error: 'Exit code 1' };
    expect(await told([{}], [gone]).isBreaks(1, test('opens'), '0')).toBe(true);
    expect(await told([gone], [gone]).isBreaks(1, failed('a:12'), '0')).toBe(false);
  });
});

describe('playwrightConfig', () => {
  it('is the project’s own, but runs a file’s tests side by side where breaks run together', async () => {
    const folder = tempDir();
    const own = { fullyParallel: false, projects: [{ name: 'page', fullyParallel: false }] };
    writeFileSync(join(folder, 'own.config.mjs'), `export default ${JSON.stringify(own)};`);
    const read = async (each: boolean) => {
      vi.stubEnv('SYMBIOTE_BREAK_EACH', each ? '1' : undefined);
      const path = join(folder, `planted-${each}.mjs`);
      writeFileSync(path, playwrightConfig('own.config.mjs'));
      const { default: config } = (await import(pathToFileURL(path).href)) as {
        default: { fullyParallel?: boolean; projects: { fullyParallel?: boolean }[] };
      };
      vi.unstubAllEnvs();
      return [config.fullyParallel, config.projects[0]?.fullyParallel];
    };
    expect(await read(false)).toEqual([false, false]);
    expect(await read(true)).toEqual([true, true]);
    rmSync(folder, { recursive: true });
  });

  it('starts the app’s server every time, and builds the app once', async () => {
    const folder = tempDir();
    const command = async (own: string, built: boolean) => {
      vi.stubEnv('SYMBIOTE_BREAK_BUILT', built ? '1' : undefined);
      const name = `own-${Math.random()}.mjs`;
      writeFileSync(
        join(folder, name),
        `export default ${JSON.stringify({ webServer: { command: own } })};`,
      );
      const path = join(folder, `planted-${name}`);
      writeFileSync(path, playwrightConfig(name));
      const { default: config } = (await import(pathToFileURL(path).href)) as {
        default: { webServer: { command: string } };
      };
      vi.unstubAllEnvs();
      return config.webServer.command;
    };
    const both = 'npm run build && vite build --config e2e && vite preview';
    expect(await command(both, false)).toBe(both);
    expect(await command(both, true)).toBe('vite preview');
    // Where the server is what was built, it is no build.
    expect(await command('npm run migrate && node build/index.js', true)).toBe(
      'npm run migrate && node build/index.js',
    );
    expect(await command('npm run build && node build', true)).toBe('node build');
    expect(await command('npm run build-and-serve', true)).toBe('npm run build-and-serve');
    rmSync(folder, { recursive: true });
  });
});

describe.skipIf(!browser || !bwrap)('browserTests (V120)', () => {
  it('counts apart the tests whose browser is not installed', async () => {
    const made = project(PAGE, { 'src/app.mjs': APP });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), join(tempDir(), 'box'), {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: tempDir() },
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const at = { folder: '', config: 'playwright.config.ts' };
    const tests = browserTests(box, at, { workers: 2, sideBySide: true, breaks: [] });
    // One asks the server alone, and needs none.
    expect(await tests.base()).toEqual({ tests: 1, failed: [], lacking: 2 });
  }, 60_000);

  it('says what the app’s server said when it does not start', async () => {
    const made = project(PAGE, { 'server.mjs': "throw new Error('no such port');\n" });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), join(tempDir(), 'box'), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const at = { folder: '', config: 'playwright.config.ts' };
    const run = await browserTests(box, at, { workers: 2, sideBySide: true, breaks: [] }).base();
    expect(run).toMatchObject({ tests: 0, failed: [] });
    expect(run.why).toMatch(/webServer was not able to start[^]*Error: no such port/);
  }, 60_000);

  it('runs them once, then each break under those that reach it, in the page and its server', async () => {
    const made = project(PAGE, { 'src/app.mjs': APP });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), join(tempDir(), 'box'), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const { copy } = box;
    let first = 1;
    const breaks = ['src/app.mjs', 'src/words.mjs'].flatMap((path) => {
      const text = readFileSync(join(copy, path), 'utf8');
      const lines = new Set(text.split('\n').map((_, i) => i + 1));
      const broken = breakFile(path, text, lines, { first, prelude: PRELUDE });
      first += broken.breaks.length;
      writeFileSync(join(copy, path), broken.text);
      return broken.breaks;
    });
    const at = { folder: '', config: 'playwright.config.ts' };
    // The project's own build ran too, and made something else.
    const tests = browserTests(box, at, { workers: 2, sideBySide: true, breaks });
    const base = await tests.base();
    expect(base).toEqual({
      tests: 3,
      failed: [
        {
          ...{ name: 'was wrong already', path: 'e2e/page.spec.ts', line: 10 },
          said: expect.stringMatching(/^Error: expect\(locator\)\.toHaveText[^|]*"Add"$/) as string,
        },
      ],
    });
    // Each break alone, and all of them together from the start: they end the same.
    for (const waves of [[3], []]) {
      const ends = new Map<number, UnitResult>();
      const why = await tests.breaks(
        breaks.map((b) => b.id),
        { waves, onEnd: (id, end) => ends.set(id, end) },
      );
      expect(why).toBeUndefined();
      const words = (state: string) =>
        breaks.filter((b) => ends.get(b.id)?.state === state).map((b) => `${b.code} ${b.said}`);
      expect(words('unrun')).toEqual([
        "out.textContent = 'many' left out",
        'never() does nothing',
        "out.textContent = '' left out",
      ]);
      expect(words('open')).toEqual([
        'count > 100 with >= for >',
        'asked left empty',
        'asked += 1 left out',
      ]);
      expect(words('held')).toContain('count += 1 left out');
      expect(words('held')).toContain('greeting() does nothing');
    }
    // A large change would have the machine for a day: what is not tried in time has no end.
    const ended: number[] = [];
    const late = { until: Date.now(), onEnd: (id: number) => ended.push(id) };
    const reached = breaks.filter((b) => b.code === 'count += 1').map((b) => b.id);
    expect(await tests.breaks(reached, late)).toBe(
      'Symbiote stops after an hour of browser tests.',
    );
    expect(await tests.breaks(reached, { ...late, waves: [] })).toMatch(/after an hour/);
    expect(ended).toEqual([]);
    expect(await tests.base(undefined, Date.now() + 50)).toEqual({
      ...{ tests: 0, failed: [] },
      why: 'Symbiote stops after an hour of browser tests.',
    });
  }, 120_000);

  it('tries breaks side by side on an app that keeps its data in the project', async () => {
    const path = 'src/words.mjs';
    const made = project(PAGE, {
      [path]: `export function tidy(name) {
  const short = name.trim();
  if (short === '') return 'nobody';
  return short.toLowerCase();
}
`,
      'server.mjs': `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tidy } from './src/words.mjs';
createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (pathname === '/clear') writeFileSync('kept.txt', '');
  if (pathname === '/add') appendFileSync('kept.txt', tidy(searchParams.get('name')) + ' ');
  res.end(pathname === '/all' ? readFileSync('kept.txt') : 'ok');
}).listen(4178);
`,
      'e2e/page.spec.ts': `import { expect, test } from '@playwright/test';
test('keeps the names', async ({ request }) => {
  await request.get('/clear');
  for (const name of [' Ann ', '', 'Bob']) {
    await request.get('/add?name=' + encodeURIComponent(name));
    await new Promise((done) => setTimeout(done, 300));
  }
  expect(await (await request.get('/all')).text()).toBe('ann nobody bob ');
});
`,
    });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), join(tempDir(), 'box'), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const text = readFileSync(join(box.copy, path), 'utf8');
    const lines = new Set(text.split('\n').map((_, i) => i + 1));
    const { breaks, text: rewritten } = breakFile(path, text, lines, { prelude: PRELUDE });
    writeFileSync(join(box.copy, path), rewritten);
    const at = { folder: '', config: 'playwright.config.ts' };
    const tests = browserTests(box, at, { workers: 4, sideBySide: true, breaks });
    expect(await tests.base()).toMatchObject({ tests: 1, failed: [] });
    const ends = new Map<number, UnitResult>();
    const onEnd = (id: number, end: UnitResult) => ends.set(id, end);
    await tests.breaks(
      breaks.map((b) => b.id),
      { onEnd },
    );
    expect(breaks.length).toBeGreaterThan(4);
    const open = breaks.filter((b) => ends.get(b.id)?.state !== 'held');
    expect(open.map((b) => `${b.code} ${b.said}`)).toEqual([]);
  }, 120_000);
});
