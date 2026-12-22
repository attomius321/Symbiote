import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live on the real stream (V112e): a workspace Hive drives with the fake Claude Code, from New Goal
// in Live's toolbar to landed, watched on the canvas as `symbiote view` sends it — its group and the
// writer acting, Hive's wires, the check's failure, Hive off and on, landed for 30 s, then gone and
// counted at main. Every other Live spec serves recorded moments through a stand-in stream.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const BRANCH = 'feature/halve';
const canvas = (page: Page) => page.locator('.live-flow');
const group = (page: Page) => canvas(page).locator(`.live-group[data-group="${BRANCH}"]`);
/** What was just said on each line of the canvas. */
const chips = (page: Page) => canvas(page).locator('.live-chip').allInnerTexts();
/** Hive's record of the workspace: whether its last message was taken into the writer's turn. */
const sentToWriter = () =>
  (
    JSON.parse(
      readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json'), 'utf8'),
    ) as { message?: { sent?: true } }
  ).message?.sent === true;
/** Whether Hive has recorded the writer it stopped when it was turned off. */
const interrupted = () =>
  (
    JSON.parse(
      readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json'), 'utf8'),
    ) as { interrupted?: true }
  ).interrupted === true;
/** Hive's messages to the writer: the fake Claude Code's resumes. */
const resumes = () => symbiote.calls().filter((call) => call.args[1] === '--resume').length;
/** Under the page's title: Hive's figures. */
const line = (page: Page) => page.locator('.live-head .page-line');
const hive = (page: Page, on: boolean) =>
  page.evaluate(async (on) => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ on }),
    });
    if (!response.ok) throw new Error(await response.text());
  }, on);

test('a Hive workspace on the real stream: New Goal, its wires, Hive off and on, landed, then gone', async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces({ codex: true });
  // The project's check: fails until fixed.txt is committed.
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks: ['test -f fixed.txt'] } }),
  );
  await page.setViewportSize({ width: 2560, height: 1360 });
  // The page's timers on a clock the test can move past a landed group's 30 s; it runs on its own.
  await page.clock.install();
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await page.goto(`${symbiote.url}live`);
  await expect(line(page)).toHaveText('Nothing in flight');
  await expect(page.locator('.live-nothing')).toContainText('No Hive workspace open');

  // New Goal, from Live's toolbar.
  await page.getByRole('button', { name: 'New Goal' }).click();
  const start = page.getByRole('region', { name: 'New Goal' });
  await start.getByRole('textbox', { name: 'Title' }).fill('Halve it');
  await start.getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
  await start.getByRole('textbox', { name: 'Branch name', exact: true }).fill(BRANCH);
  await start.getByRole('button', { name: 'Start Goal' }).click();
  await expect(start).toBeHidden();
  // Back to Live by its entry: the workspace opened may have its terminal focused, where `l` types.
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Live' }).click();

  // Its group, the writer acting, Hive's word to it on a wire.
  await expect(group(page)).toBeVisible();
  await expect(
    canvas(page).locator(`.react-flow__node[data-id="s:${BRANCH}:write"] .live-station`),
  ).toHaveAttribute('data-acting', '');
  await expect.poll(() => chips(page)).toContainEqual(expect.stringMatching(/Started/));

  // Its turn ends with a commit: the check fails, and the failure goes back to the writer.
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect
    .poll(() => chips(page), { timeout: 30_000 })
    .toContainEqual(expect.stringMatching(/Check failed|Sent the check/));
  // The failure taken to the writer before Hive goes off (fix/flaky-e2e-specs): the chip shows
  // first, and a check under way when Hive goes off runs again once on, one message in all.
  await expect.poll(resumes, { timeout: 20_000 }).toBe(1);

  // Hive off: the group paused at its step, the toolbar says so; on again, as before.
  await hive(page, false);
  await expect(group(page)).toHaveAttribute('data-look', 'off', { timeout: 15_000 });
  await expect(line(page)).toHaveText('Hive is off, 1 workspace keeps its step');
  // The writer stopped and that recorded (written once its stop answered), as `hive-loop.spec.ts`
  // waits: Hive on then tells it to go on.
  await expect.poll(interrupted, { timeout: 10_000 }).toBe(true);
  await hive(page, true);
  await expect(line(page)).toHaveText(/^1 in flight/, { timeout: 15_000 });
  await expect(group(page)).not.toHaveAttribute('data-look', 'off');
  // Its "go on" sent and taken into the writer's turn (as `hive-loop.spec.ts`): the fake's second
  // resume, then the record's `sent`, which the check's failure had set already.
  await expect.poll(resumes, { timeout: 20_000 }).toBe(2);
  await expect.poll(sentToWriter, { timeout: 10_000 }).toBe(true);

  // The fix: checked, reviewed, landed; drawn for its 30 s, then gone, counted at main.
  symbiote.commit(BRANCH, 'fixed.txt', 'yes\n', 'Fix');
  symbiote.report(BRANCH, 'Done: fixed.txt.');
  await expect(group(page)).toHaveAttribute('data-look', 'landed', { timeout: 60_000 });
  await expect(group(page).locator('.live-now-age')).toHaveText(/^leaves in \d+ s$/);
  await page.clock.fastForward(31_000);
  await expect(group(page)).toHaveCount(0);
  await expect(
    canvas(page).locator('.live-participant[data-participant="main"] .live-participant-line'),
  ).toHaveText('1 landed today');
  await hive(page, false);
});
