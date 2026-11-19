import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { moment, serveMoment, serveRecords } from './live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live's details card, its hover card and its jumps (V112d, decisions 1173–1177), over V112c's six
// real moments: the stream's parts from a stand-in for the page's `EventSource`, the card's reads
// (a group's activity, Hive's detail, a review's log) answered from the real records cut at the
// moment (`test/live-records.ts`), the page's clock pinned there.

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

/** Where the shots go when asked for (`LIVE_SHOTS=<folder>`). */
const SHOTS = process.env.LIVE_SHOTS;
const shoot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const I13 = 'fix/13-clock-of-a-negative-span';
const HV4 = 'feature/hive-pull-requests';

const canvas = (page: Page) => page.locator('.live-flow');
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' });
const section = (page: Page, name: string | RegExp) => details(page).getByRole('region', { name });
const group = (page: Page, key: string) =>
  canvas(page).locator(`.react-flow__node-live-group[data-id="g:${key}"]`);
const station = (page: Page, key: string, name: string) =>
  canvas(page).locator(`.react-flow__node-live-station[data-id="s:${key}:${name}"]`);
const participant = (page: Page, name: string) =>
  canvas(page).locator(`.react-flow__node-live-participant[data-id="p:${name}"]`);
/** A group's box, clicked on its title: not on a station, a chip or a wire. */
const pickGroup = (page: Page, key: string) =>
  group(page, key).locator('.live-group-title').click();
/** How many times the canvas was laid out since the page opened (its box's count). */
const width = (locator: Locator) =>
  locator.evaluate((el) => Math.round(el.getBoundingClientRect().width));
const layouts = async (page: Page) =>
  Number(await page.locator('.live-stage').getAttribute('data-layouts'));

async function open(page: Page, name: string, width = 2560, height = 1360) {
  const m = moment(name);
  await page.setViewportSize({ width, height });
  await serveMoment(page, m);
  await serveRecords(page, m);
  await page.goto(`${symbiote.url}live`);
  await expect(canvas(page).locator('.live-participant')).toHaveCount(9);
  // The chips are drawn with the edges, a frame or more after the nodes.
  await expect(canvas(page).locator('.live-chip').first()).toBeVisible();
  // The clock stops here: no wire ages out while the test picks and hovers (a wire gone by the
  // clock lays the canvas out, 1165).
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  await expect(page.locator('.live-stage')).toHaveAttribute('data-layouts', /^[1-9]/);
  return m;
}

test('a pick opens its card: a group, its station, a participant, Hive on the ground (HV13b, 15:17:24)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  // Nothing picked: Hive's card, beside the canvas at 2560; #14 forming apart (V112e).
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('1 in flight');
  // 480 px wide there since fix/small-fixes (440 before).
  expect(await width(details(page))).toBe(480);
  await expect(participant(page, 'hive')).toHaveClass(/live-picked/);
  const laid = await layouts(page);

  // #13, reviewing: the reviewer's lines from its log.
  await pickGroup(page, I13);
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText(
    'Make clock() throw a RangeError for negative or non-finite spans, as format() does',
  );
  await expect(group(page, I13)).toHaveClass(/live-picked/);
  await expect(participant(page, 'hive')).not.toHaveClass(/live-picked/);
  const reviewer = section(page, 'Now · the reviewer');
  await expect(reviewer.locator('.live-said-line')).toHaveCount(3);
  await expect(reviewer.locator('.live-said-line').first()).toContainText('15:17:16');
  await expect(reviewer.locator('.live-said-line').first()).toContainText('90 lines');
  await shoot(page, 'hv13b-151724-13-picked');

  // Its Write station: the writer's last five calls from its activity.
  await station(page, I13, 'write').click();
  await expect(station(page, I13, 'write')).toHaveClass(/live-picked/);
  const writer = section(page, 'Last · the writer');
  await expect(writer.locator('.live-said-line')).toHaveCount(5);
  await expect(writer.locator('.live-said-line').last()).toContainText(
    'Run full tests, then commit the fix',
  );
  await expect(writer.locator('.live-said-line').last()).toContainText('14 passed');
  // The loop's rows pick a station too.
  await section(page, 'The loop')
    .getByRole('button', { name: /^Check/ })
    .click();
  await expect(section(page, 'Last · the check')).toContainText('npm test');

  // #14, forming: its place in the issue queue.
  await pickGroup(page, '#14');
  await expect(details(page)).toContainText('#14 format() drops milliseconds');
  await expect(section(page, 'Its place')).toContainText('waits: 1 at once, #13 is open');
  await shoot(page, 'hv13b-151724-14-picked');

  // A participant: the label watch.
  await participant(page, 'watch').locator('.live-disc').click();
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Label watch');
  await expect(section(page, 'What it said last')).toContainText('Let in');
  // Alpha Ceph: its page by its own name, never Nucleus's while Hive is on (fix/small-fixes).
  await participant(page, 'alpha').locator('.live-disc').click();
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('Alpha Ceph');
  await expect(details(page).getByRole('link', { name: 'Alpha Ceph' })).toHaveAttribute(
    'href',
    '/nucleus',
  );
  await expect(details(page).getByRole('link', { name: 'Nucleus' })).toHaveCount(0);
  await shoot(page, 'hv13b-151724-alpha-picked');

  // The ground picks Hive again.
  await canvas(page)
    .locator('.react-flow__pane')
    .click({ position: { x: 40, y: 40 } });
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('1 in flight');

  // None of it laid the canvas out (1159, 1175).
  expect(await layouts(page)).toBe(laid);
});

/** The hover card. */
const hoverCard = (page: Page) => page.locator('.live-stage .live-hover');
/** The routes lit now, by key. */
const litRoutes = (page: Page) =>
  canvas(page)
    .locator('.react-flow__edge.live-lit g.live-wire')
    .evaluateAll((all) => all.map((g) => g.getAttribute('data-route')));
/** A point halfway along a route's trace, in the page's coordinates. */
const onTrace = (page: Page, route: string) =>
  page.evaluate((key) => {
    const path = document.querySelector<SVGPathElement>(
      `g.live-wire[data-route="${CSS.escape(key)}"] .live-wire-hit`,
    )!;
    const at = path.getPointAtLength(path.getTotalLength() * 0.5);
    const p = new DOMPoint(at.x, at.y).matrixTransform(path.getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, route);

test('a hover on a folded chip lights its route and lists its wires; on a trace too (HV12, 13:11:45)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv12-131145');
  const laid = await layouts(page);
  const folded = canvas(page).locator('.live-chip[data-folded]');
  // The chips are drawn with the edges, a frame or more after the nodes.
  await expect(folded.first()).toBeVisible();
  const chip = folded.first();
  const route = (await chip.getAttribute('data-route'))!;
  await chip.hover();
  await expect.poll(() => litRoutes(page)).toEqual([route]);
  await expect(chip).toHaveAttribute('data-lit', '');
  // The others dimmed: a route not lit is drawn at 30 %.
  const other = canvas(page).locator('.react-flow__edge:not(.live-lit) g.live-wire').first();
  await expect(other).toHaveCSS('opacity', '0.3');
  // Its card: its two ends, its wires newest first, each with its ends.
  await expect(hoverCard(page)).toBeVisible();
  await expect(hoverCard(page).locator('.live-hover-title')).toContainText('—');
  const lines = hoverCard(page).locator('.live-said-line');
  expect(await lines.count()).toBeGreaterThan(0);
  await expect(lines.first().locator('.live-said-ends')).toContainText('→');
  await shoot(page, 'hv12-131145-chip-hovered');
  // Off it: nothing lit, no card.
  await page.mouse.move(40, 1300);
  await expect.poll(() => litRoutes(page)).toEqual([]);
  await expect(hoverCard(page)).toHaveCount(0);

  // The trace of the conflict's route, from the merge queue to Hive.
  const conflict = await canvas(page).locator('g.live-wire[data-route="merge-queue hive"]').count();
  const traced = conflict ? 'merge-queue hive' : route;
  const at = await onTrace(page, traced);
  await page.mouse.move(at.x, at.y);
  await expect.poll(() => litRoutes(page)).toEqual([traced]);
  await expect(hoverCard(page)).toBeVisible();
  await page.mouse.move(40, 1300);
  expect(await layouts(page)).toBe(laid);
});

test('a hover on a station shows its last output from the parts (HV13b, 15:17:24)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  await station(page, I13, 'review').hover();
  await expect(hoverCard(page).locator('.live-hover-title')).toHaveText('Reviewer · round 1');
  await expect(hoverCard(page)).toContainText('The reviewer reads the change');
  await shoot(page, 'hv13b-151724-review-hovered');
  await station(page, I13, 'check').hover();
  await expect(hoverCard(page).locator('.live-hover-title')).toHaveText('Check · on 97ea058');
  await expect(hoverCard(page)).toContainText('0.16 s');
  await page.mouse.move(40, 1300);
  await expect(hoverCard(page)).toHaveCount(0);
});

test("the card's jumps: Terminal and Run tab with the way back, the issue; '← Live' returns the canvas as it was", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  // A pan and a pick, then the jump. The pan is 100 px right and 40 down from where it starts (it
  // ended at a point of the window: 312 px left once the sidenav was 400 px, fix/small-fixes).
  const pane = canvas(page).locator('.react-flow__pane');
  const from = await pane.boundingBox();
  const [x, y] = [(from?.x ?? 0) + 900, (from?.y ?? 0) + 1000];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 40, { steps: 4 });
  await page.mouse.up();
  // d3 swallows the click after a drag until a timer of 0 ms: the paused clock runs it.
  await page.clock.runFor(10);
  await pickGroup(page, I13);
  const viewport = canvas(page).locator('.react-flow__viewport');
  const moved = await viewport.getAttribute('style');
  expect(moved).toContain('translate(');

  const terminal = details(page).getByRole('link', { name: 'Terminal' });
  await expect(terminal).toHaveAttribute(
    'href',
    '/?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live',
  );
  await terminal.click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live$/);
  const workspace = page.getByRole('region', { name: `Workspace ${I13}` });
  await expect(workspace).toBeVisible();
  const back = page.getByRole('link', { name: 'Back to Live' });
  await expect(back).toBeVisible();
  await shoot(page, 'hv13b-151724-jumped');
  await back.click();
  await expect(page).toHaveURL(/\/live$/);
  // As it was: the pick and the view.
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText(
    'Make clock() throw a RangeError for negative or non-finite spans, as format() does',
  );
  await expect(group(page, I13)).toHaveClass(/live-picked/);
  await expect(viewport).toHaveAttribute('style', moved!);

  // The Run tab, the address kept across the workspace's tabs.
  await details(page).getByRole('link', { name: 'Run tab' }).click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&run&from=live$/);
  const tabs = page.getByRole('tablist', { name: 'Talk to the agent' });
  await expect(tabs.getByRole('tab', { name: /^Run/ })).toHaveAttribute('aria-selected', 'true');
  await tabs.getByRole('tab', { name: /^Thread/ }).click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&thread&from=live$/);
  await expect(page.getByRole('link', { name: 'Back to Live' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/live$/);

  // The issue on the Issues page; on GitHub in a new tab.
  await expect(details(page).getByRole('link', { name: 'Issue on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/attomius321/symbiote-hv12-scratch/issues/13',
  );
  await expect(details(page).getByRole('link', { name: 'Issue on GitHub' })).toHaveAttribute(
    'target',
    '_blank',
  );
  await details(page).getByRole('link', { name: 'Issue #13' }).click();
  await expect(page).toHaveURL(/\/issues\?number=13$/);
  // A workspace opened another way has no way back to Live.
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(I13)}&terminal`);
  await expect(page.getByRole('region', { name: `Workspace ${I13}` })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Live' })).toHaveCount(0);
});

test('waiting for your merge: the request acts, its jump opens it on GitHub (HV12, 13:02:40)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv12-130240');
  await pickGroup(page, 'fix/1-parse-1h-30m-throws-a');
  await expect(section(page, 'Now · the request')).toContainText('Open: waiting for your merge');
  const request = details(page).getByRole('link', { name: 'Pull request #9' });
  await expect(request).toHaveAttribute(
    'href',
    'https://github.com/attomius321/symbiote-hv12-scratch/pull/9',
  );
  await expect(request).toHaveAttribute('target', '_blank');
  // Limits, paused: the week's usage against its threshold (proof 05).
  await participant(page, 'limits').locator('.live-disc').click();
  await expect(details(page).locator('.live-details-state')).toHaveText('Paused');
  await expect(section(page, 'Usage')).toContainText('The week');
  await expect(section(page, 'Usage')).toContainText('39 %');
  await shoot(page, 'hv12-130240-limits-picked');
});

test('stopped after three rounds: each round, the reviewer’s summary and last lines (HV4, 08:48:30)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv4-084830');
  await station(page, HV4, 'review').click();
  const rounds = section(page, 'Rounds');
  await expect(rounds.locator('.live-row')).toHaveCount(3);
  await expect(rounds.locator('.live-row').nth(2)).toContainText('Round 3: 1 defect proven');
  const reviewer = section(page, 'Last · the reviewer');
  await expect(reviewer.locator('.live-details-lead')).toContainText(
    'The round-2 defect is fixed.',
  );
  await expect(reviewer.locator('.live-said-line').last()).toContainText('fails');
  await shoot(page, 'hv4-084830-review-picked');
});

test('at 1440 the card floats over the canvas while something is picked; the canvas keeps its size', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv4-082251', 1440, 900);
  await expect(details(page)).toHaveCount(0);
  const stage = page.locator('.live-stage');
  const before = await stage.boundingBox();
  const laid = await layouts(page);
  await pickGroup(page, HV4);
  await expect(details(page)).toHaveAttribute('data-floating', '');
  // 440 px over the canvas since fix/small-fixes (400 before).
  expect(await width(details(page))).toBe(440);
  await expect(section(page, 'Now · the writer').locator('.live-said-line')).toHaveCount(5);
  expect(await stage.boundingBox()).toEqual(before);
  await shoot(page, 'hv4-082251-1440-picked');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(details(page)).toHaveCount(0);
  expect(await layouts(page)).toBe(laid);
});

/** Every pick and hover the moment's canvas offers: groups, stations, participants, chips. */
async function everyPickAndHover(page: Page): Promise<number> {
  let done = 0;
  const each = async (all: Locator, act: (one: Locator) => Promise<void>) => {
    for (let i = 0; i < (await all.count()); i++) {
      await act(all.nth(i));
      done++;
    }
  };
  await each(canvas(page).locator('.react-flow__node-live-group .live-group-title'), (t) =>
    t.click(),
  );
  await each(canvas(page).locator('.react-flow__node-live-station .live-hex'), async (s) => {
    await s.hover();
    await s.click();
  });
  await each(canvas(page).locator('.react-flow__node-live-participant .live-disc'), (p) =>
    p.click(),
  );
  await each(canvas(page).locator('.live-chip'), (c) => c.hover());
  return done;
}

test('no pick and no hover lays the canvas out, at any of the six moments (1159, 1175)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  let acts = 0;
  for (const name of [
    'hv13b-151724',
    'hv13b-151737',
    'hv12-130240',
    'hv12-131145',
    'hv4-082251',
    'hv4-084830',
  ]) {
    await open(page, name);
    const laid = await layouts(page);
    acts += await everyPickAndHover(page);
    expect(await layouts(page), name).toBe(laid);
  }
  expect(acts).toBeGreaterThan(100);
});
