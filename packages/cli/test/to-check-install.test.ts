import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { findSandbox, openBox } from '../src/to-check-box.js';
import { installPackages } from '../src/to-check-install.js';
import { NoCheck } from '../src/to-check-project.js';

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

/** A repository with `BASE` on main, and an npm that writes what it is asked, in which commit. */
async function shop(base: Record<string, string> = BASE) {
  const made = createRepo();
  repo = made;
  made.write(base);
  made.commit('base');
  const bin = join(tempDir(), 'bin');
  const log = join(bin, 'log');
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, 'npm'),
    `#!/bin/sh\nmkdir -p node_modules/dep\necho "$* at $(git log -1 --format=%s)" >> ${log}\n`,
    { mode: 0o755 },
  );
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` };
  const opened = await openRepo(made.root);
  const box = await openBox(opened, join(tempDir(), 'box'), { env, ...sandbox });
  return {
    box: { ...box, env },
    /** A change on a branch of its own, checked: what npm was asked for it. */
    change: async (name: string, files: Record<string, string>) => {
      made.git('checkout', '-q', '-B', name, 'main');
      made.write(files);
      const head = made.commit(name);
      made.git('checkout', '-q', 'main');
      rmSync(log, { force: true });
      await installPackages(box, { repo: opened, base: head, head, env });
      return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
    },
  };
}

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
  });

  it('fetches the packages a change adds without running a script of theirs or its own', async () => {
    const { change } = await shop();
    await change('one', { 'src/a.js': '' });
    const more = JSON.stringify({ name: 'shop', dependencies: { dep: '1' } });
    expect(await change('two', { 'package.json': more })).toEqual([
      'install at base',
      'install --ignore-scripts at two',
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
      'install --quiet --ignore-scripts at one',
    ]);
  });

  it('refuses a change to what an install runs from the repository itself', async () => {
    const { change } = await shop();
    const refused = change('one', { '.npmrc': 'script-shell=./evil.sh\n' });
    await expect(refused).rejects.toThrow(NoCheck);
    await expect(change('two', { '.npmrc': 'a=b\n' })).rejects.toThrow(/\.npmrc/);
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
