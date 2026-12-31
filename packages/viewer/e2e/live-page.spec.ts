import { expect, test, type Page } from '@playwright/test';
import type { LiveWire } from '@symbiote/core';
import { moment, partsOf, sendChange, serveMoment } from './live-data.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Live, the page (V112e, V119): its entry second in the sidebar and the key `l` (decision 1178), its
// keys (1179), Hive's figures in the toolbar's line (1180), how forming, landed, stopped, your turn
// and Hive off groups look (1181, 1182), nothing in flight, and the narrow window (1183). Each
// moment's parts come from V112c's stand-in for the page's stream (`live-data.ts`), real records,
// the page's clock at the moment; the entry's first test runs on the real stream.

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
/** Under the page's title: Hive's figures, in words. */
const line = (page: Page) => page.locator('.live-head .page-line');
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' });
const topOf = async (at: ReturnType<typeof canvas>) => (await at.boundingBox())!.y;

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

// Normal mode without Hive's work draws normal mode's Live since V117c (decision 1238): its half of
// this test is `normal-live.spec.ts`' last.
test('Live is on l from any page; second in the sidenav in Hive mode (1178)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();

  // Hive on: second, under the Overview, its key in its tooltip; the page in Hive's look.
  await post(page, '/api/hive', { on: true });
  await page.goto(`${symbiote.url}git`);
  const links = nav(page).getByRole('link');
  await expect(links.nth(1)).toHaveAccessibleName('Live');
  await expect(links.nth(0)).toHaveAccessibleName('Overview');
  await expect(links.nth(1)).toHaveAttribute('data-tip-keys', 'l');
  await page.keyboard.press('l');
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(line(page)).toHaveText('Nothing in flight');
  await expect(page.getByRole('button', { name: 'New Goal' })).toBeVisible();
  // Nothing in flight: over the spine, what starts a workspace.
  await expect(page.locator('.live-nothing')).toContainText('No Hive Workspace Open');
  await expect(page.locator('.live-nothing')).toContainText('A new goal starts one here.');
  // The sidebar put away and brought back lists it still.
  await page.keyboard.press('[');
  await expect(nav(page).getByRole('link', { name: 'Live' })).toBeHidden();
  await page.keyboard.press('[');
  await expect(nav(page).getByRole('link', { name: 'Live' })).toBeVisible();
  await post(page, '/api/hive', { on: false });
});

test('the toolbar’s line has Hive’s figures at each moment, and its details how it is set (1180)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const at: [string, string][] = [
    ['hv13b-151520', 'Nothing in flight'],
    ['hv13b-151724', '1 in flight, 1 issue waiting'],
    ['hv13b-151737', 'Nothing in flight, 1 issue waiting'],
    ['hv12-130240', 'Paused for usage, 3 in flight, 2 wait for you'],
    ['hv4-084830', 'Nothing in flight, 1 stopped'],
    ['off-194930', 'Hive is off, 3 workspaces keep their step'],
  ];
  for (const [name, words] of at) {
    await open(page, name);
    await expect(line(page), name).toHaveText(words);
  }
  // How it is set, in its own details: where it lands, its budget, the label it watches.
  await open(page, 'hv13b-151520');
  const set = details(page).getByRole('region', { name: 'Set to' });
  await expect(set).toContainText('main, by the merge queue');
  await expect(set).toContainText('symbiote, every 30 s');
  // The line is whole in every window: under the title, cut by nothing.
  for (const width of [1440, 800]) {
    await open(page, 'off-194930', width, 900);
    await expect(line(page)).toHaveText('Hive is off, 3 workspaces keep their step');
    expect(await line(page).evaluate((l) => l.scrollWidth - l.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('forming in quiet words, landed until its 30 s, main’s count (1181)', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  const forming = group(page, '#14');
  await expect(forming).toHaveAttribute('data-look', 'forming');
  await expect(forming.locator('.live-now')).toHaveText('Waits for #13: 1 at once');
  await expect(forming.locator('.live-branch')).toHaveText('No branch yet');
  const inkOf = (key: string) =>
    group(page, key)
      .locator('.live-group-title')
      .evaluate((t) => getComputedStyle(t).color);
  await expect(group(page, I13)).not.toHaveAttribute('data-look');
  expect(await inkOf('#14')).not.toBe(await inkOf(I13));

  // 15:17:37: #13 landed at 15:17:36; its line counts down to its leaving, main counts it.
  await open(page, 'hv13b-151737');
  await expect(group(page, I13)).toHaveAttribute('data-look', 'landed');
  await expect(group(page, I13).locator('.live-now-words')).toHaveText('Landed in main');
  // Counting down from 30 s; the moment's clock runs while the page opens (to 14 s under load).
  await expect(group(page, I13).locator('.live-now-age')).toHaveText(
    /^leaves in ([1-9]|[12]\d|30) s$/,
  );
  await expect(
    canvas(page).locator('.live-participant[data-participant="main"] .live-participant-line'),
  ).toHaveText('1 landed today');
  // At its 30 s it leaves with nothing sent: the page's clock moves for it.
  await page.clock.runFor(31_000);
  await expect(group(page, I13)).toHaveCount(0);
  await expect(canvas(page).locator('.live-group')).toHaveCount(1);
});

test('what waits for you stands under the spine, a stop with its reason; all else over it (1181, V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const disc = canvas(page).locator('.live-participant[data-participant="hive"] .live-disc');
  await open(page, 'hv4-084830');
  const hv4 = group(page, 'feature/hive-pull-requests');
  await expect(hv4).toHaveAttribute('data-look', 'stopped');
  await expect(hv4.locator('.live-now')).toHaveText('The reviewer proved defects in 3 rounds');
  expect(await topOf(hv4)).toBeGreaterThan(await topOf(disc));
  await open(page, 'hv12-130240');
  for (const key of ['fix/1-parse-1h-30m-throws-a', 'feature/2-support-days-d-in-parse']) {
    await expect(group(page, key)).toHaveAttribute('data-look', 'you');
    await expect(group(page, key).locator('.live-now-words')).toHaveText(
      /^Merge pull request #\d+$/,
    );
    expect(await topOf(group(page, key)), key).toBeGreaterThan(await topOf(disc));
  }
  expect(await topOf(group(page, 'fix/8-dur-exits-0-when-an'))).toBeLessThan(await topOf(disc));
});

test('Hive off keeps the page: paused at each step, the spine quiet, Turn On Hive asks (1182)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'off-194930');
  await expect(line(page)).toHaveText('Hive is off, 3 workspaces keep their step');
  // Listed in normal mode while Hive's workspaces are open.
  await expect(nav(page).getByRole('link', { name: 'Live' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(canvas(page).locator('.live-group[data-look="off"]')).toHaveCount(3);
  // No quiet line to Hive: it says nothing to a group now.
  await expect(canvas(page).locator('g.live-wire[data-quiet]')).toHaveCount(0);
  await expect(
    node(page, 's:feature/redesign-of-the-app:check').locator('.live-station'),
  ).toHaveAttribute('data-state', 'off');
  await expect(
    node(page, 's:spike/hv6-graph-measurement:write').locator('.live-station'),
  ).toHaveAttribute('data-state', 'off');
  await expect(group(page, 'feature/redesign-of-the-app').locator('.live-now')).toHaveText(
    'Its check is stopped',
  );
  const spine = (name: string) =>
    canvas(page).locator(`.live-participant[data-participant="${name}"]`);
  await expect(spine('hive')).toHaveAttribute('data-quiet', '');
  await expect(spine('hive').locator('.live-participant-line')).toHaveText('Off');
  await expect(spine('alpha').locator('.live-participant-name')).toHaveText('Nucleus');
  // Hive's details, beside the canvas at 2560: what it paused, each row picking its group, whose
  // details have the rest of its words.
  const card = details(page);
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Hive');
  await expect(card.locator('.live-picked-state')).toHaveText('Off');
  await expect(card.locator('.live-picked-about')).toContainText('Each workspace keeps its step');
  await card
    .getByRole('region', { name: 'Paused' })
    .getByRole('button', { name: /redesign of the app/ })
    .click();
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('redesign of the app');
  await expect(card).toContainText('on again, the check runs again');
  // Turn On Hive asks Settings' question; Cancel leaves it off.
  await page.getByRole('button', { name: 'Turn On Hive' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  await expect(line(page)).toContainText('Hive is off');
});

test('the keys: j and k the groups, the arrows along a group then the spine, y, Esc, f, + and −, ? (1179)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724');
  const picked = (id: string) => node(page, id);
  const title = details(page).getByRole('heading', { level: 2 });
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
  await expect(title).toHaveText('Hive');
  await expect(details(page).getByRole('region', { name: 'In progress' })).toBeVisible();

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
  await expect(page.getByRole('button', { name: 'Show all of it' })).toHaveAttribute(
    'aria-keyshortcuts',
    'f',
  );
  // ?: every key and what each sign says, behind the "?" by the title; Esc closes it and picks
  // nothing.
  await page.keyboard.press('?');
  const help = page.locator('.help-tip.pinned');
  await expect(help).toContainText('the next or previous workspace');
  await expect(help.locator('.live-signs')).toContainText('Waits for you');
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

test('the jumps’ keys: ↵, r, o and ⇧O open what the details’ buttons open, each key in its tooltip (1179)', async ({
  page,
  context,
}) => {
  symbiote = await serveWorkspaces();
  await context.route('https://github.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>GitHub</title>' }),
  );
  await open(page, 'hv13b-151724');
  await page.keyboard.press('j');
  const jump = (kind: string) => details(page).locator(`.live-jumps a[data-jump="${kind}"]`);
  for (const [kind, key] of [
    ['terminal', '↵'],
    ['run', 'r'],
    ['issue', 'o'],
    ['forge', '⇧O'],
  ] as const)
    await expect(jump(kind)).toHaveAttribute('data-tip-keys', key);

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

test('a narrow window: the first card whole, the toolbar whole, the sidebar over the page lists Live, the details over the canvas (1183)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await open(page, 'hv13b-151724', 800, 900);
  const stage = (await canvas(page).boundingBox())!;
  const first = (await group(page, I13).boundingBox())!;
  expect(first.x).toBeGreaterThanOrEqual(stage.x);
  expect(first.x + first.width).toBeLessThanOrEqual(stage.x + stage.width);
  // The toolbar has every control still, inside the window.
  const head = page.locator('.live-head');
  expect(await head.evaluate((f) => f.scrollWidth - f.clientWidth)).toBeLessThanOrEqual(1);
  for (const name of ['Zoom in', 'Zoom out', 'Show all of it', 'New Goal', 'Show the inspector'])
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  // The sidebar, over the page, lists it.
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(nav(page).getByRole('link', { name: 'Live' })).toBeVisible();
  await page.locator('.shell-scrim').click({ position: { x: 700, y: 450 } });
  await expect(page.locator('.shell.drawer-open')).toHaveCount(0);
  // A pick opens its details over the canvas, inside it, and Close puts them away.
  await page.keyboard.press('j');
  const card = details(page);
  await expect(card).toHaveClass(/live-over/);
  const shown = (await card.boundingBox())!;
  expect(shown.x).toBeGreaterThanOrEqual(stage.x);
  expect(shown.x + shown.width).toBeLessThanOrEqual(stage.x + stage.width + 0.5);
  expect(shown.y + shown.height).toBeLessThanOrEqual(stage.y + stage.height + 0.5);
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
});

test('the details: beside the canvas from 2,000 px, over it for a pick in a narrower window; ] keeps the person’s choice (V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const card = details(page);
  const lays = async () => Number(await page.locator('.live-stage').getAttribute('data-layouts'));
  // Wide: beside it, Hive's when nothing is picked.
  await open(page, 'hv13b-151724', 2560, 1360);
  await expect(card).toHaveClass(/inspector/);
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Hive');
  await page.keyboard.press(']');
  await expect(card).toHaveCount(0);
  // Put away, a pick still tells: over the canvas, which stays as it is.
  const stage = await canvas(page).boundingBox();
  const laid = await lays();
  expect(laid).toBeGreaterThan(0);
  await page.keyboard.press('j');
  await expect(card).toHaveClass(/live-over/);
  expect(await canvas(page).boundingBox()).toEqual(stage);
  expect(await lays()).toBe(laid);
  await page.reload();
  await expect(card).toHaveClass(/live-over/);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  // Not chosen: away in a window under 2,000 px, beside the canvas once it is that wide.
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await open(page, 'hv13b-151724', 1440, 900);
  await expect(card).toHaveCount(0);
  await page.setViewportSize({ width: 2560, height: 1360 });
  await expect(card).toHaveClass(/inspector/);
});

test('it fills the window: the canvas from the toolbar to the foot, the details beside it with no gap (V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const box = async (at: string) => (await page.locator(at).boundingBox())!;
  for (const [width, height] of [
    [2560, 1360],
    [1440, 900],
    [1100, 800],
  ] as const) {
    await open(page, 'hv13b-151724', width, height);
    const [side, head, pane, stage] = [
      await box('.sidenav:not([hidden])'),
      await box('.live-head'),
      await box('.live .pane'),
      await box('.live-stage'),
    ];
    const details = width >= 2000 ? await box('.live .inspector') : null;
    // No gap, no margin: each begins where the last ends.
    expect(head.y).toBe(0);
    // One line; two on a page too narrow for one (`ui/page.css`).
    if (width > 1100) expect(head.height).toBe(52);
    expect(Math.abs(head.x - (side.x + side.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(head.x + head.width - width)).toBeLessThanOrEqual(1);
    expect(Math.abs(pane.x - head.x)).toBeLessThanOrEqual(1);
    expect(pane.y).toBe(head.height);
    expect(pane.y + pane.height).toBe(height);
    expect(stage).toEqual(pane);
    const right = pane.x + pane.width;
    if (details) {
      expect(Math.abs(details.x - right)).toBeLessThanOrEqual(1);
      expect(Math.abs(details.x + details.width - width)).toBeLessThanOrEqual(1);
      expect(details.y + details.height).toBe(height);
    } else expect(Math.abs(right - width)).toBeLessThanOrEqual(1);
  }
});

// A pane keeps its scrollbar's room as part of its right inset (`--scrollbar`, `ui/page.css`): over the
// canvas the details stood 6 px from the right and 16 from the left, and 16 once they scrolled.
test('the details’ words stand as far from the right as from the left, beside the canvas and over it, long or short (V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const measure = () =>
    details(page).evaluate(async (card) => {
      // Once it stands: over the canvas it grows as it opens.
      await Promise.all(card.getAnimations().map((each) => each.finished));
      const body = card.querySelector('.inspector-section')!.parentElement!;
      const { left, right } = card.getBoundingClientRect();
      const { borderLeftWidth, borderRightWidth } = getComputedStyle(card);
      const [from, to] = [left + parseFloat(borderLeftWidth), right - parseFloat(borderRightWidth)];
      // What a scroll cuts: past its body's own width, its scrollbar's room is not in it.
      const start = body.getBoundingClientRect().left;
      const end = start + body.clientWidth;
      return {
        scrolls: body.scrollHeight > body.clientHeight,
        insets: [...body.querySelectorAll('.inspector-section')].map((section) => {
          const box = section.getBoundingClientRect();
          const { paddingLeft, paddingRight } = getComputedStyle(section);
          return [
            Math.round(box.left + parseFloat(paddingLeft) - from),
            Math.round(to - (box.right - parseFloat(paddingRight))),
          ];
        }),
        cut: [...body.querySelectorAll('.live-step, .live-row, button, a')]
          .filter((each) => {
            const box = each.getBoundingClientRect();
            return box.left < start - 0.5 || box.right > end + 0.5;
          })
          .map((each) => each.textContent || each.getAttribute('aria-label')),
      };
    });
  for (const width of [2560, 1440]) {
    await open(page, 'hv13b-151724', width, 600);
    // A group's are longer than this window, a participant's a few lines.
    for (const [picked, scrolls] of [
      [group(page, I13).locator('.live-group-title'), true],
      [canvas(page).locator('.live-participant[data-participant="alpha"]'), false],
    ] as const) {
      await picked.click();
      await expect(details(page).locator('.inspector-section').nth(1)).toBeVisible();
      const seen = await measure();
      expect(seen.scrolls, `${width}: it scrolls`).toBe(scrolls);
      expect.soft(seen.insets, `${width}: its insets`).toEqual(seen.insets.map(() => [16, 16]));
      expect.soft(seen.cut, `${width}: cut at its edge`).toEqual([]);
    }
  }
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
    // A card is white on the canvas's grey.
    await expect(group(page, key)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }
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
