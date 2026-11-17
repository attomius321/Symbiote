import { expect, test, type Page } from '@playwright/test';
import type { LiveWire } from '@symbiote/core';
import { moment, partsOf, sendChange, serveMoment } from './live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live, the page (V112e): its entry second in the sidenav and the key `l` (decision 1178), its keys
// and their hints (1179), the head's line and Hive's figures (1180), how forming, landed, stopped,
// your turn and Hive off groups look (1181, 1182), nothing in flight, and the narrow window (1183).
// Each moment's parts come from V112c's stand-in for the page's stream (`live-data.ts`), real
// records, the page's clock at the moment; the entry's first test runs on the real stream.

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

const I13 = 'fix/13-clock-of-a-negative-span';
const canvas = (page: Page) => page.locator('.live-flow');
const group = (page: Page, key: string) => canvas(page).locator(`.live-group[data-group="${key}"]`);
const node = (page: Page, id: string) => canvas(page).locator(`.react-flow__node[data-id="${id}"]`);
const nav = (page: Page) => page.getByRole('navigation', { name: 'Pages' });
const figures = (page: Page) =>
  page
    .locator('.live-figure')
    .evaluateAll((all) =>
      all
        .filter((f) => f.getBoundingClientRect().width > 0)
        .map((f) => `${f.querySelector('dt')?.textContent} ${f.querySelector('dd')?.textContent}`),
    );

async function open(page: Page, name: string, width = 2560, height = 1360) {
  await page.setViewportSize({ width, height });
  await serveMoment(page, moment(name));
  await page.goto(`${symbiote.url}live`);
  await expect(canvas(page).locator('.live-participant')).toHaveCount(9);
}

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

test('Live is on l from any page; second in the sidenav in Hive mode, not in a normal mode without Hive’s work (1178)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  // Normal mode, no Hive workspace: not listed; `l` opens it all the same, Hive off's look.
  await expect(nav(page).getByRole('link', { name: 'Live' })).toHaveCount(0);
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/\/live$/);
  await expect(page.locator('.live-head h1')).toHaveText('Live');
  await expect(page.locator('.live-off')).toContainText('Hive is off.');
  await expect(page.getByRole('button', { name: 'Turn on Hive' })).toBeVisible();

  // Hive on: second, under the Overview, its key shown; the page in Hive's look.
  await post(page, '/api/hive', { on: true });
  await page.goto(`${symbiote.url}git`);
  const links = nav(page).getByRole('link');
  await expect(links.nth(1)).toHaveAccessibleName('Live');
  await expect(links.nth(0)).toHaveAccessibleName('Overview');
  await expect(links.nth(1).locator('kbd')).toHaveText('l');
  await page.keyboard.press('l');
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.live-off')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New goal' })).toBeVisible();
  // Nothing in flight: slot 1 says what starts a group.
  await expect(canvas(page).locator('.live-free')).toContainText('Nothing in flight');
  // The rail keeps it.
  await page.keyboard.press('[');
  await expect(page.locator('.sidenav.rail')).toBeVisible();
  await expect(nav(page).getByRole('link', { name: 'Live' })).toBeVisible();
  await post(page, '/api/hive', { on: false });
});

test('the head: its line and Hive’s four figures at each moment (1180)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  const at: [string, string[], RegExp][] = [
    [
      'hv13b-151520',
      ['In flight 0', 'Your turn 0', 'Landed today 0', 'Spent today $0.00'],
      /watches the label symbiote every 30 s/,
    ],
    [
      'hv13b-151724',
      ['In flight 1', 'Your turn 0', 'Issues waiting 1', 'Spent today $0.00'],
      /lands in main through the merge queue/,
    ],
    [
      'hv13b-151737',
      ['In flight 0', 'Issues waiting 1', 'Landed today 1', 'Spent today $0.00'],
      /Hive on/,
    ],
    [
      'hv12-130240',
      ['Hive Paused · usage', 'In flight 3', 'Your turn 2', 'Spent today $0.00'],
      /Hive on/,
    ],
    ['hv4-084830', ['In flight 0', 'Your turn 0', 'Stopped 1', 'Spent today $0.00'], /Hive on/],
    [
      'off-194930',
      ['Hive Off', 'Paused 3', 'Your turn 0', 'Spent today $0.00'],
      // Its parts a dot apart, drawn by CSS.
      /^Hive offeach workspace keeps its stepnothing is read, classified or started$/,
    ],
  ];
  for (const [name, shown, line] of at) {
    await open(page, name);
    await expect.poll(() => figures(page), { message: name }).toEqual(shown);
    await expect(page.locator('.live-head .page-line')).toHaveText(line);
  }
  // A 1440 window: the first two (proof 16b); a narrow one: none.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => figures(page)).toEqual(['Hive Off', 'Paused 3']);
  await page.setViewportSize({ width: 800, height: 900 });
  await expect.poll(() => figures(page)).toEqual([]);
});

test('forming dashed, landed green until its 30 s, a star of main’s (1181)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  await expect(group(page, '#14')).toHaveAttribute('data-look', 'forming');
  expect(
    await group(page, '#14').evaluate((g) => getComputedStyle(g, '::before').borderTopStyle),
  ).toBe('dashed');
  await expect(group(page, I13)).not.toHaveAttribute('data-look');

  // 15:17:37: #13 landed at 15:17:36; its line counts down to its leaving, main counts its star.
  await open(page, 'hv13b-151737');
  await expect(group(page, I13)).toHaveAttribute('data-look', 'landed');
  // Counting down from 30 s; the moment's clock runs while the page opens (to 14 s under load).
  await expect(group(page, I13).locator('.live-now-age')).toHaveText(
    /^leaves in ([1-9]|[12]\d|30) s$/,
  );
  await expect(
    canvas(page).locator('.live-participant[data-participant="main"] .live-stars i'),
  ).toHaveCount(1);
  // At its 30 s it leaves with nothing sent: the page's clock moves for it.
  await page.clock.runFor(31_000);
  await expect(group(page, I13)).toHaveCount(0);
  await expect(canvas(page).locator('.live-group')).toHaveCount(1);
});

test('stopped red with who stopped it; your turn violet (1181)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv4-084830');
  const hv4 = group(page, 'feature/hive-pull-requests');
  await expect(hv4).toHaveAttribute('data-look', 'stopped');
  await expect(hv4.locator('.live-now')).toContainText(
    'Reviewer' + 'the reviewer proved defects in 3 rounds',
  );
  await open(page, 'hv12-130240');
  await expect(group(page, 'fix/1-parse-1h-30m-throws-a')).toHaveAttribute('data-look', 'you');
  await expect(group(page, 'feature/2-support-days-d-in-parse')).toHaveAttribute(
    'data-look',
    'you',
  );
});

test('Hive off keeps the page: paused at each step, the spine grey, the strip, Turn on Hive asks (1182)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'off-194930');
  await expect(page.locator('.live-off')).toHaveText(
    'Hive is off.Each group keeps its step; Turn on Hive goes on from it.',
  );
  // Listed in normal mode while Hive's workspaces are open.
  await expect(nav(page).getByRole('link', { name: 'Live' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(canvas(page).locator('.live-group[data-look="off"]')).toHaveCount(3);
  await expect(canvas(page).locator('g.live-wire[data-kind="tether"]')).toHaveCount(0);
  await expect(
    node(page, 's:feature/redesign-of-the-app:check').locator('.live-station'),
  ).toHaveAttribute('data-state', 'off');
  await expect(
    node(page, 's:spike/hv6-graph-measurement:write').locator('.live-station'),
  ).toHaveAttribute('data-state', 'off');
  await expect(group(page, 'feature/redesign-of-the-app').locator('.live-now')).toContainText(
    'its check is stopped; on again, the check runs again',
  );
  const spine = (name: string) =>
    canvas(page).locator(`.live-participant[data-participant="${name}"]`);
  await expect(spine('hive')).toHaveAttribute('data-quiet', '');
  await expect(spine('alpha').locator('.live-participant-name')).toHaveText('Nucleus');
  // Hive's card, beside the canvas at 2560: what it paused, each row picking its group.
  const card = page.getByRole('complementary', { name: 'Details' });
  await expect(card.locator('.live-details-title')).toHaveText('Hive is off');
  await expect(card.getByRole('region', { name: 'Paused by Hive off' })).toContainText(
    'redesign of the app',
  );
  // Turn on Hive asks Settings' question; Cancel leaves it off.
  await page.getByRole('button', { name: 'Turn on Hive' }).click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
});

test('the keys: j and k the groups, the arrows along a group then the spine, y, Esc, f, + and −, ? (1179)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  const picked = (id: string) => node(page, id);
  const title = page.getByRole('complementary', { name: 'Details' }).locator('.live-details-title');
  await page.keyboard.press('j');
  await expect(picked(`g:${I13}`)).toHaveClass(/live-picked/);
  await page.keyboard.press('j');
  await expect(picked('g:#14')).toHaveClass(/live-picked/);
  await expect(title).toHaveText('#14 format() drops milliseconds');
  await page.keyboard.press('k');
  await expect(picked(`g:${I13}`)).toHaveClass(/live-picked/);
  for (const station of ['write', 'check', 'review', 'land']) {
    await page.keyboard.press('ArrowRight');
    await expect(picked(`s:${I13}:${station}`)).toHaveClass(/live-picked/);
  }
  await page.keyboard.press('ArrowRight');
  await expect(picked('p:watch')).toHaveClass(/live-picked/);
  // Back from the spine: to the station the walk left its group from.
  await page.keyboard.press('ArrowLeft');
  await expect(picked(`s:${I13}:land`)).toHaveClass(/live-picked/);
  await page.keyboard.press('Escape');
  await expect(title).toHaveText('1 in flight');

  // f: the first view again after a pan; + and − zoom, their keys in their tips.
  const viewport = () => canvas(page).locator('.react-flow__viewport').getAttribute('style');
  const first = await viewport();
  const pane = canvas(page).locator('.react-flow__pane');
  const box = (await pane.boundingBox())!;
  await page.mouse.move(box.x + 1200, box.y + 1000);
  await page.mouse.down();
  await page.mouse.move(box.x + 1000, box.y + 900, { steps: 4 });
  await page.mouse.up();
  await expect.poll(viewport).not.toBe(first);
  await page.keyboard.press('f');
  await expect.poll(viewport).toBe(first);
  await page.keyboard.press('+');
  // React Flow's step, once its 150 ms are drawn.
  await expect(page.locator('.live-zoom-value')).toHaveText('120 %');
  await page.keyboard.press('-');
  await expect(page.locator('.live-zoom-value')).toHaveText('100 %');
  await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveAttribute(
    'aria-keyshortcuts',
    '+',
  );
  await expect(page.getByRole('button', { name: 'Fit both rows and the spine' })).toHaveAttribute(
    'aria-keyshortcuts',
    'f',
  );
  // ?: every key, in the foot's Help; Esc closes it and picks nothing.
  await page.keyboard.press('?');
  const help = page.locator('.help-tip.pinned');
  await expect(help).toContainText('the next or previous group');
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);

  // y: what waits for you, round again (HV12 at 13:02:40: two requests to merge).
  await open(page, 'hv12-130240');
  await page.keyboard.press('y');
  await expect(picked('g:fix/1-parse-1h-30m-throws-a')).toHaveClass(/live-picked/);
  await page.keyboard.press('y');
  await expect(picked('g:feature/2-support-days-d-in-parse')).toHaveClass(/live-picked/);
  await page.keyboard.press('y');
  await expect(picked('g:fix/1-parse-1h-30m-throws-a')).toHaveClass(/live-picked/);
});

test('the jumps’ keys: ↵, r, o and ⇧O open what the card’s buttons open, each showing its key (1179)', async ({
  page,
  context,
}) => {
  symbiote = await serveWorkspaces();
  await context.route('https://github.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>GitHub</title>' }),
  );
  await open(page, 'hv13b-151724');
  await page.keyboard.press('j');
  const card = page.getByRole('complementary', { name: 'Details' });
  const hint = (kind: string) => card.locator(`.live-jump[data-jump="${kind}"] kbd`);
  await expect(hint('terminal')).toHaveText('↵');
  await expect(hint('run')).toHaveText('r');
  await expect(hint('issue')).toHaveText('o');
  await expect(hint('forge')).toHaveText('⇧O');

  // ↵ on a button is the button's: the zoom, not the terminal.
  await page.getByRole('button', { name: 'Zoom in' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/live$/);
  await page.locator('body').focus();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  const popup = context.waitForEvent('page');
  await page.keyboard.press('Shift+O');
  expect((await popup).url()).toBe(
    'https://github.com/attomius321/symbiote-hv12-scratch/issues/13',
  );
  await page.bringToFront();
  await page.keyboard.press('r');
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&run&from=live$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/live$/);
  await expect(canvas(page).locator('.live-participant')).toHaveCount(9);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live$/);
  await page.goBack();
  await expect(canvas(page).locator('.live-participant')).toHaveCount(9);
  await page.keyboard.press('o');
  await expect(page).toHaveURL(/\/issues\?number=13$/);
});

test('a narrow window: slot 1 whole, the foot’s keys and legend shed, the drawer lists Live, the card inside the canvas (1183)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724', 800, 900);
  const stage = (await canvas(page).boundingBox())!;
  const first = (await group(page, I13).boundingBox())!;
  expect(first.x).toBeGreaterThanOrEqual(stage.x);
  // The foot fits: the `?` alone of the keys, the legend's icons without their words.
  const foot = page.locator('.live-foot');
  expect(await foot.evaluate((f) => f.scrollWidth - f.clientWidth)).toBeLessThanOrEqual(1);
  await expect(foot.locator('.live-hint:visible')).toHaveCount(1);
  await expect(foot.locator('.live-legend .status-word:visible')).toHaveCount(0);
  await expect(page.locator('.live-figures')).toBeHidden();
  // The drawer's sidenav lists it.
  await page.getByRole('button', { name: 'Open the sidenav' }).click();
  await expect(nav(page).getByRole('link', { name: 'Live' })).toBeVisible();
  await page.locator('.shell-scrim').click({ position: { x: 700, y: 450 } });
  await expect(page.locator('.shell.drawer-open')).toHaveCount(0);
  // A pick floats its card over the canvas, inside it.
  await page.keyboard.press('j');
  const card = page.getByRole('complementary', { name: 'Details' });
  await expect(card).toHaveAttribute('data-floating', '');
  const shown = (await card.boundingBox())!;
  const area = (await page.locator('.live-card').boundingBox())!;
  expect(shown.x).toBeGreaterThanOrEqual(area.x);
  expect(shown.x + shown.width).toBeLessThanOrEqual(area.x + area.width + 0.5);
});

test('light: each state drawn in the light theme’s tokens', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.addInitScript(() => localStorage.setItem('symbiote.viewer.theme', 'light'));
  for (const [name, key, look] of [
    ['hv13b-151724', '#14', 'forming'],
    ['hv13b-151737', I13, 'landed'],
    ['hv4-084830', 'feature/hive-pull-requests', 'stopped'],
    ['off-194930', 'feature/redesign-of-the-app', 'off'],
  ] as const) {
    await open(page, name, 1440, 900);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(group(page, key)).toHaveAttribute('data-look', look);
  }
  // The strip on the card's ground, white in light.
  expect(
    await page.locator('.live-off').evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe('rgb(255, 255, 255)');
});

// Found by V112e's real run: on a live stream a pulse started again up to six times, each part's
// change mounting every edge anew (decision 1166: once).
test('a burst of wires: each pulses once, none started again by the next (1166)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.addInitScript(() => {
    const w = window as unknown as { __pulses: string[] };
    w.__pulses = [];
    new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes)
          if (n instanceof Element)
            for (const p of n.matches('path.live-pulse')
              ? [n]
              : [...n.querySelectorAll('path.live-pulse')])
              w.__pulses.push(p.getAttribute('data-wire') ?? '');
    }).observe(document, { childList: true, subtree: true });
  });
  await open(page, 'hv13b-151724');
  const m = moment('hv13b-151724');
  const at = (s: number) => new Date(Date.parse(m.at) + s * 1000).toISOString();
  const ends: [LiveWire['from'], LiveWire['to']][] = [
    ['write', 'hive'],
    ['write', 'forge'],
    ['hive', 'check'],
    ['check', 'hive'],
    ['write', 'limits'],
  ];
  const told: LiveWire[] = [];
  for (const [i, [from, to]] of ends.entries()) {
    told.push({
      id: `burst-${i}`,
      kind: 'message',
      group: { branch: I13 },
      from,
      to,
      tone: 'run',
      icon: 'send',
      words: `Burst ${i}`,
      at: at(i * 0.2),
    });
    await sendChange(page, { hive: { ...partsOf(m).hive, wires: [...m.hive.wires, ...told] } });
    await page.clock.runFor(200);
  }
  await page.clock.runFor(500);
  const pulses = await page.evaluate(() => (window as unknown as { __pulses: string[] }).__pulses);
  const counts: Record<string, number> = {};
  for (const id of pulses) counts[id] = (counts[id] ?? 0) + 1;
  expect(counts).toEqual(Object.fromEntries(told.map((w) => [w.id, 1])));
});
