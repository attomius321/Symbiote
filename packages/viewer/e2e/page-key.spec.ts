import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveCommits, type RunningCommits } from './symbiote.js';
import { startComparing } from './git-page.js';

// SC1 (decision 930): the page writes with the key it traded the opened address's token for. A
// tab opened on the bare address (a bookmark, a second browser) reads, and says "Open from
// Symbiote" instead of writing. These specs send no key of their own, as a browser holds none.
test.use({ extraHTTPHeaders: {} });

let symbiote: RunningCommits;

test.beforeAll(async () => {
  symbiote = await serveCommits();
});

test.afterAll(() => symbiote.stop());

const notice = (page: Page) => page.getByRole('alert').filter({ hasText: 'Open from Symbiote' });
/** What an act refused for want of the key says in its own place. */
const REFUSED = 'It could not be kept: This page can only read';

/** Compares "Add half" with its parent: a write (`POST /api/diffs`). */
async function compare(page: Page): Promise<void> {
  await startComparing(page);
  await page.locator('.commit', { hasText: 'Add half' }).click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
}

test('a tab opened on the bare address reads; its first write says Open from Symbiote', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${symbiote.url}git`);
  // It reads: the commits are there.
  await expect(page.locator('.commit')).toHaveCount(7);
  await expect(notice(page)).toBeVisible();
  await notice(page).getByRole('button', { name: 'Close' }).click();
  await expect(notice(page)).toHaveCount(0);

  // Its first write is refused for want of the key, and said; the page stays where it was.
  const refused = page.waitForResponse((r) => r.url().endsWith('/api/diffs'));
  await compare(page);
  expect((await refused).status()).toBe(403);
  await expect(notice(page)).toBeVisible();
  await expect(page).toHaveURL(`${symbiote.url}git`);

  // The Confirm's asks are the page's too.
  expect((await page.request.get(`${symbiote.url}api/mcp/asks`)).status()).toBe(403);

  // Open Again: symbiote view opens or prints a fresh address itself; this tab is told where.
  await notice(page).getByRole('button', { name: 'Open Again', exact: true }).click();
  await expect(notice(page)).toContainText('A new address is open in your browser');
  expect(errors).toEqual([]);
});

// V119, decision 1264: one place for what Symbiote says. It stood at the bottom right, over a
// page's last rows and its buttons.
for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`it stands with the other notifications, over none of them (${width} px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`${symbiote.url}git`);
    await expect(notice(page)).toBeVisible();
    /** Where it stands, once it has unfolded. */
    const box = async (of: Locator) => {
      await of.evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished)),
      );
      const { x, y, width: wide, height: high } = (await of.boundingBox())!;
      return { left: x, top: y, right: x + wide, bottom: y + high };
    };
    const key = page.locator('.notice', { hasText: 'This page can read' });
    const before = await box(key);
    const bar = await box(page.locator('.page-head').first());
    expect(before.top).toBeGreaterThanOrEqual(bar.bottom);
    expect(before.top).toBeLessThan(bar.bottom + 60);
    expect(before.right).toBe(width - 12);
    expect(before.left).toBe(width - 12 - 360);

    // A background picked in ⌘K is not kept, for want of the key: said under it, and it stays put.
    await page.keyboard.press('Control+k');
    await page.keyboard.type('background');
    await page.keyboard.press('Enter');
    await page.keyboard.type('dunes');
    await page.keyboard.press('Enter');
    const other = page.locator('.notice', { hasText: REFUSED });
    await expect(other).toBeVisible();
    expect(await box(key)).toEqual(before);
    const under = await box(other);
    expect(under.top).toBe(before.bottom + 8);
    expect([under.left, under.right]).toEqual([before.left, before.right]);
  });
}

test('the address Symbiote opens writes: its token traded once, then gone from it', async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const address = (await symbiote.freshAddress()).replace('#', 'git#');
  await page.goto(address);
  await expect(page.locator('.commit')).toHaveCount(7);
  // Out of the address at once: not shown, not kept in the history.
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await compare(page);
  await expect(page).toHaveURL(/\/diff\/[0-9a-f]{40}\.\.[0-9a-f]{40}\/$/);
  // A reload keeps the key: it was kept in this origin's storage.
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit')).toHaveCount(7);
  await expect(notice(page)).toHaveCount(0);

  // The same address in another browser: its token was used, so it reads only.
  const other = await browser.newContext();
  try {
    const second = await other.newPage();
    await second.goto(address);
    await expect(second.locator('.commit')).toHaveCount(7);
    await expect(notice(second)).toBeVisible();
  } finally {
    await other.close();
  }
  expect(errors).toEqual([]);
});
