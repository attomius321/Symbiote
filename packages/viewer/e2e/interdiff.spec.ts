import { expect, test, type Page } from '@playwright/test';
import { expectShown, setShown, showSide } from './review-page.js';
import { graphPage, fixtureFile, servePullRequest, type RunningPullRequest } from './symbiote.js';

// Review a pull request, then a new push arrives: what was reviewed and still the same stays
// reviewed, what changed is flagged, and comments stay on their lines.
let symbiote: RunningPullRequest;

test.beforeAll(async () => {
  symbiote = await servePullRequest('detectors');
});

test.afterAll(() => symbiote.stop());

const saved = (page: Page, name: 'review' | 'drafts') =>
  page.waitForResponse(
    (r) => r.url().endsWith(`/api/state/${name}`) && r.request().method() === 'PUT',
  );

test('keeps the review across a new push and flags what changed', async ({ page }) => {
  await page.goto(graphPage(symbiote.url));
  await showSide(page, 'Changes');
  for (const name of ['perimeter', 'Canvas.clear']) {
    const write = saved(page, 'review');
    await page.getByLabel(`Mark ${name} reviewed`).check();
    await write;
  }
  await page.locator('.list-link', { hasText: 'volume' }).click();
  const panel = page.getByRole('complementary', { name: 'Symbol detail' });
  await expect(panel.locator('.comment-on')).toHaveText('on line 15');
  await panel.getByLabel('Comment').fill('Cube only?');
  const write = saved(page, 'drafts');
  await panel.getByRole('button', { name: 'Add comment' }).click();
  await write;

  // The author adds a header comment (everything moves down a line) and rewrites perimeter.
  const shapes = fixtureFile('detectors', 'src/shapes.ts');
  await symbiote.push({
    'src/shapes.ts': `// Shapes and tools.\n${shapes.replace('shape.size * 4', '4 * shape.size')}`,
  });

  // A new run is a new origin: the state comes from the CLI's cache, not the browser.
  await page.goto(graphPage(symbiote.url));
  await showSide(page, 'Changes');
  await expect(page.locator('.stale-note')).toHaveText('1 symbol changed since you reviewed it');
  await expect(page.locator('.list-item', { hasText: 'perimeter' })).toHaveClass(/stale/);
  await expect(page.getByLabel('Mark perimeter reviewed')).not.toBeChecked();
  await expect(page.getByLabel('Mark Canvas.clear reviewed')).toBeChecked();

  await showSide(page, 'Files');
  const draft = page.getByRole('button', { name: 'Your comment on volume' });
  await expect(draft).toHaveText('Cube only?');
  await expect(draft).toHaveAttribute('data-tip', 'On volume, line 16');
});

test('opened with --since, walks only what changed since the previous push', async ({ page }) => {
  // A third push rewrites volume; open it compared with the second.
  const shapes = fixtureFile('detectors', 'src/shapes.ts')
    .replace('shape.size * 4', '4 * shape.size')
    .replace('shape.size ** 3', 'shape.size * shape.size * shape.size');
  await symbiote.push({ 'src/shapes.ts': `// Shapes and tools.\n${shapes}` }, { since: true });

  await page.goto(graphPage(symbiote.url));
  const only = /Only changes since [0-9a-f]{7}/;
  await expectShown(page, only, true);
  // The facts say how it compares, once the finding the page opens on (V109) is let go.
  await page.keyboard.press('Escape');
  await expect(page.locator('.chip-since')).toHaveText('1 updated, 7 the same');
  await showSide(page, 'Changes');
  await expect(page.locator('.list-link')).toHaveText(['volume']);
  await page.keyboard.press('j');
  await expect(page.locator('.panel-title')).toHaveText('volume');
  await expect(page.locator('.panel-about')).toContainText('Updated since');

  // The list says that it leaves the rest out, and shows it (V119: the box is in a menu).
  const note = page.locator('.since-note');
  await expect(note).toHaveText(/^Only what changed since [0-9a-f]{7} Show everything$/);
  await note.getByRole('button', { name: 'Show everything' }).click();
  await expect(page.locator('.list-link')).toHaveCount(8);
  await expect(note).toHaveCount(0);
  await expectShown(page, only, false);
  await setShown(page, only, true);
  await expect(page.locator('.list-link')).toHaveText(['volume']);
});
