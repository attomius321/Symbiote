import { expect, test } from '@playwright/test';
import { showSide } from './review-page.js';
import { graphPage, servePullRequest, wholeFirst, type RunningPullRequest } from './symbiote.js';

// `symbiote pr 7 --plugin angular` on the fixture with fake Angular libraries in its node_modules:
// a field read only through a library pipe (`@if (org$ | await; as org)`) is a use. Since V118 the
// libraries' exports are not drawn (decision 1249).
let symbiote: RunningPullRequest;
const errors: string[] = [];

test.beforeAll(async () => {
  symbiote = await servePullRequest('packages/plugin-angular/test/fixtures/libraries', [
    '--plugin',
    'angular',
  ]);
});

test.afterAll(() => symbiote.stop());

test.beforeEach(async ({ page }) => {
  // The whole change first (V109): this spec starts from it, not from the riskiest finding.
  await wholeFirst(page);
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(graphPage(symbiote.url));
  await expect(page.locator('.react-flow__node-symbol').first()).toBeVisible();
});

test.afterEach(() => expect(errors).toEqual([]));

test("draws a template's own code, not its libraries' exports (V118, decision 1249)", async ({
  page,
}) => {
  // The graph holds the library components, directives and pipes the template uses (the plugin's
  // tests say which); the canvas draws only the repository's code, so no package box, and the
  // template's unchanged library uses are no reviewer's question (D2c's decision 2).
  await expect(page.locator('.react-flow__node-file')).not.toHaveCount(0);
  await expect(page.locator('.react-flow__node[data-id^="group:package:"]')).toHaveCount(0);
  await expect(page.locator('.react-flow__node-symbol.tone-external')).toHaveCount(0);

  await showSide(page, 'Files');
  await expect(
    page.locator('.finding-row', {
      hasText: 'Organization.name was removed but is still used by 1 symbol: org.component.html',
    }),
  ).toHaveAttribute('data-tip', 'removed-still-referenced');
});
