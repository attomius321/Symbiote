// Opening a selected folder (NX6, decisions 927, 928): a repository, or a folder in one, starts its
// Symbiote as Open does; a plain folder is offered `git init`, and made a repository only when the
// person said yes, then started. `git init` is the one write the nexus makes in a folder: a `.git`
// folder, no commit. The guards are the server's, checked at each ask.
import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { checkoutOf, windowsDrives, within } from './folders.js';
import type { StartAnswer } from './start.js';

/** What opening a folder answers: its Symbiote, `git init` offered, or why not. */
export type OpenAnswer =
  | StartAnswer
  | { status: 409; init: true; error: string }
  | { status: 400 | 404 | 422; error: string };

export interface OpenerOptions {
  home: string;
  /** Symbiote's cache and settings folders: never made a repository. */
  cache: string;
  config: string;
  /** Windows' drives under WSL (`/mnt/c`): a folder on one may be made a repository, not the drive. */
  drives: readonly string[];
  /** The repository root a folder is in (git's top level); null outside one. */
  repositoryOf: (folder: string) => Promise<string | null>;
  /** Starts `symbiote view` in a folder (`Starter.start`). */
  start: (folder: string) => Promise<StartAnswer>;
  /** Runs `git init` in a folder: null once done, else git's words. */
  init?: (folder: string) => Promise<string | null>;
}

/** The folders no repository is made of, or outside of which none is. */
export type Guards = Pick<OpenerOptions, 'home' | 'cache' | 'config' | 'drives'>;

/**
 * The guards' folders as real paths, as the folder asked is judged: a home reached through a link
 * (`/home` → `/data/home`) still holds its folders.
 */
async function realGuards({ home, cache, config, drives }: Guards): Promise<Guards> {
  const real = (path: string) => realpath(path).catch(() => resolve(path));
  return {
    home: await real(home),
    cache: await real(cache),
    config: await real(config),
    drives: await Promise.all(drives.map(real)),
  };
}

/** Why `path` (a real path, not a repository) may not be made one; null when it may. */
function refusal(path: string, { home, cache, config, drives }: Guards): string | null {
  if (path === '/') return 'The top folder (/) cannot be made a repository';
  if (path === home) return 'Your home folder cannot be made a repository: pick a folder in it';
  if (drives.includes(path)) {
    return `The drive ${path} cannot be made a repository: pick a folder on it`;
  }
  if (within(path, cache)) return `Symbiote’s cache folder cannot be made a repository: ${path}`;
  if (within(path, config)) {
    return `Symbiote’s settings folder cannot be made a repository: ${path}`;
  }
  if (!within(path, home) && !drives.some((drive) => within(path, drive))) {
    return `Only a folder in your home or on a Windows drive can be made a repository: ${path} is neither`;
  }
  return null;
}

/** Why `folder` may not be made a repository, for `symbiote view --init` (NU11); null when it may. */
export async function initRefusal(
  folder: string,
  guards: Omit<Guards, 'drives'>,
): Promise<string | null> {
  const drives = windowsDrives().map((drive) => drive.path);
  return refusal(await realpath(folder), await realGuards({ ...guards, drives }));
}

/** Opens `folder`; `init`: the person said yes to `git init` in it. */
export type Opener = (folder: string, init: boolean) => Promise<OpenAnswer>;

export function opener(options: OpenerOptions): Opener {
  const { repositoryOf, start } = options;
  const init = options.init ?? gitInit;
  const guarded = realGuards(options);

  return async (folder, yes) => {
    if (!isAbsolute(folder)) return { status: 400, error: `Not an absolute path: ${folder}` };
    const asked = resolve(folder);
    const isFolder = await stat(asked).then(
      (stats) => stats.isDirectory(),
      () => null,
    );
    if (isFolder === null) return { status: 404, error: `No such folder: ${asked}` };
    if (!isFolder) return { status: 400, error: `Not a folder: ${asked}` };
    // A link is judged as the folder it leads to.
    const path = await realpath(asked);
    // In a `.git` folder git names no top level: asked from the folder holding it.
    const outside = path.replace(/\/\.git(?:\/.*)?$/, '') || '/';
    const root = await repositoryOf(outside);
    // A repository holding home (a home kept in git) is no end (decision 554).
    const { home } = await guarded;
    if (root !== null && !within(home, root)) return start(outside === path ? asked : root);
    // A `.git` git does not take (a listing marks it a repository): started, so the CLI says why;
    // `git init` is never run over it.
    if (await checkoutOf(path)) return start(asked);
    const why = refusal(path, await guarded);
    if (why) return { status: 422, error: why };
    if (root !== null) {
      return {
        status: 422,
        error: `${asked} is in your home, which is kept in git: Symbiote makes no repository inside it`,
      };
    }
    if (!yes) return { status: 409, init: true, error: `${asked} is no git repository` };
    const failed = await init(path);
    if (failed !== null) return { status: 422, error: `git init failed in ${asked}: ${failed}` };
    return start(asked);
  };
}

/** What `git` says in `folder` within 10 s; its own words when it fails. */
function run(folder: string, args: string[]): Promise<{ out: string } | { failed: string }> {
  return new Promise((done) => {
    execFile('git', args, { cwd: folder, timeout: 10_000 }, (error, out, err) =>
      done(error ? { failed: err.trim() || error.message } : { out }),
    );
  });
}

/**
 * `git init` in `folder`, quietly: null once done, else git's own words. Its first branch is the one
 * the person's git names (`init.defaultBranch`), else `main`: git's own is `master`, which a new
 * GitHub repository is not (NU11, decision 1350).
 */
export async function gitInit(folder: string): Promise<string | null> {
  const named = await run(folder, ['config', '--get', 'init.defaultBranch']);
  const own = 'out' in named && named.out.trim() !== '';
  const made = await run(folder, [
    ...(own ? [] : ['-c', 'init.defaultBranch=main']),
    'init',
    '--quiet',
  ]);
  return 'failed' in made ? made.failed : null;
}
