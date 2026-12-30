// A new project set up (NU11): what is missing read, then the first commit, a GitHub repository and
// the push made in order; GitHub a fake, `origin` a bare repository.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { ForgeError, type NewRepository } from '@symbiote/forge';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { repoSetup, SetupRefused, type RepoSetupOptions } from '../src/repo-setup.js';

const made: { cleanup(): void }[] = [];
afterEach(() => {
  for (const one of made.splice(0)) one.cleanup();
});

function fresh(files: Record<string, string> = {}): TestRepo {
  const repo = createRepo();
  made.push(repo);
  repo.git('config', 'commit.gpgsign', 'false');
  repo.git('config', 'core.hooksPath', '/dev/null');
  repo.write(files);
  return repo;
}

/** A bare repository, as a remote's address. */
function bare(): string {
  const at = join(tempDir(), 'origin.git');
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', at]);
  return at;
}

/** GitHub as the setup asks it: each repository made is `at`, a bare one here. */
function github(at = '', over: Partial<ReturnType<NonNullable<RepoSetupOptions['forge']>>> = {}) {
  const asked: NewRepository[] = [];
  const forge = () => ({
    token: true,
    tokenAccount: () => Promise.resolve({ login: 'ada', write: 'yes' as const }),
    createRepository: (request: NewRepository) => {
      asked.push(request);
      return Promise.resolve({
        project: `ada/${request.name}`,
        url: `https://github.com/ada/${request.name}`,
        ssh: at,
        https: 'https://nowhere.invalid/x.git',
        visibility: request.visibility,
      });
    },
    ...over,
  });
  return { forge, asked };
}

const setupOf = async (repo: TestRepo, options: RepoSetupOptions = {}) =>
  repoSetup(await openRepo(repo.root), {
    env: {},
    forge: github().forge,
    protocol: () => Promise.resolve('ssh'),
    ...options,
  });

describe('what a repository lacks (NU11)', () => {
  it('reads the first commit, who commits, and no origin', async () => {
    const repo = fresh({ 'a.txt': 'a\n', '.env': 'T=1\n' });
    const setup = await setupOf(repo);
    const read = await setup.read();
    expect(read).toMatchObject({
      name: repo.root.split('/').at(-1),
      branch: 'main',
      first: {
        files: ['.gitignore', 'a.txt'],
        count: 2,
        leftOut: [{ why: 'secret', paths: ['.env'] }],
      },
      author: { name: 'Symbiote Test', email: 'test@example.com' },
    });
    expect(read).not.toHaveProperty('origin');
    expect(await setup.missing()).toEqual({ commit: true, origin: true });
    // The same until the folder changes.
    expect((await setup.read()).id).toBe(read.id);
    repo.write({ 'b.txt': 'b\n' });
    expect((await setup.read()).id).not.toBe(read.id);
  });

  it('lists 500 files at most, and counts them all', async () => {
    const files = Object.fromEntries(
      Array.from({ length: 620 }, (_, i) => [`f${String(i).padStart(3, '0')}.txt`, 'x']),
    );
    const { first } = await (await setupOf(fresh(files))).read();
    expect(first?.files).toHaveLength(500);
    expect(first).toMatchObject({ count: 620, bytes: 620 });
  });

  it('says origin without the credentials in its address', async () => {
    const repo = fresh();
    repo.git('remote', 'add', 'origin', 'https://ada:ghp_secret@github.com/ada/atlas.git');
    const read = await (await setupOf(repo)).read();
    expect(read.origin).toBe('https://github.com/ada/atlas.git');
    expect(JSON.stringify(read)).not.toContain('ghp_secret');
  });

  it('reads whose account a repository would be in, or why none can be made', async () => {
    const repo = fresh();
    expect(await (await setupOf(repo)).account()).toEqual({ login: 'ada' });
    const none = await setupOf(repo, { forge: github('', { token: false }).forge });
    expect(await none.account()).toEqual({
      why: 'no GitHub login here: run gh auth login, or set GITHUB_TOKEN',
    });
    const readOnly = await setupOf(repo, {
      forge: github('', {
        tokenAccount: () => Promise.resolve({ login: 'ada', write: 'no' as const }),
      }).forge,
    });
    expect(await readOnly.account()).toEqual({
      why: 'the GitHub token of ada may not make a repository: it needs the repo scope',
    });
    const away = await setupOf(repo, {
      forge: github('', {
        tokenAccount: () => Promise.reject(new ForgeError('could not reach api.github.com', 0, '')),
      }).forge,
    });
    expect(await away.account()).toEqual({ why: 'could not reach api.github.com' });
  });
});

describe('a project set up (NU11)', () => {
  it('makes the commit alone when nothing else is asked', async () => {
    const repo = fresh({ 'a.txt': 'a\n' });
    const setup = await setupOf(repo);
    const done = await setup.run({ id: (await setup.read()).id });
    expect(done).toEqual({ commit: { sha: repo.git('rev-parse', 'HEAD'), files: 1 } });
    expect(repo.git('log', '-1', '--format=%s')).toBe('Initial commit');
    expect(await setup.missing()).toEqual({ commit: false, origin: true });
    expect(await setup.read()).not.toHaveProperty('first');
  });

  it('makes the commit, the repository, origin and the push, in that order', async () => {
    const origin = bare();
    const repo = fresh({ 'a.txt': 'a\n' });
    const { forge, asked } = github(origin);
    const setup = await setupOf(repo, { forge });
    const done = await setup.run({
      id: (await setup.read()).id,
      message: 'Start',
      github: { name: 'atlas', visibility: 'private' },
      push: true,
    });
    const sha = repo.git('rev-parse', 'HEAD');
    expect(done).toEqual({
      commit: { sha, files: 1 },
      repository: {
        project: 'ada/atlas',
        url: 'https://github.com/ada/atlas',
        visibility: 'private',
      },
      pushed: 'origin/main',
    });
    expect(asked).toEqual([{ name: 'atlas', visibility: 'private' }]);
    expect(execFileSync('git', ['-C', origin, 'rev-parse', 'main'], { encoding: 'utf8' })).toBe(
      `${sha}\n`,
    );
    expect(await setup.read()).toMatchObject({ origin, upstream: 'origin/main' });
    expect(await setup.missing()).toEqual({ commit: false, origin: false });
  });

  it('pushes to an origin there already, and makes none (decision 1346)', async () => {
    const origin = bare();
    const repo = fresh({ 'a.txt': 'a\n' });
    repo.git('remote', 'add', 'origin', origin);
    const { forge, asked } = github(origin);
    const setup = await setupOf(repo, { forge });
    const { id } = await setup.read();
    await expect(
      setup.run({ id, github: { name: 'atlas', visibility: 'private' } }),
    ).rejects.toThrow(`origin is already ${origin}`);
    expect(await setup.missing()).toEqual({ commit: true, origin: false });
    expect(await setup.run({ id, push: true })).toMatchObject({ pushed: 'origin/main' });
    expect(asked).toEqual([]);
  });

  it('keeps what is done when a step fails, and does the rest when asked again (1347)', async () => {
    const origin = bare();
    const repo = fresh({ 'a.txt': 'a\n' });
    const taken = await setupOf(repo, {
      forge: github(origin, {
        createRepository: () =>
          Promise.reject(new ForgeError('name already exists on this account', 422, '')),
      }).forge,
    });
    const first = await taken.run({
      id: (await taken.read()).id,
      github: { name: 'atlas', visibility: 'private' },
      push: true,
    });
    expect(first).toEqual({
      commit: { sha: repo.git('rev-parse', 'HEAD'), files: 1 },
      failed: { step: 'repository', why: 'name already exists on this account' },
    });
    expect(repo.git('remote')).toBe('');
    // Its address made nowhere yet: the push fails, origin stays.
    const later = await setupOf(repo, { forge: github(join(origin, 'gone')).forge });
    const second = await later.run({
      id: (await later.read()).id,
      github: { name: 'atlas-2', visibility: 'private' },
      push: true,
    });
    expect(second).toMatchObject({
      repository: { project: 'ada/atlas-2' },
      failed: { step: 'push' },
    });
    expect(second).not.toHaveProperty('commit');
    repo.git('remote', 'set-url', 'origin', origin);
    expect(await later.run({ id: (await later.read()).id, push: true })).toEqual({
      pushed: 'origin/main',
    });
  });

  it('does nothing when the folder changed since it was shown (decision 1344)', async () => {
    const repo = fresh({ 'a.txt': 'a\n' });
    const setup = await setupOf(repo);
    const { id } = await setup.read();
    repo.write({ 'secret.txt': 's\n' });
    await expect(setup.run({ id })).rejects.toThrow(
      'the folder changed since it was shown: look at it again',
    );
    expect(await setup.missing()).toEqual({ commit: true, origin: true });
  });

  it('checks all it can before the first write', async () => {
    const repo = fresh({ 'a.txt': 'a\n' });
    const setup = await setupOf(repo);
    const { id } = await setup.read();
    const refused = (request: Parameters<typeof setup.run>[0]) =>
      setup.run(request).then(
        () => null,
        (error: unknown) => error as SetupRefused,
      );
    expect(await refused({ id, github: { name: 'a b', visibility: 'private' } })).toMatchObject({
      status: 400,
      message: 'a repository’s name has letters, digits, "-", "_" and "." alone, 100 at most',
    });
    expect(await refused({ id, message: ' ' })).toMatchObject({
      status: 400,
      message: 'a commit needs a message',
    });
    expect(await refused({ id, push: true })).toMatchObject({
      status: 409,
      message: 'there is no origin to push to',
    });
    const none = await setupOf(repo, { forge: github('', { token: false }).forge });
    await expect(
      none.run({ id, github: { name: 'atlas', visibility: 'private' } }),
    ).rejects.toThrow('no GitHub login here');
    repo.git('config', 'user.useConfigOnly', 'true');
    repo.git('config', 'user.email', '');
    expect(await refused({ id })).toMatchObject({
      status: 409,
      message:
        'git does not know who commits: run git config --global user.name "Your Name" and git config --global user.email you@example.com',
    });
    expect(await setup.missing()).toEqual({ commit: true, origin: true });
  });

  it('refuses when there is nothing left to do', async () => {
    const repo = fresh({ 'a.txt': 'a\n' });
    repo.commit('first');
    const setup = await setupOf(repo);
    await expect(setup.run({ id: (await setup.read()).id })).rejects.toThrow('nothing to do');
  });
});
