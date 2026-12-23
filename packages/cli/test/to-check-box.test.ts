import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { boxEnv, findSandbox, openBox } from '../src/to-check-box.js';

const sandbox = await findSandbox(process.env);
const bwrap = 'bwrap' in sandbox ? sandbox.bwrap : undefined;

let repo: TestRepo;
afterEach(() => repo.cleanup());

/** A repository with two commits, and a box beside it. */
async function box(options: { bwrap?: string } = {}) {
  repo = createRepo();
  repo.write({ 'a.txt': 'one\n', '.gitignore': 'node_modules\ndist\n' });
  const first = repo.commit('one');
  repo.write({ 'a.txt': 'two\n', 'b.txt': 'b\n' });
  const second = repo.commit('two');
  const folder = join(tempDir(), 'box');
  const opened = await openBox(await openRepo(repo.root), folder, { env: process.env, ...options });
  return { box: opened, folder, first, second };
}
const inCopy = (copy: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: copy, encoding: 'utf8' }).trim();

describe('the copy a change is broken in (V120)', () => {
  it('is a repository of its own at the commit: nothing done in it reaches the person’s', async () => {
    const { box: b, second } = await box();
    repo.write({ 'a.txt': 'not committed\n' });
    await b.checkout(second);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('two\n');
    expect(inCopy(b.copy, 'rev-parse', 'HEAD')).toBe(second);
    expect(inCopy(b.copy, 'remote')).toBe('');
    expect(inCopy(b.copy, 'log', '--format=%s')).toBe('two\none');
    expect(repo.git('worktree', 'list').split('\n')).toHaveLength(1);
    // A program that forgets its folder ends up here: what it does to branches stays here.
    inCopy(b.copy, 'checkout', '-q', '-b', 'made-here');
    inCopy(b.copy, 'update-ref', '-d', 'refs/heads/main');
    expect(repo.git('branch', '--format=%(refname:short)')).toBe('main');
  });

  it('has whole paths, also where its folder is given from here', async () => {
    repo = createRepo();
    const from = relative(process.cwd(), join(tempDir(), 'box'));
    const made = await openBox(await openRepo(repo.root), from, { env: process.env });
    expect([made.folder, made.copy].filter((path) => !isAbsolute(path))).toEqual([]);
  });

  it('at another commit is that commit alone, but for the packages it has', async () => {
    const { box: b, first, second } = await box();
    await b.checkout(second);
    writeFileSync(join(b.copy, 'a.txt'), 'broken\n');
    for (const path of ['node_modules/x/index.js', 'pkg/node_modules/y.js', 'dist/a.js', 'c.txt']) {
      mkdirSync(dirname(join(b.copy, path)), { recursive: true });
      writeFileSync(join(b.copy, path), 'x');
    }
    await b.checkout(first);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('one\n');
    const there = (path: string) => existsSync(join(b.copy, path));
    expect(['b.txt', 'c.txt', 'dist'].filter(there)).toEqual([]);
    expect(['node_modules/x/index.js', 'pkg/node_modules/y.js'].filter(there)).toHaveLength(2);
  });

  it('has every file, where the person’s clone left them at its remote', async () => {
    repo = createRepo();
    repo.write({ 'a.txt': 'a\n', 'pkg/b.txt': 'b\n' });
    const sha = repo.commit('one');
    for (const allowed of ['allowFilter', 'allowAnySHA1InWant'])
      repo.git('config', `uploadpack.${allowed}`, 'true');
    const clone = join(tempDir(), 'clone');
    const args = ['clone', '--quiet', '--filter=blob:none', '--no-checkout'];
    execFileSync('git', [...args, `file://${repo.root}`, clone]);
    const folder = join(tempDir(), 'box');
    const b = await openBox(await openRepo(clone), folder, { env: process.env });
    await b.checkout(sha);
    expect(readFileSync(join(b.copy, 'pkg/b.txt'), 'utf8')).toBe('b\n');
    expect(inCopy(b.copy, 'remote')).toBe('');
  });

  it('has its packages’ own commands at hand, as a script has: the nearest first', async () => {
    const { box: b, second } = await box();
    await b.checkout(second);
    for (const at of ['', 'pkg/']) {
      const bin = join(b.copy, `${at}node_modules/.bin`);
      mkdirSync(bin, { recursive: true });
      for (const name of at ? ['near'] : ['near', 'far'])
        writeFileSync(join(bin, name), `#!/bin/sh\necho ${name} of ${at || 'root'}\n`, {
          mode: 0o755,
        });
    }
    const run = b.start('one', ['sh', '-c', 'near; far'], { cwd: join(b.copy, 'pkg') });
    expect((await run.done).output).toBe('near of pkg/\nfar of root\n');
  });

  it('is made anew when a run left it unusable', async () => {
    const { box: b, first, second } = await box();
    await b.checkout(second);
    writeFileSync(join(b.copy, '.git/HEAD'), 'rubbish');
    mkdirSync(join(b.copy, 'locked/in'), { recursive: true });
    chmodSync(join(b.copy, 'locked'), 0o500);
    await b.checkout(first);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('one\n');
    expect(existsSync(join(b.copy, 'locked'))).toBe(false);
  });
});

describe('boxEnv', () => {
  it('keeps the environment, without secrets, the person’s sessions and this git', () => {
    const env = boxEnv(
      {
        PATH: '/bin',
        LANG: 'C',
        HOME: '/home/me',
        GITHUB_TOKEN: 'x',
        MY_API_KEY: 'x',
        DB_PASSWORD: 'x',
        AWS_SECRET_ACCESS_KEY: 'x',
        SSH_AUTH_SOCK: 'x',
        GIT_DIR: 'x',
        SYMBIOTE_CACHE_DIR: 'x',
        WAYLAND_DISPLAY: 'x',
        DBUS_SESSION_BUS_ADDRESS: 'x',
        WSL_INTEROP: 'x',
        XDG_CACHE_HOME: 'x',
      },
      { home: '/box/home', tmp: '/tmp', gitconfig: '/box/gitconfig' },
    );
    expect(env).toEqual({
      PATH: '/bin',
      LANG: 'C',
      HOME: '/box/home',
      TMPDIR: '/tmp',
      GIT_CONFIG_GLOBAL: '/box/gitconfig',
      PLAYWRIGHT_BROWSERS_PATH: '/home/me/.cache/ms-playwright',
      COREPACK_HOME: '/home/me/.cache/node/corepack',
    });
  });
});

describe('findSandbox', () => {
  /** A folder with a `bwrap` that does what `script` says. */
  const withBwrap = (script: string) => {
    const bin = tempDir();
    writeFileSync(join(bin, 'bwrap'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    return { PATH: bin };
  };
  it('says why there is none', async () => {
    repo = createRepo();
    expect(await findSandbox({ PATH: '/bin' }, 'darwin')).toEqual({
      why: 'Broken code runs in a sandbox only, which Symbiote has on Linux only for now.',
    });
    expect(await findSandbox({ PATH: tempDir() }, 'linux')).toEqual({
      why: 'Broken code runs in a sandbox only: install bubblewrap (bwrap).',
    });
    const refused = withBwrap('echo "bwrap: setting up uid map: Permission denied" >&2; exit 1');
    expect(await findSandbox(refused, 'linux')).toEqual({
      why: 'Broken code runs in a sandbox only, and bubblewrap cannot make one here: setting up uid map: Permission denied.',
    });
    expect(await findSandbox(withBwrap('exit 0'), 'linux')).toMatchObject({
      bwrap: expect.stringMatching(/\/bwrap$/) as string,
    });
  });
});

/** What a program in the box can do: a line `name: done` or `name: refused` each. */
const PROBE = `
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import http from 'node:http';
const [repo, port, pid] = process.argv.slice(2);
const said = [];
const attempt = (name, task) => { try { task(); said.push(name + ': done'); } catch { said.push(name + ': refused'); } };
attempt('write in the copy', () => writeFileSync('made', 'x'));
attempt('write in its home', () => writeFileSync(homedir() + '/made', 'x'));
attempt('write in its temp folder', () => writeFileSync(tmpdir() + '/made', 'x'));
attempt('write in the repository', () => appendFileSync(repo + '/a.txt', 'x'));
attempt('delete the repository', () => rmSync(repo, { recursive: true, force: true }));
attempt('signal the program that started it', () => process.kill(Number(pid), 0));
const get = (name, at) => new Promise((done) => {
  http.get({ host: '127.0.0.1', port: at }, () => { said.push(name + ': done'); done(); }).on('error', () => { said.push(name + ': refused'); done(); });
});
await get('call a port of the machine', Number(port));
const own = http.createServer((_, res) => res.end()).listen(0, '127.0.0.1', async () => {
  await get('call its own port', own.address().port);
  own.close(); own.closeAllConnections();
  if (process.send) process.send(said, () => process.disconnect());
  else console.log(said.join('\\n'));
});
`;

describe.skipIf(!bwrap)('the sandbox', () => {
  it('lets broken code write in the copy and its own folders, and reach nothing else', async () => {
    const { box: b, second } = await box({ bwrap: bwrap ?? '' });
    await b.checkout(second);
    const server = createServer((_, res) => res.end()).listen(0, '127.0.0.1');
    await new Promise((done) => server.once('listening', done));
    writeFileSync(join(b.copy, 'probe.mjs'), PROBE);
    const { port } = server.address() as AddressInfo;
    const argv = [process.execPath, 'probe.mjs', repo.root, String(port), String(process.pid)];
    const run = b.start('one', argv, { cwd: b.copy, ipc: true });
    const said = await new Promise((done) => run.child.once('message', done));
    expect(await run.done).toMatchObject({ code: 0 });
    server.close();
    expect(said).toEqual([
      'write in the copy: done',
      'write in its home: done',
      'write in its temp folder: done',
      'write in the repository: refused',
      'delete the repository: refused',
      'signal the program that started it: refused',
      'call a port of the machine: refused',
      'call its own port: done',
    ]);
    expect(readFileSync(join(repo.root, 'a.txt'), 'utf8')).toBe('two\n');
    // git works there, on the history the copy borrows from a repository it cannot write to.
    const log = b.start('one', ['git', 'log', '--format=%s'], { cwd: b.copy });
    expect(await log.done).toEqual({ code: 0, output: 'two\none\n' });
  });
});

describe('a run in the box', () => {
  it('keeps pnpm from fetching the version the project names, and says nothing of it to npm', async () => {
    const { box: b, second } = await box();
    await b.checkout(second);
    const set = async (manifest: object) => {
      writeFileSync(join(b.copy, 'package.json'), JSON.stringify(manifest, null, 2));
      const run = b.start('one', ['sh', '-c', 'env | grep -c manage_package || true'], {
        cwd: b.copy,
      });
      return (await run.done).output.trim();
    };
    expect(await set({ packageManager: 'pnpm@10.11.0+sha512.ab' })).toBe('1');
    expect(await set({ devEngines: { packageManager: { name: 'pnpm' } } })).toBe('1');
    expect(await set({ packageManager: 'npm@11.0.0' })).toBe('0');
    expect(await set({ devDependencies: { pnpm: '10' } })).toBe('0');
  });

  it.each(bwrap ? [undefined, bwrap] : [undefined])(
    'ends with all it started when it is stopped (sandbox: %s)',
    async (use) => {
      const { box: b, second } = await box(use ? { bwrap: use } : {});
      await b.checkout(second);
      const script = `sleep 300 & echo $! > pid; echo started; wait`;
      const run = b.start('one', ['sh', '-c', script], { cwd: b.copy });
      await expect.poll(() => run.output()).toBe('started\n');
      run.kill();
      expect((await run.done).code).toBeNull();
      if (use) return; // Its processes have numbers of their own.
      const pid = Number(readFileSync(join(b.copy, 'pid'), 'utf8'));
      await expect
        .poll(() =>
          execFileSync('sh', ['-c', `ps -o stat= -p ${pid} || true`], { encoding: 'utf8' })
            .replace(/^Z.*/, '')
            .trim(),
        )
        .toBe('');
    },
  );
});
