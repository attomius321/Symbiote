// A GitHub repository made for a new project (NU11, decision 1345).
import { afterEach, describe, expect, it } from 'vitest';
import { GitHubForge } from '../src/index.js';
import { mockApi, type Reply } from './mock-api.js';

const apis: { close(): Promise<void> }[] = [];
afterEach(async () => {
  for (const api of apis.splice(0)) await api.close();
});

async function github(routes: Record<string, Reply>, env: Record<string, string> = {}) {
  const api = await mockApi(routes);
  apis.push(api);
  const forge = new GitHubForge(
    'github.com',
    '',
    { GITHUB_API_URL: api.url, GITHUB_TOKEN: 'secret', ...env },
    () => undefined,
  );
  return { api, forge };
}

const MADE = {
  full_name: 'ada/atlas',
  html_url: 'https://github.com/ada/atlas',
  ssh_url: 'git@github.com:ada/atlas.git',
  clone_url: 'https://github.com/ada/atlas.git',
  private: true,
};

describe('createRepository (NU11)', () => {
  it('makes an empty repository in the account of the token, private as asked', async () => {
    const { api, forge } = await github({ 'POST /user/repos': { status: 201, body: MADE } });
    expect(await forge.createRepository({ name: 'atlas', visibility: 'private' })).toEqual({
      project: 'ada/atlas',
      url: 'https://github.com/ada/atlas',
      ssh: 'git@github.com:ada/atlas.git',
      https: 'https://github.com/ada/atlas.git',
      visibility: 'private',
    });
    expect(api.requests).toHaveLength(1);
    // No README, licence or .gitignore of GitHub's: the first push would be refused over them.
    expect(api.requests[0]?.body).toEqual({ name: 'atlas', private: true });
    expect(api.requests[0]?.headers.authorization).toBe('Bearer secret');
  });

  it('says what GitHub made, not what was asked, when an account forces one kind', async () => {
    const { forge } = await github({ 'POST /user/repos': { status: 201, body: MADE } });
    expect(await forge.createRepository({ name: 'atlas', visibility: 'public' })).toMatchObject({
      visibility: 'private',
    });
  });

  it('is refused in GitHub’s words when the name is taken', async () => {
    const { forge } = await github({
      'POST /user/repos': {
        status: 422,
        body: {
          message: 'Repository creation failed.',
          errors: [{ message: 'name already exists on this account' }],
        },
      },
    });
    await expect(forge.createRepository({ name: 'atlas', visibility: 'private' })).rejects.toThrow(
      /answered 422: name already exists on this account/,
    );
  });

  it('asks nothing of GitHub without a token', async () => {
    const { api, forge } = await github({}, { GITHUB_TOKEN: '' });
    await expect(forge.createRepository({ name: 'atlas', visibility: 'private' })).rejects.toThrow(
      /needs a token/,
    );
    expect(api.requests).toEqual([]);
  });
});
