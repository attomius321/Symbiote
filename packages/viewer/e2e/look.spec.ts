import { expect, test, type Page } from '@playwright/test';
import { keepPageKey } from './page-key.js';
import { showSide } from './review-page.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// The look (V29b): dark by default, light or the system's chosen in Settings for this browser;
// the bundled fonts, served by Symbiote; the sidebar's rows. A Mac's, on glass, since V119.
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

const POLL = { timeout: 12_000 };
/** The theme as it is painted: light words are the dark one's. */
const painted = (page: Page) =>
  page.evaluate(() => {
    const [red = 0] = getComputedStyle(document.body).color.match(/\d+/g)?.map(Number) ?? [];
    const { colorScheme } = getComputedStyle(document.documentElement);
    return colorScheme === (red > 128 ? 'dark' : 'light') ? colorScheme : 'mixed';
  });
// Settings' Appearance (V51: an entry of its own, no longer in the head) and its Theme.
const appearance = (page: Page) => page.getByRole('group', { name: 'Theme' });
const openAppearance = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Settings' })
    .getByRole('button', { name: 'Appearance' })
    .click();

test('dark by default; Appearance in Settings makes it light, kept for this browser and its diffs', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${symbiote.url}git`);
  // Dark even where the system is light: the reference's (decision 179).
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await painted(page)).toBe('dark');

  await page.getByRole('link', { name: 'Settings' }).click();
  await openAppearance(page);
  await expect(appearance(page).getByRole('button', { name: 'Dark' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await appearance(page).getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await painted(page)).toBe('light');

  // Set by the page's own script before React runs, as the document is parsed: no dark flash.
  await page.addInitScript(() => {
    const seen = () =>
      ((window as { symbioteFirstTheme?: string }).symbioteFirstTheme ??=
        document.documentElement.dataset.theme);
    document.addEventListener('readystatechange', seen, { once: true });
  });
  await page.reload();
  expect(
    await page.evaluate(() => (window as { symbioteFirstTheme?: string }).symbioteFirstTheme),
  ).toBe('light');
  expect(await painted(page)).toBe('light');

  // A diff's page and its graph follow.
  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/?view=graph`);
  await expect(page.locator('.react-flow')).toHaveClass(/\blight\b/, POLL);
  expect(await painted(page)).toBe('light');
});

// V87c (decision 763): the text a step smaller or larger, in Settings' Appearance, for this
// browser; only the text: a row, the graph's labels and the terminal keep their sizes.
test('Appearance sets the text size: Compact, Default, Large, kept for this browser before the first paint', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const body = () => page.evaluate(() => getComputedStyle(document.body).fontSize);
  const textSize = () => page.getByRole('group', { name: 'Text size' });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible(POLL);
  expect(await body()).toBe('15px');
  const row = await page.locator('.commit').first().boundingBox();

  await page.getByRole('link', { name: 'Settings' }).click();
  await openAppearance(page);
  await expect(textSize().getByRole('button', { name: 'Default' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await textSize().getByRole('button', { name: 'Large' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
  expect(await body()).toBe('16px');
  await textSize().getByRole('button', { name: 'Compact' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'compact');
  expect(await body()).toBe('14px');
  await textSize().getByRole('button', { name: 'Large' }).click();

  // Set by the page's own script before React runs: no step from 15 to 16 px after the paint.
  await page.addInitScript(() => {
    const seen = () =>
      ((window as { symbioteFirstSize?: string }).symbioteFirstSize ??=
        document.documentElement.dataset.textSize);
    document.addEventListener('readystatechange', seen, { once: true });
  });
  await page.goto(`${symbiote.url}git`);
  expect(
    await page.evaluate(() => (window as { symbioteFirstSize?: string }).symbioteFirstSize),
  ).toBe('large');
  await expect(page.locator('.commit').first()).toBeVisible(POLL);
  expect(await body()).toBe('16px');
  expect((await page.locator('.commit').first().boundingBox())!.height).toBe(row!.height);

  // The graph keeps its own scale (decision 438): its labels' widths are estimated from it.
  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/?view=graph`);
  await expect(page.locator('.react-flow')).toBeVisible(POLL);
  expect(
    await page
      .locator('.react-flow')
      .evaluate((flow) => getComputedStyle(flow).getPropertyValue('--size-body').trim()),
  ).toBe('14px');

  // Default takes the mark away.
  await page.goto(`${symbiote.url}settings`);
  await openAppearance(page);
  await textSize().getByRole('button', { name: 'Default' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-text-size');
  expect(await body()).toBe('15px');
});

test("Auto follows the system's scheme", async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=appearance`);
  await appearance(page).getByRole('button', { name: 'Auto' }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => painted(page)).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => painted(page)).toBe('dark');
});

test("the fonts are Symbiote's: every request goes to its server, and Git fetches at most 75 KB of them", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const origin = new URL(symbiote.url).origin;
  const requests: string[] = [];
  const fonts: Promise<number>[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('response', (response) => {
    if (response.url().endsWith('.woff2')) fonts.push(response.body().then((b) => b.length));
  });
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
  );
  // Inter, whose letters are the closest to San Francisco's (V119, decision 1258); a Mac has its own.
  expect(new Set(loaded)).toEqual(new Set(['Inter Variable', 'Geist Mono Variable']));
  expect(await page.locator('body').evaluate((b) => getComputedStyle(b).fontFamily)).toMatch(
    /^"Inter Variable"/,
  );
  expect(
    await page
      .locator('.commit-sha')
      .first()
      .evaluate((c) => getComputedStyle(c).fontFamily),
  ).toMatch(/^"Geist Mono Variable"/);
  expect(requests.filter((url) => !url.startsWith(origin))).toEqual([]);
  const bytes = (await Promise.all(fonts)).reduce((sum, n) => sum + n, 0);
  expect(bytes).toBeGreaterThan(0);
  // Inter's Latin 48 KB, Geist Mono's 23; 52 KB with Geist until V119.
  expect(bytes).toBeLessThanOrEqual(75_000);
});

// V119 (decision 1253): the sidebar clear over the picture, what is read nearly solid; without a
// picture both are solid, the sidebar a step over the page.
test('the sidebar is glass over the picture, a page nearly solid; with no picture both are solid', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  /** A ground's colour: its light, 0 to 255, and how much it lets through. */
  const ground = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => {
        const [red = 0, , , alpha = 1] =
          getComputedStyle(e)
            .backgroundColor.match(/[\d.]+/g)
            ?.map(Number) ?? [];
        return { light: red, alpha };
      });
  const [side, content] = [await ground('.sidenav'), await ground('.pane')];
  expect(side.alpha).toBeLessThan(0.8);
  expect(content.alpha).toBeGreaterThan(0.85);
  // The page shown: a wash of the text, no colour of its own.
  const current = page.getByRole('link', { name: 'Git' });
  await expect(current).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.13)');

  await page.goto(`${symbiote.url}settings?prompt=appearance`);
  await page.getByRole('button', { name: 'None', exact: true }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-glass');
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  const [solid, page_] = [await ground('.sidenav'), await ground('.pane')];
  expect([solid.alpha, page_.alpha]).toEqual([1, 1]);
  expect(solid.light).toBeGreaterThan(page_.light);
});

/** The colours along the toolbar, over its controls: a step every 40 px, `[red, green, blue]`; and
    those of its lower edge, from the bar to its line, at its start. Drawn again if the bar changed
    meanwhile: a narrow one has two lines until what the page asked for is there. */
async function toolbarColours(page: Page): Promise<{ along: number[][]; edge: number[][] }> {
  const bar = page.locator('.page-head').first();
  let png = '';
  await expect(async () => {
    const box = (await bar.boundingBox())!;
    const clip = { ...box, x: Math.ceil(box.x) + 2, width: Math.floor(box.width) - 20 };
    png = (await page.screenshot({ clip })).toString('base64');
    expect(await bar.boundingBox()).toEqual(box);
  }).toPass(POLL);
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const { width, height } = image;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const paint = canvas.getContext('2d')!;
    paint.drawImage(image, 0, 0);
    const at = (x: number, y: number) => [...paint.getImageData(x, y, 1, 1).data].slice(0, 3);
    const along: number[][] = [];
    for (let x = 0; x < width; x += 40) along.push(at(x, 3));
    return { along, edge: [3, 2, 1].map((up) => at(2, height - up)) };
  }, png);
}

// Where a page scrolls under its toolbar, the toolbar lay over the page's own ground, nearly solid:
// the same grey over any picture, beside toolbars that had the picture's colour (decision 1293). Its
// line lay on the bare picture, a dark blue in light, and the light on its edge was under the glass.
test('every page’s toolbar has the picture’s colour, the pages that scroll under it too', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  let picture = '';
  await page.route('**/backgrounds/own-*.webp*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'cache-control': 'no-store' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="${picture}"/></svg>`,
    }),
  );
  const PAGES = ['git', 'overview', 'settings', 'start', 'issues', 'skills'];
  for (const theme of ['dark', 'light'] as const) {
    await page.goto(`${symbiote.url}git`);
    await page.evaluate((theme) => localStorage.setItem('symbiote.viewer.theme', theme), theme);
    const colours = theme === 'dark' ? ['#0a2a4a', '#4a1a10'] : ['#b8d8f8', '#f8d0b8'];
    for (const width of [1440, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      const seen: Record<string, number[]> = {};
      const edges: number[][][] = [];
      for (const [i, colour] of colours.entries()) {
        picture = colour;
        for (const path of PAGES) {
          await page.goto(`${symbiote.url}${path}`);
          await expect(page.locator('.page-head h1').first()).toBeVisible();
          await page.evaluate(async (own) => {
            const look = window.symbioteLook!;
            look.show({ ...look.appearance, background: 'own', own });
            const wall = /url\("(.*)"\)/.exec(
              document.documentElement.style.getPropertyValue('--wall'),
            );
            const image = new Image();
            image.src = wall![1]!;
            await image.decode();
          }, i + 1);
          const { along, edge } = await toolbarColours(page);
          const at = `${path}, ${theme}, ${width} px, over ${colour}`;
          const far = (a: number[], b: number[]) =>
            Math.max(...a.map((value, n) => Math.abs(value - b[n]!)));
          // One colour from end to end, over the inspector too; the one Git's has.
          const uneven = Math.max(...along.map((one) => far(one, along[0]!)));
          expect.soft(uneven, `${at}: its ends differ`).toBeLessThanOrEqual(3);
          seen[`git ${i}`] ??= along[0]!;
          expect
            .soft(far(along[0]!, seen[`git ${i}`]!), `${at}: from Git's`)
            .toBeLessThanOrEqual(8);
          const own = (edges[i] ??= edge);
          for (const [n, name] of ['the bar', 'the light on its edge', 'its line'].entries()) {
            expect
              .soft(far(edge[n]!, own[n]!), `${at}: ${name}, from Git's`)
              .toBeLessThanOrEqual(8);
          }
        }
      }
      const [one, other] = [seen['git 0']!, seen['git 1']!];
      expect(Math.max(...one.map((v, n) => Math.abs(v - other[n]!)))).toBeGreaterThan(8);
    }
  }
});

/** The picture behind the page, by its name; `none` without one. */
const wallOf = (page: Page) =>
  page.evaluate(() => {
    const wall = document.documentElement.style.getPropertyValue('--wall');
    return /backgrounds\/([a-z]+)-/.exec(wall)?.[1] ?? 'none';
  });

// The next page was sent before the pick was written: it came with the picture before.
test('a background picked as the page is left is on the next page', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await keepPageKey(page);
  for (const [name, id] of [
    ['Sea', 'sea'],
    ['None', 'none'],
    ['Forest', 'forest'],
    ['Dunes', 'dunes'],
    ['Aurora', 'aurora'],
  ] as const) {
    await page.goto(`${symbiote.url}settings?prompt=appearance`);
    const pick = page.getByRole('button', { name, exact: true });
    await expect(pick).toBeVisible();
    await pick.evaluate((button: HTMLElement, to) => {
      button.click();
      window.location.assign(to);
    }, `${symbiote.url}git`);
    await page.waitForURL('**/git');
    expect.soft(await wallOf(page), `the page after ${name}`).toBe(id);
    const kept = await page.request.get(`${symbiote.url}api/appearance`);
    expect
      .soft(((await kept.json()) as { background: string }).background, `${name} kept`)
      .toBe(id);
  }
});

// The pick and the next page leave the browser together, and the page can reach the server first.
// Here it always does: the next page is the one the server wrote before the pick.
test('a page written before the pick reached the server shows the pick from its first paint', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await keepPageKey(page);
  const next = `${symbiote.url}git`;
  const early = await page.request.get(next);
  expect(await early.text()).toContain('hills');
  await page.route(next, (route) => route.fulfill({ response: early }));
  await page.goto(`${symbiote.url}settings?prompt=appearance`);
  const pick = page.getByRole('button', { name: 'Dunes', exact: true });
  await expect(pick).toBeVisible();
  // Every picture the next page has behind it, from before its first script.
  await page.addInitScript(() => {
    const walls: string[] = [];
    Object.assign(window, { walls });
    new MutationObserver(() =>
      walls.push(document.documentElement?.style.getPropertyValue('--wall') ?? ''),
    ).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
  });
  await pick.evaluate((button: HTMLElement, to) => {
    button.click();
    window.location.assign(to);
  }, next);
  await page.waitForURL(next);
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible();
  expect(await wallOf(page)).toBe('dunes');
  const walls = await page.evaluate(() => (window as unknown as { walls: string[] }).walls);
  expect(walls.filter((wall) => !wall.includes('/dunes-'))).toEqual([]);
});

test("History in Symbiote's style: names in the text's font, HEAD a tint, menus and dialogs that float", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  const head = page.locator('.commit.head');
  await expect(head).toBeVisible();
  const style = (selector: string, property: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property);
  // A branch's name is a name, not code: the text's font, in the panel and on the row.
  const text = await style('body', 'font-family');
  expect(await style('.branches-name', 'font-family')).toBe(text);
  expect(await style('.commit .ref', 'font-family')).toBe(text);
  expect(await style('.commit-sha', 'font-family')).not.toBe(text);
  // HEAD stands out by a tint of its colour, not a solid fill.
  /** A computed colour's opacity: `rgba(r, g, b, a)` or `color(srgb r g b / a)`; 1 without. */
  const alpha = (colour: string) => {
    const slash = colour.match(/\/\s*([\d.]+)\)$/);
    const rgba = colour.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
    return Number(slash?.[1] ?? rgba?.[1] ?? 1);
  };
  expect(alpha(await style('.commit.head .ref-head', 'background-color'))).toBeLessThan(0.5);

  // The row's menu floats over the page: a blurred, rounded glass.
  await head.click({ button: 'right', position: { x: 120, y: 10 } });
  await expect(page.getByRole('menu')).toBeVisible();
  expect(await style('.checkout-menu', 'border-radius')).toBe('11px');
  const glass = await page
    .locator('.checkout-menu')
    .first()
    .evaluate((e) => getComputedStyle(e, '::before').backdropFilter);
  expect(glass).toContain('blur');
  await page.keyboard.press('Escape');
});

// V32: text one can read. V61: a pixel more. V85 (decision 708): VS Code's sizes, as the person
// asked. V87 (decision 760): their design B: every text shown, on every page, 12 px at least
// (Windows' minimum); 15 px for the body, 14 px for the terminal. The graph keeps V32's (decision
// 438): 12 and 11 px there, and zooms.
test('no text under 12 px on any page; the body at 15 px and the terminal at 14 px', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const small = () =>
    page.evaluate(() => {
      const under: string[] = [];
      for (const element of document.body.querySelectorAll('*')) {
        const text = [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join('')
          .trim();
        // The terminal draws its own text at its own size, checked below.
        if (
          !text ||
          element.closest('.xterm, .react-flow') ||
          element.getClientRects().length === 0
        )
          continue;
        const style = getComputedStyle(element);
        const size = Number.parseFloat(style.fontSize);
        if (size < 12) under.push(`${element.className}: "${text}" ${size}px`);
      }
      return under;
    });

  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible(POLL);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('15px');
  expect(await small()).toEqual([]);
  await page.locator('.commit.head').click({ button: 'right', position: { x: 120, y: 10 } });
  await expect(page.getByRole('menu')).toBeVisible();
  expect(await small()).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Settings' }).click();
  await openAppearance(page);
  await expect(appearance(page)).toBeVisible();
  expect(await small()).toEqual([]);

  // Settings' list stands where the pages are (V119).
  await page.goto(`${symbiote.url}start`);
  const form = page.getByRole('region', { name: 'New Workspace' });
  await form.getByRole('textbox', { name: 'Title' }).fill('Add a half function, with a test');
  expect(await small()).toEqual([]);
  await form.getByRole('textbox', { name: 'Goal' }).fill('Half of a number.');
  await form.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  const here = page.getByRole('region', { name: 'Workspace feature/add-a-half-function' });
  await expect(here.locator('.xterm-rows')).toContainText(/\[\d+x\d+\]/, POLL);
  expect(
    await here.locator('.xterm-rows').evaluate((rows) => getComputedStyle(rows).fontSize),
  ).toBe('14px');
  expect(await small()).toEqual([]);
  await here.getByRole('tab', { name: 'Brief' }).click();
  expect(await small()).toEqual([]);

  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/?view=graph`);
  await expect(page.locator('.react-flow__node').first()).toBeVisible(POLL);
  expect(await small()).toEqual([]);
  await page.keyboard.press('j');
  await expect(page.locator('.panel-title')).toBeVisible();
  expect(await small()).toEqual([]);
  await showSide(page, 'Changes');
  expect(await small()).toEqual([]);
  // The Files page (V60): the list and a file's diff, a fold.
  await page.keyboard.press('g');
  await expect(page.locator('.file-code .row').first()).toBeVisible(POLL);
  expect(await small()).toEqual([]);
});

// V37: the page and its fields in one text. Chromium gives form controls `letter-spacing: normal`
// whatever the page's (`font: inherit` does not reset it), and the chrome's 0.01em rounded into
// uneven gaps at 1× on Linux ("n o commits"). Text fields in the text's font: Geist Mono is for what
// is literal, and buttons drawn as code (a symbol's name, a placeholder to insert) keep it.
test("fields and buttons take the page's font and spacing on every page", async ({ page }) => {
  symbiote = await serveWorkspaces();
  const unlike = () =>
    page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const off: string[] = [];
      if (!['0px', 'normal'].includes(body.letterSpacing)) off.push(`body: ${body.letterSpacing}`);
      const controls = 'input:not([type=checkbox], [type=radio], [type=range]), textarea, select';
      for (const element of document.querySelectorAll(`${controls}, button`)) {
        if (element.closest('.xterm') || element.getClientRects().length === 0) continue;
        const style = getComputedStyle(element);
        const name = `${element.tagName.toLowerCase()}.${element.className}`;
        if (style.letterSpacing !== body.letterSpacing) {
          off.push(`${name}: letter-spacing ${style.letterSpacing}`);
        }
        // A branch's name is literal: Start's in the code's font, as proof 06 draws it (V93); so
        // are the check's commands (fix/settings-page).
        if (
          element.matches(controls) &&
          !element.matches('#start-branch, .checks-command') &&
          style.fontFamily !== body.fontFamily
        ) {
          off.push(`${name}: ${style.fontFamily}`);
        }
      }
      return off;
    });

  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible(POLL);
  expect(await unlike()).toEqual([]);

  await page.getByRole('link', { name: 'New Workspace' }).click();
  const form = page.getByRole('region', { name: 'New Workspace' });
  await form.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await form.locator('.start-more').click();
  expect(await unlike()).toEqual([]);

  await page.getByRole('link', { name: 'Settings' }).click();
  // The check's commands first (fix/settings-page), then a prompt in its folded group.
  await expect(page.locator('.checks-command').first()).toBeVisible();
  expect(await unlike()).toEqual([]);
  await page.getByRole('button', { name: /^Workspaces/ }).click();
  await page.getByRole('button', { name: 'Feature', exact: true }).click();
  await expect(page.locator('.settings-editor textarea')).toBeVisible();
  expect(await unlike()).toEqual([]);

  await page.goto(`${symbiote.url}nucleus`);
  // Its terminal (V50), drawn by xterm.js: its own look, not the page's.
  await expect(page.locator('.page.nucleus .agent-terminal .xterm-rows')).toContainText(
    'Fake Claude Code',
    POLL,
  );
  expect(await unlike()).toEqual([]);

  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/?view=graph`);
  await expect(page.locator('.react-flow__node').first()).toBeVisible(POLL);
  await page.keyboard.press('j');
  await expect(page.locator('.panel-title')).toBeVisible();
  expect(await unlike()).toEqual([]);
  // The Files page (V60): its switch, its rows, a fold.
  await page.keyboard.press('g');
  await expect(page.locator('.file-code .row').first()).toBeVisible(POLL);
  expect(await unlike()).toEqual([]);
});

// V37 (decision 246), as a Mac's since V119: a field's edge a hairline, the same under the pointer;
// the focus colour and a ring on focus; fields and selects one height; no resize grip: the goal fills
// its pane, and scrolls what does not fit.
test('text fields: a hairline, a ring on focus, one height; the goal fills its pane', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  const form = page.getByRole('region', { name: 'New Workspace' });
  const title = form.getByRole('textbox', { name: 'Title' });
  const goal = form.getByRole('textbox', { name: 'Goal' });
  await expect(title).toBeVisible();
  const style = (field: typeof title, property: string) =>
    field.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property);
  await page.mouse.move(0, 0);
  const rest = await style(goal, 'box-shadow');
  expect(rest).toMatch(/0px 0px 0px 1px inset$/);
  await goal.hover();
  expect(await style(goal, 'box-shadow')).toBe(rest);
  await title.focus();
  expect(await style(title, 'outline-style')).toBe('none');
  await expect.poll(() => style(title, 'box-shadow')).toContain('0px 0px 0px 3px');
  // A control's 28 px, whichever it is; the title, in larger text, 32.
  expect((await title.boundingBox())?.height).toBe(32);
  expect((await form.getByRole('textbox', { name: 'Branch name' }).boundingBox())?.height).toBe(28);
  for (const select of await form.getByRole('combobox').all()) {
    expect((await select.boundingBox())?.height).toBe(28);
  }
  expect(await style(goal, 'resize')).toBe('none');
  const height = (await goal.boundingBox())?.height ?? 0;
  expect(height).toBeGreaterThan(300);
  await goal.fill('A line.\n'.repeat(40));
  expect((await goal.boundingBox())?.height).toBe(height);
  expect(await goal.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
});

// V37: help behind a "?" on every page: hidden at rest, a tooltip on hover or focus, inside the
// window wherever its button is, the button described by it for screen readers.
test('help texts wait behind a "?": a tooltip on hover, inside the window', async ({ page }) => {
  symbiote = await serveWorkspaces();
  const inside = async (tip: ReturnType<Page['getByRole']>) => {
    const box = await tip.boundingBox();
    const view = page.viewportSize();
    expect(box && view).toBeTruthy();
    if (!box || !view) return;
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.y).toBeGreaterThanOrEqual(8);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width - 8);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height - 8);
  };
  const tip = page.getByRole('tooltip');

  // A diff's keys and how to read its canvas: behind the bar's "?", at the window's right edge.
  const [base, head] = symbiote.shas;
  await page.goto(`${symbiote.url}diff/${base}..${head}/?view=graph`);
  await expect(page.locator('.react-flow__node').first()).toBeVisible(POLL);
  await expect(page.getByText('next/previous')).toBeHidden();
  await expect(page.getByText('a group to show its symbols')).toBeHidden();
  const keys = page.getByRole('button', { name: 'This page’s keys' });
  await keys.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('next/previous');
  await expect(tip).toContainText('a group to show its symbols');
  await inside(tip);
  const described = await keys.getAttribute('aria-describedby');
  expect(await tip.getAttribute('id')).toBe(described);
  await page.mouse.move(700, 600);
  await expect(tip).toBeHidden();

  // Nucleus's: what it is, behind the "?" by its title.
  await page.goto(`${symbiote.url}nucleus`);
  await expect(page.getByRole('heading', { name: 'Nucleus' })).toBeVisible();
  await expect(page.getByText('changes no file')).toBeHidden();
  await page.getByRole('button', { name: 'About Nucleus' }).focus();
  await expect(tip).toContainText('changes no file');
  await inside(tip);
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
});

// V93 (decision 876), V116 (its branch), V119: a row of two lines, its sign beside both: the title, cut
// with "…", whole in its tip; the branch, cut the same way, and the state after it. The rows touch.
test('a row in the sidebar: the title cut with its tip whole, its branch and its state in one line, the rows touching (V93, V116, V119)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  const long = 'feature/add-a-half-function-with';
  for (const [title, branch] of [
    // Longer than a row of the sidenav's 400 px (fix/small-fixes; this one was cut at 260).
    ['Add a half function, with a test and its docs, and a note in the README on rounding', long],
    ['Add a double function', 'feature/add-a-double-function'],
  ] as const) {
    await page.getByRole('link', { name: 'New Workspace' }).click();
    const form = page.getByRole('region', { name: 'New Workspace' });
    await form.getByRole('textbox', { name: 'Title' }).fill(title);
    await form.getByRole('textbox', { name: 'Goal' }).fill('Half of a number.');
    await form.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
    // Started: the page goes, and the card is the workspace's, no longer the one starting.
    await expect(form).toBeHidden(POLL);
    await expect(
      page.locator(`.sidenav .workspace-row[data-branch="${branch}"]:not(.starting)`),
    ).toBeVisible(POLL);
  }
  const row = page.locator(`.sidenav .workspace-row[data-branch="${long}"]`);
  const next = page.locator('.sidenav .workspace-row[data-branch="feature/add-a-double-function"]');
  // Both working, so in one group: an agent not started yet was in another (fix-ci-green).
  for (const card of [row, next]) await expect(card).toContainText('Thinking', POLL);
  // The title on one line, cut at its end; the whole of it in the row's tip.
  const title = row.locator('.ws-row-title');
  expect(
    await title.evaluate((e) => [
      e.scrollWidth > e.clientWidth,
      getComputedStyle(e).textOverflow,
      e.getBoundingClientRect().height,
    ]),
  ).toEqual([true, 'ellipsis', 20]);
  await expect(row).toHaveAttribute('data-tip', /Add a half function, with a test and its docs/);
  // Under it, the branch, which gives way to the state at the line's end.
  const branch = row.locator('.ws-row-branch');
  await expect(branch).toHaveText(long);
  await expect(branch).toHaveCSS('text-overflow', 'ellipsis');
  const [rowBox, titleBox, branchBox, stateBox] = await Promise.all(
    [row, title, branch, row.locator('.ws-row-state')].map(
      async (part) => (await part.boundingBox())!,
    ),
  );
  expect(Math.round(branchBox!.y - (titleBox!.y + titleBox!.height))).toBe(0);
  expect([stateBox!.y, stateBox!.height]).toEqual([branchBox!.y, branchBox!.height]);
  expect(stateBox!.x).toBeGreaterThan(branchBox!.x + branchBox!.width);
  // 6 + 20 + 18 + 7: three lines and 70 px until V119.
  expect(Math.round(rowBox!.height)).toBe(51);
  // The next row of its group, right under it, once the rows stop moving: measured mid-move on
  // CI, 21 px over it (fix-ci-green).
  await expect
    .poll(async () => {
      const [above, below] = [await row.boundingBox(), await next.boundingBox()];
      return Math.round(below!.y - (above!.y + above!.height));
    })
    .toBe(0);
});

// V37, a segmented control in the toolbar since V119: Terminal, Thread and Brief, the picked one on a
// lifted piece of its own.
test("a workspace's views: the picked one lifted, every word readable in light", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await page.evaluate(() => localStorage.setItem('symbiote.viewer.theme', 'light'));
  await page.reload();
  await page.getByRole('link', { name: 'New Workspace' }).click();
  const form = page.getByRole('region', { name: 'New Workspace' });
  await form.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await form.getByRole('textbox', { name: 'Goal' }).fill('Half of a number.');
  await form.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  const tabs = page.getByRole('tablist', { name: 'Views' }).getByRole('tab');
  await expect(tabs).toHaveText(['Terminal', 'Thread', 'Brief'], POLL);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const [picked, ...others] = await tabs.evaluateAll((all) =>
    all.map((tab) => {
      const { backgroundColor, boxShadow, color } = getComputedStyle(tab);
      const [red = 255] = color.match(/\d+/g)?.map(Number) ?? [];
      return { ground: backgroundColor, lifted: boxShadow !== 'none', word: red };
    }),
  );
  expect(picked?.lifted).toBe(true);
  for (const other of others) {
    expect(other).toMatchObject({ ground: 'rgba(0, 0, 0, 0)', lifted: false });
  }
  // Dark words on light glass: its ground is over 200 of 255 whatever the picture (tokens.test).
  for (const { word } of [picked!, ...others]) expect(word).toBeLessThan(90);
});
