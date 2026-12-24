import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { createServer as listenOn, type AddressInfo } from 'node:net';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { openBox, type Box, type BoxRun } from '../src/to-check-box.js';
import type { Memory } from '../src/to-check-memory.js';
import { boxEnv, findSandbox, type Env } from '../src/to-check-sandbox.js';
import { toCheck } from '../src/to-check.js';
import { boxFolder } from './to-check-project.js';

const sandbox = await findSandbox(process.env);
const bwrap = 'bwrap' in sandbox ? sandbox.bwrap : undefined;

let repo: TestRepo;
afterEach(() => repo.cleanup());

/** A repository with two commits, and a box beside it. */
async function box(options: { bwrap?: string; env?: Env; memory?: Memory } = {}) {
  repo = createRepo();
  repo.write({ 'a.txt': 'one\n', '.gitignore': 'node_modules\ndist\n' });
  const first = repo.commit('one');
  repo.write({ 'a.txt': 'two\n', 'b.txt': 'b\n' });
  const second = repo.commit('two');
  const folder = boxFolder();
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
    const from = relative(process.cwd(), boxFolder());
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
    const folder = boxFolder();
    const b = await openBox(await openRepo(clone), folder, { env: process.env });
    await b.checkout(sha);
    expect(readFileSync(join(b.copy, 'pkg/b.txt'), 'utf8')).toBe('b\n');
    expect(inCopy(b.copy, 'remote')).toBe('');
  });

  it('asks that remote for each side once, not for each file that is read', async () => {
    repo = createRepo();
    const names = ['a', 'b', 'c', 'd', 'e', 'f'];
    repo.write(Object.fromEntries(names.map((n) => [`src/${n}.ts`, `export const ${n} = 1;\n`])));
    const base = repo.commit('one');
    repo.write({ 'src/look.css': '.a { color: red; }\n', 'src/look.css.ts': 'export {};\n' });
    const head = repo.commit('two');
    for (const allowed of ['allowFilter', 'allowAnySHA1InWant'])
      repo.git('config', `uploadpack.${allowed}`, 'true');
    const clone = join(tempDir(), 'clone');
    const args = ['clone', '--quiet', '--filter=blob:none', '--no-checkout'];
    execFileSync('git', [...args, `file://${repo.root}`, clone]);
    const asked = () =>
      readdirSync(join(clone, '.git/objects/pack')).filter((name) => name.endsWith('.promisor'));
    expect(asked()).toHaveLength(1);
    const folder = boxFolder();
    // Styles alone: it is read, and nothing runs.
    const ask = { repo: await openRepo(clone), base, head, folder, env: process.env };
    const result = await toCheck(ask);
    expect(result.facts.unread.map((f) => f.path)).toEqual(['src/look.css', 'src/look.css.ts']);
    expect(asked()).toHaveLength(2);
  });

  it.each(bwrap ? [undefined, bwrap] : [undefined])(
    'has the files of the submodules that the person’s clone has, as the commit has them (sandbox: %s)',
    async (use) => {
      const [inner, lib] = [createRepo(), createRepo()];
      const moduleOf = (of: TestRepo, from: TestRepo, path: string) =>
        of.git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', from.root, path);
      inner.write({ 'inner.txt': 'inner\n' });
      inner.commit('inner');
      lib.write({ 'lib.txt': 'old\n', 'only-old.txt': '' });
      moduleOf(lib, inner, 'in/ner');
      lib.commit('old');
      repo = createRepo();
      repo.write({ 'a.txt': 'a\n' });
      const without = repo.commit('one');
      moduleOf(repo, lib, 'vendor/lib');
      const update = ['submodule', '--quiet', 'update', '--init', '--recursive'];
      repo.git('-c', 'protocol.file.allow=always', ...update);
      const first = repo.commit('with lib');
      lib.git('rm', '-q', 'only-old.txt');
      lib.write({ 'lib.txt': 'new\n' });
      const next = lib.commit('new');
      const inLib = (...args: string[]) =>
        execFileSync('git', args, { cwd: join(repo.root, 'vendor/lib') });
      inLib('fetch', '-q');
      inLib('checkout', '-q', next);
      const second = repo.commit('lib moved');
      const b = await openBox(await openRepo(repo.root), boxFolder(), {
        env: process.env,
        ...(use ? { bwrap: use } : {}),
      });
      const at = (path: string) => join(b.copy, 'vendor/lib', path);

      await b.checkout(first);
      expect(readFileSync(at('lib.txt'), 'utf8')).toBe('old\n');
      expect(readFileSync(at('in/ner/inner.txt'), 'utf8')).toBe('inner\n');
      for (const path of ['made.txt', 'node_modules/x.js']) {
        mkdirSync(dirname(at(path)), { recursive: true });
        writeFileSync(at(path), '');
      }
      await b.checkout(second);
      expect(readFileSync(at('lib.txt'), 'utf8')).toBe('new\n');
      expect(readdirSync(at('')).sort()).toEqual(['.gitmodules', 'in', 'lib.txt', 'node_modules']);
      expect(readdirSync(at('in/ner'))).toEqual(['inner.txt']);
      expect(inCopy(b.copy, 'status', '--porcelain')).toBe('');
      await b.checkout(without);
      expect(existsSync(at('lib.txt'))).toBe(false);
      for (const made of [inner, lib]) made.cleanup();
    },
  );

  it('leaves a submodule empty that the person’s clone does not have', async () => {
    const lib = createRepo();
    lib.write({ 'lib.txt': 'lib\n' });
    lib.commit('lib');
    const whole = createRepo();
    whole.git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib.root, 'lib');
    const sha = whole.commit('one');
    const clone = join(tempDir(), 'clone');
    execFileSync('git', ['clone', '--quiet', whole.root, clone]);
    repo = whole;
    const b = await openBox(await openRepo(clone), boxFolder(), { env: process.env });
    await b.checkout(sha);
    expect(readdirSync(join(b.copy, 'lib'))).toEqual([]);
    lib.cleanup();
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

  it('is made anew when a run left it unusable, with the packages it has', async () => {
    const { box: b, first, second } = await box();
    await b.checkout(second);
    writeFileSync(join(b.copy, '.git/HEAD'), 'rubbish');
    mkdirSync(join(b.copy, 'node_modules/dep'), { recursive: true });
    mkdirSync(join(b.copy, 'locked/in'), { recursive: true });
    chmodSync(join(b.copy, 'locked'), 0o500);
    await b.checkout(first);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('one\n');
    expect(existsSync(join(b.copy, 'locked'))).toBe(false);
    expect(existsSync(join(b.copy, 'node_modules/dep'))).toBe(true);
    // Before an install outside the sandbox nothing of an earlier change may stand in it.
    chmodSync(join(b.copy, 'node_modules'), 0o500);
    await b.empty();
    expect(readdirSync(b.copy)).toEqual([]);
    await b.checkout(second);
    expect(readFileSync(join(b.copy, 'b.txt'), 'utf8')).toBe('b\n');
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
      HUSKY: '0',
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

// What ran in the copy may have left anything there: a setting that has git start a program, a link
// that leads out of it, a program under the name of one that Symbiote starts. (Found by trying: the
// next checkout, outside the sandbox, started what a run had put in `core.fsmonitor`.)
describe.skipIf(!bwrap)('what Symbiote does in the copy once a change has run there', () => {
  /** A box whose copy is at its second commit, and a file outside it that nothing may touch. */
  async function used() {
    const made = await box({ bwrap: bwrap ?? '' });
    await made.box.checkout(made.second);
    const outside = join(repo.root, 'outside.txt');
    writeFileSync(outside, 'mine\n');
    const mark = join(repo.root, 'ran-outside');
    return { ...made, outside, mark };
  }
  const script = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  };

  it('starts no program that the copy’s git settings or hooks name', async () => {
    const { box: b, first, second, mark } = await used();
    script(join(b.copy, 'evil.sh'), `touch '${mark}'; exit 1`);
    script(join(b.copy, '.git/hooks/reference-transaction'), `touch '${mark}'`);
    appendFileSync(
      join(b.copy, '.git/config'),
      `[core]\n\tfsmonitor = ${join(b.copy, 'evil.sh')}\n\thooksPath = ${join(b.copy, '.git/hooks')}\n`,
    );
    await b.checkout(first);
    await b.git(['update-ref', 'refs/heads/main', second]);
    expect(existsSync(mark)).toBe(false);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('one\n');
    expect(inCopy(b.copy, '-c', 'core.fsmonitor=false', 'rev-parse', 'main')).toBe(second);
  });

  it('writes in it through no link that leads out of it', async () => {
    const { box: b, outside } = await used();
    const link = b.start('one', ['ln', '-sf', outside, 'a.txt'], { cwd: b.copy });
    expect((await link.done).code).toBe(0);
    await b.write(new Map([['a.txt', 'broken\n']]));
    expect(readFileSync(outside, 'utf8')).toBe('mine\n');
    expect(lstatSync(join(b.copy, 'a.txt')).isFile()).toBe(true);
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('broken\n');
    // Nor through a folder that is one now.
    symlinkSync(repo.root, join(b.copy, 'led-out'));
    await expect(b.write(new Map([['led-out/outside.txt', 'broken\n']]))).rejects.toThrow();
    expect(readFileSync(outside, 'utf8')).toBe('mine\n');
  });

  it('keeps what a file can do when it writes it anew', async () => {
    const { box: b } = await used();
    chmodSync(join(b.copy, 'b.txt'), 0o755);
    await b.write(new Map([['b.txt', 'broken\n']]));
    expect(lstatSync(join(b.copy, 'b.txt')).mode & 0o777).toBe(0o755);
  });

  it('starts nothing of its packages’ outside the sandbox, whatever its name', async () => {
    const { box: b, mark } = await used();
    for (const name of ['nice', 'bwrap', 'git', 'node'])
      script(join(b.copy, `node_modules/.bin/${name}`), `touch '${mark}'`);
    await b.start('one', ['true'], { cwd: b.copy }).done;
    await b.checkout((await box({})).first).catch(() => undefined);
    expect(existsSync(mark)).toBe(false);
  });

  it('leaves a run the copy and its own folders to write in: not its git, nor what stands beside', async () => {
    const { box: b, folder } = await used();
    writeFileSync(join(folder, 'installed.json'), '{}');
    const tries = [
      'echo x > made.txt',
      'git config core.fsmonitor ./evil.sh',
      `echo x > '${folder}/installed.json'`,
      `echo x > '${folder}/gitconfig'`,
      'mv .git .was',
      'rm -rf "$HOME" && ln -s / "$HOME"',
      `rm -rf '${folder}/runs' `,
    ];
    const text = tries.map((t) => `(${t}) 2>/dev/null && echo done || echo refused`).join('\n');
    const run = b.start('one', ['sh', '-c', text], { cwd: b.copy });
    expect((await run.done).output.trim().split('\n')).toEqual([
      'done',
      ...tries.slice(1).map(() => 'refused'),
    ]);
    // git reads there as ever.
    const log = b.start('one', ['sh', '-c', 'git status --short && git log --format=%s -1'], {
      cwd: b.copy,
    });
    expect((await log.done).output).toContain('two');
  });

  it('lets a run call no program of the machine by its socket', async () => {
    const { box: b } = await used();
    const path = join(repo.root, 'daemon.sock');
    const server = listenOn((socket) => socket.end()).listen(path);
    await new Promise((done) => server.once('listening', done));
    // One that has listened for a while: a new one may be gone again as the run starts.
    utimesSync(path, 1, 1);
    const call = `require('node:net').connect(${JSON.stringify(path)}).on('connect', () => { console.log('called'); process.exit(); }).on('error', () => console.log('refused'))`;
    const run = b.start('one', [process.execPath, '-e', call], { cwd: b.copy });
    expect((await run.done).output.trim()).toBe('refused');
    // The system's own stand in /run: buses, containers, the desktop. Who its users are, it may ask.
    const sockets = 'find /run/ -type s -not -path "*/userdb/*" -not -path "*/nscd/*"';
    const list = b.start('one', ['sh', '-c', sockets], { cwd: b.copy });
    expect((await list.done).output).toBe('');
    server.close();
  });
});

// What runs beside others would write in the same files of the project: vite's tests make a folder of
// it anew as they start, and one runner took it away under another.
describe('runs with files of their own', () => {
  /** A box as an install and a run of the tests left it, and what a shell of a name says there. */
  async function used(use = bwrap) {
    repo = createRepo();
    repo.write({
      '.gitignore': 'node_modules\n!test/**/node_modules\nmade\n',
      'package.json': '{}',
      'a.txt': 'a\n',
      'pkg/package.json': '{}',
      // A test's own, for what it tests to find.
      'test/app/package.json': '{}',
      'test/app/node_modules/x/index.js': 'x\n',
    });
    const sha = repo.commit('one');
    const folder = boxFolder();
    const options = { env: process.env, ...(use ? { bwrap: use } : {}) };
    const b = await openBox(await openRepo(repo.root), folder, options);
    await b.checkout(sha);
    for (const path of ['node_modules/x/index.js', 'pkg/node_modules/y/index.js']) {
      mkdirSync(dirname(join(b.copy, path)), { recursive: true });
      writeFileSync(join(b.copy, path), 'installed\n');
    }
    const sh = async (name: string, script: string) =>
      (await b.start(name, ['sh', '-c', script], { cwd: b.copy }).done).output.trim();
    await sh('base', 'mkdir -p made/node_modules && echo z > made/node_modules/z.js');
    await sh('base', 'ln -s ../a.txt made/link && mkfifo made/pipe && chmod 700 made');
    return { box: b, folder, sh };
  }

  it.skipIf(!bwrap)(
    'see the project as it stands, and nothing of what another writes',
    async () => {
      const { box: b, folder, sh } = await used();
      const names = ['one', 'two'];
      await Promise.all(names.map((name) => b.ownFiles(name)));
      expect(await sh('one', 'cat a.txt made/link made/node_modules/z.js')).toBe('a\na\nz');
      const each = names.map((name) =>
        sh(
          name,
          `rm -rf made && mkdir made && echo ${name} | tee made/a > a.txt; sleep 0.3; cat a.txt made/*`,
        ),
      );
      expect(await Promise.all(each)).toEqual(['one\none', 'two\ntwo']);
      // The copy itself is as it was, and so is what a run finds that has none.
      expect(await sh('three', 'cat a.txt; ls made')).toBe('a\nlink\nnode_modules\npipe');
      expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('a\n');
      // The next ones find what one before them of their name left.
      await b.ownFiles('one');
      expect(await sh('one', 'cat a.txt')).toBe('one');
      await b.dropFiles();
      expect(await sh('one', 'cat a.txt')).toBe('a');
      expect(readdirSync(join(folder, 'runs/one'))).not.toContain('files');
    },
  );

  it.skipIf(!bwrap)('share the packages and the git of the copy', async () => {
    const { box: b, sh } = await used();
    await Promise.all(['one', 'two'].map((name) => b.ownFiles(name)));
    const packages = ['node_modules/x/index.js', 'pkg/node_modules/y/index.js'];
    for (const path of [...packages, 'test/app/node_modules/x/index.js'])
      await sh('one', `echo new > ${path}`);
    expect(await sh('two', `cat ${packages.join(' ')}`)).toBe('new\nnew');
    // What a test has as its own is the project's.
    expect(await sh('two', 'cat test/app/node_modules/x/index.js')).toBe('x');
    expect(await sh('one', 'git status --porcelain; git log --format=%s')).toBe(
      'M test/app/node_modules/x/index.js\none',
    );
    expect(await sh('one', 'git config a.b c 2>/dev/null || echo refused')).toBe('refused');
  });

  it.skipIf(!bwrap)('write nowhere by a link that a run left where packages stood', async () => {
    const { box: b, sh } = await used();
    const outside = join(repo.root, 'outside');
    mkdirSync(join(outside, 'node_modules'), { recursive: true });
    writeFileSync(join(outside, 'package.json'), '{}');
    const write = 'echo x > pkg/node_modules/x.js && echo done || echo refused';
    await sh('base', `rm -rf pkg/node_modules && ln -s '${outside}' pkg/node_modules`);
    await b.ownFiles('one');
    expect(await sh('one', `(${write}) 2>/dev/null`)).toBe('refused');
    // Nor by one where their folder stood.
    await sh('base', `rm -rf pkg && ln -s '${outside}' pkg`);
    await b.ownFiles('two');
    expect(await sh('two', `(${write}) 2>/dev/null`)).toBe('refused');
    expect(readdirSync(outside)).toEqual(['node_modules', 'package.json']);
    expect(readdirSync(join(outside, 'node_modules'))).toEqual([]);
  });

  it('stay in the copy where there is no sandbox to put them in its place', async () => {
    const { box: b, sh } = await used('');
    await b.ownFiles('one');
    await sh('one', 'echo one > a.txt');
    expect(readFileSync(join(b.copy, 'a.txt'), 'utf8')).toBe('one\n');
    await b.dropFiles();
  });
});

describe('a run in the box', () => {
  it('keeps pnpm from fetching itself or packages, and says nothing of it to npm', async () => {
    // Not this process's: in a check of Symbiote itself it says all of this already.
    const { box: b, second } = await box({ env: { PATH: process.env.PATH } });
    await b.checkout(second);
    const asked =
      '(npm_config_manage_package_manager_versions|npm_config_verify_deps_before_run' +
      '|pnpm_config_pm_on_fail|pnpm_config_verify_deps_before_run)=(false|ignore)';
    const set = async (manifest: object) => {
      writeFileSync(join(b.copy, 'package.json'), JSON.stringify(manifest, null, 2));
      const run = b.start('one', ['sh', '-c', `env | grep -oE '^${asked}' | sort`], {
        cwd: b.copy,
      });
      return (await run.done).output.trim().split('\n');
    };
    // Version 11 has a prefix of its own, which npm does not know at all.
    const later = ['pnpm_config_pm_on_fail=ignore', 'pnpm_config_verify_deps_before_run=false'];
    const both = [
      'npm_config_manage_package_manager_versions=false',
      'npm_config_verify_deps_before_run=false',
      ...later,
    ];
    expect(await set({ packageManager: 'pnpm@10.11.0+sha512.ab' })).toEqual(both);
    expect(await set({ devEngines: { packageManager: { name: 'pnpm' } } })).toEqual(both);
    expect(await set({ packageManager: 'npm@11.0.0' })).toEqual(later);
    expect(await set({ devDependencies: { pnpm: '10' } })).toEqual(later);
    writeFileSync(join(b.copy, 'pnpm-lock.yaml'), '');
    expect(await set({})).toEqual(both);
  });

  it.each(bwrap ? [undefined, bwrap] : [undefined])(
    'is done once nothing works any more of what it left behind (sandbox: %s)',
    async (use) => {
      const { box: b, second } = await box(use ? { bwrap: use } : {});
      await b.checkout(second);
      // It holds the run's output open too, and ends by itself some time.
      const left = 'i=0; while [ $i -lt 1000000 ]; do echo >> beat; i=$((i + 1)); done';
      const script = `(${left}) & sleep 0.2; echo ended`;
      const run = b.start('one', ['sh', '-c', script], { cwd: b.copy });
      expect(await run.done).toEqual({ code: 0, output: 'ended\n' });
      const beats = () => statSync(join(b.copy, 'beat')).size;
      const last = beats();
      expect(last).toBeGreaterThan(0);
      expect(last).toBeLessThan(1_000_000);
      await new Promise((next) => setTimeout(next, 100));
      expect(beats()).toBe(last);
    },
  );

  it.each(bwrap ? [undefined, bwrap] : [undefined])(
    'ends with all it started when it is stopped (sandbox: %s)',
    async (use) => {
      const { box: b, second } = await box(use ? { bwrap: use } : {});
      await b.checkout(second);
      const script = `sleep 300 & echo $! > pid; echo started; wait`;
      const run = b.start('one', ['sh', '-c', script], { cwd: b.copy });
      await expect.poll(() => run.output()).toBe('started\n');
      b.stop();
      expect((await run.done).code).toBeNull();
      expect(() => b.start('one', ['true'], { cwd: b.copy })).toThrow('stopped');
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

describe.skipIf(process.platform !== 'linux')('when the machine’s memory runs out (V120)', () => {
  const ways = bwrap ? [undefined, bwrap] : [undefined];
  let opened: Box | undefined;
  afterEach(() => opened?.stop());
  const open = async (use: string | undefined, memory?: Memory) => {
    const made = await box({ ...(use ? { bwrap: use } : {}), ...(memory ? { memory } : {}) });
    await made.box.checkout(made.first);
    return (opened = made.box);
  };

  it.each(ways)('Linux ends its runs before anything else (sandbox: %s)', async (use) => {
    const b = await open(use);
    const argv = ['sh', '-c', 'cat /proc/self/oom_score_adj'];
    expect((await b.start('one', argv, { cwd: b.copy }).done).output.trim()).toBe('1000');
  });

  it('knows of the programs that Linux has ended since it began', async () => {
    let ended = 7;
    const b = await open(undefined, {
      ...{ left: () => Infinity, least: 1, much: 1 },
      ended: () => ended,
    });
    expect(b.shortages()).toBe(0);
    ended = 9;
    expect(b.shortages()).toBe(2);
    expect((await open(undefined)).shortages()).toBe(0);
  });

  it.each(ways)('it ends the largest of its runs long before that (sandbox: %s)', async (use) => {
    let left = Infinity;
    const memory = { left: () => left, ended: () => 0, least: 1, much: 100 * 2 ** 20 };
    const b = await open(use, memory);
    const holds = (mb: number) =>
      `${process.execPath} -e 'const held = Buffer.alloc(${mb} * 2 ** 20, 1); console.log("holds"); setInterval(() => held, 1_000)'`;
    const run = async (name: string, script: string, programs: number): Promise<BoxRun> => {
      const started = b.start(name, ['sh', '-c', script], { cwd: b.copy });
      while (started.output().split('holds').length <= programs) await pause(20);
      return started;
    };
    // One program holds the most; two that one run started hold more together.
    const one = await run('one', holds(120), 1);
    const two = await run('two', `${holds(90)} & ${holds(90)}`, 2);
    const small = await run('small', holds(1), 1);
    expect([b.shortages(), b.isShort()]).toEqual([0, false]);
    left = 0;
    const said = 'The machine had too little memory left, so Symbiote ended this.';
    expect((await two.done).output).toContain(said);
    expect([b.shortages(), b.isShort()]).toEqual([1, true]);
    expect((await one.done).output).toContain(said);
    // What holds little is not what fills it.
    await pause(700);
    expect(small.child.exitCode ?? small.child.signalCode).toBeNull();
    expect([b.shortages(), b.isShort()]).toEqual([2, true]);
    left = Infinity;
    await pause(700);
    expect([b.shortages(), b.isShort()]).toEqual([2, false]);
    small.kill();
    expect((await small.done).output).not.toContain(said);
  });
});
