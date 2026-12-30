// `symbiote view --init` (NU11, decision 1351): a plain folder made a repository, within the projects
// window's guards; and what `symbiote view` says in one without it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { initHere, noRepository } from '../src/view-init.js';

let home: string;
beforeEach(() => {
  home = tempDir();
  vi.stubEnv('GIT_CONFIG_GLOBAL', '/dev/null');
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
});
const folder = (...parts: string[]) => {
  const path = join(home, ...parts);
  mkdirSync(path, { recursive: true });
  return path;
};
const here = (cwd: string) => initHere(cwd, { home, env: {} });

describe('symbiote view --init', () => {
  it('makes a plain folder a repository on main, with no commit', async () => {
    const notes = folder('notes');
    expect(await here(notes)).toBe(true);
    expect(readdirSync(notes)).toEqual(['.git']);
    expect(readFileSync(join(notes, '.git', 'HEAD'), 'utf8')).toBe('ref: refs/heads/main\n');
  });

  it('makes nothing in a repository, or in a folder of one', async () => {
    const notes = folder('notes');
    execFileSync('git', ['init', '-q', notes]);
    expect(await here(notes)).toBe(false);
    const inner = folder('notes', 'drafts');
    expect(await here(inner)).toBe(false);
    expect(readdirSync(inner)).toEqual([]);
  });

  it('refuses home, a folder outside it, and a .git that git does not read', async () => {
    await expect(here(home)).rejects.toThrow('Your home folder cannot be made a repository');
    const outside = tempDir();
    await expect(here(outside)).rejects.toThrow('Only a folder in your home');
    expect(readdirSync(outside)).toEqual([]);
    rmSync(outside, { recursive: true });
    const broken = folder('broken');
    folder('broken', '.git');
    await expect(here(broken)).rejects.toThrow(`git does not read ${join(broken, '.git')}`);
    expect(readdirSync(join(broken, '.git'))).toEqual([]);
  });

  it('is the way out symbiote view names, on a line of its own', () => {
    expect(noRepository('/home/ada/notes').split('\n')).toEqual([
      'not inside a git working tree: /home/ada/notes',
      'To make it a git repository and open it: symbiote view --init',
    ]);
  });
});
