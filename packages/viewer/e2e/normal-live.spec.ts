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

// Live in normal mode (V117c, decisions 1238–1246): take A at the design's five real moments
// (proofs a-1 to a-5), the parts from a stand-in for the page's stream (`normal-live-data.ts`), the
// page's clock at the moment: the groups and their stations, Plan dashed, the participants and the
// You disc, the merger's agent only while it acts, the head's figures, a pick and its card, the
// keys, the tab's keys apart from Hive's, the sidenav's entry in normal mode.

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

const canvas = (page: Page) => page.locator('.normal-live .live-flow');
const group = (page: Page, key: string) => canvas(page).locator(`.live-group[data-group="${key}"]`);
const station = (page: Page, key: string, name: string) =>
  canvas(page).locator(`.react-flow__node[data-id="s:${key}:${name}"] .live-station`);
const participant = (page: Page, name: string) =>
  canvas(page).locator(`.live-participant[data-participant="${name}"]`);
const nav = (page: Page) => page.getByRole('navigation', { name: 'Pages' });
const card = (page: Page) => page.getByRole('complementary', { name: 'Details' });
const figures = (page: Page) =>
  page
    .locator('.live-figure')
    .evaluateAll((all) =>
      all.map((f) => `${f.querySelector('dt')?.textContent} ${f.querySelector('dd')?.textContent}`),
    );

async function open(page: Page, name: NormalMomentName, width = 2560, height = 1360) {
  await page.setViewportSize({ width, height });
  await serveNormalMoment(page, normalMoment(name));
  await page.goto(`${symbiote.url}live`);
  await expect(participant(page, 'you')).toBeVisible();
}

/** The groups drawn, in their slots' order (top row first, left to right). */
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

const FIGURES: Record<NormalMomentName, string[]> = {
  several: ['Working 5', 'Your turn 0', 'Merging 0'],
  day: ['Working 3', 'Your turn 2', 'Merging 0'],
  nucleus: ['Working 3', 'Your turn 0', 'Merging 0'],
  merge: ['Working 1', 'Your turn 1', 'Merging 1'],
  queue: ['Working 0', 'Your turn 0', 'Merging 2'],
};

for (const name of NORMAL_MOMENTS) {
  test(`${name}: its groups, the spine, the figures, the wires, at both windows and themes`, async ({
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
        expect(await figures(page)).toEqual(FIGURES[name]);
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

test('09:41: a plan waits for you, one at work, one merging; Plan dashed when not planned (proof a-4)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  const plan = 'feature/hive-reviewer-words';
  await expect(group(page, plan)).toHaveAttribute('data-look', 'you');
  await expect(station(page, plan, 'plan')).toHaveAttribute('data-state', 'you');
  await expect(group(page, plan)).toContainText('Plan ready');
  await expect(group(page, plan)).toContainText('read its plan, then OK or say what to change');
  const fix = 'fix/card-moves-hidden-frame';
  await expect(station(page, fix, 'plan')).toHaveAttribute('data-state', 'off');
  await expect(station(page, fix, 'work')).toHaveAttribute('data-state', 'now');
  // Dashed: Plan's hexagon has a dash; a planned one has none.
  const dash = (key: string) =>
    station(page, key, 'plan')
      .locator('.live-hex-shape polygon')
      .first()
      .evaluate((p) => getComputedStyle(p).strokeDasharray);
  expect(await dash(fix)).not.toBe('none');
  expect(await dash(plan)).toBe('none');
  await expect(station(page, 'feature/history-hive-cost', 'merge')).toHaveAttribute(
    'data-state',
    'now',
  );
  // The spine: You lit, one waits; the merger's agent not drawn while it does nothing.
  await expect(participant(page, 'you')).toHaveAttribute('data-tone', 'you');
  await expect(participant(page, 'you')).toContainText('1 waits for you');
  await expect(participant(page, 'merge-queue')).toContainText('1 merging');
  await expect(participant(page, 'main')).toContainText('2 landed today');
  await expect(participant(page, 'nucleus')).toContainText('Nucleus');
  await expect(participant(page, 'merger')).toBeHidden();
  // The plan's wire to You, its chip in the person's words.
  await expect(canvas(page).locator('.live-chip', { hasText: 'plan ready' })).toBeVisible();
});

test("12:36: the merger's agent on the spine while its resolution is fresh, a merge queued 2nd (proof a-5)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'queue');
  await expect(participant(page, 'merger')).toBeVisible();
  await expect(participant(page, 'merger')).toContainText('resolved docs/PLAN.md');
  await expect(participant(page, 'merge-queue')).toContainText('2 merging');
  await expect(participant(page, 'you')).toContainText('nothing waits');
  await expect(participant(page, 'you')).not.toHaveAttribute('data-tone', 'you');
  await expect(group(page, 'feature/hive-reviewer-words')).toContainText('Queued 2nd');
  await expect(canvas(page).locator('.live-chip', { hasText: 'queued 2nd' })).toBeVisible();
});

test("31 October: five agents at work, the merge queue's day not kept (proof a-1)", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'several');
  await expect(participant(page, 'merge-queue')).toContainText('not kept for this day');
  await expect(participant(page, 'main')).toContainText('merges not kept');
  // Plan first, its brief's turn: the plan is being written.
  await expect(station(page, 'feature/hive-mode-dialog-prompt', 'plan')).toHaveAttribute(
    'data-state',
    'now',
  );
});

test('a pick: its card beside the canvas at 2560, its loop, plan and wires; Esc picks You again', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge');
  // Nothing picked: You's card, always there at 2560.
  await expect(card(page)).not.toHaveAttribute('data-floating', '');
  await expect(card(page).locator('.live-details-title')).toHaveText('You');
  await expect(card(page).getByRole('region', { name: 'Waits for you' })).toContainText(
    'Plan ready',
  );
  await group(page, 'feature/hive-reviewer-words').locator('.live-group-title').click();
  await expect(card(page).locator('.live-details-title')).toHaveText(
    "The Hive running reviewer's words, thinking and calls in a workspace's Run and Thread tabs",
  );
  await expect(card(page).getByRole('region', { name: 'Its plan' })).toContainText(
    'The plan for V114',
  );
  await expect(card(page).getByRole('region', { name: 'On the wires' })).toContainText(
    'plan ready',
  );
  await expect(card(page).locator('.live-jump')).toHaveText(['Terminal↵', 'Its plano']);
  await expect(card(page).locator('.live-jump').first()).toHaveAttribute(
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
  await expect(card(page).locator('.live-details-title')).toHaveText('You');
});

test('1440: the card floats over the canvas while a group is picked; its calls while it works', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'merge', 1440, 900);
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.press('j');
  await expect(card(page)).toHaveAttribute('data-floating', '');
  await page.keyboard.press('j');
  await expect(card(page).locator('.live-details-title')).toHaveText(
    'Sidenav cards slide oddly a few seconds after switching Symbiotes in the nexus',
  );
  const turn = card(page).getByRole('region', { name: 'Its turn' });
  await expect(turn.locator('.live-said-line')).toHaveCount(7);
  await expect(card(page).getByRole('region', { name: 'Its loop' })).toContainText(
    'none: it did not plan first',
  );
});

test('r opens the picked workspace’s review; the jump says its key', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'day');
  await group(page, 'fix/failed-merge-hides-workspace').locator('.live-group-title').click();
  const review = card(page).locator('.live-jump[data-jump="review"]');
  await expect(review).toHaveAttribute('href', '/review/fix%2Ffailed-merge-hides-workspace/');
  await expect(review.locator('kbd')).toHaveText('r');
  await page.keyboard.press('r');
  await expect(page).toHaveURL(/\/review\/fix%2Ffailed-merge-hides-workspace\/$/);
});

test('a report whose agent is done is not a wait (decision 1243)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'day');
  const key = 'fix/failed-merge-hides-workspace';
  await expect(station(page, key, 'review')).toHaveAttribute('data-state', 'you');
  const m = normalMoment('day');
  await sendNormalChange(page, {
    workspaces: {
      place: 'repository',
      workspaces: m.workspaces.map((w) =>
        w.branch === key ? { ...w, agent: { ...w.agent, state: 'done' } } : w,
      ),
    },
  });
  await expect(station(page, key, 'review')).toHaveAttribute('data-state', 'todo');
  expect(await figures(page)).toEqual(['Working 3', 'Your turn 1', 'Merging 0']);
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
  await expect(canvas(page).locator('.live-chip', { hasText: 'you said' })).toBeVisible();
  await expect(canvas(page).locator('path.live-pulse[data-wire="said-1"]')).toHaveCount(1);
});

test('normal mode: Live second in the sidenav, `l` opens its page; no workspace, the canvas says so', async ({
  page,
}) => {
  // On the real stream, in a repository with no workspace.
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  const links = nav(page).getByRole('link');
  await expect(links.nth(0)).toHaveAccessibleName('Overview');
  await expect(links.nth(1)).toHaveAccessibleName('Live');
  await expect(links.nth(1).locator('kbd')).toHaveText('l');
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/\/live$/);
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.normal-live .live-head h1')).toHaveText('Live');
  await expect(page.locator('.normal-live-empty')).toContainText('No workspace open.');
  await expect(page.locator('.live-off:not(.normal-live-empty)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New workspace' })).toBeVisible();
  await expect(participant(page, 'you')).toContainText('nothing waits');
});
