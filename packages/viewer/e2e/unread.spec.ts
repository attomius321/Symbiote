import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// V119: what a page says when its data cannot be read. One form on every page: what it is, why in
// the server's words, and Try Again, which reads it again. Until then "Retry" on some, no button
// on others, in three wordings.

let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await serveWorkspaces();
});

test.afterAll(() => symbiote.stop());

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

/** Answers what `reads` matches with an error, until `mend()`; counts how often it was asked. */
async function broken(page: Page, reads: RegExp, why: string) {
  const state = { asked: 0, whole: false };
  await page.route(reads, (route) => {
    state.asked++;
    return state.whole
      ? route.fallback()
      : route.fulfill({ status: 500, contentType: 'text/plain', body: why });
  });
  return { asked: () => state.asked, mend: () => (state.whole = true) };
}

for (const [path, reads, title] of [
  ['git', /\/api\/history\?/, 'The commits cannot be read'],
  ['skills', /\/api\/skills$/, 'The skills cannot be read'],
  ['monitor', /\/api\/monitor$/, 'The files cannot be read'],
  ['workspace-history', /\/api\/workspaces\/history/, 'The finished workspaces cannot be read'],
  ['start', /\/api\/workspaces\/options/, 'What a workspace needs cannot be read'],
] as const) {
  test(`/${path}: “${title}”, why, and Try Again reads it`, async ({ page }) => {
    const { asked, mend } = await broken(page, reads, 'the disk is not there');
    await page.goto(`${symbiote.url}${path}`);
    const failed = page.getByRole('main').getByRole('alert');
    const again = failed.getByRole('button', { name: 'Try Again', exact: true });
    await expect(failed.getByRole('heading')).toHaveText(title);
    await expect(failed).toContainText('the disk is not there');
    const before = asked();
    await again.click();
    await expect.poll(asked).toBeGreaterThan(before);
    mend();
    // A page may read it again by itself meanwhile (History, as the workspaces change).
    await expect(async () => {
      if ((await failed.count()) > 0) await again.click({ timeout: 1000 });
      await expect(failed).toHaveCount(0, { timeout: 1000 });
    }).toPass();
  });
}

test('while Symbiote does not answer, a page says that it reads, never what it does not know', async ({
  page,
}) => {
  await broken(page, /\/api\/(events|workspaces|reviews|merges|nucleus)/, 'gone');
  await page.goto(symbiote.url);
  await expect(page.getByText('Reading the workspaces…')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Working' })).toHaveText(
    'WorkingReading the agents…',
  );
  await page.goto(`${symbiote.url}nucleus`);
  await expect(page.getByRole('main').getByText('Reading Nucleus…')).toBeVisible();
});

const WORKSPACES = /\/api\/(events|workspaces|reviews|merges|nucleus|scribe|hive)/;

for (const [name, path, reads] of [
  ['the Overview', '', /\/api\/(status|refs)$/],
  ['Live', 'live', WORKSPACES],
  ['Nucleus', 'nucleus', WORKSPACES],
  ['Git', 'git', /\/api\/history\?/],
  ['the Monitor', 'monitor', /\/api\/monitor$/],
  ['History', 'workspace-history', /\/api\/workspaces\/history/],
] as const) {
  test(`${name}: the title stands where it stays while the line under it is read`, async ({
    page,
  }) => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route(reads, async (route) => {
      await answered;
      await route.fallback();
    });
    await page.goto(`${symbiote.url}${path}`);
    const title = page.locator('.page-head h1');
    const line = page.locator('.page-head .page-line');
    await expect(title).toBeVisible();
    await expect(line).not.toHaveText(/\S/);
    const top = () => title.evaluate((h1) => h1.getBoundingClientRect().top);
    const before = await top();
    answer();
    await expect(line).toHaveText(/\S/);
    expect(await top()).toBe(before);
  });
}

test('Settings: what a form’s foot says starts where the note over it does', async ({ page }) => {
  await broken(page, /\/api\/skills$/, 'the disk is not there');
  await page.goto(`${symbiote.url}settings?prompt=skill-library`);
  const said = page.getByRole('main').locator('.settings-notice');
  await expect(said).toContainText('The library could not be read: the disk is not there');
  const left = (words: Locator) =>
    words.evaluate((element) => Math.round(element.getBoundingClientRect().left));
  expect(await left(said)).toBe(await left(page.locator('.group-note').first()));
});
