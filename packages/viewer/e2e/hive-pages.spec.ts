import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hiveMocks, mockOverview } from './overview-data.js';
import { LANDED, LIVE, STOPPED, mockHivePages, restartedPages } from './hive-pages-data.js';
import { unevenRows } from './rows.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Hive's pages (V92, decisions 860–874), as spikes/hive-redesign's proofs draw them: the Run tab
// (02-run-live, 03-run-landed, 07-run-stopped) and the sidenav (01-overview) over the proofs'
// records answered by `page.route`; Settings' Hive mode page (04-settings, normal mode's
// 11-settings-hive), Start in Hive mode (05-new-goal) and the question (09-turn-on, refused) on a
// real `symbiote view`; the arrival's length, and at once with reduced motion.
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
/** A check set for the repository: Hive turns on only with one (decision 872). */
const setCheck = (commands: string[] = ['npm test']) => {
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks: commands } }),
  );
};
/** Hive on, over the proofs' records. */
const hiveOver = async (page: Page) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await mockOverview(page, hiveMocks());
  await mockHivePages(page);
};
const view = (page: Page, name: string) =>
  page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name });
const run = (page: Page) => page.locator('.run-tab');
const round = (page: Page, n: number) => run(page).getByRole('region', { name: `Round ${n}` });
/** A round's step: Write, Check, Review, Land. */
const step = (of: Locator, name: string) => of.getByRole('listitem', { name, exact: true });
/** An older round's heading, which opens it. */
const heading = (page: Page, n: number) =>
  run(page).getByRole('button', { name: new RegExp(`^Round ${n}\\b`) });

test("the Run view while Hive checks: the round's steps, each command's time, what the running one writes", async ({
  page,
}) => {
  await hiveOver(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(LIVE)}&run`);
  await expect(view(page, 'Run')).toHaveAttribute('aria-selected', 'true');
  await expect(view(page, 'Review')).toHaveCount(0);

  const two = round(page, 2);
  await expect(two.getByRole('heading', { level: 2 })).toHaveText(/^Round 2Since \d\d:\d\d$/);
  const write = step(two, 'Write');
  await expect(write).toContainText('Fixed the proven defect');
  await expect(write).toContainText('+34');
  await expect(write).toContainText('−6');
  await expect(write).toContainText('Cover a 410 in the retry test');
  const check = step(two, 'Check');
  await expect(check).toHaveClass(/is-run/);
  // How long it takes in all, from the last passing one.
  await expect(check.locator('.run-end').first()).toHaveText(/^\d+:\d\d of ~10 min$/);
  const commands = check.locator('.run-command');
  await expect(commands).toHaveCount(4);
  await expect(commands.nth(0)).toContainText('pnpm install --frozen-lockfile');
  await expect(commands.nth(0)).toContainText('0:21');
  await expect(commands.nth(3)).toHaveClass(/is-running/);
  await expect(commands.nth(3).locator('.run-time')).toHaveText(/^4:1\d$/);
  // Under it, the last lines it wrote.
  await expect(commands.nth(3).locator('.run-wrote')).toContainText('does not retry a 410 Gone');
  await expect(commands.nth(3).locator('.run-wrote')).toContainText('pays with a saved card');
  await expect(step(two, 'Review')).toContainText('Starts when the check passes');
  await expect(step(two, 'Review')).toHaveClass(/is-todo/);
  await expect(step(two, 'Land')).toContainText('merge queue');

  // Round 1 is the one step it came to; opened, its steps and its proven defect.
  await expect(round(page, 1)).toContainText('Review found a defect');
  await expect(round(page, 1)).toContainText(
    'A webhook the provider calls gone (410) is still retried',
  );
  await expect(heading(page, 1)).toHaveAttribute('aria-expanded', 'false');
  await heading(page, 1).click();
  await expect(heading(page, 1)).toHaveAttribute('aria-expanded', 'true');
  const defect = round(page, 1).getByRole('group', { name: 'Proven defect' });
  await expect(defect).toContainText('node --test test/webhook-410.test.ts');
  await expect(step(round(page, 1), 'Check')).toContainText('7:02');
  expect(await unevenRows(page)).toEqual([]);

  // The inspector: the run's facts and its spend; the toolbar's middle: the command it is at.
  const side = page.locator('.workspace-inspector');
  await expect(side.getByRole('region', { name: 'Spend' })).toContainText('$1.92');
  await expect(side.getByRole('region', { name: 'Spend' })).toContainText('$5.00');
  await expect(page.locator('.agent-capsule .capsule-says')).toContainText('Checking');

  // An old address names the view Review: it opens Run.
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(LIVE)}&review`);
  await expect(view(page, 'Run')).toHaveAttribute('aria-selected', 'true');
});

test("a check's log stands in the steps' place, at the command pressed; Back returns to it", async ({
  page,
}) => {
  await hiveOver(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(LIVE)}&run`);
  const command = step(round(page, 2), 'Check').locator('.run-command').nth(3);
  await command.getByRole('button').click();
  const log = page.getByRole('region', { name: 'The check of round 2' });
  await expect(log.getByRole('log', { name: 'What it wrote' })).toBeVisible();
  await expect(run(page)).toBeHidden();
  await page.getByRole('button', { name: 'Back to the run' }).click();
  await expect(log).toHaveCount(0);
  await expect(command.getByRole('button')).toBeFocused();
});

test('the Run view of a landed workspace: where it landed, its rounds, a defect proven by a test', async ({
  page,
}) => {
  await hiveOver(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(LANDED)}&run`);
  const two = round(page, 2);
  const land = step(two, 'Land');
  await expect(land).toHaveClass(/is-ok/);
  await expect(land).toContainText('20c37bc');
  await expect(land).toContainText('pushed');
  await expect(step(two, 'Review')).toHaveClass(/is-ok/);
  await expect(step(two, 'Review')).toContainText('Codes are trimmed and matched in any case');
  await expect(round(page, 1)).toContainText('Review found a defect');
  await expect(round(page, 1)).toContainText('Proven by a failing test');
});

test('the Run view of a workspace Hive stopped: why, the failing output, Message the Writer', async ({
  page,
}) => {
  await hiveOver(page);
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(STOPPED)}&run`);
  const stop = run(page).getByRole('list', { name: 'Where Hive is' });
  await expect(stop.getByRole('heading')).toHaveText('Hive stopped after 3 rounds');
  await expect(stop.getByRole('alert')).toContainText('The check failed 3 times: pnpm test:e2e');
  const three = round(page, 3);
  const check = step(three, 'Check');
  await expect(check).toHaveClass(/is-fail/);
  await expect(check.locator('.run-command').nth(3)).toHaveClass(/is-failed/);
  // Under the command that failed, the last lines it wrote.
  await expect(check.locator('.run-command').nth(3)).toContainText(
    'Test timeout of 30000ms exceeded.',
  );
  await expect(round(page, 2)).toContainText('A quoted comma splits a row into two columns');
  await expect(round(page, 1)).toContainText(/Check failed.*pnpm check/);

  // The one way to message the agent: the Thread's box.
  await stop.getByRole('button', { name: 'Message the Writer' }).click();
  await expect(view(page, 'Thread')).toHaveAttribute('aria-selected', 'true');
});

test("the Run view after the person's message: the new run's round clean, the stopped run one step", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await mockOverview(page, hiveMocks());
  await mockHivePages(page, restartedPages());
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(STOPPED)}&run`);
  const one = run(page).getByRole('region', { name: 'Round 1' });
  await expect(one.getByRole('heading', { level: 2 })).toContainText('Since');
  // The stop is the earlier run's: nothing says it above while Hive works again.
  await expect(run(page).getByRole('alert')).toHaveCount(0);
  await expect(run(page).getByRole('region', { name: /^Round/ })).toHaveCount(1);
  const write = step(one, 'Write');
  await expect(write).toContainText('your message');
  await expect(write).toContainText('Give the feed import a minute in the e2e test');
  // Its merge of main is one line; the landing it brought along is not the writer's.
  await expect(write).toContainText('Merged main in, with 1 of its commits');
  await expect(write).not.toContainText('round prices once');
  await expect(write).toContainText('+3');
  // The stopped run, one step under it; opened, its rounds, each a step.
  const first = run(page).getByRole('region', { name: 'Run 1' });
  await expect(first).toContainText('Stopped after 3 rounds');
  await expect(first.getByRole('region', { name: /^Round/ })).toHaveCount(0);
  await first.getByRole('button', { name: /^Run 1\b/ }).click();
  await expect(first.getByRole('region', { name: /^Round/ })).toHaveCount(3);
  const three = first.getByRole('region', { name: 'Round 3' });
  await expect(three).toContainText(/Check failed.*pnpm test:e2e/);
  await three.getByRole('button', { name: /^Round 3\b/ }).click();
  await expect(step(three, 'Check').locator('.run-command').nth(3)).toHaveClass(/is-failed/);
});

test("the sidebar in Hive mode: In flight, Stopped, Landed today; each row its title, branch and state; Hive's word", async ({
  page,
}) => {
  await hiveOver(page);
  await page.goto(`${symbiote.url}overview`);
  const sidenav = page.locator('.sidenav');
  await expect(sidenav.locator('.sidenav-top .hive-word')).toHaveText('Hive');
  const group = (name: string) => sidenav.getByRole('region', { name, exact: true });
  await expect(group('In flight').locator('.ws-row')).toHaveCount(4);
  await expect(group('Stopped').locator('.ws-row')).toHaveCount(1);
  await expect(group('Landed today').locator('.ws-row')).toHaveCount(5);
  await expect(sidenav.getByRole('region', { name: 'Hive', exact: true })).toHaveCount(0);

  const checking = group('In flight').locator(`.ws-row[data-branch="${LIVE}"]`);
  await expect(checking.locator('.workspace-about')).toHaveText('Retry failed payment webhooks');
  await expect(checking.locator('.ws-row-state')).toHaveText('Checking 4 of 4, round 2');
  await expect(checking.locator('.ws-row-when')).toHaveText(/^\d+:\d\d$/);
  await expect(group('Stopped').locator('.ws-row-state')).toHaveText('3 of 3 rounds');
  const discount = group('Landed today').locator(`.ws-row[data-branch="${LANDED}"]`);
  await expect(discount.locator('.ws-row-when')).toHaveText(/^\d\d:\d\d$/);
  // Two lines a row (V119): its title and clock, its branch and state (V116); a landed one is one.
  await expect(checking.locator('.ws-row-branch')).toHaveText(LIVE);
  await expect(discount.locator('.ws-row-branch')).toHaveCount(0);
  const box = await checking.boundingBox();
  expect(box?.height).toBeGreaterThan(44);
  expect(box?.height).toBeLessThan(54);

  // A row opens its workspace.
  await checking.click();
  await expect(page).toHaveURL(new RegExp(`branch=${encodeURIComponent(LIVE)}`));
});

test("Settings' Hive mode page: grouped rows, on since when, the reviewer's model and effort", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  setCheck(['pnpm check', 'pnpm test']);
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const editor = page.getByRole('region', { name: 'Hive mode' });
  // Off: what Hive does, and the filled Turn On Hive Mode.
  await expect(editor.locator('.page-line')).toHaveText(/^Off for /);
  await expect(editor.getByRole('button', { name: 'Turn on Hive mode' })).toHaveClass('button');
  const rows = (group: string) => editor.getByRole('group', { name: group });
  await expect(rows('Landing')).toContainText('Lands through');
  await expect(rows('Landing')).toContainText('The check');
  await expect(rows('Landing')).toContainText('pnpm check');
  await expect(rows('Limits')).toContainText('Pause by usage');
  await expect(rows('Limits')).toContainText('Budget per workspace');
  await expect(rows('Running reviewer').getByRole('combobox')).toHaveCount(2);
  // What its commands reach (decision 1380): confined, until the person says otherwise.
  const reach = rows('Running reviewer').getByRole('group', { name: 'What it reaches' });
  await expect(reach.getByRole('button', { name: 'Confined' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(reach).toContainText('could also change containers it did not start');
  await reach.getByRole('button', { name: 'Like the Check' }).click();
  await expect(editor.getByRole('status')).toHaveText(
    'Saved. The next review reaches what the check does.',
  );
  await page.reload();
  await expect(reach.getByRole('button', { name: 'Like the Check' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await reach.getByRole('button', { name: 'Confined' }).click();
  await expect(editor.getByRole('status')).toHaveText('Saved. The next review is confined.');

  // On: since when, the access it gives, Turn Off Hive in red words.
  await post(page, '/api/hive', { on: true });
  await page.reload();
  await expect(editor.locator('.page-line')).toHaveText(/^On for .+ since \d+ \w+, \d\d:\d\d$/);
  await expect(editor).toContainText('Hive runs agents with full access to this machine.');
  await expect(editor.getByRole('button', { name: 'Turn off Hive' })).toHaveClass(/\bdanger\b/);
  await expect(rows('Limits').getByRole('combobox', { name: 'Rounds per workspace' })).toHaveValue(
    '5',
  );
  await expect(rows('Limits').getByRole('combobox', { name: 'Restarts without you' })).toHaveValue(
    '1',
  );

  // The reviewer's model and effort are set here, its prompt on its own page.
  const model = rows('Running reviewer').getByRole('combobox', { name: 'Model' });
  await model.selectOption({ index: 1 });
  await expect(editor.getByRole('status')).toContainText('Saved');
  await page.goto(`${symbiote.url}settings?prompt=hive.reviewer`);
  const reviewer = page.getByRole('region', { name: 'Reviewer' });
  await expect(reviewer.getByRole('combobox', { name: 'Model' })).toHaveCount(0);
  await expect(reviewer.getByRole('link', { name: 'Hive mode' })).toBeVisible();
});

test('Start in Hive mode: a new goal, the check Hive will run, how Hive runs it', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  setCheck(['pnpm install --frozen-lockfile', 'pnpm test']);
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  await page.goto(`${symbiote.url}start`);
  const start = page.getByRole('region', { name: 'New Goal' });
  await expect(start.getByRole('heading', { level: 1 })).toHaveText('New Goal');
  await expect(start.getByRole('button', { name: 'Start Goal' })).toHaveClass('button');
  await expect(start.getByLabel('Plan first')).toHaveCount(0);
  const check = start.getByRole('note', { name: 'Hive’s check' });
  await expect(check).toHaveText(
    'Hive runs pnpm install --frozen-lockfile and pnpm test on each commit, from symbiote/config.json.',
  );
  const how = start.getByRole('region', { name: 'How Hive runs it' });
  for (const step of ['Write', 'Check', 'Review', 'Land']) await expect(how).toContainText(step);
  await expect(how).toContainText('2 commands on each commit');
  const limits = start.getByRole('region', { name: 'Limits' });
  await expect(limits.locator('.group-row')).toHaveText([
    'Rounds5',
    'BudgetNone',
    'Pauses at90 % of usage',
  ]);
});

test('turning Hive on: the four steps, what it checks first; refused names the open workspaces', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  setCheck();
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const editor = page.getByRole('region', { name: 'Hive mode' });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  await expect(question.locator('canvas.hive-joining')).toBeVisible();
  for (const step of ['Write', 'Check', 'Review', 'Land']) {
    await expect(question.locator('.hq-steps')).toContainText(step);
  }
  const ready = question.getByRole('list', { name: 'Before it starts' });
  await expect(ready.getByRole('listitem')).toHaveCount(4);
  await expect(ready.getByRole('listitem').nth(0)).toContainText('A check is set');
  await expect(ready.getByRole('listitem').nth(0)).toContainText('npm test, from merge.checks');
  await expect(ready.getByRole('listitem').nth(3)).toContainText('Full access');
  await expect(question.getByRole('button', { name: 'Turn on Hive' })).toBeEnabled();
  await question.getByRole('button', { name: 'Cancel' }).click();

  // A workspace in normal mode is open: named, and Turn On Hive is off.
  await post(page, '/api/workspaces', {
    branch: 'feature/cart',
    kind: 'feature',
    title: 'Save a cart for later',
    parts: { goal: 'Save a cart.' },
    planFirst: true,
  });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  const open = ready.getByRole('listitem').nth(1);
  await expect(open).toContainText('1 workspace in normal mode is open');
  await expect(open.locator('.chip')).toHaveText(['Save a cart for later']);
  await expect(question.getByRole('button', { name: 'Turn on Hive' })).toBeDisabled();
  await question.getByRole('button', { name: 'Cancel' }).click();

  // No check set: Turn On Hive is off too.
  await page.route('**/api/hive/state', (route) =>
    route.fulfill({ json: { on: false, normal: [], flight: [] } }),
  );
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  await expect(ready.getByRole('listitem').nth(0)).toContainText('No check is set');
  await expect(question.getByRole('button', { name: 'Turn on Hive' })).toBeDisabled();
});

test('the arrival: 1.4 s of opacity, transform and one clip-path, ended by 1.54 s; at once with reduced motion', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  setCheck();
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const editor = page.getByRole('region', { name: 'Hive mode' });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  await expect(question.getByRole('button', { name: 'Turn on Hive' })).toBeEnabled();
  await question.getByRole('button', { name: 'Turn on Hive' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-hive-arriving', '');
  // Every animation of the arrival, the view transition's included, ends by 1.54 s.
  const timing = await page.evaluate(() => {
    const animations = document.getAnimations();
    const ends = animations.map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0));
    const properties = new Set(
      animations.flatMap((a) =>
        a.effect instanceof KeyframeEffect
          ? a.effect.getKeyframes().flatMap((k) => Object.keys(k))
          : [],
      ),
    );
    return { end: Math.max(...ends), properties: [...properties] };
  });
  expect(timing.end).toBeGreaterThan(1400);
  expect(timing.end).toBeLessThanOrEqual(1540);
  // Nothing that blurs or lays out while the art moves (decision 631).
  expect(timing.properties).not.toContain('filter');
  expect(timing.properties).not.toContain('width');
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  await expect(page.locator('html')).not.toHaveAttribute('data-hive-arriving', '', {
    timeout: 3_000,
  });
  await expect(question).toBeHidden();
  // What lit last: in Settings, whose list stands where the project's name does, its own word (V119).
  await expect(page.locator('.sidenav .hive-word')).toHaveText('On');

  // Reduced motion: off, then on again at once.
  await post(page, '/api/hive', { on: false });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.documentElement.hasAttribute('data-hive-arriving')) {
        document.documentElement.dataset.arrived = 'with-motion';
      }
    }).observe(document.documentElement, { attributes: true });
  });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  await question.getByRole('button', { name: 'Turn on Hive' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  await expect(question).toBeHidden();
  await expect(page.locator('html')).not.toHaveAttribute('data-arrived');
});

/**
 * The arrival's animations paused the moment they exist (`data-hive-arriving`), as V92's frames
 * were taken: then `seek(t)` draws its frame at t ms.
 */
const pauseArrival = (page: Page) =>
  page.addInitScript(() => {
    new MutationObserver(() => {
      if (!document.documentElement.hasAttribute('data-hive-arriving')) return;
      const w = window as unknown as { arrival?: Animation[] };
      if (w.arrival) return;
      w.arrival = document.getAnimations();
      for (const animation of w.arrival) animation.pause();
      // The document, not its element: there is none yet when the script runs.
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ['data-hive-arriving'],
    });
  });

/**
 * The arrival at `t` ms: each paused animation at t; once t is past all of the View Transition's,
 * they finish and its layers go, as they do at 1.18 s; once past the word Hive's light too, it ends
 * and the question closes, as at 1.54 s.
 */
const seek = (page: Page, t: number) =>
  page.evaluate((t) => {
    const all = (window as unknown as { arrival: Animation[] }).arrival;
    const end = (a: Animation) => Number(a.effect?.getComputedTiming().endTime ?? 0);
    const layer = (a: Animation) =>
      ((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').startsWith('::view-transition');
    const transition = all.filter(layer);
    const rest = all.filter((a) => !layer(a));
    const past = (group: Animation[]) => group.every((a) => t >= end(a));
    for (const group of [transition, rest]) {
      for (const animation of group) {
        // Ended (finished, or cancelled with its layer): never started again.
        if (animation.playState === 'idle' || animation.playState === 'finished') continue;
        if (past(group)) animation.finish();
        else animation.currentTime = Math.min(t, end(animation));
      }
    }
    return past(transition);
  }, t);

/**
 * What starts once the arrival ends (Nucleus becoming Alpha Ceph) held still too: only the
 * question may change a frame between its two pictures.
 */
const holdStill = (page: Page) =>
  page.evaluate(() => {
    const all = (window as unknown as { arrival: Animation[] }).arrival;
    for (const animation of document.getAnimations()) {
      if (!all.includes(animation)) animation.pause();
    }
  });

/** Whether the View Transition still draws its layers. */
const layersDrawn = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .some((a) =>
        ((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').startsWith('::view-transition'),
      ),
  );

// Fix (hive-question-reappears): the question folds into its Mind by 0.53 s, the Mind and its glow
// are gone by 0.84 s, the dim by 0.86 s, the ring by 1.18 s; none is drawn again, though their live
// elements stay until the word Hive's light ends (1.54 s). Each frame from the fold until then is drawn
// twice under Playwright's clock: as it is, and with what is gone by then hidden. The same pixels:
// it is not drawn.
test('the question is never drawn again once it folded: every 50 ms from 550 to 1700 ms', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  setCheck();
  await pauseArrival(page);
  await page.clock.install();
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const editor = page.getByRole('region', { name: 'Hive mode' });
  await editor.getByRole('button', { name: 'Turn on Hive mode' }).click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  await expect(question.getByRole('button', { name: 'Turn on Hive' })).toBeEnabled();
  await question.getByRole('button', { name: 'Turn on Hive' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-hive-arriving', '');
  // JS timers and rAF still from here (the question's art among them): only `seek` moves a frame.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));

  const drawn: number[] = [];
  for (let t = 550; t <= 1700; t += 50) {
    const transitionOver = await seek(page, t);
    if (transitionOver) await expect.poll(() => layersDrawn(page)).toBe(false);
    // Out of the page from here on: nothing left to hide, and two pictures of the still page may
    // differ under load (33 values by 7 of 255 at most, at a field's edge).
    if (t >= 1550) {
      await expect(page.locator('html')).not.toHaveAttribute('data-hive-arriving');
      await expect(
        page.locator(
          '.hq, .hq-backdrop, .hive-arrival-mind, .hive-arrival-glow, .hive-arrival-ring',
        ),
      ).toHaveCount(0);
      continue;
    }
    await holdStill(page);
    const gone = [
      t >= 860 ? '.hq-backdrop' : '.hq',
      ...(t >= 860 ? ['.hive-arrival-mind', '.hive-arrival-glow'] : []),
      ...(t >= 1180 ? ['.hive-arrival-ring'] : []),
    ];
    // The page's own fields under the question masked: beside the sidenav's 400 px (fix/small-fixes)
    // two pictures of the still page differed on their borders, 6 to 12 pixels by 5 or 6 of 255.
    const picture = () =>
      page.screenshot({ mask: [page.locator('.shell-main :is(input, select)')] });
    const shown = await picture();
    const style = await page.addStyleTag({
      content: `${gone.join(', ')} { visibility: hidden !important; }`,
    });
    const without = await picture();
    await style.evaluate((element: Element) => {
      element.remove();
    });
    if (!shown.equals(without)) drawn.push(t);
  }
  expect(drawn, 'frames (ms) that draw the folded question, its dim or a layer ended').toEqual([]);
  await expect(page.locator('.hq')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
});

// fix/look-pass: "Nothing yet: start a goal" stood under the outlines until the first read.
test('the sidebar in Hive mode says that nothing is in flight once it has read it, not before', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await post(page, '/api/hive', { on: true });
  let read = () => {};
  const held = new Promise<void>((done) => (read = done));
  await page.route('**/api/workspaces', async (route) => {
    if (route.request().method() === 'GET') await held;
    await route.continue();
  });
  await page.reload();
  const sidebar = page.locator('.sidenav');
  const none = sidebar.getByText('Nothing yet: start a goal');
  await expect(sidebar.locator('.workspace-skeleton')).toBeVisible();
  await expect(sidebar.locator('.hive-word')).toHaveText('Hive');
  await expect(none).toHaveCount(0);
  read();
  await expect(none).toBeVisible({ timeout: 15_000 });
  await expect(sidebar.locator('.workspace-skeleton')).toHaveCount(0);
});
