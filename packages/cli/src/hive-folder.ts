// The folder that Hive's running reviewer works in, and Symbiote's rerun of its tests
// (fix/hive-review-in-place, decisions 1354–1356): the workspace's own, at its own path, where the
// check has just passed. Nothing is installed for a review, whatever the project is made with: what
// is installed and built there is there. All of it is seen through a layer: what a program writes in
// the workspace's folder, in the home folder or in the repository lands in a folder of Symbiote's
// cache and is deleted with it, so the writer's work stays as it was, and so do the person's caches.
// The layer is the kernel's overlay, laid in a namespace that bubblewrap makes and gone with it. Where
// it cannot be laid, a copy: a clone at the commit, and what git ignores in the workspace's folder.
// What runs there asks no network and no other program, or, where the project says so
// (`hive.reviewer.reach`, decisions 1380–1382), all that the check could ask; it writes nowhere else
// for that. The machine's temporary files are nobody's to see there, in any of these (1383).
import { randomBytes } from 'node:crypto';
import { constants, existsSync, readdirSync, realpathSync } from 'node:fs';
import {
  access,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { git, SymbioteError, type HiveReviewReach } from '@symbiote/core';
import { shellWord } from './claude-code.js';
import { clearFolder } from './clear-folder.js';
import { runProgram, runWithInput } from './programs.js';
import {
  confine,
  findSandbox,
  isIn,
  listening,
  machineProgram,
  type Env,
} from './to-check-sandbox.js';

/** What starts a program in a review's folder. */
export interface Started {
  program: string;
  args: string[];
  cwd: string;
}

/** A folder that a review works in: the commit's files, and what is installed and built beside them. */
export interface ReviewFolder {
  /** Its path, as what runs in it sees it. */
  path: string;
  /** Why it is a copy; absent for the workspace's own folder. */
  copied?: string;
  /** What is reached from it: what was asked for, but from a copy never more than `confined`. */
  reach: HiveReviewReach;
  /** Starts a program in it, confined: it writes there only, and, unless it reaches what the check
   * does, asks no network and no other program. */
  confined(program: string, args: readonly string[]): Started;
  /** Starts Claude Code in it. Its commands are confined as well: by its own sandbox, which the four
   * lists below are for; or, since no program can be asked from that one, by ours (1382). */
  agent(program: string, args: readonly string[]): Started;
  /** Where the commands may write besides, since that is thrown away too. */
  writes: readonly string[];
  /** Where they may not, all the same: it is the person's. */
  keeps: readonly string[];
  /** What they may not see, but for those: the machine's temporary files, where not hidden already. */
  hides: readonly string[];
  /** What they may read in there all the same. */
  sees: readonly string[];
}

export interface OpenedFor {
  /** The repository, and the workspace's folder. */
  repo: string;
  workspace: string;
  /** The commit under review. */
  tip: string;
  /** A folder in Symbiote's cache, this one's alone: deleted with `clearReview` once it is over. */
  at: string;
  /** What it is to reach; absent: nothing. */
  reach?: HiveReviewReach;
}

/** Opens a folder for a review, at the commit under review. */
export type OpenReviewFolder = (asked: OpenedFor) => Promise<ReviewFolder>;

/** How a review's folders are opened here; else why there are none, as a sentence. */
export async function findReviewFolders(
  env: Env,
  platform: NodeJS.Platform = process.platform,
): Promise<{ open: OpenReviewFolder } | { why: string }> {
  const found = await findSandbox(env, platform, 'The running reviewer works in a sandbox only');
  if ('why' in found) return found;
  const { bwrap } = found;
  const mount = await machineProgram(env, 'mount');
  // Those that Claude Code runs a command in.
  const shell = (await machineProgram(env, 'bash')) ?? (await machineProgram(env, 'zsh'));
  return {
    open: async (asked) => {
      const layer = mount
        ? await openLayer({ bwrap, mount, shell: shell ?? '/bin/sh', env }, asked)
        : 'there is no mount';
      if (typeof layer !== 'string') return layer;
      await clearFolder(asked.at);
      return openCopy({ bwrap, why: layer, env })(asked);
    },
  };
}

/** A folder's real path; undefined where there is none. */
const real = (path: string | undefined) => {
  try {
    return path && isAbsolute(path) ? realpathSync(path) : undefined;
  } catch {
    return undefined;
  }
};

/** What a folder holds, by its paths; nothing where it is not the person's to read. */
const held = (folder: string) => {
  try {
    return readdirSync(folder).map((name) => join(folder, name));
  } catch {
    return [];
  }
};

/** A folder that the environment names, which a review gets one of its own in place of. None where it
 * holds `/tmp`, which the review has already, or one of `but`. */
function named(path: string | undefined, but: readonly (string | undefined)[]): string[] {
  const folder = real(path);
  if (!folder) return [];
  return ['/tmp', ...but].some((kept) => kept && isIn(kept, [folder])) ? [] : [folder];
}

/** Where a repository's branches and objects are, for any of its folders. */
const commonOf = async (folder: string) =>
  realpathSync(resolve(folder, (await git(folder, ['rev-parse', '--git-common-dir'])).trim()));

/** Lays a layer over each folder it is given, up to `--`, then becomes what follows. What it cannot
 * lay, it says in `refused`, and nothing starts. The names are relative, for a path may hold what
 * `mount` reads as the end of one. No index: a kernel that keeps one would refuse a layer that is
 * laid again before it is quite gone. */
const LAY = `
mount=$1; shift
area=0
while [ "$1" != -- ]; do
  { "$mount" -o rbind "$1" "$area/lower" &&
    "$mount" -t overlay overlay "$area/merged" \\
      -o "userxattr,index=off,lowerdir=$area/lower,upperdir=$area/upper,workdir=$area/work"
  } 2>>refused || exit 125
  area=$((area + 1)); shift
done
shift
exec "$@"
`;

/** Puts the workspace's folder at a commit: what the writer has not committed goes, what git ignores
 * stays, as for the check. Only ever in the layer, whose own /tmp has the key: anywhere else this
 * would undo the writer's work. */
const RESET = `
[ -e "/tmp/$1" ] || exit 125
: > "/tmp/$1.in"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
rm -f "$(git rev-parse --git-path index).lock" "$(git rev-parse --git-path HEAD).lock"
own() { git -c core.hooksPath=/dev/null -c core.fsmonitor=false "$@"; }
own checkout --quiet --force --detach "$2" || exit
own clean --quiet --force -d || :
`;

/** Symbiote's own work in a folder, at most: putting a large project at a commit. */
const OWN_WORK_MS = 10 * 60_000;

/** The first line of what a program said. */
const firstLine = (text: string) => text.trim().split('\n')[0]?.trim();

/** What starts each command of a reviewer's that reaches what the check does, as Claude Code finds it. */
const COMMAND = '/tmp/symbiote-command';

/** The workspace's own folder, through a layer; else why it cannot be, in a few words. */
async function openLayer(
  { bwrap, mount, shell, env }: { bwrap: string; mount: string; shell: string; env: Env },
  { workspace, tip, at, reach = 'confined' }: OpenedFor,
): Promise<ReviewFolder | string> {
  const reaches = reach === 'check';
  const path = realpathSync(workspace);
  const common = await commonOf(path);
  const home = real(env.HOME ?? homedir());
  const claude = real(env.CLAUDE_CONFIG_DIR?.trim() || join(home ?? '/', '.claude'));
  // Claude Code's folder is lent as it is, and with it all that is inside.
  if (claude && (isIn(path, [claude]) || isIn(common, [claude])))
    return 'the workspace is inside Claude Code’s own folder';
  const asked = [...new Set([...(home && home !== '/' ? [home] : []), path, common])];
  const areas = asked.filter((folder) => !asked.some((f) => f !== folder && isIn(folder, [f])));
  const merged = (area: string) => join(at, String(areas.indexOf(area)), 'merged');
  const [tmp, hidden, run] = [join(at, 'tmp'), join(at, 'hidden'), join(at, 'run')];
  const lists = ['sessions', 'projects'];
  const folders = areas.flatMap((area) =>
    ['lower', 'upper', 'work', 'merged'].map((part) => join(dirname(merged(area)), part)),
  );
  for (const folder of [...folders, tmp, ...lists.map((list) => join(hidden, list))])
    await mkdir(folder, { recursive: true });
  await mkdir(run, { mode: 0o700 }); // Programs refuse one that others can enter.

  // The folders with one of the review's own in their place (decisions 1382, 1383): of the person's
  // temporary files, besides `/tmp`; and, where it reaches them, of the running programs' sockets.
  const but = [path, common, home, claude, process.execPath];
  const running = reaches ? named(env.XDG_RUNTIME_DIR, but) : [];
  const temps = named(env.TMPDIR, [...but, ...running]);
  const others = new Map([
    ...temps.map((folder): [string, string] => [folder, tmp]),
    ...running.map((folder): [string, string] => [folder, run]),
  ]);

  /** Its own processes, what follows the first of them: once that has ended all are over, and the
   * layer with them, before anybody is told. */
  const enter = (inner: readonly string[]): Started => ({
    program: bwrap,
    args: [
      ...['--unshare-user', '--uid', '0', '--gid', '0', '--cap-add', 'ALL'],
      ...['--unshare-pid', '--as-pid-1'],
      ...['--bind', '/', '/', '--dev-bind', '/dev', '/dev', '--proc', '/proc'],
      ...['--die-with-parent', '--chdir', at],
      ...['--', '/bin/sh', '-c', LAY, 'lay', mount, ...areas, '--', ...inner],
    ],
    cwd: at,
  });
  /** The person again, not the root of the layer's making. */
  const asPerson = [
    ...['--unshare-user', '--uid', String(process.getuid?.() ?? 0)],
    ...['--gid', String(process.getgid?.() ?? 0)],
  ];
  const itsEnv = ['--setenv', 'TMPDIR', '/tmp', ...(home ? ['--setenv', 'HOME', home] : [])];

  /**
   * What it reaches by a path that something of the review's own stands over (decision 1382): what the
   * running programs' folder holds, to be read and called, while what is made there is thrown away (it
   * takes no layer: a desktop has mounts in it); each socket in a layer, which passes no call on; and
   * of the temporary files the sockets that the environment names.
   */
  const lent = () => {
    if (!reaches) return [];
    const isNamed = (socket: string) => Object.values(env).some((value) => value?.includes(socket));
    const theirs = running.flatMap(held).filter((path) => real(path) !== undefined);
    const sockets = listening(0).filter(
      (path) => isIn(path, areas) || (isIn(path, ['/tmp', ...temps]) && isNamed(path)),
    );
    return [...theirs, ...sockets].flatMap((path) => ['--ro-bind-try', path, path]);
  };

  const own = claude ? [claude] : [];
  const command = join(at, 'command');
  if (reaches) {
    // A command of the reviewer's: what a rerun has, from inside. Claude Code gives it as one word.
    const inside = confine({
      ...{ tmp: '/tmp', writes: [...areas, ...others.keys()], keeps: own, seen: [], reaches },
    });
    const words = [bwrap, ...inside, '--', shell, '-c'].map((word) => shellWord(word, 'linux'));
    await writeFile(command, `#!/bin/sh\nexec ${words.join(' ')} "$1"\n`, { mode: 0o755 });
  }

  const layer: ReviewFolder = {
    ...{ path, reach },
    confined: (program, args) =>
      enter([
        ...[bwrap, ...asPerson],
        ...confine({
          ...{ cwd: path, tmp, writes: [...areas, ...others.keys()], keeps: [], reaches },
          seen: [dirname(process.execPath)],
          instead: new Map([
            ...areas.map((area): [string, string] => [area, merged(area)]),
            ...others,
          ]),
        }),
        ...[...lent(), ...itsEnv, '--', program, ...args],
      ]),
    agent: (program, args) =>
      enter([
        ...[bwrap, ...asPerson],
        ...['--ro-bind', '/', '/', '--dev-bind', '/dev', '/dev', '--bind', '/proc', '/proc'],
        ...['--die-with-parent', '--bind', tmp, '/tmp'],
        ...(isIn(program, ['/tmp']) ? ['--ro-bind', dirname(program), dirname(program)] : []),
        ...areas.flatMap((area) => ['--bind', merged(area), area]),
        // Its sign-in, which it may renew. Its lists of sessions and of projects are not lent: by the
        // folder it runs in, the reviewer would pass there for the workspace's writer.
        ...own.flatMap((folder) => ['--bind', folder, folder]),
        ...own.flatMap((folder) =>
          lists.flatMap((list) => ['--bind', join(hidden, list), join(folder, list)]),
        ),
        ...[...others].flatMap(([folder, its]) => ['--bind', its, folder]),
        ...lent(),
        ...(reaches
          ? [
              ...['--ro-bind', command, COMMAND, '--setenv', 'CLAUDE_CODE_SHELL_PREFIX', COMMAND],
              ...['--setenv', 'CLAUDE_CODE_SHELL', shell],
            ]
          : []),
        ...['--unsetenv', 'CLAUDE_CODE_TMPDIR'],
        ...[...itsEnv, '--chdir', path, '--', program, ...args],
      ]),
    writes: [...areas, '/tmp'],
    keeps: own,
    ...{ hides: [], sees: [] },
  };

  const key = `symbiote-${randomBytes(8).toString('hex')}`;
  await writeFile(join(tmp, key), '');
  const { program, args, cwd } = layer.confined('/bin/sh', ['-c', RESET, 'reset', key, tip]);
  const { code, stderr } = await runProgram(program, args, { cwd, timeoutMs: OWN_WORK_MS });
  const entered = existsSync(join(tmp, `${key}.in`));
  for (const name of [key, `${key}.in`]) await rm(join(tmp, name), { force: true });
  if (!entered) {
    const refused = await readFile(join(at, 'refused'), 'utf8').catch(() => '');
    return firstLine(refused) || firstLine(stderr) || 'no layer can be laid over it';
  }
  if (code === 0) return layer;
  throw new SymbioteError(`The workspace’s folder could not be put at ${tip}: ${stderr.trim()}`);
}

/** What is copied of what git ignores in a workspace's folder, at most: a build's folder can be any size. */
const MOST_COPIED = 2_000_000_000;

/** A copy's temporary folder, and the link to it in the review's own. Not in there itself: a socket's
 * path must be short. */
const [COPY_TMP, TMP_LINK] = ['/tmp/symbiote-review-', 'temporary'];

/** Deletes what a review left, with its temporary folder where it worked in a copy. */
export async function clearReview(at: string): Promise<void> {
  const temp = await readlink(join(at, TMP_LINK)).catch(() => undefined);
  if (temp?.startsWith(COPY_TMP) && dirname(temp) === dirname(COPY_TMP)) await clearFolder(temp);
  await clearFolder(at);
}

/** Deletes a folder of reviews' folders, and what each left. */
export async function clearReviews(folder: string): Promise<void> {
  for (const review of await readdir(folder).catch(() => []))
    await clearReview(join(folder, review)).catch(() => undefined);
  await clearFolder(folder);
}

/**
 * Opens a copy, for where no layer can be laid. There Claude Code's own sandbox confines its commands,
 * and from that one no program can be asked: a review reaches nothing. It lends them a temporary folder
 * that all the person's sessions share, so here it is one of the review's own, and the others are not
 * to be read or written (decision 1383). Without `bwrap` what runs in it is not confined: tests.
 */
export function openCopy({
  bwrap,
  why = 'it was asked for',
  most = MOST_COPIED,
  env = process.env,
}: { bwrap?: string; why?: string; most?: number; env?: Env } = {}): OpenReviewFolder {
  return async ({ repo, workspace, tip, at }) => {
    const [copy, tmp] = [join(at, 'copy'), join(at, 'tmp')];
    await mkdir(tmp, { recursive: true });
    // Its own branches, no remote; only the objects are the repository's (decision 675).
    await git(at, ['clone', '--quiet', '--shared', '--no-checkout', repo, copy]);
    await git(copy, ['checkout', '--quiet', '--detach', tip]);
    await git(copy, ['remote', 'remove', 'origin']);
    const isWhole = await copyIgnored(workspace, copy, most);
    const plain = (program: string, args: readonly string[]): Started => ({
      ...{ program, args: [...args], cwd: copy },
    });
    const opened = {
      ...{ path: copy, reach: 'confined' as const },
      copied: isWhole ? why : `${why}; what is installed there is too much to copy`,
    };
    if (!bwrap)
      return {
        ...{ ...opened, confined: plain, agent: plain },
        ...{ writes: [], keeps: [], hides: [], sees: [] },
      };

    const seen = [dirname(process.execPath), await commonOf(repo)];
    const home = env.HOME ?? homedir();
    const temps = named(env.TMPDIR, [copy, home, ...seen]);
    // Anew for each run, as in the layer: the sandbox covers the sockets that programs listen on, and
    // starts nothing where one of them is gone by then. A review takes an hour; a program may end.
    const inside = () =>
      confine({
        ...{ cwd: copy, tmp, writes: [copy, ...temps], keeps: [], seen },
        instead: new Map(temps.map((temp) => [temp, tmp])),
      });
    const hides = ['/tmp', ...temps];
    const setEnv = (await machineProgram(env, 'env')) ?? '/usr/bin/env';
    const itsTmp = await mkdtemp(COPY_TMP);
    await symlink(itsTmp, join(at, TMP_LINK));
    return {
      ...opened,
      confined: (program, args) =>
        plain(bwrap, [...inside(), '--setenv', 'TMPDIR', '/tmp', '--', program, ...args]),
      agent: (program, args) => {
        const its = ['TMPDIR', 'CLAUDE_CODE_TMPDIR'].map((name) => `${name}=${itsTmp}`);
        return plain(setEnv, [...its, program, ...args]);
      },
      writes: [itsTmp],
      // What Claude Code's sandbox lets every command write in besides.
      keeps: ['/tmp/claude', join(home, '.npm/_logs')],
      hides,
      // The repository may be in there itself, and a copy borrows its objects from it.
      sees: seen.filter((path) => isIn(path, hides)),
    };
  };
}

/** Copies what git ignores in one folder into another, all of it or, past `most` bytes, none: whether
 * it did. What is no file (a socket), or not the person's to read, stays out. */
async function copyIgnored(from: string, to: string, most: number): Promise<boolean> {
  const listed = ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'];
  const paths = (await git(from, listed))
    .split('\0')
    .flatMap((path) => path.replace(/\/$/, '') || []);
  let size = 0;
  const filter = async (source: string) => {
    const entry = await lstat(source);
    size += entry.size;
    if (size > most) throw new TooMuch();
    if (entry.isSymbolicLink()) return true;
    const mode = constants.R_OK | (entry.isDirectory() ? constants.X_OK : 0);
    const isRead = await access(source, mode).then(
      () => true,
      () => false,
    );
    return isRead && (entry.isFile() || entry.isDirectory());
  };
  const options = { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, filter };
  try {
    for (const path of paths) {
      await cp(join(from, path), join(to, path), { ...options, mode: constants.COPYFILE_FICLONE });
    }
    return true;
  } catch (error) {
    if (!(error instanceof TooMuch)) throw error;
    for (const path of paths) await clearFolder(join(to, path)).catch(() => undefined);
    return false;
  }
}

class TooMuch extends Error {}

/** A file of a finding's: its text, and whether it is one to run; or why it cannot be taken. */
export type TakenFile = { path: string; text: string; runs?: true } | { path: string; why: string };

/** Reads each file of the list on its stdin, if it is one inside the folder, and no larger than asked. */
const TAKE = `
const { readFileSync, realpathSync, statSync } = require('node:fs');
const { paths, most } = JSON.parse(readFileSync(0, 'utf8'));
const here = realpathSync('.') + '/';
process.stdout.write(JSON.stringify(paths.map((path) => {
  try {
    const file = realpathSync(path);
    if (!(file + '/').startsWith(here) || file + '/' === here) return { path, why: path + ' leads outside the folder' };
    const { size, mode } = statSync(file);
    if (!statSync(file).isFile()) return { path, why: path + ' is not a file' };
    if (size > most) return { path, why: path + ' is over ' + most / 1000 + ' KB' };
    return { path, text: readFileSync(file, 'utf8'), ...(mode & 0o100 ? { runs: true } : {}) };
  } catch (error) {
    return { path, why: path + (error.code === 'ENOENT' ? ' is not there' : ' cannot be read') };
  }
})));
`;

/** Writes the files of the list on its stdin. */
const PUT = `
const { chmodSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
for (const { path, text, runs } of JSON.parse(readFileSync(0, 'utf8'))) {
  mkdirSync(require('node:path').dirname(path), { recursive: true });
  writeFileSync(path, text);
  if (runs) chmodSync(path, 0o755);
}
`;

/** Runs one of these in a folder, from inside it: a link that was left there leads nowhere else. */
async function ownWork(folder: ReviewFolder, script: string, input: unknown): Promise<string> {
  const { program, args, cwd } = folder.confined(process.execPath, ['-e', script]);
  const options = { cwd, input: JSON.stringify(input), timeoutMs: OWN_WORK_MS };
  const { code, stdout, stderr } = await runWithInput(program, args, options);
  if (code === 0) return stdout;
  throw new SymbioteError(`Symbiote could not work in the review’s folder: ${stderr.trim()}`);
}

/** Takes files out of a review's folder, by their paths in the repository. */
export async function takeFiles(
  folder: ReviewFolder,
  paths: readonly string[],
  most: number,
): Promise<TakenFile[]> {
  const isInside = (path: string) => !isAbsolute(path) && !path.split('/').includes('..');
  const asked = paths.filter(isInside);
  const read = JSON.parse(await ownWork(folder, TAKE, { paths: asked, most })) as TakenFile[];
  return paths.map(
    (path) =>
      read.find((file) => file.path === path) ?? {
        ...{ path, why: `${path} is not a path in the repository` },
      },
  );
}

/** Puts files into a review's folder, over what stands there. */
export async function putFiles(
  folder: ReviewFolder,
  files: readonly { path: string; text: string; runs?: true }[],
): Promise<void> {
  await ownWork(folder, PUT, files);
}
