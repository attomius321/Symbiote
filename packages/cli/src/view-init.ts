// `symbiote view --init` (NU11, decision 1351): a plain folder made a git repository before it opens,
// asked for in the terminal or by the app's start page, within the projects window's guards. No
// commit: the Set Up page makes it.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defaultCacheDir, openRepo, SymbioteError } from '@symbiote/core';
import { gitInit, initRefusal } from '@symbiote/nexus/init';
import type { Env } from '@symbiote/forge';
import { symbioteConfigDir } from './config-dir.js';

/** What `symbiote view` says in a folder that is no repository: the way out on a line of its own. */
export const noRepository = (cwd: string) =>
  `not inside a git working tree: ${cwd}\nTo make it a git repository and open it: symbiote view --init`;

/** Makes `cwd` a repository unless it is in one; whether it did. Refused as the projects window does. */
export async function initHere(
  cwd: string,
  { home = homedir(), env }: { home?: string; env: Env },
): Promise<boolean> {
  const inOne = await openRepo(cwd).then(
    () => true,
    () => false,
  );
  if (inOne) return false;
  if (existsSync(join(cwd, '.git'))) {
    throw new SymbioteError(`git does not read ${join(cwd, '.git')}: repair or remove it first`);
  }
  const why = await initRefusal(cwd, {
    home,
    cache: defaultCacheDir(env, process.platform, home),
    config: symbioteConfigDir(env, process.platform, home),
  });
  if (why) throw new SymbioteError(why);
  const failed = await gitInit(cwd);
  if (failed !== null) throw new SymbioteError(`git init failed in ${cwd}: ${failed}`);
  return true;
}
