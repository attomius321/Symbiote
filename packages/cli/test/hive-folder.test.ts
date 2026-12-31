// The folder that Hive's running reviewer and Symbiote's reruns work in: the workspace's own, at the
// reviewed commit, with what is installed and built there, through a layer that is thrown away; a
// copy of it where no layer can be laid. Whatever runs there, the writer's work stays as it was.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { clearFolder } from '../src/clear-folder.js';
import {
  findReviewFolders,
  openCopy,
  putFiles,
  takeFiles,
  type OpenReviewFolder,
  type ReviewFolder,
} from '../src/hive-folder.js';
import { runProgram } from '../src/programs.js';
import { findSandbox } from '../src/to-check-sandbox.js';

const made: string[] = [];
afterEach(async () => {
  for (const folder of made.splice(0)) await clearFolder(folder);
});
const folder = () => {
  const dir = realpathSync(tempDir());
  made.push(dir);
  return dir;
};

interface Made {
  repo: TestRepo;
  /** The workspace's folder, a linked worktree on its own branch, and the commit reviewed. */
  workspace: string;
  tip: string;
  home: string;
  /** Where the layer or the copy goes, in Symbiote's cache. */
  at: string;
  env: Record<string, string | undefined>;
}

/** A repository, and a workspace as a writer leaves it: more than its commit, and its packages. */
function workspace(): Made {
  const repo = createRepo();
  made.push(repo.root);
  repo.write({ 'src/a.txt': 'one\n', '.gitignore': 'packages/\n.env\n' });
  repo.commit('A');
  repo.git('config', 'user.email', 'ada@example.com');
  repo.git('config', 'user.name', 'Ada');
  const beside = folder();
  const at = join(beside, 'feature-one');
  repo.git('worktree', 'add', '--quiet', '-b', 'feature/one', at);
  const git = (...args: string[]) => repo.git('-C', at, ...args);
  writeFileSync(join(at, 'src/a.txt'), 'two\n');
  git('commit', '--quiet', '-am', 'B');
  const tip = git('rev-parse', 'HEAD').trim();
  // Since that commit: a change, a new file, and what git ignores.
  writeFileSync(join(at, 'src/a.txt'), 'three\n');
  writeFileSync(join(at, 'src/new.txt'), 'new\n');
  mkdirSync(join(at, 'packages/tool'), { recursive: true });
  writeFileSync(join(at, 'packages/tool/run.sh'), '#!/bin/sh\necho "the tool ran"\n');
  chmodSync(join(at, 'packages/tool/run.sh'), 0o755);
  symlinkSync('tool', join(at, 'packages/link'));
  writeFileSync(join(at, '.env'), 'KEY=1\n');
  const home = folder();
  mkdirSync(join(home, '.claude/sessions'), { recursive: true });
  mkdirSync(join(home, '.claude/projects/other'), { recursive: true });
  writeFileSync(join(home, '.claude/sessions/1.json'), '{}');
  writeFileSync(join(home, 'cache.txt'), 'kept\n');
  return {
    ...{ repo, workspace: at, tip, home, at: join(folder(), 'review') },
    env: { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: undefined },
  };
}

/** The writer's folder, whole: what no review may change. */
function untouched({ repo, workspace, tip, home }: Made) {
  expect(readFileSync(join(workspace, 'src/a.txt'), 'utf8')).toBe('three\n');
  expect(readFileSync(join(workspace, 'src/new.txt'), 'utf8')).toBe('new\n');
  expect(repo.git('-C', workspace, 'status', '--porcelain')).toBe('M src/a.txt\n?? src/new.txt');
  expect(repo.git('-C', workspace, 'rev-parse', 'HEAD').trim()).toBe(tip);
  expect(repo.git('-C', workspace, 'branch', '--show-current').trim()).toBe('feature/one');
  expect(repo.git('log', '--format=%s', '--all').trim().split('\n')).toEqual(['B', 'A']);
  expect(existsSync(join(workspace, 'packages/made.txt'))).toBe(false);
  expect(readFileSync(join(home, 'cache.txt'), 'utf8')).toBe('kept\n');
  expect(existsSync(join(home, 'made.txt'))).toBe(false);
}

/** A command line in a review's folder, confined. */
const run = (made: ReviewFolder, line: string) => {
  const { program, args, cwd } = made.confined('sh', ['-c', line]);
  return runProgram(program, args, { cwd, timeoutMs: 30_000 });
};

const asked = ({ repo, workspace, tip, at }: Made) => ({ repo: repo.root, workspace, tip, at });

const sandbox = await findSandbox(process.env);
/** Whether this machine lets a layer be laid: some refuse it to a program that is not root's. */
const laid = await (async () => {
  if (!('bwrap' in sandbox)) return false;
  const one = workspace();
  const folders = await findReviewFolders(one.env);
  return 'open' in folders && (await folders.open(asked(one))).copied === undefined;
})();

const opener = async (env: Made['env']): Promise<OpenReviewFolder> => {
  const folders = await findReviewFolders(env);
  if (!('open' in folders)) throw new Error(folders.why);
  return folders.open;
};

describe.skipIf(!laid)('the workspace’s own folder, through a layer', () => {
  it('has the commit’s files at their own path, and what is installed there', async () => {
    const one = workspace();
    const review = await (await opener(one.env))(asked(one));
    expect(review.copied).toBeUndefined();
    expect(review.path).toBe(one.workspace);
    const said = await run(
      review,
      'pwd; cat src/a.txt; ls src; ./packages/link/run.sh; cat .env; git status --porcelain; git rev-parse HEAD; id -u',
    );
    expect(said.stderr).toBe('');
    expect(said.stdout.split('\n')).toEqual([
      ...[one.workspace, 'two', 'a.txt', 'the tool ran', 'KEY=1', one.tip],
      ...[String(process.getuid?.()), ''],
    ]);
    untouched(one);
  });

  it('throws away what is written in it, in the home folder and in the repository', async () => {
    const one = workspace();
    const review = await (await opener(one.env))(asked(one));
    const wrote = await run(
      review,
      [
        'rm src/a.txt packages/tool/run.sh "$HOME/cache.txt"',
        'echo made > packages/made.txt',
        'echo made > "$HOME/made.txt"',
        'git commit --quiet -am C',
        'git update-ref refs/heads/main HEAD',
        'echo done',
      ].join(' && '),
    );
    expect(wrote).toMatchObject({ code: 0, stdout: 'done\n' });
    // What runs there next finds it as it was left, until the folder is opened again.
    expect((await run(review, 'cat packages/made.txt "$HOME/made.txt"; ls src')).stdout).toBe(
      'made\nmade\n',
    );
    untouched(one);
    await clearFolder(one.at);
    expect(existsSync(one.at)).toBe(false);
    untouched(one);
    const again = await (await opener(one.env))(asked(one));
    expect((await run(again, 'cat src/a.txt "$HOME/cache.txt"; ls packages')).stdout).toBe(
      'two\nkept\nlink\ntool\n',
    );
  });

  it('writes nowhere else, and reaches no network, no other program and no other’s /tmp', async () => {
    const one = workspace();
    const outside = folder();
    const socket = join(one.home, 's.sock');
    const server = createServer((peer) => peer.end('reached')).listen(socket);
    await new Promise((ready) => server.once('listening', ready));
    try {
      const review = await (await opener(one.env))(asked(one));
      const ask = `require('node:net').connect(process.argv[1]).on('error', (e) => console.log(e.code)).on('data', (d) => console.log(String(d)))`;
      const said = await run(
        review,
        [
          `ls "${outside}" 2>/dev/null || echo "no other's /tmp"`,
          'touch /etc/made 2>/dev/null || echo "read only"',
          `node -e "${ask}" "$HOME/s.sock"`,
          "node -e \"require('node:net').connect(53, '1.1.1.1').on('error', (e) => console.log(e.code))\"",
          'echo "$TMPDIR"',
        ].join('; '),
      );
      expect(said.stdout.split('\n')).toEqual([
        ...["no other's /tmp", 'read only', 'ECONNREFUSED', 'ENETUNREACH', '/tmp', ''],
      ]);
    } finally {
      server.close();
    }
  });

  it('is over with its program: what that left running is gone, and the layer free', async () => {
    const one = workspace();
    const review = await (await opener(one.env))(asked(one));
    // What is left holds memory, for the kernel to take a while to end it.
    const left = `a = Buffer.alloc(15e7, 1); console.log(a.length); setInterval(() => {}, 1e3)`;
    const lines = (pid: string) =>
      readFileSync(`/proc/${pid}/cmdline`, 'utf8').startsWith(`${process.execPath}\0-e\0${left}`);
    const running = () =>
      readdirSync('/proc').filter((pid) => {
        try {
          return /^\d+$/.test(pid) && lines(pid);
        } catch {
          return false;
        }
      });
    for (const how of ['confined', 'agent'] as const) {
      const line = `"${process.execPath}" -e "${left}" & read end`;
      const { program, args, cwd } = review[how]('sh', ['-c', line]);
      const child = spawn(program, args, { cwd, stdio: ['pipe', 'pipe', 'ignore'] });
      await once(child.stdout, 'data');
      const [pid] = running();
      expect(pid).toBeDefined();
      child.stdin.end('\n');
      await once(child, 'exit');
      expect(existsSync(`/proc/${pid}`)).toBe(false);
    }
  });

  it('gives Claude Code its own folder, and none of its lists of sessions', async () => {
    const one = workspace();
    const review = await (await opener(one.env))(asked(one));
    const { program, args, cwd } = review.agent('sh', [
      '-c',
      [
        'pwd; cat src/a.txt',
        'ls "$HOME/.claude/sessions" "$HOME/.claude/projects" | grep -v :',
        'echo renewed > "$HOME/.claude/credentials"',
        'echo 1 > "$HOME/.claude/sessions/2.json"',
        'echo made > "$HOME/made.txt"; echo made > packages/made.txt',
        'touch /etc/made 2>/dev/null || echo "read only"',
      ].join('; '),
    ]);
    const said = await runProgram(program, args, { cwd, timeoutMs: 30_000 });
    expect(said.stderr).toBe('');
    expect(said.stdout.split('\n').filter(Boolean)).toEqual([one.workspace, 'two', 'read only']);
    // A sign-in it renewed is the person's; that it ran in the workspace's folder is nobody's.
    expect(readFileSync(join(one.home, '.claude/credentials'), 'utf8')).toBe('renewed\n');
    expect(existsSync(join(one.home, '.claude/sessions/2.json'))).toBe(false);
    expect(existsSync(join(one.home, '.claude/sessions/1.json'))).toBe(true);
    expect(review.keeps).toEqual([join(one.home, '.claude')]);
    expect(review.writes).toContain(one.home);
    untouched(one);
  });

  it('is a copy, and says why, where the kernel or the machine refuses the layer', async () => {
    const one = workspace();
    const bin = folder();
    writeFileSync(
      join(bin, 'mount'),
      '#!/bin/sh\necho "mount: permission denied." >&2\nexit 32\n',
      {
        mode: 0o755,
      },
    );
    const env = { ...one.env, PATH: `${bin}:${one.env.PATH ?? ''}` };
    const review = await (await opener(env))(asked(one));
    expect(review.copied).toContain('mount: permission denied.');
    expect(review.path).not.toBe(one.workspace);
    expect((await run(review, 'cat src/a.txt; ./packages/link/run.sh')).stdout).toBe(
      'two\nthe tool ran\n',
    );
    untouched(one);
  });

  it('is a copy where the workspace is in Claude Code’s own folder, which is never lent', async () => {
    const one = workspace();
    const env = { ...one.env, CLAUDE_CONFIG_DIR: dirname(one.workspace) };
    const review = await (await opener(env))(asked(one));
    expect(review.copied).toContain('Claude Code');
    untouched(one);
  });
});

describe('where no layer is', () => {
  it('changes nothing in the workspace, even where a sandbox does nothing of what it is told', async () => {
    const one = workspace();
    const bin = folder();
    // It runs what it is given where it is told to, and that is all: the worst that could stand in
    // bubblewrap's place.
    const through = [
      '#!/bin/sh',
      'while [ $# -gt 0 ] && [ "$1" != -- ]; do [ "$1" = --chdir ] && cd "$2"; shift; done',
      '[ $# = 0 ] || shift',
      'exec "$@"\n',
    ].join('\n');
    writeFileSync(join(bin, 'bwrap'), through, { mode: 0o755 });
    writeFileSync(join(bin, 'mount'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const env = { ...one.env, PATH: `${bin}:${one.env.PATH ?? ''}` };
    const folders = await findReviewFolders(env, 'linux');
    if (!('open' in folders)) throw new Error(folders.why);
    const review = await folders.open(asked(one));
    expect(review.copied).toBeDefined();
    untouched(one);
  });

  it('says why nothing can be reviewed without bubblewrap', async () => {
    const env = { ...process.env, PATH: folder() };
    expect(await findReviewFolders(env, 'linux')).toEqual({
      why: 'The running reviewer works in a sandbox only: install bubblewrap (bwrap).',
    });
    expect(await findReviewFolders(process.env, 'darwin')).toEqual({
      why: 'The running reviewer works in a sandbox only, which Symbiote has on Linux only for now.',
    });
  });
});

describe('a copy of the workspace’s folder', () => {
  it('has the commit’s files and what git ignores there; what it does stays in it', async () => {
    const one = workspace();
    const review = await openCopy()(asked(one));
    expect(review.path).toBe(join(one.at, 'copy'));
    const said = await run(
      review,
      'cat src/a.txt; ls src; ./packages/link/run.sh; cat .env; git rev-parse HEAD; git remote',
    );
    expect(said.stdout).toBe(`two\na.txt\nthe tool ran\nKEY=1\n${one.tip}\n`);
    await run(review, 'rm -r src packages; git checkout --quiet -B main; git commit -qam C');
    untouched(one);
  });

  it('leaves out what git ignores where it is too much to copy, and says so', async () => {
    const one = workspace();
    const review = await openCopy({ most: 10 })(asked(one));
    expect((await run(review, 'cat src/a.txt; ls -A')).stdout).toBe('two\n.git\n.gitignore\nsrc\n');
    expect(review.copied).toContain('too much to copy');
  });
});

describe('a finding’s files', () => {
  it('are taken from inside the folder only, and put into another', async () => {
    const one = workspace();
    const review = await openCopy()(asked(one));
    mkdirSync(join(review.path, 'test'));
    writeFileSync(join(review.path, 'test/a.test.sh'), 'echo "é"\n', { mode: 0o755 });
    writeFileSync(join(review.path, 'test/big.txt'), 'x'.repeat(300));
    symlinkSync(homedir(), join(review.path, 'home'));
    const taken = await takeFiles(
      review,
      ['test/a.test.sh', 'test/big.txt', 'test', 'home', 'test/none.sh', '/etc/passwd', '../x'],
      200,
    );
    expect(taken).toEqual([
      { path: 'test/a.test.sh', text: 'echo "é"\n', runs: true },
      { path: 'test/big.txt', why: 'test/big.txt is over 0.2 KB' },
      { path: 'test', why: 'test is not a file' },
      { path: 'home', why: 'home leads outside the folder' },
      { path: 'test/none.sh', why: 'test/none.sh is not there' },
      { path: '/etc/passwd', why: '/etc/passwd is not a path in the repository' },
      { path: '../x', why: '../x is not a path in the repository' },
    ]);
    const other = await openCopy()({ ...asked(one), at: join(folder(), 'rerun') });
    await putFiles(other, [{ path: 'test/deep/a.test.sh', text: 'echo "é"\n', runs: true }]);
    expect((await run(other, './test/deep/a.test.sh')).stdout).toBe('é\n');
    expect(existsSync(join(one.workspace, 'test'))).toBe(false);
    rmSync(join(review.path, 'home'));
  });
});
