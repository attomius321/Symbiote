import { rmSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// V115: the sidenav's Refresh reads the workspaces, reviews, merges, Nucleus and Scribe again, now.
// What it is for: a change on disk that nothing tells the stream of (a worktree removed in a
// terminal, an agent's state with no hook) waits for the stream's safety read, a minute later.

let running: RunningWorkspaces | undefined;
const errors: string[] = [];

test.afterEach(() => {
  running?.stop();
  running = undefined;
  expect(errors).toEqual([]);
});

const BRANCH = 'feature/add-a-half-function';
const POLL = { timeout: 15_000 };
const row = (page: Page) => page.locator(`.sidenav .workspace-row[data-branch="${BRANCH}"]`);
const refresh = (page: Page) =>
  page
    .getByRole('region', { name: 'Workspaces' })
    .getByRole('button', { name: 'Refresh the workspaces' });

/** Starts the workspace through the page's API, as Start does; its worktree's folder. */
async function startOne(page: Page): Promise<string> {
  return page.evaluate(async (branch) => {
    const started = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({
        kind: 'feature',
        title: 'Add a half function',
        parts: { goal: 'Add a half function.' },
        branch,
        planFirst: false,
      }),
    });
    if (!started.ok) throw new Error(await started.text());
    const list = (await (await fetch('/api/workspaces')).json()) as {
      workspaces: { branch: string; worktree: { path: string } }[];
    };
    const found = list.workspaces.find((w) => w.branch === branch);
    if (!found) throw new Error(`no ${branch}`);
    return found.worktree.path;
  }, BRANCH);
}

test('Refresh shows a worktree removed outside Symbiote, which nothing pushed (V115)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  page.on('pageerror', (error) => errors.push(error.message));
  const symbiote = await serveWorkspaces();
  running = symbiote;
  await page.goto(`${symbiote.url}git`);
  const worktree = await startOne(page);
  symbiote.session(BRANCH, { state: 'done' });
  await page.goto(`${symbiote.url}overview`);
  await expect(row(page)).toContainText('Finished', POLL);
  await expect(refresh(page)).toBeVisible();

  // Removed as a terminal would: no record, ref or hook changes, so the stream is told nothing.
  rmSync(worktree, { recursive: true, force: true });
  await page.waitForTimeout(3_000);
  await expect(row(page)).not.toContainText('Worktree gone');

  await refresh(page).click();
  await expect(row(page)).toContainText('Worktree gone', { timeout: 5_000 });
  // Done: said, then back to the button as it was.
  await expect(refresh(page)).toHaveAttribute('data-state', 'done');
  await expect(refresh(page)).toHaveAttribute('data-state', 'idle', { timeout: 5_000 });
});

test("Refresh shows an agent's new state that no hook told (V115)", async ({ page }) => {
  test.setTimeout(90_000);
  page.on('pageerror', (error) => errors.push(error.message));
  const symbiote = await serveWorkspaces();
  running = symbiote;
  await page.goto(`${symbiote.url}git`);
  await startOne(page);
  symbiote.session(BRANCH, { state: 'done' });
  await page.goto(`${symbiote.url}overview`);
  await expect(row(page)).toContainText('Finished', POLL);
  // Quiet first: the start's reads (Claude Code's list every 5 s while its agent was live, and
  // 0.5 s after its hook) are over.
  await page.waitForTimeout(6_000);

  // Claude Code's list says it waits on the person; no hook ran, no agent was live to read it for.
  symbiote.session(BRANCH, { state: 'blocked', waitingFor: 'permission prompt' });
  await page.waitForTimeout(3_000);
  await expect(row(page)).toContainText('Finished');

  await refresh(page).click();
  await expect(row(page)).not.toContainText('Finished', { timeout: 5_000 });
});

test('Refresh turns while it reads, and says so when Symbiote does not answer (V115)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  page.on('pageerror', (error) => errors.push(error.message));
  const symbiote = await serveWorkspaces();
  running = symbiote;
  await page.goto(`${symbiote.url}git`);
  await startOne(page);
  await page.goto(`${symbiote.url}overview`);
  await expect(row(page)).toBeVisible(POLL);

  // Held, then failed: the turning arc while it waits, the words once it failed.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/events/refresh', async (route) => {
    await held;
    await route.abort('connectionrefused');
  });
  await page.route('**/api/workspaces', async (route) => {
    await held;
    await route.abort('connectionrefused');
  });
  await refresh(page).click();
  await expect(refresh(page)).toHaveAttribute('data-state', 'reading');
  await expect(refresh(page)).toHaveAttribute('aria-busy', 'true');
  await expect(refresh(page).locator('.icon.spin')).toBeVisible();
  release();
  await expect(refresh(page)).toHaveAttribute('data-state', 'failed');
  // Polled (no stream), the sidenav's own line says it: "Symbiote does not answer".
  await expect(page.getByRole('region', { name: 'Workspaces' })).toContainText(
    /Symbiote (did|does) not answer/,
  );
  // What was read stays.
  await expect(row(page)).toBeVisible();

  // Answered again: the words go.
  await page.unroute('**/api/events/refresh');
  await page.unroute('**/api/workspaces');
  await refresh(page).click();
  await expect(refresh(page)).toHaveAttribute('data-state', 'done');
  await expect(page.getByRole('region', { name: 'Workspaces' })).not.toContainText(
    /Symbiote (did|does) not answer/,
  );
});
