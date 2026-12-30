import { expect, test, type Page } from '@playwright/test';
import { moment, serveMoment } from './live-data.js';
import { normalMoment, serveNormalMoment } from './normal-live-data.js';
import { cutRings } from './rings.js';
import {
  serveCheckedBranch,
  serveNewRepository,
  serveWorkspaces,
  type Running,
  type RunningWorkspaces,
} from './symbiote.js';
import { collectTargets, crowded } from './targets.js';
import { done, FILES } from './to-check-data.js';

// WCAG 2.2's 2.5.8, level AA (V87b, decision 766): every button, link, field, tab, option and row a
// pointer can take is 24 × 24 px, or spaced so it cannot be missed for its neighbour. V85's 22 px
// rows and icon buttons failed it unseen; checked here on every page, at each text size.
let symbiote: RunningWorkspaces;
let checked: Running | undefined;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  (checked ?? symbiote).stop();
  checked = undefined;
  expect(errors).toEqual([]);
});

const POLL = { timeout: 15_000 };

/** The page's targets that fail 2.5.8, said per page (`expect.soft`: every page in one run). */
async function expectTargets(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  // What opens over the page unfolds from 96 % of its size (V119): measured once it is open.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
  const failing = crowded(await page.evaluate(collectTargets));
  expect.soft(failing, `${name}: targets under 24 px and too near another`).toEqual([]);
  // An open menu closes when the focus leaves it: its page's rings are read without it.
  if (await page.getByRole('menu').first().isVisible()) return;
  const cut = await page.evaluate(cutRings);
  expect.soft(cut, `${name}: controls whose focus ring is missing or cut`).toEqual([]);
}

/** A page of the shell, opened and checked once `ready` shows. */
async function visit(page: Page, name: string, path: string, ready: string) {
  await page.goto(`${symbiote.url}${path}`);
  await expect(page.locator(ready).first()).toBeVisible(POLL);
  await expectTargets(page, name);
}

test('a repository without a commit: Set Up and the pages that lead to it (NU11)', async ({
  page,
}) => {
  checked = await serveNewRepository();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [name, path, ready] of [
    ['Set Up', 'setup', '.setup-page .start-form'],
    ['the Overview', 'overview', '.nothing a.button'],
    ['Git', 'git', '.nothing a.button'],
    ['Issues', 'issues', '.nothing a.button'],
  ] as const) {
    await page.goto(`${checked.url}${path}`);
    await expect(page.locator(ready).first()).toBeVisible(POLL);
    await expectTargets(page, name);
  }
});

for (const size of ['default', 'compact', 'large'] as const) {
  test(`every page's targets are 24 px or spaced (WCAG 2.2, 2.5.8), the text ${size}`, async ({
    page,
  }) => {
    symbiote = await serveWorkspaces({ terminal: false });
    await page.addInitScript((size) => {
      try {
        localStorage.setItem('symbiote.viewer.text-size', size);
      } catch {
        // The default.
      }
    }, size);
    await page.setViewportSize({ width: 1440, height: 900 });

    await visit(page, 'the Overview', 'overview', '.page.overview .nothing');
    await visit(page, 'Git', 'git', '.commit');
    // The check knows a row by what it takes, not by a cursor (V119).
    const rows = (await page.evaluate(collectTargets)).filter((t) => t.name.includes('.commit'));
    expect(rows.length).toBeGreaterThan(0);
    // On its words: at the large text the row's middle is its ⋯ button.
    await page.locator('.commit-subject').nth(1).click();
    await expect(page.locator('.git-details')).toBeVisible(POLL);
    await expectTargets(page, 'Git, a commit picked');
    await page.locator('.commit').nth(1).click({ button: 'right' });
    await expect(page.getByRole('menu')).toBeVisible();
    await expectTargets(page, "Git, a commit's menu");
    await page.keyboard.press('Escape');

    await visit(page, 'New Workspace', 'start', '.start-brief');
    await visit(page, 'Nucleus', 'nucleus', '.page.nucleus .nothing');
    await visit(page, 'Skills', 'skills', '.skills-list');
    await visit(page, 'the Monitor', 'monitor', '.monitor-numbers');
    await visit(page, 'Issues', 'issues', '.issues-problem');
    await visit(page, 'Live', 'live', '.page.live .live-flow');
    await visit(page, 'History', 'workspace-history', '.history-none');
    await visit(page, 'Settings', 'settings', '.settings-list');
    await page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('button', { name: 'Appearance' })
      .click();
    await expect(page.getByRole('group', { name: 'Text size' })).toBeVisible();
    await expectTargets(page, "Settings' Appearance");

    // A workspace and its review.
    await page.goto(`${symbiote.url}start`);
    const start = page.getByRole('region', { name: 'New Workspace' });
    await start.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
    await start.getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
    await start.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
    await expect(start).toBeHidden();
    const branch = 'feature/add-a-half-function';
    // Its prompt reached it first: a report before it would end no turn (fix-ci-green).
    await expect(page.locator(`.workspace-row[data-branch="${branch}"]`)).toContainText(
      'Thinking',
      POLL,
    );
    symbiote.commit(
      branch,
      'src/half.ts',
      'export const half = (a: number) => a / 2;\n',
      'Add half',
    );
    symbiote.report(branch, 'Done: half() in src/half.ts.');
    const card = page.locator(`.workspace-row[data-branch="${branch}"]`);
    await expect(card).toContainText('Ready for review', POLL);
    // The Overview with a row to review: its action in the inbox (V91).
    await visit(page, 'the Overview, a review waiting', 'overview', '.inbox > .inbox-item');
    await visit(page, 'A workspace', `?branch=${encodeURIComponent(branch)}`, '.agent-capsule');
    const panel = page.getByRole('region', { name: `Workspace ${branch}` });
    await panel.getByRole('button', { name: 'Review', exact: true }).click();
    await expect(page.locator('.file-view')).toBeVisible(POLL);
    await expectTargets(page, "A workspace's review, Files");
    await page.goto(`${page.url().split('?')[0]}?view=graph`);
    await expect(page.getByRole('navigation', { name: 'Review' })).toBeVisible(POLL);
    await expect(page.locator('.react-flow__node').first()).toBeVisible(POLL);
    await expectTargets(page, "A workspace's review, Graph");
    // A symbol picked: the detail panel, "Show in the file" beside its code (V104, V119).
    await page.locator('.finding-row').first().click();
    await expect(page.getByRole('button', { name: 'Show in the file' })).toBeVisible(POLL);
    await expectTargets(page, "A workspace's review, a symbol picked");
    // What opens over it (V119).
    await page.getByRole('button', { name: 'Show', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Small map' })).toBeVisible();
    await expectTargets(page, "A workspace's review, what the graph shows");
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Finish Review…' }).click();
    await expect(page.getByRole('radio', { name: 'Approve' })).toBeVisible();
    await expectTargets(page, 'Finish Review');
  });
}

// V120: To Check, each kind of item and the comment on one.
for (const size of ['default', 'compact', 'large'] as const) {
  test(`To Check's targets are 24 px or spaced, the text ${size}`, async ({ page }) => {
    checked = await serveCheckedBranch(FILES, done());
    await page.addInitScript((size) => {
      try {
        localStorage.setItem('symbiote.viewer.text-size', size);
      } catch {
        // The default.
      }
    }, size);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${checked.url}review/agent/`);
    const row = (name: RegExp) =>
      page.getByRole('navigation', { name: 'To Check' }).getByRole('button', { name });
    await expect(page.locator('.check-rows mark')).toBeVisible(POLL);
    await expectTargets(page, 'To Check, a place');
    await row(/^Older tests/).click();
    await expectTargets(page, 'To Check, the older tests');
    await row(/^New tests/).click();
    await expectTargets(page, 'To Check, the new tests');
    await row(/^label/).click();
    await expect(page.getByRole('button', { name: 'Comment…' })).toBeEnabled();
    await page.getByRole('button', { name: 'Comment…' }).click();
    await page.getByRole('textbox', { name: 'Comment' }).fill('Use the plural rules.');
    await expectTargets(page, 'To Check, a comment written');
  });
}

// V112e: Live with its groups, a group picked and its card floating over the canvas (1175).
for (const size of ['default', 'compact', 'large'] as const) {
  test(`Live's targets are 24 px or spaced, a group picked, the text ${size}`, async ({ page }) => {
    symbiote = await serveWorkspaces({ terminal: false });
    await page.addInitScript((size) => {
      try {
        localStorage.setItem('symbiote.viewer.text-size', size);
      } catch {
        // The default.
      }
    }, size);
    await page.setViewportSize({ width: 1440, height: 900 });
    await serveMoment(page, moment('hv13b-151724'));
    await visit(page, 'Live', 'live', '.live-flow .live-group');
    await page.keyboard.press('j');
    await expect(page.locator('.live-over')).toBeVisible(POLL);
    await expectTargets(page, 'Live, a group picked');
  });
}

// V117c: normal mode's Live with its groups, a group picked and its card floating over the canvas.
for (const size of ['default', 'compact', 'large'] as const) {
  test(`normal mode's Live: targets 24 px or spaced, a group picked, the text ${size}`, async ({
    page,
  }) => {
    symbiote = await serveWorkspaces({ terminal: false });
    await page.addInitScript((size) => {
      try {
        localStorage.setItem('symbiote.viewer.text-size', size);
      } catch {
        // The default.
      }
    }, size);
    await page.setViewportSize({ width: 1440, height: 900 });
    await serveNormalMoment(page, normalMoment('merge'));
    await visit(page, 'Live', 'live', '.page.live .live-flow .live-group');
    await page.keyboard.press('j');
    await expect(page.locator('.live-over')).toBeVisible(POLL);
    await expectTargets(page, "Normal mode's Live, a group picked");
  });
}

// V89, V119: the terminal view's own parts (Split, the terminals' tabs, Focus, the foot under the
// terminal), with terminals, at the default and the large text.
for (const size of ['default', 'large'] as const) {
  test(`the terminal view's targets are 24 px or spaced, the text ${size}`, async ({ page }) => {
    symbiote = await serveWorkspaces();
    await page.addInitScript((size) => {
      try {
        localStorage.setItem('symbiote.viewer.text-size', size);
      } catch {
        // The default.
      }
    }, size);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${symbiote.url}git`);
    await page.evaluate(async () => {
      const response = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify({
          kind: 'feature',
          title: 'Targets',
          parts: { goal: 'Targets.' },
          branch: 'feature/targets',
          planFirst: false,
        }),
      });
      if (!response.ok) throw new Error(await response.text());
    });
    await visit(page, 'The terminal view', '?branch=feature%2Ftargets', '.agent-terminal');
    await page.getByRole('button', { name: 'Split' }).click();
    await expect(page.locator('.term-half')).toHaveCount(2, POLL);
    await expectTargets(page, 'Split');
    await page.getByRole('button', { name: 'More actions' }).click();
    await expectTargets(page, "The terminal view's menu");
    await page.getByRole('menuitemcheckbox', { name: 'Focus' }).click();
    await expect(page.locator('.inspector')).toHaveCount(0);
    await expectTargets(page, 'Split in Focus');
  });
}
