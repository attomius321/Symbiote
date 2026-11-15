import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { fakeForge, type FakeForge, type FakeForgeKind } from '../../forge/test/fake-forge.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// HV13a: the label watch. A real `symbiote view` whose `origin` names GitHub or GitLab and whose
// API is the fake forge, Hive on: Hive's runner reads the issues labelled `symbiote`, lets in one
// a maintainer labelled and leaves out one its author labelled through a form, and the Issues page
// says which and why. Settings sets the watch, its label and how often, and says why it cannot
// read GitLab without a token. Nothing leaves the machine.
let symbiote: RunningWorkspaces | undefined;
let forge: FakeForge | undefined;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(async () => {
  symbiote?.stop();
  symbiote = undefined;
  await forge?.close_();
  forge = undefined;
  expect(errors).toEqual([]);
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const post = (page: Page, address: string, body: unknown) =>
  page.evaluate(
    async ({ address, body }) => {
      const response = await fetch(address, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
    },
    { address, body },
  );
const LABEL = [{ name: 'symbiote', color: '7c68fc' }];

/** `symbiote view` with `origin` on the fake forge of `kind`: #1 a maintainer's, #2 a form's. */
async function serve(kind: FakeForgeKind, token = true) {
  forge = await fakeForge(kind);
  forge.access = { maintainer: 'write' };
  forge.issues.push(
    {
      number: 1,
      title: 'The search ignores case',
      body: 'Foo misses foo.',
      state: 'open',
      author: 'grace',
      labels: LABEL,
      labelledBy: { symbiote: { login: 'maintainer', at: '2026-11-15T08:00:00Z' } },
      updated: '2026-11-15T09:00:00Z',
    },
    {
      number: 2,
      title: 'Please add dark mode',
      body: 'From the form.',
      state: 'open',
      author: 'kurath',
      labels: LABEL,
      updated: '2026-11-15T09:30:00Z',
    },
  );
  const running = await serveWorkspaces({
    env:
      kind === 'github'
        ? { GITHUB_API_URL: forge.url, GITHUB_TOKEN: token ? 'ghp_fake' : '', GH_TOKEN: '' }
        : { GITLAB_API_URL: forge.url, GITLAB_TOKEN: token ? 'glpat-fake' : '' },
  });
  symbiote = running;
  git(running.repo, 'remote', 'set-url', 'origin', `https://${kind}.com/acme/app.git`);
  return running;
}

const watchGroup = (page: Page) => page.getByRole('group', { name: 'Label watch', exact: true });

test('Settings: the watch on, its label and how often; Hive off pauses it', async ({ page }) => {
  const running = await serve('github');
  await page.goto(`${running.url}settings?prompt=hive-mode`);
  const watch = watchGroup(page);
  await expect(watch.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
  await expect(watch).toContainText(
    'Off: an issue comes in only through Start in Hive or Nucleus.',
  );

  const label = page.getByRole('group', { name: 'Watched label', exact: true });
  await label.getByRole('textbox').fill('hive');
  await label.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toContainText('Saved. The label watch is off.');
  await page
    .getByRole('group', { name: 'Read every', exact: true })
    .getByRole('combobox')
    .selectOption({ label: '5 min' });
  await watch.getByRole('button', { name: 'On' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Saved. Hive reads issues labelled hive every 5 min once it is on.',
  );
  await expect(watch).toContainText('Paused');
  await expect(watch).toContainText('Paused while Hive is off: nothing is read until it is on.');
  const config = JSON.parse(
    readFileSync(join(running.repo, 'symbiote', 'config.json'), 'utf8'),
  ) as {
    hive: { issues: { watch: unknown } };
  };
  expect(config.hive.issues.watch).toEqual({ label: 'hive', every: 300, on: true });

  // One of Hive's own labels is refused, with why.
  await label.getByRole('textbox').fill('symbiote: working');
  await label.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toContainText('is one of the labels Hive sets itself');
});

test('GitLab without a token: Settings says why the watch cannot read', async ({ page }) => {
  const running = await serve('gitlab', false);
  await page.goto(`${running.url}settings?prompt=hive-mode`);
  const watch = watchGroup(page);
  await expect(watch).toContainText('Cannot read');
  await expect(watch).toContainText(
    'GitLab says who set a label only with a token: set GITLAB_TOKEN (a personal or project access token with api scope). The watch stays off until one is set.',
  );
});

for (const kind of ['github', 'gitlab'] as const) {
  test(`${kind}: Hive on, a maintainer's label let in, a form's left out, on the Issues page`, async ({
    page,
  }) => {
    const running = await serve(kind);
    await page.goto(`${running.url}git`);
    await post(page, '/api/hive/watch', { on: true });
    await post(page, '/api/hive', { on: true });
    // Hive's runner reads at its first tick once Hive is on.
    await expect
      .poll(
        async () =>
          (
            (await (await page.request.get(`${running.url}api/issues/watch`)).json()) as {
              verdicts: unknown[];
            }
          ).verdicts.length,
        { timeout: 20_000 },
      )
      .toBe(2);
    await page.goto(`${running.url}issues?number=2`);
    const rows = page.locator('.issues-row');
    await expect(rows.filter({ hasText: '#1' })).toContainText('Let in');
    await expect(rows.filter({ hasText: '#2' })).toContainText('Left out');
    await expect(page.locator('.issues-watched')).toContainText(
      'Left out by the label watch: kurath (no access) labelled it symbiote, without write access.',
    );
    await rows.filter({ hasText: '#1' }).click();
    await expect(page.locator('.issues-watched')).toContainText(
      `Let in by the label watch: maintainer (${kind === 'github' ? 'write' : 'developer'}) labelled it symbiote.`,
    );
    // Recorded once, whatever the ticks since.
    const lines = readFileSync(join(running.repo, 'symbiote', 'issues', '2.jsonl'), 'utf8')
      .trim()
      .split('\n');
    expect(lines.map((line) => (JSON.parse(line) as { event: string }).event)).toEqual([
      'left-out',
    ]);
  });
}
