import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { LiveWire } from '@symbiote/core';
import { moment, sendChange, serveMoment, serveRecords } from './live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live's details, its hover card and its jumps (V112d, decisions 1173–1177; V119), over V112c's six
// real moments: the stream's parts from a stand-in for the page's `EventSource`, the details' reads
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
/** Its own width, whatever size it is drawn at while it opens. */
const width = (locator: Locator) => locator.evaluate((el) => (el as HTMLElement).offsetWidth);
/** How many times the canvas was laid out since the page opened (its box's count). */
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

test('a pick opens its details: a group, its step, a participant, Hive on the ground (HV13b, 15:17:24)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  // Nothing picked: Hive's, beside the canvas at 2560; #14 forming apart (V112e). Its disc has no
  // mark: nothing is picked (V119).
  const title = details(page).getByRole('heading', { level: 2 });
  await expect(title).toHaveText('Hive');
  await expect(section(page, 'In progress')).toBeVisible();
  // Said once: by its section, not over it too (V119).
  await expect(details(page).locator('.live-picked-state')).toHaveCount(0);
  await expect(section(page, 'Forming')).toContainText('#14 format() drops milliseconds');
  // As wide as every page's inspector (V119).
  expect(await width(details(page))).toBe(340);
  await expect(participant(page, 'hive')).not.toHaveClass(/live-picked/);
  const laid = await layouts(page);

  // #13, reviewing: the reviewer's lines from its log, the newest first (V119).
  await pickGroup(page, I13);
  await expect(title).toHaveText(
    'Make clock() throw a RangeError for negative or non-finite spans, as format() does',
  );
  await expect(group(page, I13)).toHaveClass(/live-picked/);
  const reviewer = section(page, 'Review');
  await expect(reviewer.locator('.live-said-line')).toHaveCount(3);
  // The minute, the second in its tooltip.
  const oldest = reviewer.locator('.live-said-line').last();
  await expect(oldest.locator('time')).toHaveText('15:17');
  await expect(oldest.locator('time')).toHaveAttribute('data-tip', '15:17:16');
  await expect(oldest).toContainText('90 lines');
  await shoot(page, 'hv13b-151724-13-picked');

  // Its Write step: the writer's last seven calls from its activity (five before V119).
  await station(page, I13, 'write').click();
  await expect(station(page, I13, 'write')).toHaveClass(/live-picked/);
  const writer = section(page, 'The writer’s last calls');
  await expect(writer.locator('.live-said-line')).toHaveCount(7);
  await expect(writer.locator('.live-said-line').first()).toContainText(
    'Run full tests, then commit the fix',
  );
  await expect(writer.locator('.live-said-line').first()).toContainText('14 passed');
  // Its progress's rows pick a step too.
  await section(page, 'Progress')
    .getByRole('button', { name: /^Check/ })
    .click();
  await expect(section(page, 'Check')).toContainText('npm test');

  // #14, forming: its place in the issue queue.
  await pickGroup(page, '#14');
  await expect(title).toHaveText('#14 format() drops milliseconds');
  await expect(section(page, 'In the issue queue')).toContainText('Waits for #13: 1 at once');
  await shoot(page, 'hv13b-151724-14-picked');

  // A participant: the label watch.
  await participant(page, 'watch').locator('.live-disc').click();
  await expect(title).toHaveText('Label watch');
  await expect(section(page, 'Hand-offs')).toContainText('Let in');
  // Alpha Ceph: its page by its own name, never Nucleus's while Hive is on (fix/small-fixes).
  await participant(page, 'alpha').locator('.live-disc').click();
  await expect(title).toHaveText('Alpha Ceph');
  await expect(details(page).getByRole('link', { name: 'Open Alpha Ceph' })).toHaveAttribute(
    'href',
    '/nucleus',
  );
  await expect(details(page).getByRole('link', { name: 'Nucleus' })).toHaveCount(0);
  await shoot(page, 'hv13b-151724-alpha-picked');

  // The ground picks Hive again.
  await canvas(page)
    .locator('.react-flow__pane')
    .click({ position: { x: 40, y: 1200 } });
  await expect(title).toHaveText('Hive');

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

test('a hover on what was said, folded or not, lights its route and lists its wires; on a trace too (HV12, 13:11:45)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv12-131145');
  await expectHovers(page);

  // A busy minute in a narrow window: six long messages, which have no room beside each other.
  const m = await open(page, 'hv12-131145', 800, 900);
  const told = (['issues', 'alpha', 'limits', 'merge-queue', 'main', 'forge'] as const).map(
    (to, i): LiveWire => ({
      id: `told-${to}`,
      kind: 'message',
      group: { branch: 'fix/1-parse-1h-30m-throws-a-2' },
      from: 'write',
      to,
      tone: 'run',
      icon: 'send',
      words: `Asked ${to} for what it said last, whole`,
      at: new Date(Date.parse(m.at) - (20 - i) * 1000).toISOString(),
    }),
  );
  await sendChange(page, { hive: { ...m.hive, wires: told } });
  const folded = canvas(page).locator('.live-chip[data-folded]');
  await expect(folded.first()).toBeVisible();
  await expect(canvas(page).locator('.live-chip[data-route$=" forge"]')).not.toHaveAttribute(
    'data-folded',
  );
  const laid = await layouts(page);
  await folded.first().hover();
  const small = (await folded.first().getAttribute('data-route'))!;
  await expect.poll(() => litRoutes(page)).toEqual([small]);
  // Its whole words are in the card.
  await expect(hoverCard(page).locator('.live-said-line').first()).toContainText(
    `Asked ${small.split(' ').at(-1)!} for what it said last, whole`,
  );
  // The card stays inside the canvas.
  const stage = (await page.locator('.live-stage').boundingBox())!;
  const shown = (await hoverCard(page).boundingBox())!;
  expect(shown.x).toBeGreaterThanOrEqual(stage.x);
  expect(shown.x + shown.width).toBeLessThanOrEqual(stage.x + stage.width);
  expect(await layouts(page)).toBe(laid);
});

/** At 2560, over a line's words and over its trace. */
async function expectHovers(page: Page) {
  const laid = await layouts(page);
  const chip = canvas(page).locator('.live-chip').first();
  const route = (await chip.getAttribute('data-route'))!;
  await chip.hover();
  await expect.poll(() => litRoutes(page)).toEqual([route]);
  await expect(chip).toHaveAttribute('data-lit', '');
  // The others dimmed: a route not lit is drawn at 30 %.
  const other = canvas(page).locator('.react-flow__edge:not(.live-lit) g.live-wire').first();
  await expect(other).toHaveCSS('opacity', '0.3');
  // Its card: its two ends, its wires newest first, each with its ends.
  await expect(hoverCard(page)).toBeVisible();
  await expect(hoverCard(page).locator('.live-hover-head')).toContainText(' to ');
  const lines = hoverCard(page).locator('.live-said-line');
  expect(await lines.count()).toBeGreaterThan(0);
  await expect(lines.first().locator('time')).toHaveText(/^13:1\d$/);
  await shoot(page, 'hv12-131145-chip-hovered');
  // Off it: nothing lit, no card.
  await page.mouse.move(40, 1300);
  await expect.poll(() => litRoutes(page)).toEqual([]);
  await expect(hoverCard(page)).toHaveCount(0);

  // The trace of the conflict's route, from the merge queue to Hive.
  const traced = 'hive merge-queue';
  await expect(canvas(page).locator(`g.live-wire[data-route="${traced}"]`)).toHaveCount(1);
  const at = await onTrace(page, traced);
  await page.mouse.move(at.x, at.y);
  await expect.poll(() => litRoutes(page)).toEqual([traced]);
  await expect(hoverCard(page)).toContainText('Landing failed');
  await page.mouse.move(40, 1300);
  expect(await layouts(page)).toBe(laid);
}

test('a hover on a step shows its last output from the parts (HV13b, 15:17:24)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  await station(page, I13, 'review').hover();
  await expect(hoverCard(page).locator('b')).toHaveText('Review');
  await expect(hoverCard(page)).toContainText('Reviewing the change');
  await shoot(page, 'hv13b-151724-review-hovered');
  await station(page, I13, 'check').hover();
  await expect(hoverCard(page).locator('b')).toHaveText('Check');
  await expect(hoverCard(page)).toContainText('Passed in 0.16 s');
  await page.mouse.move(40, 1300);
  await expect(hoverCard(page)).toHaveCount(0);
});

test("the details' jumps: the terminal and the run with the way back, the issue; Back to Live returns the canvas as it was", async ({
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

  const terminal = details(page).getByRole('link', { name: 'Open Terminal' });
  await expect(terminal).toHaveAttribute(
    'href',
    '/?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live',
  );
  await terminal.click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live$/);
  const workspace = page.getByRole('region', { name: `Workspace ${I13}` });
  await expect(workspace).toBeVisible();
  const back = page.getByRole('button', { name: 'Back to Live' });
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
  await details(page).getByRole('link', { name: 'Run', exact: true }).click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&run&from=live$/);
  const tabs = page.getByRole('tablist', { name: 'Views' });
  await expect(tabs.getByRole('tab', { name: /^Run/ })).toHaveAttribute('aria-selected', 'true');
  await tabs.getByRole('tab', { name: /^Thread/ }).click();
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&thread&from=live$/);
  await expect(page.getByRole('button', { name: 'Back to Live' })).toBeVisible();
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
  await expect(page.getByRole('button', { name: 'Back to Live' })).toHaveCount(0);
});

test('waiting for your merge: the request acts, its jump opens it on GitHub (HV12, 13:02:40)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv12-130240');
  await pickGroup(page, 'fix/1-parse-1h-30m-throws-a');
  await expect(section(page, 'Pull request')).toContainText('Open');
  await expect(details(page).locator('.live-picked-state')).toContainText('Waiting for your merge');
  const request = details(page).getByRole('link', { name: 'Pull request #9' });
  await expect(request).toHaveAttribute(
    'href',
    'https://github.com/attomius321/symbiote-hv12-scratch/pull/9',
  );
  await expect(request).toHaveAttribute('target', '_blank');
  // Limits, paused: the week's usage against its threshold (proof 05).
  await participant(page, 'limits').locator('.live-disc').click();
  await expect(details(page).locator('.live-picked-state')).toHaveText('Paused');
  const usage = section(page, /^Usage$/);
  await expect(usage).toContainText('The week');
  await expect(usage).toContainText('39 %');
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
  await expect(rounds.locator('.live-row').first()).toContainText('Round 3: 1 defect proven');
  const reviewer = section(page, 'Review');
  await expect(reviewer.locator('.live-picked-lead')).toContainText('The round-2 defect is fixed.');
  await expect(reviewer.locator('.live-said-line').first()).toContainText('failed');
  await shoot(page, 'hv4-084830-review-picked');
});

test('at 1440 the details open over the canvas while something is picked; the canvas keeps its size', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv4-082251', 1440, 900);
  await expect(details(page)).toHaveCount(0);
  const stage = page.locator('.live-stage');
  const before = await stage.boundingBox();
  const laid = await layouts(page);
  await pickGroup(page, HV4);
  await expect(details(page)).toHaveClass(/live-over/);
  expect(await width(details(page))).toBe(340);
  // What is picked stays in sight: they open at the canvas's other side.
  const over = (await details(page).boundingBox())!;
  const card = (await group(page, HV4).boundingBox())!;
  expect(card.x + card.width <= over.x || over.x + over.width <= card.x).toBe(true);
  await expect(section(page, 'This turn').locator('.live-said-line')).toHaveCount(7);
  expect(await stage.boundingBox()).toEqual(before);
  await shoot(page, 'hv4-082251-1440-picked');
  await details(page).getByRole('button', { name: 'Close' }).click();
  await expect(details(page)).toHaveCount(0);
  expect(await layouts(page)).toBe(laid);
});

/** Every pick and hover the moment's canvas offers: groups, steps, participants, what was said. */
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
  await each(canvas(page).locator('.react-flow__node-live-station .live-station'), async (s) => {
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
