import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveCommits, type RunningCommits } from './symbiote.js';

// Every side panel's width before the person drags it (fix/small-fixes): the sidenav 400 px where
// the main area keeps 1,100 px, each other side panel and side card 40 px wider than before.
// Measured in the person's window, 2560 × 1440 at 100 %, where nothing narrows them. The diff's
// sidebar and detail panel: resize.spec.ts; a workspace's changes: panels.spec.ts; Issues' list:
// issues.spec.ts; the skill's checks: skills.spec.ts; Live's details card: live-card.spec.ts.
let symbiote: RunningCommits;
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  symbiote = await serveCommits();
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 2560, height: 1440 });
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const width = (locator: Locator) =>
  locator.evaluate((el) => Math.round(el.getBoundingClientRect().width));
const sidenav = (page: Page) => page.getByRole('complementary', { name: 'Pages and workspaces' });

test('the sidenav is 400 px at first where the main area keeps 1,100 px; the drawer 400 too', async ({
  page,
}) => {
  await page.goto(`${symbiote.url}git`);
  await expect(page.locator('.commit').first()).toBeVisible();
  expect(await width(sidenav(page))).toBe(400);
  const handle = page.getByRole('separator', { name: 'Resize sidebar' });
  await handle.focus();
  await expect(handle).toHaveAttribute('aria-valuenow', '400');

  // A smaller window keeps the main area 1,100 px wide, the width its pages are laid out for:
  // 400 px from 1,500, 340 at 1,440, never under 260.
  for (const [window, first] of [
    [1500, 400],
    [1440, 340],
    [1280, 260],
  ] as const) {
    await page.setViewportSize({ width: window, height: 900 });
    await expect.poll(() => width(sidenav(page)), `at ${window} px`).toBe(first);
  }

  // Under 900 px the sidenav is a drawer over the page: 400 px, or 85 % of a phone's width.
  await page.setViewportSize({ width: 800, height: 900 });
  await page.getByRole('button', { name: 'Open the sidenav' }).click();
  await expect.poll(() => width(sidenav(page))).toBe(400);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => width(sidenav(page))).toBe(Math.round(390 * 0.85));
});

test("Git's branches and a commit's details", async ({ page }) => {
  await page.goto(`${symbiote.url}git`);
  const branches = page.getByRole('complementary', { name: 'Branches' });
  await expect(branches.locator('.branches-branch').first()).toBeVisible();
  expect(await width(branches)).toBe(300);
  await page.locator('.commit', { hasText: 'Add cube' }).click();
  await expect(page.locator('.git-details')).toBeVisible();
  expect(await width(page.locator('.git-details'))).toBe(400);
});

test("Settings' list, Skills' list and the Overview's second column", async ({ page }) => {
  await page.goto(`${symbiote.url}settings`);
  const settings = page.getByRole('navigation', { name: 'Settings' });
  await expect(settings).toBeVisible();
  expect(await width(settings)).toBe(310);

  await page.goto(`${symbiote.url}skills`);
  const skills = page.getByRole('navigation', { name: 'Skills' });
  await expect(skills).toBeVisible();
  expect(await width(skills)).toBe(320);

  await page.goto(`${symbiote.url}overview`);
  const second = page.locator('.overview-col + .overview-col');
  await expect(second).toBeVisible();
  expect(await width(second)).toBe(380);
});

test("the Monitor's list", async ({ page }) => {
  await page.goto(`${symbiote.url}monitor`);
  await expect(page.locator('.monitor-side')).toBeVisible();
  expect(await width(page.locator('.monitor-side'))).toBe(400);
});
