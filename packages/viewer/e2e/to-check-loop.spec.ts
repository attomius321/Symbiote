import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { ToCheckSetting } from '@symbiote/core';
import { keepPageKey } from './page-key.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// The whole of V120 in one run, on a small project with a real Vitest and a fake agent: its change is
// broken on purpose once it ends its turn, what no test holds goes back to it, its answer is checked
// again, and what it left is the person's, with its reason. Only where there is a sandbox.
let symbiote: RunningWorkspaces;
let bin: string;
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  // An install as `npm install` leaves it, without the network: this repository's own Vitest.
  bin = mkdtempSync(join(tmpdir(), 'symbiote-e2e-bin-'));
  const vitest = resolve(import.meta.dirname, '../../../node_modules/vitest');
  writeFileSync(
    join(bin, 'npm'),
    `#!/bin/sh\nmkdir -p node_modules && ln -sfn '${vitest}' node_modules/vitest\n`,
  );
  chmodSync(join(bin, 'npm'), 0o755);
  symbiote = await serveWorkspaces({
    terminal: false,
    env: { PATH: `${bin}:${process.env.PATH ?? ''}` },
  });
  await keepPageKey(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  rmSync(bin, { recursive: true, force: true });
  expect(errors).toEqual([]);
});

const BRANCH = 'feature/discount';
/** A check: ten quiet seconds, then a copy, an install and the tests of a small project. It takes
 * six times as long where every processor is busy. */
const CHECKED = { timeout: 240_000 };
const SOON = { timeout: 60_000 };

const PROJECT = {
  'package.json': JSON.stringify({
    name: 'shop',
    type: 'module',
    private: true,
    scripts: { test: 'vitest run' },
    devDependencies: { vitest: '*' },
  }),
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

const CART = `export function total(prices: number[], discount = 0): number {
  let sum = 0;
  for (const price of prices) sum += price;
  if (sum > 100) sum -= discount;
  return sum;
}

export const label = (sum: number) => (sum === 0 ? 'free' : String(sum));
`;
const TESTED = `${PROJECT['test/cart.test.ts']}it('takes the discount off over 100', () => {
  expect(total([100, 50], 10)).toBe(140);
  expect(total([101])).toBe(101);
});
`;
const LIMIT = `${TESTED}it('takes nothing off at 100', () => {
  expect(total([100], 10)).toBe(100);
});
`;

const setting = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch('/api/settings/to-check');
    return (await response.json()) as ToCheckSetting;
  });

test('a change broken on purpose: its agent first, then the person', async ({ page }) => {
  test.setTimeout(900_000);
  for (const [path, text] of Object.entries(PROJECT)) {
    mkdirSync(dirname(join(symbiote.repo, path)), { recursive: true });
    writeFileSync(join(symbiote.repo, path), text);
  }
  for (const args of [
    ['add', '-A'],
    ['commit', '-qm', 'A shop with a test'],
    ['push', '-q', 'origin', 'main'],
  ])
    execFileSync('git', args, { cwd: symbiote.repo });
  await page.goto(`${symbiote.url}start`);
  const { why } = await setting(page);
  test.skip(why !== undefined, why);

  const start = page.getByRole('region', { name: 'New Workspace' });
  await start.getByRole('textbox', { name: 'Title' }).fill('Discount');
  await start.getByRole('textbox', { name: 'Goal' }).fill('Take a discount off over 100.');
  await start.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  const row = page.locator(`.workspace-row[data-branch="${BRANCH}"]`);
  await expect(row).toContainText('Thinking', SOON);

  // Its turn ends with a limit that a test runs and none holds, and a label that no test runs.
  symbiote.commit(BRANCH, 'src/cart.ts', CART, 'Take a discount off');
  symbiote.commit(BRANCH, 'test/cart.test.ts', TESTED, 'Test the discount');
  const before = symbiote.calls().length;
  symbiote.report(BRANCH, 'Done: a discount over 100.');
  await expect(row).toContainText('Checking', SOON);

  // The list goes to it by itself, and the card never said that it waits for the person.
  await expect.poll(() => symbiote.calls().length, CHECKED).toBeGreaterThan(before);
  const asked = symbiote.calls().at(-1)?.args.at(-1) ?? '';
  expect(asked).toMatch(/^Symbiote broke the code of feature\/discount at [0-9a-f]{7} on purpose/);
  // What no test runs comes first.
  expect(asked).toContain(
    'src/cart.ts\n- line 8, label: no test runs it\n- line 4, total: `sum > 100` with >= for >\n',
  );
  await expect(row).toContainText('Thinking', SOON);

  // It tests the limit, and says why the label needs none.
  symbiote.commit(BRANCH, 'test/cart.test.ts', LIMIT, 'Test the limit');
  symbiote.report(BRANCH, 'Tested the limit.\n\n- `src/cart.ts:8`: The label is only words.');
  await expect(row).toContainText('Checking', SOON);
  await expect(row).toContainText('1 to check', CHECKED);
  // Asked once: what it left is the person's.
  expect(symbiote.calls()).toHaveLength(before + 1);

  await page.goto(`${symbiote.url}review/${encodeURIComponent(BRANCH)}/`);
  const place = page.getByRole('region', { name: 'To check' });
  await expect(place.getByRole('heading', { level: 2 })).toHaveText('label');
  await expect(place.locator('.check-reason')).toHaveText('The agent: The label is only words.');
  await expect(page.getByRole('navigation', { name: 'To Check' })).toContainText('New tests2');
  const checked = page.getByRole('complementary', { name: 'Symbiote checked' });
  await expect(checked).toContainText('3 unit tests pass');

  // In its thread the list is Symbiote's message, not the person's.
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(BRANCH)}`);
  const panel = page.getByRole('region', { name: `Workspace ${BRANCH}` });
  await panel.getByRole('tab', { name: 'Thread' }).click();
  await expect(
    panel.locator('.spine-message.side-symbiote .spine-sender', { hasText: 'Symbiote' }).last(),
  ).toBeVisible();
  await expect(
    panel.locator('.spine-message.side-person', { hasText: 'broke the code' }),
  ).toHaveCount(0);
});
