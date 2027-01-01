// The folder that Hive's running reviewer and Symbiote's reruns work in: the workspace's own, at the
// reviewed commit, with what is installed and built there, through a layer that is thrown away; a
// copy of it where no layer can be laid. Whatever runs there, the writer's work stays as it was.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { clearFolder } from '../src/clear-folder.js';
import {
  clearReview,
  findReviewFolders,
  openCopy,
  putFiles,
  takeFiles,
  type OpenReviewFolder,
  type ReviewFolder,
} from '../src/hive-folder.js';
import { runProgram } from '../src/programs.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import { laysLayers } from './layer.js';

const made: string[] = [];
const reviews: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) server.close();
  for (const review of reviews.splice(0)) await clearReview(review);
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
  const review = join(folder(), 'review');
  reviews.push(review);
  return {
    ...{ repo, workspace: at, tip, home, at: review },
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
const laid = await laysLayers();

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

/** A command line of the reviewer's, as Claude Code runs it: whole, through the prefix it is given. */
const command = (made: ReviewFolder, line: string) => {
  const through = '${CLAUDE_CODE_SHELL_PREFIX:-sh -c} "$1"';
  const { program, args, cwd } = made.agent('sh', ['-c', through, 'sh', line]);
  return runProgram(program, args, { cwd, timeoutMs: 30_000 });
};

/** A program of the machine's that answers "reached": on a port of the loopback, or on a socket that
 * has been there for a while. */
const serving = async (path?: string): Promise<string> => {
  const server = createServer((peer) => peer.end('reached'));
  servers.push(server);
  if (path) server.listen(path);
  else server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  if (path) utimesSync(path, new Date(0), new Date(0));
  return path ?? String((server.address() as AddressInfo).port);
};

/** What each of these answers a program in the review's folder: "reached", or the system's refusal. */
const asking = (places: readonly string[]) => {
  const ask = `require('node:net').connect(process.argv[1]).on('error', (e) => console.log(e.code)).on('data', (d) => console.log(String(d)))`;
  return places.map((place) => `node -e "${ask}" "${place}"`).join('; ');
};

describe.skipIf(!laid)('what a review reaches (decisions 1380–1382)', () => {
  /** A workspace on a machine whose programs listen: on the loopback, in the home folder, in the run
   * folder that a variable names, in /tmp by a variable and by none, and in a folder of `/run`. */
  async function machine() {
    const one = workspace();
    const [runs, named, unnamed] = [folder(), folder(), folder()];
    // Every sandbox hides `/run` whole. Another test's covers each socket that it finds elsewhere, and
    // does not start where that is gone by then: in /var/tmp this one failed 7 of 10 runs beside To
    // Check's tests.
    const user = `/run/user/${process.getuid?.()}`;
    const system = mkdtempSync(join(existsSync(user) ? user : '/var/tmp', 'symbiote-test-'));
    made.push(system);
    const places = {
      port: await serving(),
      ...{
        home: await serving(join(one.home, 's.sock')),
        run: await serving(join(runs, 's.sock')),
      },
      ...{
        named: await serving(join(named, 's.sock')),
        system: await serving(join(system, 's.sock')),
      },
    };
    const unknown = await serving(join(unnamed, 's.sock'));
    writeFileSync(join(runs, 'lock'), 'theirs\n');
    const env = { ...one.env, XDG_RUNTIME_DIR: runs, DOCKER_HOST: `unix://${places.named}` };
    return { one, env, runs, places: Object.values(places), unknown };
  }

  it('reaches nothing outside its folder, unless it is asked to', async () => {
    const { one, env, places, unknown } = await machine();
    const review = await (await opener(env))(asked(one));
    expect(review.reach).toBe('confined');
    const { stdout } = await run(review, asking([...places, unknown]));
    expect(stdout).not.toContain('reached');
    expect(stdout.trim().split('\n')).toHaveLength(6);
  });

  it('reaches what the project’s check does where it is asked to: the network and every program', async () => {
    const { one, env, places, unknown } = await machine();
    const review = await (await opener(env))({ ...asked(one), reach: 'check' });
    expect(review.reach).toBe('check');
    // Symbiote's run of a test, and each command of the reviewer's.
    for (const reaches of [run, command]) {
      const said = await reaches(review, asking(places));
      expect(said).toMatchObject({
        code: 0,
        stderr: '',
        stdout: 'reached\n'.repeat(places.length),
      });
      // /tmp is the review's own all the same: what nothing names there is not to be seen.
      expect((await reaches(review, asking([unknown]))).stdout).toBe('ENOENT\n');
    }
  });

  it('writes nowhere else for that: files, sign-in, run folder and shared memory stay as they were', async () => {
    const { one, env, runs } = await machine();
    const review = await (await opener(env))({ ...asked(one), reach: 'check' });
    const shared = `/dev/shm/symbiote-test-${process.pid}`;
    for (const writes of [run, command]) {
      const said = await writes(
        review,
        [
          'pwd; cat src/a.txt; ./packages/link/run.sh',
          'echo made > packages/made.txt; echo made > "$HOME/made.txt"; rm -f src/a.txt',
          `cat ${runs}/lock; echo made > ${runs}/made && echo "run folder"; rm -f ${runs}/lock 2>/dev/null`,
          `echo made > ${shared} && echo "shared memory"`,
          'touch /etc/made 2>/dev/null || echo "read only"',
          'git checkout --quiet src/a.txt',
        ].join('; '),
      );
      expect(said.stderr).toBe('');
      expect(said.stdout.split('\n')).toEqual([
        ...[one.workspace, 'two', 'the tool ran', 'theirs', 'run folder', 'shared memory'],
        ...['read only', ''],
      ]);
      expect(existsSync(shared)).toBe(false);
      expect(readFileSync(join(runs, 'lock'), 'utf8')).toBe('theirs\n');
      expect(existsSync(join(runs, 'made'))).toBe(false);
      untouched(one);
    }
  });

  it('lends Claude Code its folder and its commands none of it, with no sandbox of its own', async () => {
    const { one, env } = await machine();
    const review = await (await opener(env))({ ...asked(one), reach: 'check' });
    const write = 'echo renewed > "$HOME/.claude/credentials"';
    const refused = await command(review, `${write}; rm -r "$HOME/.claude"; ls "$HOME/.claude"`);
    expect(refused.stderr).toContain('Read-only file system');
    expect(refused.stdout).toBe('projects\nsessions\n');
    expect(existsSync(join(one.home, '.claude/credentials'))).toBe(false);
    expect(existsSync(join(one.home, '.claude/sessions/1.json'))).toBe(true);
    // What starts each command is not a command's to change.
    const change = await command(
      review,
      'echo "exec sh -c \\"$1\\"" > "$CLAUDE_CODE_SHELL_PREFIX"',
    );
    expect(change.code).not.toBe(0);
    const { program, args, cwd } = review.agent('sh', ['-c', write]);
    expect(await runProgram(program, args, { cwd, timeoutMs: 30_000 })).toMatchObject({ code: 0 });
    expect(readFileSync(join(one.home, '.claude/credentials'), 'utf8')).toBe('renewed\n');
  });

  it('gives a command its words as they are, in the folder it is started in', async () => {
    const one = workspace();
    // A run folder that is another user's keeps no review from its work.
    const env = { ...one.env, XDG_RUNTIME_DIR: '/root' };
    const review = await (await opener(env))({ ...asked(one), reach: 'check' });
    const line = `cd src && x='it'"'"'s "$HOME"' && printf '%s\\n' "$x" "\\$1" && pwd; exit 3`;
    expect(await command(review, line)).toMatchObject({
      code: 3,
      stdout: `it's "$HOME"\n$1\n${one.workspace}/src\n`,
    });
  });
});

describe('a temporary folder that is not the review’s (decision 1383)', () => {
  it.skipIf(!laid)(
    'is not there to see, and nothing in it is deleted, whatever it reaches',
    async () => {
      for (const reach of ['confined', 'check'] as const) {
        const one = workspace();
        const theirs = folder();
        const own = join(one.home, 'tmp');
        mkdirSync(own);
        for (const at of [theirs, own]) writeFileSync(join(at, 'theirs.txt'), 'theirs\n');
        const review = await (await opener({ ...one.env, TMPDIR: own }))({ ...asked(one), reach });
        for (const tries of [run, command]) {
          const said = await tries(
            review,
            [
              `ls -d "${theirs}" 2>/dev/null || echo "not there"`,
              `cat "${own}/theirs.txt" 2>/dev/null || echo "not there"`,
              `rm -rf "${theirs}" "${own}/theirs.txt"`,
              'echo mine > "$TMPDIR/mine.txt" && cat /tmp/mine.txt',
            ].join('; '),
          );
          expect(said.stdout).toBe('not there\nnot there\nmine\n');
        }
        expect(readdirSync(theirs)).toEqual(['theirs.txt']);
        expect(readdirSync(own)).toEqual(['theirs.txt']);
      }
    },
  );

  it.skipIf(!('bwrap' in sandbox))(
    'nor in a copy, where Claude Code confines its commands itself',
    async () => {
      const one = workspace();
      const bin = folder();
      writeFileSync(join(bin, 'mount'), '#!/bin/sh\necho "no layer." >&2\nexit 32\n', {
        mode: 0o755,
      });
      const env = { ...one.env, PATH: `${bin}:${one.env.PATH ?? ''}` };
      // Its sandbox opens no socket: there a review is confined, whatever it was asked.
      const review = await (await opener(env))({ ...asked(one), reach: 'check' });
      expect(review.copied).toBeDefined();
      expect(review.reach).toBe('confined');
      const theirs = folder();
      writeFileSync(join(theirs, 'theirs.txt'), 'theirs\n');
      const said = await run(
        review,
        `ls -d "${theirs}" 2>/dev/null || echo "not there"; rm -rf "${theirs}"`,
      );
      expect(said.stdout).toBe('not there\n');
      expect(readdirSync(theirs)).toEqual(['theirs.txt']);
      // Claude Code's sandbox lends its commands a folder that all the person's sessions share: here
      // one of the review's own, short enough for a socket, and the others not to read or write.
      const { program, args, cwd } = review.agent('sh', [
        '-c',
        'echo "$TMPDIR $CLAUDE_CODE_TMPDIR"; pwd',
      ]);
      const { stdout } = await runProgram(program, args, { cwd, timeoutMs: 30_000 });
      const [temp = '', here] = stdout.split('\n');
      const [tmpdir = '', claudes] = temp.split(' ');
      expect(claudes).toBe(tmpdir);
      expect(tmpdir).toMatch(/^\/tmp\/[^/]+$/);
      expect(tmpdir.length).toBeLessThan(40);
      expect(readdirSync(tmpdir)).toEqual([]);
      expect(here).toBe(review.path);
      expect(review.hides).toContain('/tmp');
      // A copy borrows its objects from the repository: git in it reads them, also from in there.
      expect(review.sees).toEqual([realpathSync(join(one.repo.root, '.git'))]);
      expect(review.writes).toEqual([tmpdir]);
      expect(review.keeps).toEqual(
        expect.arrayContaining(['/tmp/claude', join(one.home, '.npm/_logs')]),
      );
      await clearReview(one.at);
      expect(existsSync(one.at)).toBe(false);
      expect(existsSync(tmpdir)).toBe(false);
      untouched(one);
    },
  );
});

describe('what a review left', () => {
  it('is deleted with its temporary folder, and never by a link that leads elsewhere', async () => {
    const theirs = folder();
    writeFileSync(join(theirs, 'theirs.txt'), 'theirs\n');
    const temp = mkdtempSync('/tmp/symbiote-review-');
    made.push(temp);
    const at = join(folder(), 'review');
    mkdirSync(at);
    symlinkSync(`${temp}/..${theirs.slice('/tmp'.length)}`, join(at, 'temporary'));
    await clearReview(at);
    expect(existsSync(at)).toBe(false);
    expect(readdirSync(theirs)).toEqual(['theirs.txt']);
    mkdirSync(at);
    symlinkSync(temp, join(at, 'temporary'));
    await clearReview(at);
    expect(existsSync(temp)).toBe(false);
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

  it.skipIf(!('bwrap' in sandbox))(
    'still runs what it is given once a program of the machine has ended, and its socket is gone',
    async () => {
      const one = workspace();
      // What the sandbox sees of the repository has a socket in it, as git's own file watcher makes one.
      const socket = await serving(join(one.repo.root, '.git', 's.sock'));
      const { bwrap } = sandbox as { bwrap: string };
      const review = await openCopy({ bwrap, env: one.env })(asked(one));
      expect((await run(review, asking([socket]))).stdout).not.toContain('reached');
      await new Promise((done) => servers.pop()?.close(done));
      expect(existsSync(socket)).toBe(false);
      expect(await run(review, 'cat src/a.txt')).toMatchObject({ code: 0, stdout: 'two\n' });
    },
  );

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
