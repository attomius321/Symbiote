import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Hive's loop (HV2): a workspace started while Hive is on is driven by `symbiote view`'s runner —
// its writer (the fake Claude Code) ends a turn, Symbiote runs the project's check and sends the
// failure back, Hive off stops the writer and keeps the step, Hive on tells it to continue, and a
// passing check and review land it on their own (HV4).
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
// In Hive mode the start page is New Goal (V92, decision 871).
const startPage = (page: Page) => page.getByRole('region', { name: 'New Goal' });
/** The workspace's card in the sidenav. */
const card = (page: Page) => page.locator(`.sidenav .workspace-row[data-branch="${BRANCH}"]`);
/** A workspace's row under Landed today (V92, decision 868). */
const landed = (page: Page, branch: string) =>
  page
    .locator('.sidenav')
    .getByRole('region', { name: 'Landed today' })
    .locator(`.ws-row[data-branch="${branch}"]`);
/** Turns Hive on or off as Settings does: `POST /api/hive`. */
const hive = (page: Page, on: boolean) =>
  page.evaluate(async (on) => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ on }),
    });
    if (!response.ok) throw new Error(await response.text());
  }, on);
/** What Hive sent the writer: the fake's resumes, by their text. */
const sent = () =>
  symbiote
    .calls()
    .filter((call) => call.args[1] === '--resume')
    .map((call) => call.args.at(-1) ?? '');
/** Hive's record of the workspace. */
const record = () =>
  JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json'), 'utf8'),
  ) as {
    step: string;
    round: number;
    interrupted?: boolean;
    note?: string;
    message?: { sent?: true };
  };

test('Hive drives a workspace: the check, its failure sent back, Hive off and on, landed', async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveWorkspaces({ codex: true });
  // The project's check: fails until fixed.txt is committed.
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks: ['test -f fixed.txt'] } }),
  );
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);

  // Start: Claude Code only, and what Hive does.
  await page.goto(`${symbiote.url}start`);
  const agent = startPage(page).getByRole('region', { name: 'Agent', exact: true });
  await expect(agent.locator('.start-value')).toHaveText('Claude Code');
  await expect(startPage(page).getByRole('combobox', { name: 'Agent' })).toHaveCount(0);
  await expect(startPage(page).getByRole('region', { name: 'How Hive runs it' })).toContainText(
    'Merge queue into main, then both pushed.',
  );
  // Nothing to ask the person: no permission choice (HV4).
  await expect(startPage(page).getByRole('combobox', { name: 'Permissions' })).toHaveCount(0);
  await startPage(page).getByRole('textbox', { name: 'Title' }).fill('Halve it');
  await startPage(page).getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
  await startPage(page).getByRole('textbox', { name: 'Branch name', exact: true }).fill(BRANCH);
  await expect(startPage(page).getByLabel('Plan first')).toHaveCount(0);
  await startPage(page).getByRole('button', { name: 'Start Goal' }).click();
  await expect(startPage(page)).toBeHidden();
  const first =
    symbiote
      .calls()
      .find((call) => call.args[0] === '--bg')
      ?.args.at(-1) ?? '';
  expect(first).toContain('Hive drives this workspace.');
  expect(first).toContain('(`test -f fixed.txt`)');
  await expect(card(page).locator('.ws-row-state')).toHaveText('Writing');

  // Its turn ends with a commit: the check fails, and its failure goes back to the writer.
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect.poll(sent, { timeout: 20_000 }).toHaveLength(1);
  expect(sent()[0]).toContain('`test -f fixed.txt` failed');
  expect(sent()[0]).toContain('(round 1 of 5)');
  await expect(card(page).locator('.ws-row-state')).toContainText('round 2');

  // Hive off mid-turn: the writer stopped, the step kept, the card says so.
  await hive(page, false);
  await expect.poll(() => symbiote.stops(), { timeout: 10_000 }).toHaveLength(1);
  // Written once the stop answered.
  await expect.poll(() => record().interrupted).toBe(true);
  expect(record()).toMatchObject({ step: 'writing', round: 2 });
  await expect(card(page).locator('.ws-row-state')).toHaveText('Hive off');

  // Hive on: the writer is told to continue.
  await hive(page, true);
  await expect.poll(sent, { timeout: 20_000 }).toHaveLength(2);
  expect(sent()[1]).toContain('Hive was turned off');
  // Its prompt recorded (the fake logs a resume before its hooks run): the next report is its turn's.
  await expect.poll(() => record().message?.sent, { timeout: 10_000 }).toBe(true);

  // The fix: the check passes, the running reviewer (HV3) finds nothing, and Hive lands it (HV4).
  symbiote.commit(BRANCH, 'fixed.txt', 'yes\n', 'Fix');
  symbiote.report(BRANCH, 'Done: fixed.txt.');
  await expect(landed(page, BRANCH)).toBeVisible({ timeout: 40_000 });
  // Listed once merged; Hive's record says landed once its entry has ended.
  await expect.poll(() => record().step, { timeout: 10_000 }).toBe('landed');
  expect(record()).toMatchObject({ step: 'landed', round: 2 });
  expect(sent()).toHaveLength(2);
});

/** Starts a Hive workspace from the Start page, as the person does, without a plan first. */
async function startHive(page: Page, branch: string, title: string) {
  await page.goto(`${symbiote.url}start`);
  await startPage(page).getByRole('textbox', { name: 'Title' }).fill(title);
  await startPage(page).getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
  await startPage(page).getByRole('textbox', { name: 'Branch name', exact: true }).fill(branch);
  await expect(startPage(page).getByLabel('Plan first')).toHaveCount(0);
  await startPage(page).getByRole('button', { name: 'Start Goal' }).click();
  await expect(startPage(page)).toBeHidden();
}

test('a message Claude Code takes into a copy of the session goes on in one Hive sees, and its work lands (decisions 721, 1362)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveWorkspaces();
  setChecks(['test -f fixed.txt']);
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await startHive(page, BRANCH, 'Halve it');
  // The settings name Symbiote's copy of its hook, in its cache: no deleted build takes it along.
  const settings = join(symbiote.repo, 'symbiote', 'claude-settings.json');
  expect(readFileSync(settings, 'utf8')).toContain(join(symbiote.cache, 'hooks'));

  // From here on Claude Code takes every message into a copy, whose hooks record nothing.
  symbiote.copies();
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  // That copy is ended, and the same message goes into one started with the workspace's settings.
  await expect.poll(sent, { timeout: 20_000 }).toHaveLength(2);
  const [plain, adopted] = symbiote.calls().filter((call) => call.args[1] === '--resume');
  expect(plain?.args).not.toContain('--settings');
  expect(adopted?.args).toEqual(expect.arrayContaining(['--settings', settings, '--name', BRANCH]));
  expect(sent()[1]).toBe(sent()[0]);
  await expect.poll(() => record().message?.sent, { timeout: 10_000 }).toBe(true);
  await expect(card(page).locator('.ws-row-state')).toContainText('round 2');

  symbiote.commit(BRANCH, 'fixed.txt', 'yes\n', 'Fix');
  symbiote.report(BRANCH, 'Done: fixed.txt.');
  await expect(landed(page, BRANCH)).toBeVisible({ timeout: 40_000 });
  expect(sent()).toHaveLength(2);
});

/** The project's check (`merge.checks`). */
const setChecks = (checks: string[]) => {
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks } }),
  );
};

/** A command that prints, then waits for its gate's file. */
const held = (gate: string, said: string) =>
  `echo ${said}; while [ ! -f ${gate} ]; do sleep 0.1; done; echo ${said}-done`;

test("Hive's live progress: the check's commands, their output as it comes, then the running review", async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveWorkspaces();
  const checkGate = join(symbiote.repo, 'check-gate');
  const reviewGate = join(symbiote.claudeConfig, 'review-gate');
  const commands = ['echo installing', held(checkGate, 'checking-lines'), 'echo built'];
  setChecks(commands);
  symbiote.reviewAnswers([
    {
      gate: reviewGate,
      stream: [
        {
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                name: 'Bash',
                input: { command: 'pnpm vitest run half.test.ts' },
              },
            ],
          },
        },
      ],
    },
  ]);
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await startHive(page, BRANCH, 'Halve it');
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');

  // The row: In flight, turning, the step running and its clock ticking (V92).
  const group = page.locator('.sidenav').getByRole('region', { name: 'In flight', exact: true });
  await expect(group.locator(`[data-branch="${BRANCH}"]`)).toBeVisible({ timeout: 20_000 });
  const state = card(page).locator('.ws-row-state');
  await expect(state).toHaveText('Checking 2 of 3', { timeout: 10_000 });
  await expect(card(page)).toHaveAttribute('data-tone', 'run');
  const clock = card(page).locator('.ws-row-when');
  await expect(clock).toHaveText(/^\d+:\d\d$/);
  const before = await clock.textContent();
  await expect(clock).not.toHaveText(before ?? '', { timeout: 5_000 });
  await card(page).hover();
  await expect(page.getByRole('tooltip')).toContainText(/Checking 2\/3.*round 1/);

  // Its page: the toolbar's middle says the command it is at.
  await card(page).locator('.workspace-about').click();
  const capsule = page.locator('.agent-capsule .capsule-says');
  await expect(capsule).toContainText('Checking 2 of 3');
  await expect(capsule).toContainText(commands[1] ?? '');
  // The Run view (V92): the round's check, each command done, running or waiting, and what the
  // running one writes.
  await page.getByRole('tab', { name: 'Run' }).click();
  const round = page.getByRole('region', { name: 'Round 1' });
  const check = round.getByRole('listitem', { name: 'Check', exact: true });
  const commandsShown = check.locator('.run-command');
  await expect(commandsShown).toHaveCount(3);
  await expect(commandsShown.nth(0)).toHaveClass(/is-passed/);
  await expect(commandsShown.nth(1)).toHaveClass(/is-running/);
  await expect(commandsShown.nth(2)).toHaveClass(/is-waiting/);
  await expect(commandsShown.nth(1).locator('.run-wrote')).toContainText('checking-lines');

  // The check passes: the running review, what the reviewer runs now from its stream.
  writeFileSync(checkGate, '');
  await expect(state).toContainText('Reviewing', { timeout: 20_000 });
  await expect(round.getByRole('listitem', { name: 'Review', exact: true })).toContainText(
    'pnpm vitest run half.test.ts',
  );

  // It approves: Hive lands it, nothing running; the round keeps each command and its log.
  writeFileSync(reviewGate, '');
  await expect(landed(page, BRANCH)).toBeVisible({ timeout: 40_000 });
  await expect(commandsShown).toHaveCount(3);
  await commandsShown.nth(1).getByRole('button').click();
  await expect(
    page
      .getByRole('region', { name: 'The check of round 1' })
      .getByRole('log', { name: 'What it wrote' }),
  ).toContainText('checking-lines-done');
  rmSync(checkGate);
});

test('a check of one command: no place among others; the next check of it, its expected time', async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveWorkspaces();
  const gate = join(symbiote.repo, 'gate');
  const command = held(gate, 'testing');
  setChecks([command]);
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);

  await startHive(page, BRANCH, 'Halve it');
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect(card(page).locator('.ws-row-state')).toHaveText('Checking', { timeout: 20_000 });
  writeFileSync(gate, '');
  await expect(landed(page, BRANCH)).toBeVisible({ timeout: 40_000 });
  rmSync(gate);

  const other = 'feature/third';
  await startHive(page, other, 'A third');
  symbiote.commit(other, 'third.ts', 'export const third = (a: number) => a / 3;\n', 'Third');
  symbiote.report(other, 'Done: third.ts.');
  const second = page.locator(`.sidenav .workspace-row[data-branch="${other}"]`);
  // Its expected time, from the last passing check of the command, in its toolbar (V89, V92).
  await expect(second.locator('.ws-row-state')).toContainText('Checking', { timeout: 20_000 });
  await second.locator('.workspace-about').click();
  await expect(page.locator('.agent-capsule .capsule-at')).toHaveText(/^\d+:\d\d of ~\d+ s$/);
  writeFileSync(gate, '');
  await expect(landed(page, other)).toBeVisible({ timeout: 40_000 });
});

test('Hive will not turn on while a workspace is in normal mode; off asks while Hive works (HV4, decisions 771, 772)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  symbiote = await serveWorkspaces();
  const post = (path: string, body: unknown) =>
    page.evaluate(
      async ([path, body]) => {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(await response.text());
      },
      [path, body] as const,
    );
  // A check set: Hive turns on only with one (V92, decision 872).
  setChecks(['true']);
  await page.goto(`${symbiote.url}git`);
  // A workspace in normal mode, Hive off.
  await post('/api/workspaces', { branch: 'feature/mine', brief: 'Mine.', planFirst: false });
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const editor = page.getByRole('region', { name: 'Hive mode' });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  const ready = question.getByRole('list', { name: 'Before it starts' });
  const turnOn = question.getByRole('button', { name: 'Turn On Hive', exact: true });
  await expect(ready).toContainText('1 workspace in normal mode is open');
  await expect(ready.locator('.chip')).toHaveText(['feature/mine']);
  await expect(turnOn).toBeDisabled();
  await question.getByRole('button', { name: 'Cancel' }).click();

  // Cleaned up: Hive turns on.
  await post('/api/workspaces/clean', { branch: 'feature/mine', unmerged: true });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  await expect(ready).toContainText('No workspace in normal mode is open');
  await turnOn.click();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');

  // A Hive workspace at work: turning off asks, and says what it stops.
  await startHive(page, BRANCH, 'Halve it');
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await editor.getByRole('button', { name: 'Turn Off Hive…', exact: true }).click();
  const off = page.getByRole('alertdialog', { name: 'Turn off Hive mode?' });
  await expect(off).toContainText(
    'Halve it: its agent is stopped; on again, Hive tells it to continue.',
  );
  await expect(off.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(off).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  await editor.getByRole('button', { name: 'Turn Off Hive…', exact: true }).click();
  await off.getByRole('button', { name: 'Turn off Hive mode' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-hive');
});

test('Settings lists Hive’s prompts only while Hive is on', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  const list = page.getByRole('navigation', { name: 'Settings' });
  await expect(list.getByRole('region', { name: 'Workspaces' })).toBeVisible();
  await expect(list.getByRole('region', { name: 'Hive', exact: true })).toHaveCount(0);
  await hive(page, true);
  await page.reload();
  const group = list.getByRole('region', { name: 'Hive', exact: true });
  // Hive's prompts a folded group, first under Prompts (fix/settings-page); its reviewer an agent,
  // Hive mode under This repository.
  await group.locator('.settings-fold-head').click();
  await expect(group.getByRole('button')).toHaveText([
    'Hive15',
    // The classifier's (HV9b): the first step of Hive's loop from an issue.
    'Classifier',
    'Start',
    'Start from an Issue',
    // What an agent started again is told besides its brief (decision 1390).
    'Start Again',
    'Check Failed',
    'Defects Proven',
    'Not Committed',
    'Resume',
    'Landing Failed',
    'Plan OK',
    'No One to Ask',
    // What Alpha Ceph is told of Hive (V86, decision 751), of what it may do (NU12, 1402), and of
    // the issue queue (1154).
    'Alpha Ceph',
    'Alpha Ceph With Limits',
    'Alpha Ceph Without Limits',
    'Issue Queue',
  ]);
  await expect(
    list.getByRole('region', { name: 'Agents' }).getByRole('button', { name: 'Reviewer' }),
  ).toBeVisible();
  await group.getByRole('button', { name: 'Check failed' }).click();
  await expect(
    page.locator('.settings-editor').getByRole('textbox', { name: 'Check failed prompt' }),
  ).toHaveValue(/`\{command\}` \{failed\}/);
});
