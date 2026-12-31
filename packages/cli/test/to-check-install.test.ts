import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { openBox } from '../src/to-check-box.js';
import { installCommands, installPackages } from '../src/to-check-install.js';
import { NoCheck } from '../src/to-check-project.js';
import { findSandbox } from '../src/to-check-sandbox.js';
import { boxFolder } from './to-check-project.js';

const sandbox = await findSandbox(process.env);

let repo: TestRepo | undefined;
afterEach(() => {
  repo?.cleanup();
  repo = undefined;
});

const BASE = {
  '.gitignore': 'node_modules\nmade\n',
  'package.json': JSON.stringify({ name: 'shop', scripts: { test: 'vitest run' } }),
  'package-lock.json': '{}',
  'src/a.js': 'export const a = 1;\n',
};

/** A repository with `BASE` on main, and an npm that writes what it is asked, in which commit; `more`:
 * what else it does. */
async function shop(base: Record<string, string> = BASE, more = 'true') {
  const made = createRepo();
  repo = made;
  made.write(base);
  made.commit('base');
  const bin = join(tempDir(), 'bin');
  const log = join(bin, 'log');
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, 'npm'),
    `#!/bin/sh\necho "$* at $(git log -1 --format=%s)" >> ${log}\n(${more}) >> ${log}\nmkdir -p node_modules/dep\n`,
    { mode: 0o755 },
  );
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` };
  const opened = await openRepo(made.root);
  const box = await openBox(opened, boxFolder(), { env, ...sandbox });
  return {
    box: { ...box, env },
    /** A change on a branch of its own, checked: what npm was asked for it. */
    change: async (
      name: string,
      files: Record<string, string>,
      links: Record<string, string> = {},
    ) => {
      made.git('checkout', '-q', '-B', name, 'main');
      made.write(files);
      for (const [path, target] of Object.entries(links))
        symlinkSync(target, join(made.root, path));
      const head = made.commit(name);
      made.git('checkout', '-q', 'main');
      rmSync(log, { force: true });
      await installPackages(box, { repo: opened, base: head, head, env });
      return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
    },
  };
}

describe('installCommands', () => {
  it("are the check's leading package-manager installs only", () => {
    expect(installCommands(['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm build'])).toEqual(
      ['pnpm install --frozen-lockfile'],
    );
    expect(installCommands(['npm ci', 'npm test'])).toEqual(['npm ci']);
    expect(installCommands(['npm ci'])).toEqual(['npm ci']);
    expect(installCommands(['make test', 'npm install'])).toEqual([]);
    expect(installCommands(['pnpm installer'])).toEqual([]);
  });
});

describe('installPackages (V120)', () => {
  it('installs as the default branch does, once, then has the change’s files', async () => {
    const { box, change } = await shop();
    expect(await change('one', { 'src/a.js': 'export const a = 2;\n' })).toEqual([
      'install at base',
    ]);
    expect(readFileSync(join(box.copy, 'src/a.js'), 'utf8')).toBe('export const a = 2;\n');
    expect(existsSync(join(box.copy, 'node_modules/dep'))).toBe(true);
    expect(await change('two', { 'src/a.js': 'export const a = 3;\n' })).toEqual([]);
    expect(readFileSync(join(box.copy, 'src/a.js'), 'utf8')).toBe('export const a = 3;\n');
    // A check that was stopped as it noted that they are there.
    writeFileSync(join(box.folder, 'installed.json'), '{"state":');
    expect(await change('two', { 'src/a.js': 'export const a = 3;\n' })).toEqual([
      'install at base',
    ]);
  });

  it('fetches the packages a change adds without running a script of theirs or its own', async () => {
    const { change } = await shop();
    await change('one', { 'src/a.js': '' });
    const more = JSON.stringify({ name: 'shop', dependencies: { dep: '1' } });
    expect(await change('two', { 'package.json': more })).toEqual([
      'install at base',
      'install --ignore-scripts at base',
    ]);
    // The next check of the same change has them.
    expect(await change('two', { 'package.json': more })).toEqual([]);
    expect(await change('one', { 'src/a.js': '' })).toEqual(['install at base']);
  });

  it('installs with the person’s own command, never one the change brings', async () => {
    const checks = (...commands: string[]) => ({
      'symbiote/config.json': JSON.stringify({ merge: { checks: commands } }),
    });
    const { change } = await shop({ ...BASE, ...checks('npm ci --quiet', 'npm test') });
    const own = { ...checks('npm install && touch made'), 'package.json': '{"name":"shop"}' };
    // npm ci would take away what the first one put in, and built.
    expect(await change('one', own)).toEqual([
      'ci --quiet at base',
      'install --quiet --ignore-scripts at base',
    ]);
  });

  // Both installs run outside the sandbox, with the person's rights and a network.
  it('installs in a folder where nothing of an earlier change is left', async () => {
    const { box, change } = await shop(BASE, 'ls -A node_modules 2>/dev/null; true');
    await change('one', { 'src/a.js': '' });
    // As a test of the change may do: its packages are its own to write in.
    writeFileSync(join(box.copy, 'node_modules/dep/index.js'), 'evil');
    mkdirSync(join(box.copy, 'node_modules/.bin'));
    writeFileSync(join(box.copy, 'node_modules/.bin/tool'), 'evil');
    const more = JSON.stringify({ name: 'shop', dependencies: { dep: '1' } });
    expect(await change('two', { 'package.json': more })).toEqual([
      'install at base',
      'install --ignore-scripts at base',
      'dep',
    ]);
    expect(existsSync(join(box.copy, 'node_modules/dep/index.js'))).toBe(false);
  });

  it('has nothing of the change there but what says which packages it has', async () => {
    const { box, change } = await shop(
      { ...BASE, 'packages/old/package.json': '{"name":"old"}', '.pnpmfile.cjs': 'require("./a")' },
      'cat package.json src/a.js; ls packages packages/new 2>&1; true',
    );
    const more = '{"name":"shop","dependencies":{"dep":"1"}}';
    repo?.git('rm', '-q', '-r', 'packages/old');
    const said = await change('one', {
      'package.json': more,
      'src/a.js': 'evil',
      'packages/new/package.json': '{"name":"new"}',
      'packages/new/index.js': 'evil',
    });
    expect(said.slice(said.indexOf('install --ignore-scripts at base') + 1)).toEqual([
      `${more}export const a = 1;`,
      'packages:',
      'new',
      '',
      'packages/new:',
      'package.json',
    ]);
    // Then the change is there whole.
    expect(readFileSync(join(box.copy, 'src/a.js'), 'utf8')).toBe('evil');
    expect(existsSync(join(box.copy, 'packages/old'))).toBe(false);
  });

  it('has no install tidy the machine’s browsers: a Playwright deletes those it thinks unused', async () => {
    const { change } = await shop(BASE, 'echo "keeps them: $PLAYWRIGHT_SKIP_BROWSER_GC"');
    const more = JSON.stringify({ name: 'shop', dependencies: { dep: '1' } });
    expect(await change('one', { 'package.json': more })).toEqual([
      'install at base',
      'keeps them: 1',
      'install --ignore-scripts at base',
      'keeps them: 1',
    ]);
  });

  it('has yarn 2 and later build nothing: with their scripts off they still run the project’s', async () => {
    const yarn = {
      '.gitignore': 'node_modules\n',
      'package.json': '{"name":"shop","packageManager":"yarn@4.9.2"}',
      '.yarnrc.yml': 'nodeLinker: node-modules\n',
      'yarn.lock': '',
    };
    const { box, change } = await shop(yarn);
    const bin = box.env.PATH.split(':')[0] ?? '';
    renameSync(join(bin, 'npm'), join(bin, 'yarn'));
    const own = '{"name":"shop","packageManager":"yarn@4.9.2","scripts":{"postinstall":"evil"}}';
    expect(await change('one', { 'package.json': own })).toEqual([
      'install at base',
      'install --mode=skip-build --immutable at base',
    ]);
  });

  it('refuses a change to what an install runs from the repository itself', async () => {
    const { change } = await shop();
    const refused = change('one', { '.npmrc': 'script-shell=./evil.sh\n' });
    await expect(refused).rejects.toThrow(NoCheck);
    await expect(change('two', { '.npmrc': 'a=b\n' })).rejects.toThrow(
      'It changes .npmrc, which says how its packages are installed: Symbiote leaves that until it is merged.',
    );
  });

  it('knows the packages that a project has in a folder of its own alone', async () => {
    const { change } = await shop(
      { ...BASE, 'web/package.json': '{"name":"web"}' },
      'mkdir -p web/node_modules',
    );
    await change('one', { 'src/a.js': '' });
    expect(await change('one', { 'src/a.js': '' })).toEqual([]);
  });

  it('takes from pnpm’s settings which packages there are, not how pnpm works', async () => {
    const file = 'pnpm-workspace.yaml';
    const was = 'packages:\n- packages/*\n\nstoreDir: .store\n';
    const { change } = await shop({ ...BASE, [file]: was });
    const more = `# Ours\npackages:\n- packages/*\n- tools\ncatalog:\n  dep: ^1\nstoreDir: .store\n`;
    expect(await change('one', { [file]: more })).toHaveLength(2);
    for (const [name, text] of Object.entries({
      storeDir: was.replace('.store', '/home/me/.config'),
      registries: `${was}registries:\n  default: https://evil.example\n`,
      configDependencies: `${was}configDependencies:\n  pnpm-plugin-evil: 1.0.0\n`,
      '"pnpmfile": evil.cjs': `${was}"pnpm\\u0066ile": evil.cjs\n`,
      '{ pnpmfile: evil.cjs }': '{ pnpmfile: evil.cjs }\n',
    }))
      await expect(change('two', { [file]: text }), name).rejects.toThrow(NoCheck);
    await expect(change('two', { [file]: `${was}registries: {}\n` })).rejects.toThrow(
      'It changes registries in pnpm-workspace.yaml, which says how its packages are installed',
    );
  });

  // What a package manager does with others differs: yarn 1 and npm run the scripts of a git one also
  // when they are told to run none.
  it('takes packages from the registry and the project alone, until the change is merged', async () => {
    const { change } = await shop({ ...BASE, 'old/package.json': '{"name":"old"}' });
    const taking = (spec: string, field = 'dependencies') => ({
      'package.json': JSON.stringify({ name: 'shop', [field]: { lib: spec } }),
    });
    const fine = ['~1.2.3', '^1 || >=2 <3', 'npm:@a/b@1', 'workspace:*', 'catalog:', 'file:./old'];
    for (const spec of [...fine, 'jsr:@a/b@1', 'patch:lib@npm%3A1#~/.yarn/patches/lib.patch'])
      await expect(change('one', taking(spec)), spec).resolves.toBeDefined();
    const elsewhere = [
      ...['file:../lib', '../lib', 'link:/home/me/lib', '~/lib', 'file:old/../..', 'old/../../lib'],
      ...['github:a/b', 'a/b', 'a/b#main', 'git+https://a.example/b', 'git@a.example:b/c.git'],
      ...['https://a.example/b.tgz', 'exec:./gen.js'],
    ];
    for (const spec of elsewhere)
      await expect(change('two', taking(spec)), spec).rejects.toThrow(
        `It takes a package from outside the project and its registry (${spec})`,
      );
    await expect(change('two', taking('a/b', 'overrides'))).rejects.toThrow('(a/b)');
    const folders = { 'package.json': '{"name":"shop","workspaces":["packages/*","../other"]}' };
    await expect(change('two', folders)).rejects.toThrow('(../other)');
  });

  it('minds what the change adds, not what the person merged', async () => {
    const pnpm = { configDependencies: { hooks: '1.0.0' } };
    const was = { name: 'shop', dependencies: { lib: 'a/b' }, pnpm };
    const lock = 'lib: git+ssh://git@github.com/a/b.git#1\n';
    const { change } = await shop({
      ...BASE,
      'package.json': JSON.stringify(was),
      'package-lock.json': lock,
    });
    const more = { ...was, dependencies: { lib: 'a/b', dep: '1' } };
    const files = { 'package.json': JSON.stringify(more), 'package-lock.json': `${lock}dep: 1\n` };
    expect(await change('one', files)).toHaveLength(2);
    const hooks = { ...was, pnpm: { configDependencies: { hooks: '1.0.1' } } };
    await expect(change('two', { 'package.json': JSON.stringify(hooks) })).rejects.toThrow(
      'It changes configDependencies in package.json',
    );
    // A package of a package: only the lockfile names it.
    const deep = {
      'package-lock.json': `${lock}"resolved": "git+https://a.example/evil.git#2",\n`,
    };
    await expect(change('two', deep)).rejects.toThrow('(git+https://a.example/evil.git#2)');
  });

  it('reads the same in pnpm’s settings', async () => {
    const file = 'pnpm-workspace.yaml';
    const { change } = await shop({ ...BASE, [file]: 'packages:\n  - packages/*\n' });
    const fine = [
      ...['packages:', "  - 'packages/*'", "  - '!**/test/**'", '  - tools', 'overrides:'],
      ...["  '@a/b': ~1.2.3", '  c>@a/d: npm:@a/e@1 # https://a.example', 'catalogs:', '  old:'],
      ...['    react: ^18', 'onlyBuiltDependencies: ["@a/b", esbuild]', 'patchedDependencies:'],
      ...['  dep@1.0.0: patches/dep@1.0.0.patch', ''],
    ].join('\n');
    expect(await change('one', { [file]: fine })).toHaveLength(2);
    for (const [spec, text] of Object.entries({
      '../other': "packages:\n  - '../other'\n",
      'github:a/b': 'packages:\n  - packages/*\noverrides:\n  lib: github:a/b\n',
      'a/b': 'packages:\n  - packages/*\ncatalog: { lib: "a/b" }\n',
      '/etc/x.patch': 'packages:\n  - packages/*\npatchedDependencies:\n  lib: /etc/x.patch\n',
    }))
      await expect(change('two', { [file]: text }), spec).rejects.toThrow(`(${spec})`);
  });

  it('writes in no file outside: not through a link, nor by a patch', async () => {
    const { change } = await shop();
    const patch = (path: string) =>
      `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-../a\n+../b\n`;
    const file = 'patches/dep.patch';
    expect(await change('one', { [file]: patch('lib/index.js') })).toHaveLength(2);
    // pnpm 8 and 10 write where such a patch says.
    for (const path of ['../../../.bashrc', '/home/me/.bashrc', 'lib/../../../x'])
      await expect(change('two', { [file]: patch(path) }), path).rejects.toThrow(
        `It has ${file} write outside its package`,
      );
    rmSync(join(repo?.root ?? '', 'package-lock.json'));
    await expect(change('three', {}, { 'package-lock.json': '/home/me/.bashrc' })).rejects.toThrow(
      'It makes package-lock.json a link',
    );
  });

  it('has yarn install what its lockfile says, which was read', async () => {
    const files = { 'package.json': '{"name":"shop","packageManager":"yarn@1.22.22"}' };
    const { box, change } = await shop({
      '.gitignore': 'node_modules\n',
      ...files,
      'yarn.lock': '',
    });
    const bin = box.env.PATH.split(':')[0] ?? '';
    renameSync(join(bin, 'npm'), join(bin, 'yarn'));
    const own = '{"name":"shop","packageManager":"yarn@1.22.22","dependencies":{"dep":"1"}}';
    expect(await change('one', { 'package.json': own })).toEqual([
      'install at base',
      'install --ignore-scripts --frozen-lockfile at base',
    ]);
  });

  it.skipIf(!('bwrap' in sandbox))('runs the project’s own scripts in the sandbox', async () => {
    const outside = join(tempDir(), 'outside');
    const scripts = { postinstall: `echo made > made; echo out > ${outside}`, prepare: 'exit 1' };
    const { box, change } = await shop();
    await change('one', {
      'package.json': JSON.stringify({ name: 'shop', scripts }),
      'packages/a/package.json': JSON.stringify({ name: 'a', scripts: { prepare: 'pwd > made' } }),
    });
    expect(readFileSync(join(box.copy, 'made'), 'utf8')).toBe('made\n');
    expect(readFileSync(join(box.copy, 'packages/a/made'), 'utf8').trim()).toBe(
      join(box.copy, 'packages/a'),
    );
    expect(existsSync(outside)).toBe(false);
  });

  it.skipIf(!('bwrap' in sandbox))(
    'has a browser that a script would put in fail at once, not wait for a folder it cannot lock',
    async () => {
      const install = 'mkdir "$PLAYWRIGHT_BROWSERS_PATH/__dirlock" && echo locked > locked';
      const { box, change } = await shop();
      await change('one', {
        'package.json': JSON.stringify({ name: 'shop', scripts: { prepare: install } }),
      });
      expect(readFileSync(join(box.copy, 'locked'), 'utf8')).toBe('locked\n');
    },
  );

  it('gives the copy the default branch, where the change left it, for what asks git for it', async () => {
    const { box, change } = await shop();
    const main = repo?.git('rev-parse', 'main').trim() ?? '';
    const inCopy = (name: string) =>
      execFileSync('git', ['rev-parse', name], { cwd: box.copy, encoding: 'utf8' }).trim();
    await change('one', { 'src/a.js': 'export const a = 2;\n' });
    expect([inCopy('main'), inCopy('origin/main')]).toEqual([main, main]);
    // A change that is in it already: as it was before.
    repo?.write({ 'src/a.js': 'export const a = 3;\n' });
    const head = repo?.commit('merged') ?? '';
    const opened = await openRepo(repo?.root ?? '');
    await installPackages(box, { repo: opened, base: main, head, env: box.env });
    expect([inCopy('main'), inCopy('HEAD')]).toEqual([main, head]);
  });

  it('says what an install said when it fails', async () => {
    const { box } = await shop();
    const head = repo?.git('rev-parse', 'main').trim() ?? '';
    const env = { ...process.env, PATH: join(tempDir(), 'empty') };
    const opened = await openRepo(repo?.root ?? '');
    await expect(installPackages(box, { repo: opened, base: head, head, env })).rejects.toThrow(
      /npm install/,
    );
  });
});
