// A new repository's first commit (NU11): what it would hold, what is left out and the
// `.gitignore` lines that leave it out, and the commit.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  addOrigin,
  authorIdentity,
  firstCommitPlan,
  GitRefused,
  historyState,
  makeFirstCommit,
  openRepo,
} from '../src/index.js';
import { createRepo, type TestRepo } from './helpers/git-repo.js';

const repos: TestRepo[] = [];
afterEach(() => {
  for (const repo of repos.splice(0)) repo.cleanup();
});

/** A repository with no commit, its identity its own. */
function fresh(files: Record<string, string> = {}) {
  const repo = createRepo();
  repos.push(repo);
  repo.git('config', 'commit.gpgsign', 'false');
  repo.git('config', 'core.hooksPath', '/dev/null');
  repo.write(files);
  return repo;
}

/** The files of a commit. */
const committed = (repo: TestRepo) =>
  repo
    .git('-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD')
    .split('\n')
    .filter(Boolean);

describe('a repository with no commit (NU11)', () => {
  it('says it is empty until its first commit, or a branch of a remote', async () => {
    const repo = fresh();
    const opened = await openRepo(repo.root);
    expect(await historyState(opened)).toMatchObject({ branch: 'main', head: null, empty: true });
    repo.write({ 'a.txt': 'a\n' });
    const sha = repo.commit('first');
    expect(await historyState(opened)).not.toHaveProperty('empty');
    // An orphan branch: no HEAD, and commits all the same.
    repo.git('switch', '--quiet', '--orphan', 'other');
    expect(await historyState(opened)).toMatchObject({ branch: 'other', head: null });
    expect(await historyState(opened)).not.toHaveProperty('empty');
    expect(sha).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('firstCommitPlan (NU11, decision 1342)', () => {
  it('holds every file, those staged too, by path', async () => {
    const repo = fresh({ 'src/b.ts': 'b\n', 'a.txt': 'aa\n', 'wei rd é.txt': '1234' });
    repo.git('add', 'src/b.ts');
    const plan = await firstCommitPlan(await openRepo(repo.root));
    expect(plan).toEqual({
      files: ['a.txt', 'src/b.ts', 'wei rd é.txt'],
      bytes: 9,
      leftOut: [],
      ignore: [],
    });
  });

  it('is empty in an empty folder', async () => {
    const plan = await firstCommitPlan(await openRepo(fresh().root));
    expect(plan).toEqual({ files: [], bytes: 0, leftOut: [], ignore: [] });
  });

  it('leaves out dependencies, caches and secrets, with the lines for what is there alone', async () => {
    const repo = fresh({
      'src/a.ts': 'a\n',
      'node_modules/x/i.js': 'x\n',
      'pkg/node_modules/y/i.js': 'y\n',
      'pkg/__pycache__/m.pyc': 'm\n',
      '.env': 'TOKEN=1\n',
      'pkg/.env.local': 'TOKEN=2\n',
      '.env.example': 'TOKEN=\n',
      'conf/server.pem': 'k\n',
      'keys/id_ed25519': 'k\n',
      'keys/id_ed25519.pub': 'k\n',
    });
    const plan = await firstCommitPlan(await openRepo(repo.root));
    expect(plan.files).toEqual(['.env.example', '.gitignore', 'keys/id_ed25519.pub', 'src/a.ts']);
    expect(plan.leftOut).toEqual([
      { why: 'dependencies', paths: ['node_modules/', 'pkg/node_modules/'] },
      { why: 'cache', paths: ['pkg/__pycache__/'] },
      { why: 'secret', paths: ['.env', 'pkg/.env.local'] },
      { why: 'secret', paths: ['conf/server.pem'] },
      { why: 'secret', paths: ['keys/id_ed25519'] },
    ]);
    expect(plan.ignore).toEqual([
      'node_modules/',
      '__pycache__/',
      '.env',
      '.env.*',
      '!.env.example',
      '!.env.sample',
      '!.env.template',
      '*.pem',
      'id_ed25519',
    ]);
  });

  it('says nothing of what a .gitignore leaves out already', async () => {
    const repo = fresh({
      '.gitignore': 'node_modules\nsecret/\n',
      'node_modules/x/i.js': 'x\n',
      'secret/a.pem': 'k\n',
      '.env': 'TOKEN=1\n',
      'a.txt': 'a\n',
    });
    const plan = await firstCommitPlan(await openRepo(repo.root));
    expect(plan.files).toEqual(['.gitignore', 'a.txt']);
    expect(plan.leftOut).toEqual([{ why: 'secret', paths: ['.env'] }]);
  });

  it('leaves out repositories inside this one, and files GitHub refuses', async () => {
    const repo = fresh({ 'a.txt': 'a\n', 'inner/z.txt': 'z\n', 'in[1]/z.txt': 'z\n' });
    for (const inner of ['inner', 'in[1]']) repo.git('-C', inner, 'init', '--quiet');
    mkdirSync(join(repo.root, 'data'));
    writeFileSync(join(repo.root, 'data/all of it.bin'), '');
    truncateSync(join(repo.root, 'data/all of it.bin'), 100 * 1024 * 1024 + 1);
    const plan = await firstCommitPlan(await openRepo(repo.root));
    expect(plan.files).toEqual(['.gitignore', 'a.txt']);
    expect(plan.leftOut).toEqual([
      { why: 'large', paths: ['data/all of it.bin'] },
      { why: 'repository', paths: ['in[1]/'] },
      { why: 'repository', paths: ['inner/'] },
    ]);
    expect(plan.ignore).toEqual(['/data/all of it.bin', '/in\\[1\\]/', '/inner/']);
  });
});

describe('makeFirstCommit (NU11)', () => {
  it('commits what was planned, and nothing that came since', async () => {
    const repo = fresh({
      'src/a.ts': 'a\n',
      'wei rd é.txt': 'w\n',
      'node_modules/x/i.js': 'x\n',
      '.env': 'TOKEN=1\n',
    });
    symlinkSync('src', join(repo.root, 'link'));
    const opened = await openRepo(repo.root);
    const plan = await firstCommitPlan(opened);
    repo.write({ 'late.txt': 'late\n' });
    const { sha } = await makeFirstCommit(opened, plan, '# a title\n\nand its body');
    expect(repo.git('rev-parse', 'HEAD')).toBe(sha);
    expect(repo.git('log', '-1', '--format=%B')).toBe('# a title\n\nand its body');
    expect(committed(repo)).toEqual(['.gitignore', 'link', 'src/a.ts', 'wei rd é.txt']);
    expect(repo.git('status', '--short')).toBe('?? late.txt');
  });

  it('adds its lines after those of a .gitignore there already', async () => {
    const repo = fresh({ '.gitignore': 'dist', '.env': 'T=1\n', 'dist/a.js': 'a\n' });
    const opened = await openRepo(repo.root);
    await makeFirstCommit(opened, await firstCommitPlan(opened), 'first');
    expect(readFileSync(join(repo.root, '.gitignore'), 'utf8')).toBe(
      'dist\n.env\n.env.*\n!.env.example\n!.env.sample\n!.env.template\n',
    );
    expect(committed(repo)).toEqual(['.gitignore']);
  });

  it('makes an empty commit of an empty folder, no file written (decision 1343)', async () => {
    const repo = fresh();
    const opened = await openRepo(repo.root);
    await makeFirstCommit(opened, await firstCommitPlan(opened), 'Initial commit');
    expect(repo.git('rev-list', '--count', 'HEAD')).toBe('1');
    expect(committed(repo)).toEqual([]);
    expect(existsSync(join(repo.root, '.gitignore'))).toBe(false);
  });

  it('takes a staged file as it is on disk, and one removed since as removed', async () => {
    const repo = fresh({ 'a.txt': 'old\n', 'gone.txt': 'g\n' });
    repo.git('add', 'a.txt', 'gone.txt');
    repo.write({ 'a.txt': 'new\n' });
    repo.git('rm', '--quiet', '--cached', 'gone.txt');
    repo.git('add', 'gone.txt');
    const { rmSync } = await import('node:fs');
    rmSync(join(repo.root, 'gone.txt'));
    const opened = await openRepo(repo.root);
    const plan = await firstCommitPlan(opened);
    expect(plan.files).toEqual(['a.txt']);
    await makeFirstCommit(opened, plan, 'first');
    expect(committed(repo)).toEqual(['a.txt']);
    expect(repo.git('show', 'HEAD:a.txt')).toBe('new');
  });

  it('is refused once there is a commit, with no message, and in a hook’s words', async () => {
    const repo = fresh({ 'a.txt': 'a\n' });
    const opened = await openRepo(repo.root);
    const plan = await firstCommitPlan(opened);
    await expect(makeFirstCommit(opened, plan, '  ')).rejects.toThrow('a commit needs a message');
    repo.write({ 'hooks/pre-commit': '#!/bin/sh\necho "not today" >&2\nexit 1\n' });
    const { chmodSync } = await import('node:fs');
    chmodSync(join(repo.root, 'hooks/pre-commit'), 0o755);
    repo.git('config', 'core.hooksPath', join(repo.root, 'hooks'));
    await expect(makeFirstCommit(opened, plan, 'first')).rejects.toThrow('not today');
    repo.git('config', 'core.hooksPath', '/dev/null');
    await makeFirstCommit(opened, plan, 'first');
    await expect(makeFirstCommit(opened, plan, 'again')).rejects.toThrow(GitRefused);
    await expect(firstCommitPlan(opened)).rejects.toThrow('there is a commit already');
  });
});

describe('who commits, and origin (NU11)', () => {
  it('reads the author git would write, or null when git knows none', async () => {
    const repo = fresh();
    const opened = await openRepo(repo.root);
    expect(await authorIdentity(opened)).toEqual({
      name: 'Symbiote Test',
      email: 'test@example.com',
    });
    repo.git('config', 'user.useConfigOnly', 'true');
    repo.git('config', 'user.email', '');
    expect(await authorIdentity(opened)).toBeNull();
  });

  it('adds origin once', async () => {
    const repo = fresh();
    const opened = await openRepo(repo.root);
    await addOrigin(opened, 'git@github.com:acme/app.git');
    expect(repo.git('remote', 'get-url', 'origin')).toBe('git@github.com:acme/app.git');
    await expect(addOrigin(opened, 'git@github.com:acme/other.git')).rejects.toThrow(
      /origin already exists/,
    );
  });
});
