import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, type Reply } from '../../forge/test/mock-api.js';
import { serveNewRepository } from './symbiote.js';

// A new project set up from the app (NU11): a repository without a commit, from each page's dead end
// to its first commit, a GitHub repository (a fake one) and the push (to a bare repository).
const cleanups: (() => unknown)[] = [];
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(async () => {
  for (const clean of cleanups.splice(0)) await clean();
  expect(errors).toEqual([]);
});

const FILES = {
  'README.md': '# Atlas\n',
  'src/index.ts': 'export const one = 1;\n',
  '.env': 'TOKEN=1\n',
  'node_modules/left/index.js': 'module.exports = 1;\n',
};
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const setupPage = (page: Page) => page.getByRole('region', { name: 'Set Up Project' });

/** A GitHub whose new repositories are all one bare repository here. */
async function github(make?: (name: string) => Reply | undefined) {
  const at = mkdtempSync(join(tmpdir(), 'symbiote-e2e-origin-'));
  execFileSync('git', ['init', '-q', '--bare', '--initial-branch=main', at]);
  const api = await mockApi({
    'GET /user': { body: { login: 'ada' }, headers: { 'x-oauth-scopes': 'repo' } },
    'POST /user/repos': ({ body }) => {
      const { name, private: hidden } = body as { name: string; private: boolean };
      return (
        make?.(name) ?? {
          status: 201,
          body: {
            full_name: `ada/${name}`,
            html_url: `https://github.com/ada/${name}`,
            ssh_url: at,
            clone_url: at,
            private: hidden,
          },
        }
      );
    },
  });
  cleanups.push(api.close, () => rmSync(at, { recursive: true, force: true }));
  return { api, at, env: { GITHUB_API_URL: api.url, GITHUB_TOKEN: 'ghp_fake', GH_TOKEN: '' } };
}

async function fresh(options: Parameters<typeof serveNewRepository>[0] = { files: FILES }) {
  const symbiote = await serveNewRepository(options);
  cleanups.push(() => symbiote.stop());
  return symbiote;
}

test('every page without a commit leads to Set Up Project', async ({ page }) => {
  const symbiote = await fresh();
  for (const path of ['overview', 'start', 'git', 'monitor', 'issues']) {
    await page.goto(`${symbiote.url}${path}`);
    const link = page.locator('.panes').getByRole('link', { name: 'Set Up Project' });
    await expect(link, path).toBeVisible();
    // One filled button a view.
    await expect(page.locator('.page .button:not(.secondary):visible'), path).toHaveCount(1);
  }
  await page.locator('.panes').getByRole('link', { name: 'Set Up Project' }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(setupPage(page)).toBeVisible();
  await expect(page).toHaveTitle(/^Set Up Project · /);
});

test('the first commit alone, what stays out of it said first; a workspace can start then', async ({
  page,
}) => {
  const { env, api } = await github();
  const symbiote = await fresh({ files: FILES, env });
  await page.goto(`${symbiote.url}setup`);
  const left = page.getByRole('region', { name: 'Left out' });
  await expect(left).toContainText('.env');
  await expect(left).toContainText('May hold a secret');
  await expect(left).toContainText('node_modules');
  await expect(page.getByRole('region', { name: '3 files' }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByText('Commits 3 files on main. Nothing leaves')).toBeVisible();
  expect(git(symbiote.repo, 'status', '--porcelain', '--untracked-files=all')).toContain('?? .env');

  await page.getByRole('textbox', { name: 'Message' }).fill('Start here');
  await button(page, 'Make First Commit').click();
  await expect(page.getByRole('heading', { name: 'main has its first commit' })).toBeVisible();
  expect(git(symbiote.repo, 'log', '--format=%s')).toBe('Start here');
  expect(git(symbiote.repo, 'ls-files').split('\n')).toEqual([
    '.gitignore',
    'README.md',
    'src/index.ts',
  ]);
  expect(git(symbiote.repo, 'status', '--porcelain')).toBe('');
  expect(api.requests.filter((request) => request.method === 'POST')).toEqual([]);

  await page.goto(`${symbiote.url}overview`);
  await page.locator('.panes').getByRole('button', { name: 'New Workspace' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeVisible();
});

test('the commit, a private repository and the push, in one press', async ({ page }) => {
  const { env, api, at } = await github();
  const symbiote = await fresh({ files: FILES, env });
  await page.goto(`${symbiote.url}setup`);
  await page.getByRole('switch', { name: 'Make a repository' }).click();
  const name = page.getByRole('textbox', { name: 'Name' });
  await name.fill('a b');
  await expect(button(page, 'Set Up Project')).toBeDisabled();
  await expect(page.getByText('A name has letters, digits')).toBeVisible();
  await name.fill('atlas');
  await expect(
    page.getByText('makes the private repository ada/atlas on GitHub as origin, and pushes main'),
  ).toBeVisible();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('heading', { name: / Is Set Up$/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ada/atlas' })).toHaveAttribute(
    'href',
    'https://github.com/ada/atlas',
  );
  await expect(page.getByText('Pushed to origin/main')).toBeVisible();
  const [made] = api.requests.filter((request) => request.method === 'POST');
  expect(made?.body).toMatchObject({ name: 'atlas', private: true });
  expect(git(at, 'rev-parse', 'main')).toBe(git(symbiote.repo, 'rev-parse', 'HEAD'));
  await button(page, 'New Workspace').click();
  await expect(page).toHaveURL(/\/start$/);
});

test('a name GitHub has already: the commit stays, and the rest is asked again', async ({
  page,
}) => {
  const { env } = await github((name) =>
    name === 'taken'
      ? {
          status: 422,
          body: {
            message: 'Repository creation failed.',
            errors: [{ message: 'name already exists on this account' }],
          },
        }
      : undefined,
  );
  const symbiote = await fresh({ files: FILES, env });
  await page.goto(`${symbiote.url}setup`);
  await page.getByRole('switch', { name: 'Make a repository' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('taken');
  await button(page, 'Set Up Project').click();
  await expect(page.getByRole('alert')).toContainText('The GitHub repository was not made');
  await expect(page.getByRole('alert')).toContainText('name already exists on this account');
  await expect(page.getByRole('heading', { name: 'main has its first commit' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Name' }).fill('atlas');
  await button(page, 'Make Repository').click();
  await expect(page.getByRole('heading', { name: / Is Set Up$/ })).toBeVisible();
  expect(git(symbiote.repo, 'log', '--format=%s')).toBe('Initial commit');
});

test('a folder that changed since it was shown is shown again, and nothing is written', async ({
  page,
}) => {
  const symbiote = await fresh();
  await page.goto(`${symbiote.url}setup`);
  await expect(page.getByRole('region', { name: '3 files' })).toBeVisible();
  writeFileSync(join(symbiote.repo, 'more.txt'), 'more\n');
  await button(page, 'Make First Commit').click();
  await expect(page.getByRole('alert')).toContainText('The folder changed since it was shown');
  await expect(page.getByRole('region', { name: '4 files' })).toContainText('more.txt');
  expect(git(symbiote.repo, 'for-each-ref')).toBe('');
});

test('an empty folder, and an origin there already', async ({ page }) => {
  const { env, at } = await github();
  const symbiote = await fresh({ files: {}, env });
  git(symbiote.repo, 'remote', 'add', 'origin', at);
  await page.goto(`${symbiote.url}setup`);
  await expect(page.getByText('The folder is empty')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Make a repository' })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Push to it' })).toBeChecked();
  await button(page, 'Commit and Push').click();
  await expect(page.getByRole('heading', { name: / Is Set Up$/ })).toBeVisible();
  expect(git(at, 'log', '--format=%s', 'main')).toBe('Initial commit');
});
