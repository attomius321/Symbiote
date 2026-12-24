// A small project with a real Vitest, for the tests of `symbiote to-check` (V120).
import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { onTestFinished, vi } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import type { Memory } from '../src/to-check-memory.js';

const MODULES = resolve(import.meta.dirname, '../../../node_modules');

// These tests run git, sandboxes, browsers and whole Vitests. Each takes seconds, and six times as
// long where every processor is busy: a merge's checks run beside other agents' work.
vi.setConfig({ testTimeout: 400_000 });

/** Where a box may be, gone after the test: the copies of one run of these tests took 100 MB. */
export function boxFolder(): string {
  const folder = tempDir();
  // What a run was ended in may still be written to, and what a test locked stays.
  const all = { recursive: true, force: true, maxRetries: 5 };
  onTestFinished(() => rm(folder, all).catch(() => undefined));
  return join(folder, 'box');
}

/** Its packages, as an install would put them: this repository's own, or what those bring. */
export function installFrom(folder: string, names: readonly string[] = ['vitest']): void {
  for (const name of names) {
    const at = join(folder, 'node_modules', name);
    mkdirSync(join(at, '..'), { recursive: true });
    const own = join(MODULES, name);
    symlinkSync(existsSync(own) ? own : join(MODULES, '.pnpm/node_modules', name), at);
  }
}

/** Whether a program runs. One that has ended holds nothing, also before it is cleared away. */
export function isRunning(pid: number | string): boolean {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'latin1');
    return !'ZX'.includes(stat.slice(stat.lastIndexOf(')') + 2)[0] ?? 'X');
  } catch {
    return false;
  }
}

/** A machine whose memory is short while a program in the copy runs that has written its id in
 * `large`: the first `times` of these programs. Linux has ended one for each letter in `ended`. */
export function shortOf(times: number) {
  return (copy: string): Memory => {
    const seen = new Set<string>();
    const read = (name: string) => {
      const at = join(copy, name);
      return existsSync(at) ? readFileSync(at, 'utf8') : '';
    };
    return {
      left: () => {
        const pid = read('large');
        if (pid === '' || !isRunning(pid)) return Infinity;
        if (seen.size < times) seen.add(pid);
        return seen.has(pid) ? 0 : Infinity;
      },
      ended: () => read('ended').length,
      least: 1,
      much: 1,
    };
  };
}

export const MANIFEST = JSON.stringify({
  name: 'shop',
  type: 'module',
  private: true,
  scripts: { test: 'vitest run' },
  devDependencies: { vitest: '*' },
});

/** The project before the change. */
export const BASE: Record<string, string> = {
  'package.json': MANIFEST,
  '.gitignore': 'node_modules\n',
  'src/cart.ts': `export function total(prices: number[]): number {
  let sum = 0;
  for (const price of prices) sum += price;
  return sum;
}
`,
  'test/cart.test.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', () => {
  expect(total([1, 2])).toBe(3);
});
`,
};

/** The change: a discount that a test holds, a limit that a test runs and none holds, and code no
 * test runs. */
export const HEAD: Record<string, string> = {
  'src/cart.ts': `export function total(prices: number[], discount = 0): number {
  let sum = 0;
  for (const price of prices) sum += price;
  if (sum > 100) sum -= discount;
  return Math.max(sum, 0);
}

export function label(sum: number): string {
  if (sum === 0) return 'free';
  return sum.toFixed(2);
}
`,
  'test/cart.test.ts': `import { expect, it } from 'vitest';
import { total } from '../src/cart';
it('adds the prices', () => {
  expect(total([1, 2])).toBe(3);
});
it('takes the discount off over 100', () => {
  expect(total([100, 50], 10)).toBe(140);
  expect(total([150])).toBe(150);
});
`,
};

/** A page whose server's own command makes what it serves, and its browser tests: one fails whatever
 * the code does. */
export const PAGE: Record<string, string> = {
  '.gitignore': 'node_modules\ndist\n',
  'package.json': JSON.stringify({
    name: 'page',
    type: 'module',
    scripts: { e2e: 'playwright test' },
  }),
  'playwright.config.ts': `import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  retries: 1,
  expect: { timeout: 1_000 },
  use: { baseURL: 'http://localhost:4178' },
  webServer: { command: 'node build.mjs && node server.mjs', url: 'http://localhost:4178' },
});
`,
  'build.mjs': `import { cpSync } from 'node:fs';
cpSync('src/app.mjs', 'dist/app.mjs');
`,
  'server.mjs': `import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { greeting } from './src/words.mjs';
createServer((req, res) => {
  if (req.url === '/greeting') return void res.end(greeting('you'));
  if (req.url === '/app.mjs') return void res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync('dist/app.mjs'));
  res.writeHead(200, { 'content-type': 'text/html' }).end('<button>Add</button><output>0</output><script type="module" src="/app.mjs"></script>');
}).listen(4178);
`,
  'src/words.mjs': `let asked = 0;
export function greeting(name) {
  asked += 1;
  return 'Hello ' + name;
}
`,
  'src/app.mjs': '',
  'e2e/page.spec.ts': `import { expect, test } from '@playwright/test';
test('counts', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText('1');
});
test('greets', async ({ request }) => {
  expect(await (await request.get('/greeting')).text()).toBe('Hello you');
});
test('was wrong already', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button')).toHaveText('Remove', { timeout: 500 });
});
`,
};
/** Its script, changed. */
export const APP = `const out = document.querySelector('output');
let count = 0;
document.querySelector('button').addEventListener('click', () => {
  count += 1;
  if (count > 100) out.textContent = 'many';
  else out.textContent = String(count);
});
export function never() {
  out.textContent = '';
}
`;

/** A repository with `base` committed, then `head` over it and some files of it `removed`. */
export function project(
  base = BASE,
  head = HEAD,
  removed: readonly string[] = [],
): { repo: TestRepo; base: string; head: string } {
  const repo = createRepo();
  repo.write(base);
  const from = repo.commit('base');
  repo.write(head);
  for (const path of removed) repo.git('rm', '--quiet', path);
  return { repo, base: from, head: repo.commit('head') };
}
