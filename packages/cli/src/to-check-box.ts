// Where `symbiote to-check` breaks a change (V120): a copy of the project, a repository of its own,
// and what runs in it, in the sandbox (to-check-sandbox.ts). Once a change's code has run there,
// anything may stand in the copy: a link that leads out of it, a setting that has git start a program.
// So Symbiote's own work in it is done from inside the sandbox as well.
import { spawn, type ChildProcess } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, GitError, gitInput, SymbioteError, type GitRepo } from '@symbiote/core';
import { killGroup, spawnGroup } from './programs.js';
import {
  boxEnv,
  browsersPath,
  confine,
  corepackHome,
  machineProgram,
  type Env,
} from './to-check-sandbox.js';

/** pnpm would fetch the version the project names, and wait for a network it has not. npm, told of
 * the setting, warns that it does not know it. */
function pnpmStays(copy: string): Record<string, string> {
  const file = join(copy, 'package.json');
  const manifest = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return /"packageManager"\s*:\s*(?:"pnpm@|\{[^}]*"pnpm")/.test(manifest)
    ? { npm_config_manage_package_manager_versions: 'false' }
    : {};
}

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
  /** What Symbiote writes for its runs, beside the copy: they read it. */
  folder: string;
  /** Puts the copy at a commit: its files alone, but for the packages it has. */
  checkout(sha: string): Promise<void>;
  /** git in the copy, with `input` on its stdin; its paths are names, not patterns. */
  git(args: readonly string[], input?: string): Promise<string>;
  /** Puts files as they are at another commit over the copy's. */
  take(sha: string, paths: readonly string[]): Promise<void>;
  /** Writes files of the copy's, by their paths in it. */
  write(files: ReadonlyMap<string, string>): Promise<void>;
  /** Takes everything out of the copy, before something runs in it outside the sandbox. */
  empty(): Promise<void>;
  /** The folder where the runs of this name leave what they report. */
  out(name: string): string;
  /** Starts a program; runs of the same `name` share a home, a temp folder and `out`. */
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
  const asked = ['rev-parse', '--git-path', 'objects', '--git-common-dir'];
  const [objects = '', common = ''] = (await git(repo.root, asked))
    .trim()
    .split('\n')
    .map((path) => resolve(repo.root, path));
  const modules = await modulesIn(common);
  const nice = process.platform === 'win32' ? null : await machineProgram(env, 'nice');
  await mkdir(copy, { recursive: true });
  await clear(runs);
  // Tests that commit need a name; the person's own stays out of them.
  writeFileSync(
    gitconfig,
    '[user]\n\tname = Symbiote\n\temail = symbiote@localhost\n[init]\n\tdefaultBranch = main\n',
  );
  const live = new Set<BoxRun>();
  /** Seen in the box also where they stand in `/tmp`. */
  const seen = [
    ...[folder, repo.root, objects, ...modules, dirname(process.execPath), HERE],
    ...[browsersPath(env), corepackHome(env)],
  ];

  /** A folder of the runs of this name, made where it is not. */
  const own = (name: string, part: 'home' | 'tmp' | 'out') => {
    const path = join(runs, name, part);
    mkdirSync(path, { recursive: true });
    return path;
  };

  /** What starts a program in the box, after everything else the machine does. `path`: where it finds
   * others. It is given inside: here, a command of the copy's packages would run in the place of the
   * machine's. `itsGit`: it may change the copy's repository. */
  const enclosed = (
    name: string,
    argv: readonly string[],
    { cwd, path, itsGit = false }: { cwd: string; path: string; itsGit?: boolean },
  ): { program: string; args: string[]; cwd: string; env: Record<string, string> } => {
    const [home, tmp, out] = [own(name, 'home'), own(name, 'tmp'), own(name, 'out')];
    const given = boxEnv(env, { home, tmp: bwrap ? '/tmp' : tmp, gitconfig });
    const gits = [join(copy, '.git')].filter((at) => !itsGit && existsSync(at));
    const sandbox = { cwd, tmp, writes: [copy, home, out], keeps: gits, seen };
    const [program = '', ...args] = [
      ...(nice ? [nice] : []),
      ...(bwrap ? [bwrap, ...confine(sandbox), '--setenv', 'PATH', path, '--'] : []),
      ...argv,
    ];
    return bwrap
      ? { program, args, cwd: folder, env: given }
      : { program, args, cwd, env: { ...given, PATH: path } };
  };

  /** Symbiote's own work in the copy, from inside the box: what it says. */
  const ownWork = async (argv: readonly string[], input: string, more = {}) => {
    const {
      program,
      args,
      cwd,
      env: given,
    } = enclosed('symbiote', argv, {
      ...{ cwd: copy, path: env.PATH ?? '', itsGit: true },
    });
    const options = { cwd, input, timeoutMs: OWN_WORK_MS, env: { ...given, ...more } };
    return spawnGroup(program, args, options).done;
  };

  const runGit = async (args: readonly string[], input = '', more = {}) => {
    // The project's hooks would run here too, and git-lfs would ask a remote the copy has not.
    const all = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args];
    const { code, stdout, stderr } = await ownWork(['git', ...all], input, {
      ...{ LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1' },
      ...{ GIT_LFS_SKIP_SMUDGE: '1', ...more },
    });
    if (code === 0) return stdout;
    throw new GitError(args, code, stderr);
  };
  const inGit: Box['git'] = (args, input) => runGit(args, input);

  const write: Box['write'] = async (files) => {
    if (files.size === 0) return;
    const argv = [process.execPath, '-e', WRITE];
    const { code, stderr } = await ownWork(argv, JSON.stringify([...files]));
    if (code !== 0) throw new SymbioteError(`Symbiote could not write in its copy:\n${stderr}`);
  };

  const clean = ['clean', '-ffdxq', '--exclude=node_modules'];

  const checkout = async (sha: string) => {
    if (!existsSync(join(copy, '.git'))) await inGit(['init', '--quiet']);
    const stores = [objects, ...modules].map((path) => `${path}\n`).join('');
    await write(new Map([['.git/objects/info/alternates', stores]]));
    await inGit(['checkout', '--quiet', '--force', '--detach', sha]);
    await inGit(clean);
    await putModules(sha, '');
  };

  /** The files of the submodules that a commit names, each in an index of its own: the copy's git
   * reads them from the person's clone as it reads the rest. One that is not there stays empty. */
  const putModules = async (sha: string, folder: string): Promise<void> => {
    if (modules.length === 0) return;
    const tree = await inGit(['ls-tree', '-r', '-z', sha]);
    for (const [, id = '', path = ''] of tree.matchAll(/160000 commit (\w+)\t([^\0]+)/g)) {
      const at = join(folder, path);
      const places = [`--git-dir=${join(copy, '.git')}`, `--work-tree=${join(copy, at)}`];
      const index = { GIT_INDEX_FILE: join(copy, '.git/symbiote-module') };
      const inModule = (args: string[]) => runGit([...places, ...args], '', index);
      const isHere = await inModule(['read-tree', id])
        .then(() => inModule(['checkout-index', '--all', '--force', '--quiet']))
        .then(
          () => true,
          () => false,
        );
      if (!isHere) await inModule(['read-tree', '--empty']);
      await inModule(clean);
      if (isHere) await putModules(id, at);
    }
  };

  return {
    copy,
    folder,
    git: inGit,
    take: async (sha, paths) => {
      if (paths.length === 0) return;
      const listed = ['--pathspec-from-file=-', '--pathspec-file-nul'];
      await inGit(['checkout', '--quiet', sha, ...listed], paths.join('\0'));
    },
    write,
    checkout: async (sha) => {
      await wholeCommit(repo.root, sha);
      try {
        await checkout(sha);
      } catch {
        // A folder that a test locked, or a check stopped while git worked. Its packages stay.
        unlock(copy, ['node_modules']);
        await rm(join(copy, '.git'), { recursive: true, force: true });
        await checkout(sha);
      }
    },
    empty: async () => {
      await clear(copy);
      await mkdir(copy, { recursive: true });
    },
    out: (name) => own(name, 'out'),
    start: (name, argv, options) => {
      const path = withOwnCommands(copy, options.cwd, env.PATH);
      const { program, args, cwd, env: given } = enclosed(name, argv, { cwd: options.cwd, path });
      const run = startGroup(program, args, {
        ...options,
        cwd,
        env: { ...given, ...pnpmStays(copy), ...options.env },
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

/** How long Symbiote's own work in the copy may take: putting a large project at a commit. */
const OWN_WORK_MS = 10 * 60_000;

/** Writes the files on its stdin, each a path and a text: a link in the place of one goes. */
const WRITE = `
const { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
for (const [path, text] of JSON.parse(readFileSync(0, 'utf8'))) {
  mkdirSync(require('node:path').dirname(path), { recursive: true });
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(path);
  writeFileSync(path, text);
}`;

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

/** Where a repository keeps the objects of its submodules, and of theirs; its worktrees have their
 * own. */
async function modulesIn(common: string): Promise<string[]> {
  const found: string[] = [];
  const look = async (folder: string): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const names = entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
    // A module's name may have folders in it: the first that has objects is one's.
    if (!names.includes('objects')) for (const name of names) await look(join(folder, name));
    else {
      found.push(join(folder, 'objects'));
      await look(join(folder, 'modules'));
    }
  };
  await look(join(common, 'modules'));
  for (const name of await readdir(join(common, 'worktrees')).catch(() => []))
    await look(join(common, 'worktrees', name, 'modules'));
  return found;
}

/** Symbiote's own scripts: what a run starts of them must be seen in the box. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** Starts a program in a process group of its own, without a terminal that it could type in. */
function startGroup(program: string, args: readonly string[], options: BoxStart): BoxRun {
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

function unlock(folder: string, but: readonly string[] = []): void {
  chmodSync(folder, 0o700);
  for (const entry of readdirSync(folder, { withFileTypes: true }))
    if (entry.isDirectory() && !but.includes(entry.name)) unlock(join(folder, entry.name), but);
}
