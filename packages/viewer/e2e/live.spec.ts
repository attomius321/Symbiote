import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { LiveWire } from '@symbiote/core';
import { MOMENTS, moment, partsOf, sendChange, serveMoment } from './live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live's canvas (V112c, V119): V112a's real moments drawn on the two sides of the spine, at the
// design's two windows; a wire's age by the page's clock (decision 1165); one pulse a wire (1166);
// what was just said packed in rows at the participants (1167); the first view (1168); `kept` across
// a reload (1169). Each moment's parts come from a stand-in for the page's stream (`live-data.ts`),
// the page's clock pinned at the moment.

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

/** Where the shots go when asked for (`LIVE_SHOTS=<folder>`): one a moment and window. */
const SHOTS = process.env.LIVE_SHOTS;
const WINDOWS = [
  { name: '2560', width: 2560, height: 1360, zoom: '100 %' },
  { name: '1440', width: 1440, height: 900, zoom: '100 %' },
] as const;

const canvas = (page: Page) => page.locator('.live-flow');
const wire = (page: Page, route: string) =>
  canvas(page).locator(`g.live-wire[data-route="${route}"]`);

async function open(page: Page, name: string, width = 2560, height = 1360) {
  await page.setViewportSize({ width, height });
  await serveMoment(page, moment(name));
  await page.goto(`${symbiote.url}live`);
  await expect(canvas(page).locator('.live-participant')).toHaveCount(9);
}

/** The middle, from the left, of what a participant or a line's words are drawn at. */
const middleOf = (found: ReturnType<typeof canvas>) =>
  found.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2;
  });

/** Every chip's box on the page, by its route. */
const chipBoxes = (page: Page) =>
  canvas(page)
    .locator('.live-chip')
    .evaluateAll((chips) =>
      chips.map((chip) => {
        const r = chip.getBoundingClientRect();
        const words = chip.querySelector('.live-chip-words');
        return {
          route: chip.getAttribute('data-route') ?? '',
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          folded: chip.hasAttribute('data-folded'),
          // Words cut by a width the row gave them, not by the room the chip had.
          cut: words ? words.scrollWidth > words.clientWidth + 0.5 : false,
          capped: words instanceof HTMLElement && words.style.maxWidth !== '',
        };
      }),
    );

// Every moment with a group (V112e's idle one draws none: `live-page.spec.ts`).
for (const m of MOMENTS.filter((moment) => moment.groups.length > 0)) {
  test(`${m.name}: its groups, the spine, what was said on each line, none over another, at both windows`, async ({
    page,
  }) => {
    symbiote = await serveWorkspaces();
    for (const w of WINDOWS) {
      await open(page, m.name, w.width, w.height);
      await expect(page).toHaveTitle(/^Live · /);
      // The groups the moment's records give, over the spine and under it, each in its place.
      const groups = canvas(page).locator('.live-group');
      await expect(groups).toHaveCount(m.groups.length);
      const drawn = await groups.evaluateAll((all) =>
        all
          .map((g) => ({ key: g.getAttribute('data-group'), r: g.getBoundingClientRect() }))
          .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)
          .map((g) => g.key),
      );
      expect(drawn).toEqual(m.groups);
      // No wire is left without a path; each participant a group just spoke with has one place that
      // says what was said last there. What holds, and a quiet line, say nothing.
      const routes = await canvas(page)
        .locator('g.live-wire')
        .evaluateAll((all) =>
          all.map((g) => ({
            route: g.getAttribute('data-route') ?? '',
            kind: g.getAttribute('data-kind'),
            says: !g.hasAttribute('data-holds') && !g.hasAttribute('data-quiet'),
            path: g.querySelector('.live-wire-trace')?.getAttribute('d') ?? '',
          })),
        );
      expect(routes.length).toBeGreaterThan(0);
      expect(routes.filter((r) => !r.path.startsWith('M'))).toEqual([]);
      const chips = await chipBoxes(page);
      const participantOf = (route: string) => route.split(' ').at(-1)!;
      const said = (kind: string) =>
        [
          ...new Set(
            routes.filter((r) => r.says && r.kind === kind).map((r) => participantOf(r.route)),
          ),
        ].sort();
      const kinds = new Map(routes.map((r) => [r.route, r.kind]));
      const ofGroups = chips.filter((c) => kinds.get(c.route) === 'group');
      expect(ofGroups.map((c) => participantOf(c.route)).sort()).toEqual(said('group'));
      // No two chips overlap; a chip's words fit the width the row measured for them.
      for (const [i, a] of chips.entries())
        for (const b of chips.slice(i + 1)) {
          const apart =
            a.right <= b.left + 0.5 ||
            b.right <= a.left + 0.5 ||
            a.bottom <= b.top + 0.5 ||
            b.bottom <= a.top + 0.5;
          expect(apart, `${a.route} and ${b.route}`).toBe(true);
        }
      expect(chips.filter((c) => c.cut && !c.capped).map((c) => c.route)).toEqual([]);
      // The first view: at 100 % at both windows, the text the page's size (1168).
      await expect(page.locator('.live-zoom-value')).toHaveText(w.zoom);
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${m.name}-${w.name}.png` });
      }
    }
  });
}

test('a wire is bright for 30 s, faded until 60 s, then gone; a hold stays bright (1165)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // HV4 at 08:22:51: its review's defects (08:22:50.45) and Hive's message (08:22:50.51), on the one
  // line between the group and Hive, which says what was said last, over Hive's disc (V119).
  await open(page, 'hv4-082251');
  const hive = wire(page, 'feature/hive-pull-requests hive');
  const said = page.locator('.live-chip[data-route="feature/hive-pull-requests hive"]');
  await expect(hive).toHaveAttribute('data-phase', 'bright');
  await expect(hive.locator('.live-wire-hit')).toHaveCount(1);
  await expect(said).toContainText("Sent the review's defects");
  const disc = canvas(page).locator('.live-participant[data-participant="hive"] .live-disc');
  expect(Math.abs((await middleOf(said)) - (await middleOf(disc)))).toBeLessThan(1.5);
  await page.clock.fastForward(29_000);
  await expect(hive).toHaveAttribute('data-phase', 'faded');
  await expect(said).toHaveAttribute('data-faded', '');
  // Faded by a paler colour of its own, not by letting the ground through: where lines cross and
  // join, none shows another under it.
  await expect(hive.locator('.live-wire-trace')).toHaveCSS('opacity', '1');
  await expect(hive).not.toHaveAttribute('data-quiet', '');
  await page.clock.fastForward(31_000);
  // With no wire, the group in flight keeps a quiet line to Hive, which says nothing.
  await expect(said).toHaveCount(0);
  await expect(hive).toHaveCount(1);
  await expect(hive).toHaveAttribute('data-quiet', '');
  await expect(hive.locator('.live-wire-hit')).toHaveCount(0);

  // A relation that holds is bright whatever its age: queued for ten minutes, two more on.
  const m = moment('hv4-082251');
  const held: LiveWire = {
    id: 'queued@feature/hive-pull-requests',
    kind: 'queued',
    group: { branch: 'feature/hive-pull-requests' },
    from: 'land',
    to: 'merge-queue',
    tone: 'run',
    icon: 'queued',
    words: 'Queued 2nd',
    at: new Date(Date.parse(m.at) - 10 * 60_000).toISOString(),
    holds: true,
  };
  await sendChange(page, { hive: { ...m.hive, wires: [...m.hive.wires, held] } });
  const queued = wire(page, 'feature/hive-pull-requests merge-queue');
  await expect(queued).toHaveAttribute('data-phase', 'bright');
  await page.clock.fastForward(120_000);
  await expect(queued).toHaveAttribute('data-phase', 'bright');
  await expect(queued).toHaveAttribute('data-holds', '');
  // It says nothing on its line: its card's foot says what it waits for (V119).
  await expect(
    page.locator('.live-chip[data-route="feature/hive-pull-requests merge-queue"]'),
  ).toHaveCount(0);
});

test('a wire told after the first paint pulses once; those drawn at it do not (1166)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv4-084830');
  await expect(canvas(page).locator('.live-pulse')).toHaveCount(0);
  const m = moment('hv4-084830');
  const told: LiveWire = {
    id: 'feature/hive-pull-requests@told@spend',
    kind: 'spend',
    group: { branch: 'feature/hive-pull-requests' },
    from: 'write',
    to: 'limits',
    tone: 'idle',
    icon: 'spend',
    words: 'Spend read: $18.49 of $25',
    at: m.at,
  };
  await sendChange(page, { hive: { ...m.hive, wires: [...m.hive.wires, told] } });
  const pulse = canvas(page).locator(`.live-pulse[data-wire="${told.id}"]`);
  await expect(pulse).toHaveCount(1);
  expect(await pulse.evaluate((p) => p.getAnimations().length)).toBe(1);
  // The same wire told again (a part read again) pulses no more.
  await page.clock.fastForward(5_000);
  await expect(pulse).toHaveCount(0);
  await sendChange(page, {
    hive: { ...m.hive, wires: [...m.hive.wires, { ...told, words: 'Spend read' }] },
  });
  await expect(canvas(page).locator('.live-chip', { hasText: 'Spend read' })).toHaveCount(1);
  await expect(pulse).toHaveCount(0);
});

test('reduced motion: no pulse runs, the acting step’s wheel stands still', async ({ page }) => {
  symbiote = await serveWorkspaces();
  // In motion first: HV13b's #13 in review, its wheel turning.
  await open(page, 'hv13b-151724');
  const wheel = canvas(page).locator('.live-station[data-acting] > .icon');
  await expect(wheel).toHaveCount(1);
  expect(await wheel.evaluate((w) => w.getAnimations().length)).toBe(1);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(wheel).toBeVisible();
  expect(await wheel.evaluate((w) => w.getAnimations().length)).toBe(0);
  const m = moment('hv13b-151724');
  const told: LiveWire = {
    id: 'fix/13@told@review',
    kind: 'review',
    group: { branch: 'fix/13-clock-of-a-negative-span', issue: 13 },
    from: 'review',
    to: 'hive',
    tone: 'ok',
    icon: 'review',
    words: 'Review passed: no defect proven',
    at: m.at,
  };
  await sendChange(page, { hive: { ...m.hive, wires: [...m.hive.wires, told] } });
  await expect(canvas(page).locator('.live-chip', { hasText: 'Review passed' })).toHaveCount(1);
  const pulse = canvas(page).locator(`.live-pulse[data-wire="${told.id}"]`);
  await expect(pulse).toBeHidden();
  expect(await pulse.evaluateAll((all) => all.flatMap((p) => p.getAnimations()).length)).toBe(0);
});

test('a reload keeps each group in its place: the tab keeps the last layout’s (1169)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // HV12 at 13:11:45: fix/1-…-2 started first, so with nothing kept it takes the first place.
  const m = moment('hv12-131145');
  const [first, second] = m.workspaces.workspaces;
  const only = { ...m, workspaces: { ...m.workspaces, workspaces: [second!] } };
  await page.setViewportSize({ width: 2560, height: 1360 });
  await serveMoment(page, only);
  await page.goto(`${symbiote.url}live`);
  const placeOf = (key: string) =>
    canvas(page)
      .locator(`.live-group[data-group="${key}"]`)
      .evaluate((g) => {
        const r = g.getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top)];
      });
  const B = second!.branch;
  const A = first!.branch;
  await expect(canvas(page).locator('.live-group')).toHaveCount(1);
  const b = await placeOf(B);
  // The one that started first arrives: the other keeps its place, it takes the next.
  await sendChange(page, { workspaces: partsOf(m).workspaces });
  await expect(canvas(page).locator('.live-group')).toHaveCount(2);
  expect(await placeOf(B)).toEqual(b);
  const a = await placeOf(A);
  expect(a[0]).toBeGreaterThan(b[0]!);
  await page.reload();
  await expect(canvas(page).locator('.live-group')).toHaveCount(2);
  expect(await placeOf(B)).toEqual(b);
  expect(await placeOf(A)).toEqual(a);
});
