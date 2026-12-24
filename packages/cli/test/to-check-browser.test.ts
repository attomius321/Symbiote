import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { BREAK_SWITCH, breakFile, openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { browserTests, heard, reachedBy, type Alone } from '../src/to-check-browser.js';
import { openBox, type Box } from '../src/to-check-box.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import type { BrowserTest } from '../src/to-check-report.js';
import { DOOR, playwrightConfig, PRELUDE } from '../src/to-check-planted.js';
import { buildApp } from '../src/to-check-project.js';
import type { UnitResult } from '../src/to-check-unit.js';
import {
  APP,
  BASE,
  boxFolder,
  HEAD,
  installFrom,
  PAGE,
  project,
  shortOf,
} from './to-check-project.js';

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

describe('the switch in a page', () => {
  /** A page of a browser with this name, or none: the switch there, and what it sent. */
  const page = (agent?: string, more: object = {}) => {
    const sent: string[] = [];
    const isOn = runInNewContext(`${PRELUDE}globalThis.${BREAK_SWITCH}`, {
      ...(agent === undefined ? {} : { navigator: { userAgent: agent } }),
      queueMicrotask: (task: () => void) => task(),
      fetch: (url: string, { body }: { body: string }) => {
        sent.push(`${url} ${body}`);
        return Promise.resolve();
      },
      Date: { now: () => 5_000 },
      ...more,
    }) as (id: number, once?: 1) => boolean;
    return { isOn, sent };
  };

  it('says which breaks it reached, or has one on, as the browser’s name tells it', () => {
    const noting = page('Chrome Break/0 Worker/1');
    expect([noting.isOn(3), noting.isOn(3), noting.isOn(4)]).toEqual([false, false, false]);
    expect(noting.sent).toEqual(['/__symbiote_breaks 3@5000', '/__symbiote_breaks 4@5000']);
    const broken = page('Chrome Break/3_40 Worker/1');
    expect([broken.isOn(3), broken.isOn(4), broken.isOn(40)]).toEqual([true, false, true]);
    expect(broken.sent).toEqual([]);
  });

  it('notes a break again later: a page may stand there for several tests', () => {
    let now = 5_000;
    const { isOn, sent } = page('Chrome Break/0 Worker/1', { Date: { now: () => now } });
    isOn(3);
    now += 600;
    isOn(3);
    now += 200;
    isOn(3);
    expect(sent).toEqual(['/__symbiote_breaks 3@5000', '/__symbiote_breaks 3@5800']);
  });

  it('notes what ran once, as the page was loaded, again with whatever runs later in it', () => {
    let now = 5_000;
    const { isOn, sent } = page('Chrome Break/0 Worker/1', { Date: { now: () => now } });
    isOn(3, 1);
    isOn(4);
    now += 800;
    isOn(4);
    expect(sent).toEqual([
      ...['/__symbiote_breaks 3@5000', '/__symbiote_breaks 4@5000'],
      ...['/__symbiote_breaks 4@5800', '/__symbiote_breaks 3@5800'],
    ]);
  });

  it('knows its break where there are neither files nor a page, and says there what it reached', () => {
    // Next's edge: it has an environment, and would not build with `process.getBuiltinModule` in it.
    expect(PRELUDE).not.toMatch(/(?<![.\w])process\b/);
    const said: string[] = [];
    const more = (on: string) => ({
      process: {
        env: { SYMBIOTE_BREAK: on },
        get getBuiltinModule(): unknown {
          throw new Error('A Node.js API is used which is not supported in the Edge Runtime.');
        },
      },
      console: { log: (line: string) => said.push(line) },
    });
    const noting = page(undefined, more('0'));
    expect([noting.isOn(3, 1), noting.isOn(4)]).toEqual([false, false]);
    // The door in the server notes what runs once there again, with each request.
    expect(said.splice(0)).toEqual(['/__symbiote_breaks 3!', '/__symbiote_breaks 4']);
    expect(noting.sent).toEqual([]);
    const broken = page(undefined, more('3'));
    expect([broken.isOn(3), broken.isOn(4)]).toEqual([true, false]);
    expect(said).toEqual([]);
  });

  it('does nothing in a page that is not Symbiote’s: its server would answer with an error', () => {
    // A test of the project's own that starts a browser, and code that runs where there is none.
    for (const { isOn, sent } of [page('Chrome'), page()]) {
      expect(isOn(3)).toBe(false);
      expect(sent).toEqual([]);
    }
  });
});

describe('the door in a server', () => {
  it('takes the page’s word for when its code ran, unless its test has set its clock', async () => {
    const folder = tempDir();
    writeFileSync(join(folder, 'door.mjs'), DOOR);
    const door = pathToFileURL(join(folder, 'door.mjs')).href;
    const app =
      "const s = require('node:http').createServer((req, res) => res.end()).listen(0, () => console.log(s.address().port))";
    const env = { ...process.env, SYMBIOTE_BREAK: '0', SYMBIOTE_BREAK_DOOR: folder };
    const server = spawn(process.execPath, ['--import', door, '-e', app], { env });
    try {
      const [port] = (await once(server.stdout, 'data')) as [Buffer];
      const since = Date.now();
      // On a busy machine a note may come once its test has ended.
      for (const at of [since - 400, 0, since + 3_600_000])
        await fetch(`http://127.0.0.1:${String(port).trim()}/__symbiote_breaks`, {
          method: 'POST',
          body: `3,4@${at}`,
          headers: { 'user-agent': 'Chrome Break/0 Worker/1' },
        });
      const lines = readFileSync(join(folder, '1.txt'), 'utf8').trim().split('\n');
      const notes = lines.map((line) => line.split('\t'));
      expect(notes.map(([, ids]) => ids)).toEqual(['3,4', '3,4', '3,4']);
      const [late, ...set] = notes.map(([time]) => Number(time));
      expect(late).toBe(since - 400);
      for (const time of set) {
        expect(time).toBeGreaterThanOrEqual(since);
        expect(time).toBeLessThanOrEqual(Date.now());
      }
    } finally {
      server.kill();
    }
  });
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
    const names = (id: number) => (reached.get(id)?.tests ?? []).map((t) => t.name).sort();
    expect([1, 2, 3, 4, 9].map(names)).toEqual([['a'], ['a', 'b'], ['c'], ['a', 'c'], ['b']]);
    expect([...reached].filter(([, { made }]) => made.length > 0)).toEqual([]);
  });

  /** `ab`, and after a `/` those whose app was made with the break. */
  const words = (reached: ReturnType<typeof reachedBy>, ids: number[]) =>
    ids.map((id) => {
      const { tests = [], made = [] } = reached.get(id) ?? {};
      return [tests, ...(made.length > 0 ? [made] : [])]
        .map((some) => some.map((t) => t.name).join(''))
        .join('/');
    });

  it('has a test last until its worker starts the next, for its hooks and its browser do not count', () => {
    // Played on a busy machine: the first test began to look at its page 2.7 s after it had started,
    // and Playwright said that it took 1.2 s.
    const counts = test('counts', { from: 8_824, ms: 1_201 });
    const greets = test('greets', { from: 12_345, ms: 226 });
    // Another worker takes over after a failure, and what it loads is no test's.
    const wrong = test('wrong', { from: 12_613, ms: 897, state: 'failed' });
    const last = test('last', { from: 18_189, ms: 841 });
    const text =
      '8727\ttests\t31\n11571\t1\n11960\t2\n18040\ttests\t137\n18060\t3!\t137\n21484\t1\n';
    const reached = reachedBy([counts, greets, wrong, last], [{ who: '0', text }]);
    expect(words(reached, [1, 2, 3])).toEqual(['countslast', 'counts', 'last']);
  });

  it('takes no test for one at work, after its worker was done, by a server that others use', () => {
    const a = test('a', { from: 1_000 });
    const b = test('b', { from: 9_000 });
    const c = test('c', { who: '1', from: 1_000 });
    const notes = [
      { who: '-', text: '3000\t1\t70\n9050\t2\t70\n' },
      // Its browser took 3 s to start.
      { who: '1', text: '4000\t*\t70\n' },
    ];
    expect(words(reachedBy([a, b, c], notes), [1, 2])).toEqual(['ac', 'b']);
  });

  it('gives what a program did before any test to the tests after it: it made their app', () => {
    const a = test('a', { from: 5_000 });
    const b = test('b', { from: 9_000 });
    const c = test('c', { who: '1', from: 5_500, ms: 5_000 });
    const reached = reachedBy(
      [a, b, c],
      [
        // A program that a worker ran before its first test, and one after it; then a server.
        { who: '0', text: '1000\t1!,2!\t70\n7000\t3!\t71\n9010\t2!\t72\n' },
        { who: '-', text: '900\t4!,5!\t73\n5600\t5!\t74\n' },
      ],
    );
    // The second and the fifth ran in a test too: tried there first, then on an app made with them.
    expect(words(reached, [1, 2, 3, 4, 5])).toEqual(['/ab', 'b/ab', 'a', '/acb', 'ac/acb']);
  });

  it('gives what stands in a server to each test that asks it, and to none that does not', () => {
    const a = test('a', { from: 5_000 });
    const b = test('b', { from: 9_000 });
    const c = test('c', { who: '1', from: 12_000 });
    const d = test('d', { who: '1', from: 15_000 });
    const reached = reachedBy(
      [a, b, c, d],
      [
        // As it started; by the question whether it is up, before any test; and by the first that
        // asks for a page, whose file is loaded then.
        { who: '-', text: '900\t1!,2!\t70\n1000\t*\t70\n1010\t3\t70\n5050\t4,5!\t70\n' },
        { who: '0', text: '5040\t*\t70\n9010\t*\t70\n' },
        { who: '1', text: '15010\t*\t70\n' },
      ],
    );
    expect(words(reached, [1, 2, 3, 4, 5])).toEqual(['abd', 'abd', '', 'a', 'abd']);
  });

  it('gives what a page did before any test, as one signs in, to the tests after it', () => {
    const reached = reachedBy([test('a', { from: 5_000 })], [{ who: '-', text: '900\t1\n' }]);
    expect(words(reached, [1])).toEqual(['/a']);
  });

  it('gives what a worker loaded with its test files to its tests, and makes no app for it', () => {
    const a = test('a', { from: 5_000 });
    const b = test('b', { from: 9_000 });
    const c = test('c', { from: 15_000 });
    // After a failure Playwright starts another worker, which loads it again.
    const text = '4000\ttests\t70\n4100\t1!\t70\n12000\ttests\t71\n12100\t1!,2!\t71\n';
    expect(words(reachedBy([a, b, c], [{ who: '0', text }]), [1, 2])).toEqual(['abc', 'c']);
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

  it('puts the break in the browser’s name, whatever that is, and in one left open', async () => {
    const folder = tempDir();
    writeFileSync(
      join(folder, 'own.config.mjs'),
      `const userAgent = undefined;
const projects = [{ name: 'page' }, { name: 'open', use: { userAgent } }, { name: 'phone', use: { userAgent: 'Phone' } }];
export default { use: { userAgent }, projects };
`,
    );
    vi.stubEnv('SYMBIOTE_BREAK', '12');
    vi.stubEnv('TEST_PARALLEL_INDEX', '3');
    const path = join(folder, 'planted-names.mjs');
    writeFileSync(path, playwrightConfig('own.config.mjs'));
    const { default: config } = (await import(pathToFileURL(path).href)) as {
      default: { use: { userAgent: string }; projects: { use: { userAgent: string } }[] };
    };
    vi.unstubAllEnvs();
    const names = [config, ...config.projects].map(({ use }) => use.userAgent);
    expect(names.map((name) => name.replace(/^Mozilla.*Safari\S+/, 'Chrome'))).toEqual([
      ...['Chrome Break/12 Worker/3', 'Chrome Break/12 Worker/3', 'Chrome Break/12 Worker/3'],
      'Phone Break/12 Worker/3',
    ]);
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
    box = await openBox(await openRepo(repo.root), boxFolder(), {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: tempDir() },
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const at = { folder: '', config: 'playwright.config.ts' };
    const tests = browserTests(box, at, { workers: 2, sideBySide: true, breaks: [] });
    // One asks the server alone, and needs none.
    expect(await tests.base()).toEqual({ tests: 1, failed: [], lacking: 2 });
  });

  it('runs with a Playwright installed as `playwright` alone, and says when there is none', async () => {
    const spec = 'e2e/page.spec.ts';
    const made = project(PAGE, {
      'src/app.mjs': APP,
      ...{ [spec]: PAGE[spec]?.replace('@playwright/test', 'playwright/test') ?? '' },
      'playwright.config.ts':
        PAGE['playwright.config.ts']?.replace('@playwright/test', 'playwright/test') ?? '',
    });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), boxFolder(), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    const at = { folder: '', config: 'playwright.config.ts' };
    const run = () => browserTests(box!, at, { workers: 2, sideBySide: true, breaks: [] }).base();
    expect(await run()).toEqual({
      ...{ tests: 0, failed: [] },
      why: 'Playwright is not installed in the project.',
    });
    installFrom(box.copy, ['playwright']);
    expect(await run()).toMatchObject({ tests: 3, failed: [{ name: 'was wrong already' }] });
  });

  it('says what the app’s server said when it does not start', async () => {
    const made = project(PAGE, { 'server.mjs': "throw new Error('no such port');\n" });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), boxFolder(), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const at = { folder: '', config: 'playwright.config.ts' };
    const run = await browserTests(box, at, { workers: 2, sideBySide: true, breaks: [] }).base();
    expect(run).toMatchObject({ tests: 0, failed: [] });
    expect(run.why).toMatch(/webServer was not able to start[^]*Error: no such port/);
  });

  it('runs them once, then each break under those that reach it, in the page and its server', async () => {
    const made = project(PAGE, { 'src/app.mjs': APP });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), boxFolder(), {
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
      // One runs as the server starts, before any test: each has its say.
      expect(words('open')).toEqual([
        'count > 100 with >= for >',
        'asked left empty',
        'asked += 1 left out',
      ]);
      const [started] = breaks.filter((b) => b.code === 'asked');
      expect(ends.get(started?.id ?? 0)?.tests).toBe(2);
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
    // The run knows that its time was up, whatever the clock says then.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    try {
      expect(await tests.base(undefined, Date.now() + 50)).toEqual({
        ...{ tests: 0, failed: [] },
        why: 'Symbiote stops after an hour of browser tests.',
      });
    } finally {
      clock.mockRestore();
    }
  });

  it.each([
    { made: 'by the server’s own command', server: 'node build.mjs && node server.mjs' },
    { made: 'by the project’s build', server: 'node server.mjs', build: 'node build.mjs' },
  ])(
    'makes and starts the app anew with a break in what runs before the first test, $made',
    async ({ server, build }) => {
      const path = 'src/shop.mjs';
      const made = project(PAGE, {
        [path]: `export const LIMIT = 100;
export const TAX = 25;
export function row(price) {
  return '<li>' + price + '</li>';
}
export function note(prices) {
  if (prices.length > 9) return 'many';
  return 'few';
}
`,
        'playwright.config.ts':
          PAGE['playwright.config.ts']?.replace('node build.mjs && node server.mjs', server) ?? '',
        // The page is written once, when the app is built.
        'build.mjs': `import { mkdirSync, writeFileSync } from 'node:fs';
import { note, row } from './src/shop.mjs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', [1, 2].map(row).join('') + note([1, 2]));
`,
        'server.mjs': `import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { LIMIT, TAX } from './src/shop.mjs';
const most = String(LIMIT);
createServer((req, res) =>
  res.end(req.url === '/limit' ? most : readFileSync('dist/index.html')),
).listen(4178);
`,
        'e2e/page.spec.ts': `import { expect, test } from '@playwright/test';
test('lists the prices', async ({ request }) => {
  expect(await (await request.get('/')).text()).toContain('<li>1</li><li>2</li>');
});
test('has a limit', async ({ request }) => {
  expect(await (await request.get('/limit')).text()).toBe('100');
});
`,
      });
      repo = made.repo;
      box = await openBox(await openRepo(repo.root), boxFolder(), {
        env: process.env,
        bwrap: bwrap ?? '',
      });
      await box.checkout(made.head);
      installFrom(box.copy, ['@playwright/test']);
      const text = readFileSync(join(box.copy, path), 'utf8');
      const lines = new Set(text.split('\n').map((_, i) => i + 1));
      const { breaks, text: rewritten } = breakFile(path, text, lines, { prelude: PRELUDE });
      writeFileSync(join(box.copy, path), rewritten);
      const built = build === undefined ? undefined : await buildApp(box, build);
      expect(built?.ok).not.toBe(false);
      const at = { folder: '', config: 'playwright.config.ts' };
      const options = { workers: 2, sideBySide: true, breaks, ...(built ? { built } : {}) };
      const tests = browserTests(box, at, options);
      expect(await tests.base()).toEqual({ tests: 2, failed: [] });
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
        expect(words('held')).toEqual([
          'LIMIT left empty',
          'row() does nothing',
          "return '<li>' + price + '</li>' gives nothing",
        ]);
        expect(words('open')).toEqual([
          'TAX left empty',
          'note() does nothing',
          'prices.length > 9 turned round',
          'prices.length > 9 with >= for >',
          "return 'few' gives nothing",
        ]);
        expect(words('unrun')).toEqual(["return 'many' gives nothing"]);
        expect([...ends.values()].filter((e) => e.state === 'open').map((e) => e.tests)).toEqual([
          ...[2, 2, 2, 2, 2],
        ]);
      }
    },
  );

  /** How each break of a file ends under the browser tests: `code said: state tests`. */
  async function ends(files: Record<string, string>, path: string, count: number) {
    const made = project(PAGE, files);
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), boxFolder(), {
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
    const tests = browserTests(box, at, { workers: 2, sideBySide: true, breaks });
    expect(await tests.base()).toEqual({ tests: count, failed: [] });
    const found = new Map<number, UnitResult>();
    const onEnd = (id: number, end: UnitResult) => found.set(id, end);
    expect(
      await tests.breaks(
        breaks.map((b) => b.id),
        { onEnd },
      ),
    ).toBeUndefined();
    return breaks.map(({ id, code, said }) => {
      const { state, tests } = found.get(id) ?? {};
      return `${code} ${said}: ${state}${state === 'open' ? ` ${tests}` : ''}`;
    });
  }

  it('tries what a server loads with a page under each test that asks it later', async () => {
    const files = {
      'src/rules.mjs': `const MOST = 4;
const LEAST = 0;
export const refuses = (text) => text.length > MOST || text.length < LEAST;
`,
      // A development server: a page's file is loaded when the page is asked for.
      'server.mjs': `import { createServer } from 'node:http';
createServer(async (req, res) => {
  if (req.url === '/') return res.end('up');
  const { refuses } = await import('./src/rules.mjs');
  res.writeHead(refuses(req.url.slice(1)) ? 400 : 200).end();
}).listen(4178);
`,
      'e2e/page.spec.ts': `import { expect, test } from '@playwright/test';
const status = async (request, path) => (await request.get(path)).status();
test('takes a short one', async ({ request }) => expect(await status(request, '/tea')).toBe(200));
test('refuses a long one', async ({ request }) => expect(await status(request, '/coffee')).toBe(400));
test('is up', async ({ request }) => expect(await status(request, '/')).toBe(200));
`,
    };
    const [most, least, ...others] = await ends(files, 'src/rules.mjs', 3);
    expect([most, least]).toEqual(['MOST left empty: held', 'LEAST left empty: open 3']);
    expect(others.map((end) => end.replace(/ \d$/, ''))).toEqual([
      'refuses() does nothing: held',
      'text.length > MOST || left out: held',
      '|| text.length < LEAST left out: open',
      'text.length > MOST with >= for >: open',
      'text.length < LEAST with <= for <: open',
    ]);
  });

  it('tries what a test runs, and the build too, on an app that is made with it', async () => {
    const files = {
      'src/shop.mjs': `export function row(price) {
  return '<li>' + price + '</li>';
}
`,
      'build.mjs': `import { mkdirSync, writeFileSync } from 'node:fs';
import { row } from './src/shop.mjs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', [1, 2].map(row).join(''));
`,
      'server.mjs': `import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { row } from './src/shop.mjs';
createServer((req, res) =>
  res.end(req.url === '/row' ? 'a row: ' + row(3) : readFileSync('dist/index.html')),
).listen(4178);
`,
      'e2e/page.spec.ts': `import { expect, test } from '@playwright/test';
const text = async (request, path) => (await request.get(path)).text();
test('has a row', async ({ request }) => expect(await text(request, '/row')).toContain('a row'));
test('lists them', async ({ request }) => expect(await text(request, '/')).toContain('<li>1</li>'));
`,
    };
    // The test that runs it on the server sees nothing; the one of the page made by the build does.
    expect(await ends(files, 'src/shop.mjs', 2)).toEqual([
      'row() does nothing: held',
      "return '<li>' + price + '</li>' gives nothing: held",
    ]);
  });

  it('sees also the pages that a test opens as another device', async () => {
    const path = 'src/app.mjs';
    const made = project(PAGE, {
      [path]: `const out = document.querySelector('output');
const at = /iPhone/.test(navigator.userAgent) && location.search;
if (at === '?use') out.textContent = 'small';
if (at === '?extend') out.textContent = 'smaller';
if (at === '?window') out.textContent = 'a window';
if (at === '?browser') out.textContent = 'a browser';
`,
      'e2e/page.spec.ts': `import { chromium, devices, expect, test } from '@playwright/test';
const { userAgent } = devices['iPhone 13'];
const phone = test.extend({ userAgent });
const shows = async (page, at, text) => {
  await page.goto('http://localhost:4178/' + at);
  await expect(page.getByRole('status')).toHaveText(text);
};
test.describe(() => {
  test.use({ userAgent });
  test('use', ({ page }) => shows(page, '?use', 'small'));
});
phone('extend', ({ page }) => shows(page, '?extend', 'smaller'));
test('window', async ({ browser }) => {
  await shows(await browser.newPage({ userAgent }), '?window', 'a window');
});
test('browser', async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent });
  await shows(await context.newPage(), '?browser', 'a browser');
  await browser.close();
});
test('no phone', ({ page }) => shows(page, '?use', '0'));
`,
    });
    repo = made.repo;
    box = await openBox(await openRepo(repo.root), boxFolder(), {
      env: process.env,
      bwrap: bwrap ?? '',
    });
    await box.checkout(made.head);
    installFrom(box.copy, ['@playwright/test']);
    const text = readFileSync(join(box.copy, path), 'utf8');
    const broken = breakFile(path, text, new Set([3, 4, 5, 6]), { prelude: PRELUDE });
    writeFileSync(join(box.copy, path), broken.text);
    // Each text is what one test alone sees.
    const breaks = broken.breaks.filter((b) => b.said === 'left out');
    const at = { folder: '', config: 'playwright.config.ts' };
    const tests = browserTests(box, at, { workers: 2, sideBySide: true, breaks });
    expect(await tests.base()).toEqual({ tests: 5, failed: [] });
    const ends: string[] = [];
    const onEnd = (id: number, { state, by }: UnitResult) =>
      ends.push(`${breaks.find((b) => b.id === id)?.code}: ${state} ${by?.test?.name}`);
    await tests.breaks(
      breaks.map((b) => b.id),
      { onEnd },
    );
    expect(ends.sort()).toEqual([
      "out.textContent = 'a browser': held browser",
      "out.textContent = 'a window': held window",
      "out.textContent = 'small': held use",
      "out.textContent = 'smaller': held extend",
    ]);
  });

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
    box = await openBox(await openRepo(repo.root), boxFolder(), {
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
  });
});

describe.skipIf(process.platform !== 'linux')('browserTests, where memory is short (V120)', () => {
  /** Stands for Playwright: one test that passes and reaches the first break. It takes a lot for a
   * while where `large` is on (0: with nothing broken), and notes how it was started. Where `gone`
   * is on it fails twice, for Linux ended its browser. */
  const program = (large: string, gone: string) => `
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
const { SYMBIOTE_BREAK: on, SYMBIOTE_BREAK_REPORT: report, SYMBIOTE_BREAK_DOOR: notes } = process.env;
appendFileSync('runs', on + process.argv.find((arg) => arg.startsWith('--workers')) + '\\n');
const from = Date.now();
const isGone = on === '${gone}' && (existsSync('ended') ? readFileSync('ended', 'utf8') : '') !== 'xx';
if (isGone) appendFileSync('ended', 'x');
const end = () => {
  const errors = isGone ? [{ message: 'The browser is gone.' }] : [];
  const result = { parallelIndex: 0, startTime: new Date(from).toISOString(), duration: 50, errors };
  const tests = [{ projectName: '', status: isGone ? 'unexpected' : 'expected', results: [result] }];
  const suite = { title: '', file: 'a.spec.ts', specs: [{ title: 'adds', line: 1, column: 1, tests }] };
  writeFileSync(report, JSON.stringify({ config: { rootDir: process.cwd() }, suites: [suite] }));
  if (!notes) return;
  writeFileSync(notes + '/0.txt', from + 5 + '\\t1\\n');
  writeFileSync(notes + '/pages', '');
};
if (on !== '${large}') return end();
const held = Buffer.alloc(300 * 2 ** 20, 1);
writeFileSync('large', String(process.pid));
setTimeout(() => end(held), 1_500);
`;
  async function shop(large: string, times: number, gone = '') {
    const made = project(BASE, HEAD);
    repo = made.repo;
    const folder = boxFolder();
    const memory = shortOf(times)(join(folder, 'copy'));
    box = await openBox(await openRepo(repo.root), folder, { env: process.env, memory });
    await box.checkout(made.head);
    const at = join(box.copy, 'node_modules/@playwright/test');
    mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'package.json'), '{}');
    writeFileSync(join(at, 'cli.js'), program(large, gone));
    const { breaks } = breakFile('src/cart.ts', HEAD['src/cart.ts'] ?? '', new Set([4]), {});
    const { copy } = box;
    const options = { workers: 4, sideBySide: true, breaks };
    return {
      tests: browserTests(box, { folder: '', config: 'playwright.config.ts' }, options),
      runs: () => readFileSync(join(copy, 'runs'), 'utf8').trim().split('\n'),
    };
  }

  it('tries a break again whose run was ended, and does not call it noticed', async () => {
    const { tests, runs } = await shop('1', 2);
    expect(await tests.base()).toEqual({ tests: 1, failed: [] });
    const ends = new Map<number, UnitResult>();
    expect(await tests.breaks([1], { onEnd: (id, end) => ends.set(id, end) })).toBeUndefined();
    expect(ends.get(1)).toEqual({ state: 'open', tests: 1 });
    // Ended once beside others and once alone: it would be held, but passes when asked again.
    const [first, ...others] = runs();
    expect(first).toBe('0--workers=4');
    expect(others.map((run) => run.replace('--workers=1', ''))).toEqual([
      ...['1', '1', 'off', 'off', '1'],
    ]);
  });

  it('is not taken in by a test that fails because Linux ended its browser', async () => {
    const { tests } = await shop('', 0, '1');
    expect(await tests.base()).toEqual({ tests: 1, failed: [] });
    const ends = new Map<number, UnitResult>();
    await tests.breaks([1], { onEnd: (id, end) => ends.set(id, end) });
    expect(ends.get(1)).toMatchObject({ state: 'open' });
  });

  it('runs fewer browsers at once where all together took too much', async () => {
    const { tests, runs } = await shop('0', 1);
    expect(await tests.base()).toEqual({ tests: 1, failed: [] });
    expect(runs()).toEqual(['0--workers=4', '0--workers=2']);
    const none = await shop('0', 9);
    expect(await none.tests.base()).toMatchObject({ tests: 0, failed: [] });
    expect((await none.tests.base()).why).toBe(
      'The machine had too little memory left, so Symbiote ended this.',
    );
  });
});
