// Where `symbiote to-check` breaks a change (V120): a copy of the project, and the sandbox its tests
// run in. Code broken on purpose may delete, send or stop what it should not. In the box it has the
// copy, a temp folder and a home of its own, no network and none of the machine's other programs.
import { spawn, type ChildProcess } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, gitInput, type GitRepo } from '@symbiote/core';
import { localHost, onPath } from './editor.js';
import { killGroup, runProgram } from './programs.js';

type Env = Readonly<Record<string, string | undefined>>;

/** bubblewrap where it can make a sandbox, else why there is none, as a sentence. */
export async function findSandbox(
  env: Env,
  platform: NodeJS.Platform = process.platform,
): Promise<{ bwrap: string } | { why: string }> {
  const only = 'Broken code runs in a sandbox only';
  if (platform !== 'linux') return { why: `${only}, which Symbiote has on Linux only for now.` };
  const bwrap = await onPath(localHost(env), 'bwrap');
  if (!bwrap) return { why: `${only}: install bubblewrap (bwrap).` };
  // Some systems refuse a sandbox to a program that is not root's.
  const args = ['--ro-bind', '/', '/', '--unshare-pid', '--unshare-net', '--proc', '/proc', 'true'];
  const tried = await runProgram(bwrap, args, { cwd: '/', timeoutMs: 10_000 });
  if (tried.code === 0) return { bwrap };
  const said =
    tried.stderr
      .trim()
      .split('\n')[0]
      ?.replace(/^bwrap: /, '') || 'it says nothing';
  return { why: `${only}, and bubblewrap cannot make one here: ${said}.` };
}

/** Secrets, the person's sessions and sockets, another git's folders, Symbiote's own settings. */
const NOT_KEPT =
  /token|secret|passw|credential|api_?key|private_?key|access_?key|^(ssh|gpg|git|symbiote|xdg|wsl|dbus|aws)_|^wslenv$|^(wayland_)?display$/i;

/** The environment of what runs in the box: the person's, without what is theirs alone. */
export function boxEnv(
  env: Env,
  { home, tmp, gitconfig }: { home: string; tmp: string; gitconfig: string },
): Record<string, string> {
  const kept = Object.entries(env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && !NOT_KEPT.test(entry[0]),
  );
  return {
    ...Object.fromEntries(kept),
    HOME: home,
    TMPDIR: tmp,
    GIT_CONFIG_GLOBAL: gitconfig,
    // Playwright's browsers stay where they are, and the package managers corepack has.
    PLAYWRIGHT_BROWSERS_PATH: browsersPath(env),
    COREPACK_HOME: env.COREPACK_HOME ?? join(env.HOME ?? homedir(), '.cache/node/corepack'),
  };
}

/** pnpm would fetch the version the project names, and wait for a network it has not. npm, told of
 * the setting, warns that it does not know it. */
function pnpmStays(copy: string): Record<string, string> {
  const file = join(copy, 'package.json');
  const manifest = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return /"packageManager"\s*:\s*(?:"pnpm@|\{[^}]*"pnpm")/.test(manifest)
    ? { npm_config_manage_package_manager_versions: 'false' }
    : {};
}

const browsersPath = (env: Env) =>
  env.PLAYWRIGHT_BROWSERS_PATH ?? join(env.HOME ?? homedir(), '.cache/ms-playwright');

/** A program running in the box. */
export interface BoxRun {
  child: ChildProcess;
  /** What it wrote so far, its output and errors together, the end of it when it is long. */
  output(): string;
  /** Its exit code, null when it was stopped or could not start. */
  done: Promise<{ code: number | null; output: string }>;
  /** Stops it and all it started. */
  kill: () => void;
}

export interface BoxStart {
  cwd: string;
  /** Added to the box's environment. */
  env?: Readonly<Record<string, string>>;
  /** A channel for messages, as `fork` gives. */
  ipc?: boolean;
  timeoutMs?: number;
  /** What it writes, as it comes. */
  onOutput?: (chunk: string) => void;
}

export interface Box {
  /** The copy of the project, a repository of its own. */
  copy: string;
  /** What Symbiote writes for its runs, beside the copy. */
  folder: string;
  /** Puts the copy at a commit: its files alone, but for the packages it has. */
  checkout(sha: string): Promise<void>;
  /** Has the copy's branch of this name at a commit, its own and its remote's: a build may ask git
   * what is not in `main`. */
  branch(name: string, sha: string): Promise<void>;
  /** Starts a program; runs of the same `name` share a home and a temp folder. */
  start(name: string, argv: readonly string[], options: BoxStart): BoxRun;
  /** Stops everything it started. */
  stop: () => void;
}

/**
 * The box kept in `folder`, for one check at a time; without `bwrap` what it starts is not confined.
 * Its copy borrows the repository's objects (git's alternates) and nothing else: a linked worktree
 * would share its branches, and a program that forgets its folder would change them.
 */
export async function openBox(
  repo: GitRepo,
  given: string,
  { env, bwrap }: { env: Env; bwrap?: string },
): Promise<Box> {
  // Its runs start elsewhere, and the sandbox at the root.
  const folder = resolve(given);
  const copy = join(folder, 'copy');
  const runs = join(folder, 'runs');
  const gitconfig = join(folder, 'gitconfig');
  const objects = resolve(
    repo.root,
    (await git(repo.root, ['rev-parse', '--git-path', 'objects'])).trim(),
  );
  await mkdir(folder, { recursive: true });
  await clear(runs);
  // Tests that commit need a name; the person's own stays out of them.
  writeFileSync(
    gitconfig,
    '[user]\n\tname = Symbiote\n\temail = symbiote@localhost\n[init]\n\tdefaultBranch = main\n',
  );
  const live = new Set<BoxRun>();

  const checkout = async (sha: string) => {
    // The person's hooks would run here too, and git-lfs would ask a remote the copy has not.
    const own = (args: string[]) =>
      git(copy, ['-c', 'core.hooksPath=/dev/null', ...args], { env: { GIT_LFS_SKIP_SMUDGE: '1' } });
    await mkdir(copy, { recursive: true });
    if (!existsSync(join(copy, '.git'))) await own(['init', '--quiet']);
    writeFileSync(join(copy, '.git/objects/info/alternates'), `${objects}\n`);
    await own(['checkout', '--quiet', '--force', '--detach', sha]);
    await own(['clean', '-ffdxq', '--exclude=node_modules']);
  };

  return {
    copy,
    folder,
    checkout: async (sha) => {
      await wholeCommit(repo.root, sha);
      try {
        await checkout(sha);
      } catch {
        // A run may leave anything behind it.
        await clear(copy);
        await checkout(sha);
      }
    },
    branch: async (name, sha) => {
      for (const ref of [`refs/heads/${name}`, `refs/remotes/origin/${name}`])
        await git(copy, ['update-ref', ref, sha]);
    },
    start: (name, argv, options) => {
      const home = join(runs, name, 'home');
      const own = join(runs, name, 'tmp');
      for (const path of [home, own]) mkdirSync(path, { recursive: true });
      const seen = [repo.root, objects, browsersPath(env), dirname(process.execPath), HERE];
      const confined = bwrap
        ? [bwrap, ...confine({ folder, tmp: own, cwd: options.cwd, seen }), '--', ...argv]
        : [...argv];
      const run = startGroup(confined, {
        ...options,
        env: {
          ...boxEnv(env, { home, tmp: bwrap ? '/tmp' : own, gitconfig }),
          PATH: withOwnCommands(copy, options.cwd, env.PATH),
          ...pnpmStays(copy),
          ...options.env,
        },
      });
      live.add(run);
      void run.done.then(() => live.delete(run));
      return run;
    },
    stop: () => {
      for (const run of live) run.kill();
    },
  };
}

/** The path a package manager gives a script in `cwd`: its packages' own commands first, the nearest
 * before the root's. A test's configuration names them alone (`vite preview`). */
function withOwnCommands(copy: string, cwd: string, path = ''): string {
  const inCopy = relative(copy, cwd);
  const parts = inCopy === '' || inCopy.startsWith('..') ? [] : inCopy.split(sep);
  const bins = [...parts.keys(), parts.length]
    .reverse()
    .map((n) => join(copy, ...parts.slice(0, n), 'node_modules/.bin'));
  return [...bins, path].join(delimiter);
}

/** A partial clone leaves files at its remote until they are read, and the copy has no remote to ask:
 * the repository gets what it lacks of a commit first. */
async function wholeCommit(root: string, sha: string): Promise<void> {
  const promisors = ['config', '--get-regexp', '^remote\\..*\\.promisor$'];
  const said = await git(root, promisors).catch(() => '');
  const remote = /^remote\.(.+)\.promisor true$/m.exec(said)?.[1];
  if (remote === undefined) return;
  const all = await git(root, ['rev-list', '--objects', '--missing=print', '--max-count=1', sha]);
  const missing = [...all.matchAll(/^\?(\w+)$/gm)].map(([, id = '']) => `${id}\n`);
  if (missing.length === 0) return;
  // As git itself asks a remote for objects it lacks, all of them in one go.
  const quiet = ['--quiet', '--no-tags', '--no-write-fetch-head', '--recurse-submodules=no'];
  const fetch = ['-c', 'fetch.negotiationAlgorithm=noop', 'fetch', ...quiet, '--filter=blob:none'];
  await gitInput(root, [...fetch, '--stdin', remote], missing.join(''));
}

/** Symbiote's own scripts: what a run starts of them must be seen in the box. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** Sockets that reach the machine's containers. */
const SOCKETS = ['/run/docker.sock', '/run/podman/podman.sock', '/run/containerd/containerd.sock'];

/**
 * bubblewrap's arguments: the file system read only, the box writable, a temp folder of its own (its
 * path short: a test may show it), devices, processes and a loopback of its own. `/run/user` has the
 * desktop's sockets and `/run/WSL` those that start Windows programs. `seen`: read though in `/tmp`.
 */
function confine(box: { folder: string; tmp: string; cwd: string; seen: string[] }): string[] {
  const hidden = ['/run/user', '/run/WSL'].filter((path) => existsSync(path));
  const seen = box.seen.filter((path) => path.startsWith('/tmp/') && existsSync(path));
  return [
    ...['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc'],
    ...['--unshare-pid', '--unshare-net', '--unshare-ipc', '--die-with-parent'],
    ...hidden.flatMap((path) => ['--tmpfs', path]),
    ...SOCKETS.filter((path) => existsSync(path)).flatMap((s) => ['--ro-bind', '/dev/null', s]),
    ...['--bind', box.tmp, '/tmp'],
    ...seen.flatMap((path) => ['--ro-bind', path, path]),
    ...['--bind', box.folder, box.folder, '--chdir', box.cwd],
  ];
}

/** Starts a program in a process group of its own, after everything else the machine does. */
function startGroup(argv: readonly string[], options: BoxStart): BoxRun {
  const [program = '', ...args] = process.platform === 'win32' ? argv : ['nice', ...argv];
  let output = '';
  const child = spawn(program, args, {
    cwd: options.cwd,
    env: options.env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe', ...(options.ipc ? (['ipc'] as const) : [])],
    windowsHide: true,
  });
  const kill = () => void (child.pid !== undefined && killGroup(child.pid, 'SIGKILL'));
  const timer = options.timeoutMs === undefined ? undefined : setTimeout(kill, options.timeoutMs);
  const keep = (chunk: Buffer) => {
    options.onOutput?.(chunk.toString());
    output += chunk.toString();
    if (output.length > 1_000_000) output = output.slice(-200_000);
  };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  const done = new Promise<{ code: number | null; output: string }>((end) => {
    child.on('error', (error) => {
      clearTimeout(timer);
      end({ code: null, output: `${output}${error.message}\n` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      end({ code, output });
    });
  });
  return { child, output: () => output, done, kill };
}

/** Deletes a folder of the box's, also what a test made unreadable in it. */
async function clear(folder: string): Promise<void> {
  try {
    await rm(folder, { recursive: true, force: true });
  } catch {
    unlock(folder);
    await rm(folder, { recursive: true, force: true });
  }
}

function unlock(folder: string): void {
  chmodSync(folder, 0o700);
  for (const entry of readdirSync(folder, { withFileTypes: true }))
    if (entry.isDirectory()) unlock(join(folder, entry.name));
}
