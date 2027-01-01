import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Hive paces itself (HV5, decisions 796–802): a real `symbiote view` reading a fake of Claude's
// usage endpoint. Over the threshold a workspace's writer is held at its start, its card, page and
// Review tab say why and until when, and it starts by itself once the window resets; Settings' Hive
// page sets the threshold and the budget; the Review tab says what a workspace spent.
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
const card = (page: Page) => page.locator(`.sidenav .workspace-row[data-branch="${BRANCH}"]`);
const post = (page: Page, path: string, body: unknown) =>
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
/** Claude's usage endpoint's answer: the 5-hour window at `percent`, resetting at `resets`. */
const usage = (percent: number, resets: number) => ({
  five_hour: { utilization: percent, resets_at: new Date(resets).toISOString() },
  seven_day: { utilization: 20, resets_at: new Date(resets + 5 * 86_400_000).toISOString() },
});
/** The writer's starts: the fake Claude Code's `--bg` calls. */
const starts = () => symbiote.calls().filter((call) => call.args[0] === '--bg');
const config = () => join(symbiote.repo, 'symbiote', 'config.json');
const setConfig = (value: unknown) => {
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), JSON.stringify(value));
};
const startHalve = (page: Page) =>
  post(page, '/api/workspaces', {
    branch: BRANCH,
    kind: 'feature',
    title: 'Halve it',
    parts: { goal: 'Return a / 2.' },
    planFirst: false,
  });

test("over the threshold, a workspace's writer waits for the window's reset, said on its row, page and Run tab", async ({
  page,
}) => {
  test.setTimeout(90_000);
  // 95 % of the 5-hour window, which resets 25 s from now.
  const resets = Date.now() + 25_000;
  symbiote = await serveWorkspaces({ usage: { claude: usage(95, resets) } });
  setConfig({ merge: { checks: ['test -f fixed.txt'] } });
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await startHalve(page);
  // The list is read again on a page's load: none was open when it was first read.
  await page.reload();

  // Held at its start: no session, and why, until when, in the viewer's time.
  // Its row in the sidebar (V92): Paused, until when; why, in its tip.
  const said = /^Paused, goes on (?:tomorrow )?at \d\d:\d\d$/;
  await expect(card(page).locator('.ws-row-state')).toHaveText(said);
  await expect(card(page)).toHaveAttribute('data-tip', /usage 95 % of the 5-hour window/);
  // V116: its branch between its title and its state, as in normal mode.
  await expect(card(page).locator('.ws-row-branch')).toHaveText(BRANCH);
  expect(starts()).toHaveLength(0);
  const record = JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json'), 'utf8'),
  ) as Record<string, unknown>;
  expect(record).toMatchObject({
    step: 'writing',
    unstarted: true,
    paused: { reason: 'usage', minutes: 300, percent: 95, pauseAt: 90 },
  });

  // Its page says it in the toolbar's middle and among its steps; the Run view, first, why.
  await card(page).click();
  await expect(page.locator('.agent-capsule .capsule-says')).toContainText('Paused');
  await expect(page.getByRole('region', { name: 'Progress' })).toContainText('Paused');
  await page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: 'Run' }).click();
  await expect(
    page.getByRole('list', { name: 'Where Hive is' }).getByRole('listitem', { name: 'Paused' }),
  ).toContainText(/Usage 95 % of the 5-hour window, goes on (?:tomorrow )?at \d\d:\d\d$/);

  // Elsewhere, a notification says when Hive goes on; the writer starts by itself.
  await page.goto(`${symbiote.url}git`);
  await expect.poll(() => starts().length, { timeout: 45_000 }).toBe(1);
  expect(starts()[0]?.args.at(-1)).toContain('Hive drives this workspace.');
  await expect(page.locator('.notice')).toContainText('Halve it goes on', { timeout: 15_000 });
  await expect(card(page).locator('.ws-row-state')).not.toHaveText(said);
});

test("Settings' Hive page: the threshold, Hive's pause now, and the budget, in symbiote/config.json", async ({
  page,
}) => {
  test.setTimeout(60_000);
  symbiote = await serveWorkspaces({
    usage: { claude: usage(93, Date.now() + 3_600_000) },
  });
  setConfig({ merge: { checks: ['true'] } });
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  // A start asks the gate: Hive pauses.
  await startHalve(page);
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  // Limits' rows on Settings' Hive mode page (V92, decision 870); what a save said, the page's.
  const editor = page.getByRole('region', { name: 'Hive mode' });
  const part = editor.getByRole('group', { name: 'Limits', exact: true });
  const said = editor.getByRole('status');
  const pauseAt = part.getByRole('combobox', { name: 'Pause by usage' });
  await expect(pauseAt).toHaveValue('90');
  await expect(part).toContainText(
    /Hive is paused now: usage 93 % of the 5-hour window, goes on (?:tomorrow )?at \d\d:\d\d\./,
  );
  await pauseAt.selectOption('80');
  await expect(said).toHaveText('Saved. Hive pauses at 80 %.');
  expect(JSON.parse(readFileSync(config(), 'utf8'))).toMatchObject({
    hive: { usage: { pauseAt: 80 } },
  });
  // Never: no pause said, and the setting written as false.
  await pauseAt.selectOption('off');
  await expect(part).not.toContainText('Hive is paused now');
  await expect(part).toContainText('Hive starts agents whatever your subscription’s usage says.');
  expect(JSON.parse(readFileSync(config(), 'utf8'))).toMatchObject({
    hive: { usage: { pauseAt: false } },
  });

  // The budget: what is not dollars is said and not saved; dollars are. Save shows once changed.
  const budget = part.getByRole('textbox', { name: 'Budget per workspace' });
  const save = part.getByRole('button', { name: 'Save' });
  await expect(budget).toHaveValue('');
  await expect(save).toHaveCount(0);
  await budget.fill('ten');
  await expect(part).toContainText('A budget is an amount in dollars above 0, or empty for none.');
  await expect(save).toHaveCount(0);
  await budget.fill('25');
  await save.click();
  await expect(said).toHaveText('Saved. The budget is $25.00.');
  expect(JSON.parse(readFileSync(config(), 'utf8'))).toMatchObject({ hive: { budget: 25 } });
  await page.reload();
  await expect(budget).toHaveValue('25.00');
  await budget.fill('');
  await save.click();
  await expect(said).toHaveText('Saved. No budget.');
  expect(JSON.parse(readFileSync(config(), 'utf8'))).not.toHaveProperty('hive.budget');

  // The rounds and, with limits on Alpha Ceph (NU12), its restarts (1358, 1359): saved when picked,
  // the default as no key.
  const rounds = part.getByRole('combobox', { name: 'Rounds per workspace' });
  await expect(rounds).toHaveValue('5');
  await rounds.selectOption('8');
  await expect(said).toHaveText('Saved. Hive stops a workspace after 8 rounds.');
  const alpha = editor.getByRole('group', { name: /Alpha Ceph as orchestrator/ });
  await alpha.getByRole('switch', { name: 'No limits', exact: true }).click();
  const restarts = alpha.getByRole('combobox', { name: 'Restarts without you' });
  await expect(restarts).toHaveValue('1');
  await restarts.selectOption('5');
  await expect(said).toHaveText(
    'Saved. Alpha Ceph restarts an agent up to 5 times for each kind of stop.',
  );
  expect(JSON.parse(readFileSync(config(), 'utf8'))).toMatchObject({
    hive: { rounds: 8, restarts: 5 },
  });
  await page.reload();
  await expect(rounds).toHaveValue('8');
  await rounds.selectOption('5');
  await expect(said).toHaveText('Saved. Hive stops a workspace after 5 rounds.');
  expect(JSON.parse(readFileSync(config(), 'utf8'))).not.toHaveProperty('hive.rounds');
});

test('the inspector says what a workspace spent, against its budget; the Run view why it stopped', async ({
  page,
}) => {
  test.setTimeout(60_000);
  symbiote = await serveWorkspaces();
  setConfig({ merge: { checks: ['true'] }, hive: { budget: 1.5 } });
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await startHalve(page);
  await expect.poll(() => starts().length).toBe(1);
  // Hive off: nothing writes Hive's record but the test, which gives it a spend.
  await post(page, '/api/hive', { on: false });
  const file = join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json');
  await expect
    .poll(() => (JSON.parse(readFileSync(file, 'utf8')) as { interrupted?: true }).interrupted)
    .toBe(true);
  const record = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  writeFileSync(
    file,
    JSON.stringify({
      ...record,
      step: 'stuck',
      // Stopped after the writer's last prompt: no message of the person's since.
      since: new Date().toISOString(),
      note: 'its spend reached its budget: $1.62 of $1.50 (the writer $1.20, 1 review $0.42). Raise the budget in Settings, then send it a message to go on',
      reviews: [
        { round: 1, at: 'b'.repeat(40), verdict: 'approved', ms: 60_000, cost: 0.42, findings: [] },
      ],
      spent: { writer: 1.2, at: new Date().toISOString() },
    }),
  );
  await post(page, '/api/hive', { on: true });
  await page.reload();
  await expect(
    page.locator('.sidenav').getByRole('region', { name: 'Stopped', exact: true }),
  ).toContainText('Halve it');
  await expect(card(page).locator('.ws-row-state')).toHaveText('Budget reached');
  await card(page).click();
  await page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: 'Run' }).click();
  // The Run view says why it stopped; the inspector what it spent, over its budget.
  await expect(page.getByRole('list', { name: 'Where Hive is' }).getByRole('heading')).toHaveText(
    'Hive stopped at its budget',
  );
  const spend = page.getByRole('region', { name: 'Spend' });
  await expect(spend).toContainText('$1.62');
  await expect(spend).toContainText('of $1.50');
  await expect(spend).toContainText('Writer $1.20, one review $0.42');
  await expect(spend.getByRole('meter')).toHaveClass(/tone-full/);
});

test('a folder Claude Code does not trust: Hive on and Settings say it, the writer waits on its row, then starts once trusted (HV7a)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  symbiote = await serveWorkspaces({ usage: { claude: usage(10, Date.now() + 3_600_000) } });
  setConfig({ merge: { checks: ['true'] } });
  // Claude Code's config as the person's has it: other folders trusted, not this one.
  const claudeJson = join(symbiote.claudeConfig, '.claude.json');
  const profile = JSON.parse(readFileSync(claudeJson, 'utf8')) as Record<string, unknown>;
  const trusting = (folders: string[]) =>
    writeFileSync(
      claudeJson,
      JSON.stringify({
        ...profile,
        projects: Object.fromEntries(
          ['/elsewhere', ...folders].map((f) => [f, { hasTrustDialogAccepted: true }]),
        ),
      }),
    );
  trusting([]);
  await page.goto(`${symbiote.url}git`);
  const on = await page.evaluate(async () => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: '{"on":true}',
    });
    return (await response.json()) as { on: boolean; untrusted?: string };
  });
  expect(on).toEqual({ on: true, untrusted: symbiote.repo });
  await startHalve(page);
  await page.reload();
  await expect(card(page).locator('.ws-row-state')).toHaveText('Paused, its folder is not trusted');
  await expect(card(page)).toHaveAttribute(
    'data-tip',
    new RegExp(`Claude Code does not trust ${symbiote.repo}`),
  );
  expect(starts()).toHaveLength(0);
  // Settings' Hive page says it too.
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await expect(page.locator('.hive-untrusted')).toContainText(
    `Claude Code does not trust ${symbiote.repo}`,
  );
  // The person trusts it in Claude Code: the writer starts by itself.
  trusting([symbiote.repo]);
  await expect.poll(() => starts().length, { timeout: 30_000 }).toBe(1);
  await page.reload();
  await expect(page.locator('.hive-untrusted')).toHaveCount(0);
});
