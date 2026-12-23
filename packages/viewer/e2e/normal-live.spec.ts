import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { NormalWire } from '@symbiote/core';
import {
  NORMAL_MOMENTS,
  normalMoment,
  sendNormalChange,
  serveNormalMoment,
  type NormalMomentName,
} from './normal-live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live in normal mode (V117c, decisions 1238–1246; V119): take A at the design's five real moments
// (proofs a-1 to a-5), the parts from a stand-in for the page's stream (`normal-live-data.ts`), the
// page's clock at the moment: the groups on the two sides of the spine and their steps, the
// participants and the You disc, the merger's agent only while it acts, the toolbar's line, a pick
// and its details, the keys, the tab's keys apart from Hive's, the sidebar's entry in normal mode.

// The records' times are UTC, as the proofs show them.
test.use({ timezoneId: 'UTC' });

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

/** Where the shots go when asked for (`NORMAL_LIVE_SHOTS=<folder>`): a moment, window and theme. */
const SHOTS = process.env.NORMAL_LIVE_SHOTS;

const canvas = (page: Page) => page.locator('.page.live .live-flow');
const group = (page: Page, key: string) => canvas(page).locator(`.live-group[data-group="${key}"]`);
const station = (page: Page, key: string, name: string) =>
  canvas(page).locator(`.react-flow__node[data-id="s:${key}:${name}"] .live-station`);
const participant = (page: Page, name: string) =>
  canvas(page).locator(`.live-participant[data-participant="${name}"]`);
const nav = (page: Page) => page.getByRole('navigation', { name: 'Pages' });
const card = (page: Page) => page.getByRole('complementary', { name: 'Details' });
const title = (page: Page) => card(page).getByRole('heading', { level: 2 });
/** Under the page's title: who works, what waits. */
const line = (page: Page) => page.locator('.live-head .page-line');
const jump = (page: Page, kind: string) => card(page).locator(`.live-jumps a[data-jump="${kind}"]`);

async function open(page: Page, name: NormalMomentName, width = 2560, height = 1360) {
  await page.setViewportSize({ width, height });
  await serveNormalMoment(page, normalMoment(name));
  await page.goto(`${symbiote.url}live`);
  await expect(participant(page, 'you')).toBeVisible();
}

/** The groups drawn as they stand (over the spine first, left to right). */
const drawnGroups = (page: Page) =>
  canvas(page)
    .locator('.live-group')
    .evaluateAll((all) =>
      all
        .map((g) => ({ key: g.getAttribute('data-group'), r: g.getBoundingClientRect() }))
        .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)
        .map((g) => g.key),
    );

const GROUPS: Record<NormalMomentName, string[]> = {
  several: [
    'feature/hv2-hive-runner',
    'feature/workspace-running-agent-model-and',
    'fix/git-right-click-on-commit',
    'feature/hive-mode-dialog-prompt',
    'chore/check-timeout-comment',
  ],
  day: [
    'fix/fix-nexus-top-left',
    'fix/settings-page',
    'fix/static-loadings',
    'fix/failed-merge-hides-workspace',
    'fix/overview-fits-the-page',
  ],
  nucleus: [
    'feature/history-hive-cost',
    'fix/card-moves-hidden-frame',
    'feature/hive-reviewer-words',
  ],
  merge: [
    'feature/history-hive-cost',
    'fix/card-moves-hidden-frame',
    'feature/hive-reviewer-words',
  ],
  queue: ['fix/card-moves-hidden-frame', 'feature/hive-reviewer-words'],
};

/** Those of them under the spine: what waits for the person (V119). */
const WAITS: Record<NormalMomentName, string[]> = {
  several: [],
  day: ['fix/failed-merge-hides-workspace', 'fix/overview-fits-the-page'],
  nucleus: [],
  merge: ['feature/hive-reviewer-words'],
  queue: [],
};

const LINE: Record<NormalMomentName, string> = {
  several: '5 agents at work, nothing waits for you',
  day: '3 agents at work, 2 things wait for you',
  nucleus: '3 agents at work, nothing waits for you',
  merge: '1 agent at work, 1 thing waits for you',
  queue: 'No agent at work, nothing waits for you',
};

for (const name of NORMAL_MOMENTS) {
  test(`${name}: its groups, the spine, the toolbar’s line, the wires, at both windows and themes`, async ({
    page,
  }) => {
    symbiote = await serveWorkspaces();
    const m = normalMoment(name);
    const windows: [number, number][] =
      name === 'several' || name === 'merge'
        ? [
            [2560, 1360],
            [1440, 900],
          ]
        : [[2560, 1360]];
    for (const theme of ['dark', 'light'] as const) {
      await page.addInitScript((t) => localStorage.setItem('symbiote.viewer.theme', t), theme);
      for (const [width, height] of windows) {
        await open(page, name, width, height);
        await expect(page).toHaveTitle(/^(\(\d+\) )?Live · /);
        await expect(page.locator('.live-head h1')).toHaveText('Live');
        expect(await drawnGroups(page)).toEqual(GROUPS[name]);
        const spine = (await participant(page, 'you').locator('.live-disc').boundingBox())!;
        const under: string[] = [];
        for (const key of GROUPS[name])
          if ((await group(page, key).boundingBox())!.y > spine.y) under.push(key);
        expect(under).toEqual(WAITS[name]);
        await expect(line(page)).toHaveText(LINE[name]);
        // Every wire with a group drawn has a route with a path.
        const routes = await canvas(page)
          .locator('g.live-wire')
          .evaluateAll((all) =>
            all.map((g) => g.querySelector('.live-wire-trace')?.getAttribute('d') ?? ''),
          );
        expect(routes.filter((d) => !d.startsWith('M'))).toEqual([]);
        if (m.normal.wires.length) expect(routes.length).toBeGreaterThan(0);
        else expect(routes).toEqual([]);
        await expect(page.locator('.live-zoom-value')).toHaveText('100 %');
        if (SHOTS) {
          mkdirSync(SHOTS, { recursive: true });
          const size = width === 2560 ? '' : '-1440';
          await page.screenshot({
            path: `${SHOTS}/${m.proof.replace(/^a-\d-/, size ? 'a-1440-' : '$&')}${theme === 'light' ? '-light' : ''}.png`,
          });
        }
      }
    }
  });
}

test('09:41: a plan waits for you, one at work, one merging; a Plan nobody asked for is left out (proof a-4)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  const plan = 'feature/hive-reviewer-words';
  await expect(group(page, plan)).toHaveAttribute('data-look', 'you');
  await expect(station(page, plan, 'plan')).toHaveAttribute('data-state', 'you');
  await expect(group(page, plan).locator('.live-now')).toContainText('Read its plan');
  const fix = 'fix/card-moves-hidden-frame';
  await expect(station(page, fix, 'plan')).toHaveAttribute('data-state', 'off');
  await expect(station(page, fix, 'work')).toHaveAttribute('data-state', 'now');
  // A Plan nobody asked for has a sign of its own, and says so (V119; half as strong before, which
  // left its word at 2.3:1).
  await expect(station(page, fix, 'plan')).toHaveAccessibleName('Plan, left out');
  await expect(station(page, fix, 'plan').locator('.sign-out')).toBeVisible();
  await expect(station(page, 'feature/history-hive-cost', 'plan').locator('.sign-out')).toHaveCount(
    0,
  );
  await expect(station(page, 'feature/history-hive-cost', 'merge')).toHaveAttribute(
    'data-state',
    'now',
  );
  // The spine: You lit, one waits; the merger's agent not drawn while it does nothing.
  await expect(participant(page, 'you')).toHaveAttribute('data-tone', 'you');
  await expect(participant(page, 'you')).toContainText('1 waits for you');
  await expect(participant(page, 'merge-queue')).toContainText('1 merging');
  await expect(participant(page, 'main')).toContainText('2 merged today');
  await expect(participant(page, 'nucleus')).toContainText('Nucleus');
  await expect(participant(page, 'merger')).toBeHidden();
  // The plan's line to You holds while it waits; its card says what it waits for, the line nothing.
  await expect(canvas(page).locator(`g.live-wire[data-route="${plan} you"]`)).toHaveAttribute(
    'data-holds',
    '',
  );
  await expect(canvas(page).locator('.live-chip')).toHaveCount(0);
});

test('12:36: the merger’s agent on the spine while its resolution is fresh, a merge queued 2nd (proof a-5)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'queue');
  await expect(participant(page, 'merger')).toBeVisible();
  await expect(participant(page, 'merger')).toContainText('Resolved');
  await expect(participant(page, 'merge-queue')).toContainText('2 merging');
  await expect(participant(page, 'you')).toContainText('Nothing waits');
  await expect(participant(page, 'you')).not.toHaveAttribute('data-tone', 'you');
  await expect(group(page, 'feature/hive-reviewer-words').locator('.live-now')).toContainText(
    'Waiting in the queue, 2nd',
  );
  // Its line to the queue: between two discs there is no room for its words, so none stand there;
  // its hover card has them, and its details the file.
  const resolved = canvas(page).locator('g.live-wire[data-route="merger merge-queue"]');
  await expect(resolved).toHaveAttribute('data-tone', 'ok');
  await expect(canvas(page).locator('.live-chip')).toHaveCount(0);
  const discs = await Promise.all(
    ['merger', 'merge-queue'].map((name) =>
      participant(page, name).locator('.live-disc').boundingBox(),
    ),
  );
  const [from, to] = [discs[0]!, discs[1]!];
  await page.mouse.move((from.x + from.width + to.x) / 2, to.y + to.height / 2);
  await expect(page.locator('.live-hover')).toContainText('Conflict resolved');
  await participant(page, 'merger').locator('.live-disc').click();
  await expect(card(page)).toContainText('docs/PLAN.md');
});

test('31 October: five agents at work, a day whose merges are not kept says nothing of them (proof a-1, 1225)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'several');
  for (const name of ['merge-queue', 'main'])
    await expect(participant(page, name).locator('.live-participant-line')).toHaveCount(0);
  // Plan first, its brief's turn: the plan is being written.
  await expect(station(page, 'feature/hive-mode-dialog-prompt', 'plan')).toHaveAttribute(
    'data-state',
    'now',
  );
});

test('a pick: its details beside the canvas at 2560, its progress, plan and hand-offs; Esc picks You again', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  // Nothing picked: You's, always there at 2560.
  await expect(card(page)).toHaveClass(/inspector/);
  await expect(title(page)).toHaveText('You');
  await expect(card(page).getByRole('region', { name: 'Waits for you' })).toContainText(
    "The Hive running reviewer's words",
  );
  await group(page, 'feature/hive-reviewer-words').locator('.live-group-title').click();
  await expect(title(page)).toHaveText(
    "The Hive running reviewer's words, thinking and calls in a workspace's Run and Thread tabs",
  );
  await expect(card(page).getByRole('region', { name: 'Its plan' })).toContainText(
    'The plan for V114',
  );
  await expect(card(page).getByRole('region', { name: 'Hand-offs' })).toContainText(
    'Its plan is ready',
  );
  // What is next is its one filled button: the plan to read.
  await expect(card(page).locator('.live-jumps a')).toHaveText(['Read Its Plan', 'Open Terminal']);
  await expect(jump(page, 'thread')).toHaveClass('button');
  await expect(jump(page, 'terminal')).toHaveAttribute(
    'href',
    '/?branch=feature%2Fhive-reviewer-words&terminal&from=live',
  );
  // The tab keeps this page's pick under its own key, never Hive's.
  const keys = await page.evaluate(() => Object.keys(sessionStorage).sort());
  expect(keys).toContain('symbiote-normal-live-view');
  expect(keys).toContain('symbiote-normal-live-kept');
  expect(keys).not.toContain('symbiote-live-view');
  expect(keys).not.toContain('symbiote-live-kept');
  await page.keyboard.press('Escape');
  await expect(title(page)).toHaveText('You');
});

test('1440: the details open over the canvas while a group is picked; its calls while it works', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge', 1440, 900);
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.press('j');
  await expect(card(page)).toHaveClass(/live-over/);
  await page.keyboard.press('j');
  await expect(title(page)).toHaveText(
    'Sidenav cards slide oddly a few seconds after switching Symbiotes in the nexus',
  );
  const turn = card(page).getByRole('region', { name: 'This turn' });
  await expect(turn.locator('.live-said-line')).toHaveCount(7);
  await expect(card(page).getByRole('region', { name: 'Progress' })).toContainText(
    'Plan' + 'Not asked',
  );
});

test('r opens the picked workspace’s review; its button’s tooltip has the key', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'day');
  await group(page, 'fix/failed-merge-hides-workspace').locator('.live-group-title').click();
  const review = jump(page, 'review');
  await expect(review).toHaveAttribute('href', '/review/fix%2Ffailed-merge-hides-workspace/');
  await expect(review).toHaveAttribute('data-tip-keys', 'r');
  await page.keyboard.press('r');
  await expect(page).toHaveURL(/\/review\/fix%2Ffailed-merge-hides-workspace\/$/);
});

test('a report without commits waits for you, as the sidebar says; read and approved, it does not (V119, in place of 1243)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'day');
  const key = 'fix/failed-merge-hides-workspace';
  await expect(station(page, key, 'review')).toHaveAttribute('data-state', 'you');
  const place = (await group(page, key).boundingBox())!;
  const m = normalMoment('day');
  await sendNormalChange(page, {
    workspaces: {
      place: 'repository',
      workspaces: m.workspaces.map((w) =>
        w.branch === key ? { ...w, ahead: 0, agent: { ...w.agent, state: 'done' } } : w,
      ),
    },
  });
  await expect(group(page, key).locator('.live-now')).toContainText('Read its report');
  await expect(station(page, key, 'review')).toHaveAttribute('data-state', 'you');
  await expect(line(page)).toHaveText('3 agents at work, 2 things wait for you');
  // Whose turn it is did not change: it stands where it stood.
  expect(await group(page, key).boundingBox()).toEqual(place);
});

test('a card goes to the other side of the spine when whose turn it is changes; the others stay (V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  const m = normalMoment('merge');
  const plan = 'feature/hive-reviewer-words';
  const spine = (await participant(page, 'you').locator('.live-disc').boundingBox())!;
  expect((await group(page, plan).boundingBox())!.y).toBeGreaterThan(spine.y);
  const others = GROUPS.merge.filter((key) => key !== plan);
  const stood = await Promise.all(others.map((key) => group(page, key).boundingBox()));
  // Its plan answered: its agent is at work again.
  await sendNormalChange(page, {
    workspaces: {
      place: 'repository',
      workspaces: m.workspaces.map((w) =>
        w.branch === plan ? { ...w, agent: { ...w.agent, state: 'working' } } : w,
      ),
    },
    normal: { ...m.normal, wires: m.normal.wires.filter((w) => w.group !== plan) },
  });
  await expect(group(page, plan)).not.toHaveAttribute('data-look', 'you');
  await expect.poll(async () => (await group(page, plan).boundingBox())!.y).toBeLessThan(spine.y);
  expect(await Promise.all(others.map((key) => group(page, key).boundingBox()))).toEqual(stood);
  await expect(line(page)).toHaveText('2 agents at work, nothing waits for you');
});

test('a wire the stream sends is drawn, and pulses once', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  const m = normalMoment('merge');
  const said: NormalWire = {
    id: 'said-1',
    kind: 'said',
    group: 'fix/card-moves-hidden-frame',
    from: 'you',
    to: 'work',
    at: '2026-11-19T09:40:59.000Z',
  };
  await sendNormalChange(page, { normal: { ...m.normal, wires: [...m.normal.wires, said] } });
  await expect(canvas(page).locator('.live-chip', { hasText: 'You wrote' })).toBeVisible();
  await expect(canvas(page).locator('path.live-pulse[data-wire="said-1"]')).toHaveCount(1);
});

test('normal mode: Live second in the sidebar, `l` opens its page; no workspace, the canvas says so', async ({
  page,
}) => {
  // On the real stream, in a repository with no workspace.
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  const links = nav(page).getByRole('link');
  await expect(links.nth(0)).toHaveAccessibleName('Overview');
  await expect(links.nth(1)).toHaveAccessibleName('Live');
  await expect(links.nth(1)).toHaveAttribute('data-tip-keys', 'l');
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/\/live$/);
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.live-head h1')).toHaveText('Live');
  await expect(page.locator('.live-nothing')).toContainText('No Open Workspaces');
  await expect(line(page)).toHaveText('No agent at work, nothing waits for you');
  await expect(
    page.locator('.live-head').getByRole('button', { name: 'New Workspace' }),
  ).toBeVisible();
  await expect(participant(page, 'you')).toContainText('Nothing waits');
});
