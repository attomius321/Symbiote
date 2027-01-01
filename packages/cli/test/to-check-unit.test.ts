import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getHeapStatistics } from 'node:v8';
import { breakFile, openRepo, type CodeBreak } from '@symbiote/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { openBox, type Box, type BoxRun } from '../src/to-check-box.js';
import type { Memory } from '../src/to-check-memory.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import { PRELUDE } from '../src/to-check-planted.js';
import { unitTests, type UnitOptions } from '../src/to-check-unit.js';
import {
  BASE,
  boxFolder,
  HEAD,
  installFrom,
  isRunning,
  project,
  shortOf,
} from './to-check-project.js';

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
async function broken(
  head = HEAD,
  use?: string,
  { memory, ...options }: Partial<UnitOptions> & { memory?: (copy: string) => Memory } = {},
  env?: Record<string, string>,
) {
  const path = 'src/cart.ts';
  const made = project(BASE, head);
  repo = made.repo;
  const folder = boxFolder();
  box = await openBox(await openRepo(repo.root), folder, {
    env: process.env,
    ...(use ? { bwrap: use } : {}),
    ...(memory ? { memory: memory(join(folder, 'copy')) } : {}),
  });
  await box.checkout(made.head);
  installFrom(box.copy);
  const text = readFileSync(join(box.copy, path), 'utf8');
  const lines = new Set(text.split('\n').map((_, i) => i + 1));
  const { breaks, text: rewritten } = breakFile(path, text, lines, { prelude: PRELUDE });
  writeFileSync(join(box.copy, path), rewritten);
  const at = { folder: '', ...(env ? { env } : {}) };
  return { breaks, tests: unitTests(box, at, { workers: 2, ...options }) };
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
  );

  it('says which tests that had no say use a file, the nearest first, types left out', async () => {
    const fails = (imports: string) =>
      `import { it } from 'vitest';\n${imports}\nit('fails', () => { throw new Error('no'); });\n`;
    const { tests } = await broken({
      ...HEAD,
      'src/shop.ts': "import { label } from './cart';\nexport const shop = () => label(1);\n",
      'src/shown.ts': "import type { label } from './cart';\nexport type Label = typeof label;\n",
      'test/a-far.test.ts': fails("import { shop } from '../src/shop';\nshop();"),
      'test/near.test.ts': fails("import { label } from '../src/cart';\nlabel(1);"),
      'test/later.test.ts': fails("it('loads', async () => { await import('../src/cart'); });"),
      'test/type.test.ts': fails(
        "import { type Label } from '../src/shown';\nexport type A = Label;",
      ),
      // These do not load: only their text is there to read.
      'test/gone.test.ts': "import './no-such';\nexport { label } from '../src/cart';\n",
      'test/gone-type.test.ts':
        "import './no-such';\nimport type { label } from '../src/cart';\nexport type A = typeof label;\n",
      'test/none.test.ts': fails(''),
    });
    const { users } = await tests.base({ broken: ['src/cart.ts', 'src/shown.ts'] });
    // One test of `later` passes: it has its say.
    expect(users).toEqual([
      {
        path: 'src/cart.ts',
        tests: ['test/gone.test.ts', 'test/near.test.ts', 'test/a-far.test.ts'],
      },
    ]);
  });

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
  });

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
  });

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
  );

  it('names the test that notices, not one before it that failed by itself', async () => {
    const own = `it('says two', () => expect(label(2)).toBe('2.00'));\n`;
    const file = badAt([2], "expect(label(2)).toBe('never')") + own;
    const { breaks, tests } = await broken({ ...HEAD, 'test/label.test.ts': file });
    await tests.base();
    const ids = breaks.filter((b) => b.code === 'return sum.toFixed(2)').map((b) => b.id);
    const [end] = (await tests.breaks(ids)).values();
    expect(end).toMatchObject({ state: 'held', tests: 2, by: { test: { name: 'says two' } } });
  });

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
  });

  it.skipIf(!bwrap)('tries breaks side by side under tests that write in the project', async () => {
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
  });

  it('leaves out tests that run outside Node: what they reach, nothing there can note', async () => {
    const { breaks, tests } = await broken({
      ...HEAD,
      // As in Cloudflare's `workerd`: it has `node:fs`, and none of the machine's files.
      'away.mjs': `export default {
  name: 'away',
  viteEnvironment: 'ssr',
  setup() {
    const appendFileSync = () => { throw new Error('no such file or directory'); };
    process.getBuiltinModule = () => ({ appendFileSync });
    return { teardown() {} };
  },
};
`,
      'vitest.config.ts': `export default { test: { projects: [
  { test: { name: 'node', include: ['test/cart.test.ts'] } },
  { test: { name: 'away', include: ['test/away.test.ts'], environment: './away.mjs' } },
] } };
`,
      'test/away.test.ts': `import { expect, it } from 'vitest';
import { label } from '../src/cart';
it('says free', () => expect(label(0)).toBe('free'));
`,
    });
    const { run, files, users } = await tests.base({ broken: ['src/cart.ts'] });
    expect(run).toEqual({ tests: 2, failed: [], apart: 1 });
    expect(files.map((f) => f.path)).toEqual(['test/cart.test.ts']);
    // It may well hold what no other test runs.
    expect(users).toEqual([{ path: 'src/cart.ts', tests: ['test/away.test.ts'] }]);
    const [free] = breaks.filter((b) => b.code === 'sum === 0');
    expect((await tests.breaks([free?.id ?? 0])).get(free?.id ?? 0)?.state).toBe('unrun');
  });

  it('tries what a test loads under the tests after it too: a file is loaded once', async () => {
    const { breaks, tests } = await broken({
      'src/cart.ts': `const MOST = 3;
export const isFull = (count: number) => count > MOST;
`,
      'test/cart.test.ts': `import { expect, it } from 'vitest';
it('has room', async () => {
  const { isFull } = await import('../src/cart');
  expect(isFull(1)).toBe(false);
});
it('is full', async () => {
  const { isFull } = await import('../src/cart');
  expect(isFull(9)).toBe(true);
});
`,
    });
    expect((await tests.base()).run).toEqual({ tests: 2, failed: [] });
    const ends = await tests.breaks(breaks.map((b) => b.id));
    expect(breaks.map((b) => `${b.code}: ${ends.get(b.id)?.state}`)).toEqual([
      'MOST: held',
      'isFull(): held',
      'count > MOST: open',
    ]);
  });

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
  });

  it('leaves out a test file that never ends, and names it', async () => {
    const files = {
      ...HEAD,
      'vitest.config.ts': `export default { test: { testTimeout: 0 } };\n`,
      'test/waits.test.ts': `import { it } from 'vitest';
import { label } from '../src/cart';
it('asks a database', () => new Promise(() => label(1)));
`,
    };
    // Vitest starts within this on a busy machine too.
    const silentMs = 8_000;
    const { breaks, tests } = await broken(files, undefined, { silentMs });
    const endless = ['test/waits.test.ts'];
    const base = await tests.base({ broken: ['src/cart.ts'] });
    expect(base.run).toEqual({ tests: 2, failed: [], endless });
    expect(base.users).toEqual([{ path: 'src/cart.ts', tests: endless }]);
    // Known now, it is not waited for again.
    const since = Date.now();
    expect((await tests.base()).run).toEqual({ tests: 2, failed: [], endless });
    expect(Date.now() - since).toBeLessThan(silentMs);
    const ends = await tests.breaks(breaks.map((b) => b.id));
    expect([...ends.values()].filter((end) => end.state === 'held')).not.toHaveLength(0);
    const alone = await tests.base({ only: endless });
    expect(alone.run).toEqual({ tests: 0, failed: [], endless });
  });

  it.runIf(process.platform === 'linux')(
    'ends with all it runs once Symbiote is gone',
    async () => {
      const files = {
        ...HEAD,
        'vitest.config.ts': `export default { test: { testTimeout: 0 } };\n`,
        'test/waits.test.ts': `import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
it('asks a database', () => new Promise(() => writeFileSync('waits', String(process.pid))));
`,
      };
      const { tests } = await broken(files);
      const start = vi.spyOn(box as Box, 'start');
      void tests.base();
      const waits = join((box as Box).copy, 'waits');
      const read = () => (existsSync(waits) ? readFileSync(waits, 'utf8') : '');
      await vi.waitUntil(read, 120_000);
      const { child } = start.mock.results[0]?.value as BoxRun;
      const both = [child.pid ?? 0, Number(read())];
      expect(both.map(isRunning)).toEqual([true, true]);
      // The channel closes as it does then, and nothing here ends what it started.
      child.disconnect();
      await vi.waitUntil(() => !both.some(isRunning), 60_000);
    },
  );

  it('says so where nothing ends', async () => {
    const files = {
      ...HEAD,
      'vitest.config.ts': `export default { test: { globalSetup: './wait.ts' } };\n`,
      'wait.ts': 'export default () => new Promise(() => {});\n',
    };
    const { tests } = await broken(files, undefined, { silentMs: 8_000 });
    const why = 'The project’s tests never end.';
    // A timer may come before this clock says so, and somebody may set the clock.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    try {
      expect((await tests.base()).run).toEqual({ tests: 0, failed: [], why });
    } finally {
      clock.mockRestore();
    }
  });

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
  });
});

describe.skipIf(process.platform !== 'linux')('unitTests, where memory is short (V120)', () => {
  /** A test that takes a lot for a while, where it is asked to. */
  const large = (when: string) => `import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', () => expect(total([1, 2])).toBe(3));
it('is large', async () => {
  if (!(${when})) return;
  const held = Buffer.alloc(300 * 2 ** 20, 1);
  writeFileSync('large', String(process.pid));
  await new Promise((done) => setTimeout(done, 1_500));
  expect(held.length).toBeGreaterThan(0);
});
`;

  it('gives the tests of a break a heap of their own size, unless the project says how much', async () => {
    const says = `import { appendFileSync } from 'node:fs';
import { getHeapStatistics } from 'node:v8';
import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', () => {
  appendFileSync('heaps', Math.round(getHeapStatistics().heap_size_limit / 2 ** 20) + ' ');
  expect(total([1, 2])).toBe(3);
});
`;
    const heaps = () =>
      readFileSync(join(box?.copy ?? '', 'heaps'), 'utf8')
        .trim()
        .split(' ');
    const files = { ...HEAD, 'test/cart.test.ts': says };
    const { breaks, tests } = await broken(files, undefined, { workers: 1 });
    await tests.base();
    const some = breaks.filter((b) => b.code === 'sum > 100').map((b) => b.id);
    await tests.breaks(some);
    const [whole = 0, ...broke] = heaps().map(Number);
    expect(whole).toBe(Math.round(getHeapStatistics().heap_size_limit / 2 ** 20));
    // Node adds room for new objects to what it is asked for: 192 MB in Node 24, 96 in Node 26.
    const size = 'Math.round(v8.getHeapStatistics().heap_size_limit / 2 ** 20)';
    const given = execFileSync(process.execPath, ['--max-old-space-size=2048', '-p', size]);
    expect(broke).toEqual(some.map(() => Number(given)));

    const env = { NODE_OPTIONS: '--max-old-space-size=3000' };
    const asked = await broken(files, undefined, { workers: 1 }, env);
    await asked.tests.base();
    await asked.tests.breaks(some);
    for (const heap of heaps().map(Number)) expect(heap).toBeGreaterThanOrEqual(3_000);
  });

  it('takes a break that fills this heap as noticed', async () => {
    const files = {
      ...HEAD,
      'src/cart.ts': `export function total(prices: number[]): number {
  const sums = [{ sum: 0 }];
  let at = 0;
  while (at < prices.length) {
    sums.push({ sum: (sums.at(-1)?.sum ?? 0) + (prices[at] ?? 0) });
    at += 1;
  }
  return sums.at(-1)?.sum ?? 0;
}
`,
      'test/cart.test.ts': BASE['test/cart.test.ts'] ?? '',
    };
    const { breaks, tests } = await broken(files, undefined, { heapMb: 200 });
    await tests.base();
    const step = breaks.find((b) => b.code === 'at += 1' && b.kind === 'line')?.id ?? 0;
    const { state, by } = (await tests.breaks([step])).get(step) ?? {};
    expect({ state, path: by?.path }).toEqual({ state: 'held', path: 'test/cart.test.ts' });
    // It ended by itself: nobody had to wait until it was too slow.
    expect(by).not.toHaveProperty('slow');
  });

  it('tries a break again, alone, whose run was ended for want of memory', async () => {
    // At 100 the discount is taken off where `>` is broken, and no test minds. The others are at
    // work longer than that takes.
    const slow = "it('is slow', () => new Promise((done) => setTimeout(done, 1_000)));\n";
    const files = {
      ...HEAD,
      'test/cart.test.ts': large('total([100], 10) === 90').replace("it('adds", `${slow}it('adds`),
    };
    const { breaks, tests } = await broken(files, undefined, { memory: shortOf(2) });
    await tests.base();
    const limit = breaks.find((b) => b.code === 'sum > 100' && b.said.includes('>='))?.id ?? 0;
    const others = breaks.filter((b) => /^(sum|sum [+-]= \w+|return .*0\))$/.test(b.code));
    const ends = await tests.breaks([limit, ...others.map((b) => b.id)]);
    expect(others.map((b) => b.code)).toHaveLength(4);
    expect(ends.get(limit)).toMatchObject({ state: 'open' });
    expect(ends.size).toBe(others.length + 1);
  });

  it('is not taken in by a test that fails because Linux ended a program of its own', async () => {
    // It would fail for that reason twice, and pass in between: as a break's own failure does.
    const files = {
      ...HEAD,
      'test/cart.test.ts': `import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', () => expect(total([1, 2])).toBe(3));
it('starts a program', () => {
  if (total([100], 10) !== 90) return;
  if (existsSync('ended') && readFileSync('ended', 'utf8').length === 2) return;
  appendFileSync('ended', 'x');
  throw new Error('The program is gone.');
});
`,
    };
    const { breaks, tests } = await broken(files, undefined, { memory: shortOf(0) });
    await tests.base();
    const limit = breaks.find((b) => b.code === 'sum > 100' && b.said.includes('>='))?.id ?? 0;
    const other = breaks.find((b) => b.code === 'sum += price')?.id ?? 0;
    const ends = await tests.breaks([limit, other]);
    expect(ends.get(limit)).toMatchObject({ state: 'open' });
    expect(ends.get(other)).toMatchObject({ state: 'held' });
  });

  it('starts nothing beside what runs while memory is short', async () => {
    let left = Infinity;
    const files = {
      ...HEAD,
      'test/cart.test.ts': `import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { total } from '../src/cart';
const at = process.env.AT_WORK;
it('adds the prices', async () => {
  mkdirSync(at + '/now', { recursive: true });
  writeFileSync(at + '/now/' + process.pid, '');
  const now = () => readdirSync(at + '/now').length;
  do await new Promise((done) => setTimeout(done, 200));
  while (existsSync(at + '/two') && now() < 2);
  rmSync(at + '/two', { force: true });
  appendFileSync(at + '/most', now() + ' ');
  rmSync(at + '/now/' + process.pid);
  expect(total([1, 2])).toBe(3);
});
`,
    };
    const at = tempDir();
    const memory = () => ({ left: () => left, ended: () => 0, least: 1, much: Infinity });
    const { breaks, tests } = await broken(files, undefined, { memory }, { AT_WORK: at });
    await tests.base();
    const most = () =>
      Math.max(...readFileSync(join(at, 'most'), 'utf8').trim().split(' ').map(Number));
    const ids = breaks
      .filter((b) => /^(sum|sum [+-]= \w+|return .*)$/.test(b.code))
      .map((b) => b.id);
    // The first waits for another at work beside it, once: on a busy machine that takes seconds.
    writeFileSync(join(at, 'two'), '');
    const first = await tests.breaks(ids);
    expect(most()).toBe(2);
    rmSync(join(at, 'most'));
    left = 0;
    expect(await tests.breaks(ids)).toEqual(first);
    expect(most()).toBe(1);
  });

  it('runs fewer test files at once where all together took too much', async () => {
    const files = { ...HEAD, 'test/large.test.ts': large('true') };
    const { tests } = await broken(files, undefined, { memory: shortOf(1) });
    expect((await tests.base()).run).toEqual({ tests: 4, failed: [] });
    const { tests: few } = await broken(files, undefined, { memory: shortOf(9) });
    const why = 'The machine has too little memory left for the project’s tests.';
    expect((await few.base()).run).toEqual({ tests: 0, failed: [], why });
  });

  it('starts a runner again that did not come up: the project’s Vitest did before', async () => {
    const config = `import { appendFileSync, readFileSync } from 'node:fs';
appendFileSync('starts', 'x');
if (readFileSync('starts', 'utf8').length === 2) throw new Error('not now');
export default {};
`;
    const { breaks, tests } = await broken({ ...HEAD, 'vitest.config.ts': config }, undefined, {
      workers: 1,
    });
    await tests.base();
    const ends = await tests.breaks(breaks.map((b) => b.id));
    expect(ends.size).toBe(breaks.length);
    expect([...ends.values()].some((end) => end.state === 'held')).toBe(true);
  });
});
