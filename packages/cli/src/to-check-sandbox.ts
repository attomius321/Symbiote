// The sandbox of `symbiote to-check` (V120): bubblewrap, and the environment of what runs in it.
// Nobody has read that code yet, and it is broken on purpose: it may delete, send or stop what it
// should not. It has the copy and folders of its own to write in, no network, none of the person's
// sessions, and no program of the machine's to ask.
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { localHost, onPath } from './editor.js';
import { runProgram } from './programs.js';

export type Env = Readonly<Record<string, string | undefined>>;

/** A program of the machine's own, by its whole path: a search path may name a project's folder too. */
export function machineProgram(env: Env, name: string): Promise<string | null> {
  const dirs = (env.PATH ?? '').split(delimiter).filter((dir) => isAbsolute(dir));
  return onPath(localHost({ ...env, PATH: dirs.join(delimiter) }), name);
}

/** bubblewrap where it can make a sandbox, else why there is none, as a sentence: `only` begins it. */
export async function findSandbox(
  env: Env,
  platform: NodeJS.Platform = process.platform,
  only = 'Broken code runs in a sandbox only',
): Promise<{ bwrap: string } | { why: string }> {
  if (platform !== 'linux') return { why: `${only}, which Symbiote has on Linux only for now.` };
  const bwrap = await machineProgram(env, 'bwrap');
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
    COREPACK_HOME: corepackHome(env),
    // The copy has no use for the project's git hooks, and its git is not a run's to change.
    HUSKY: '0',
  };
}

export const browsersPath = (env: Env) =>
  env.PLAYWRIGHT_BROWSERS_PATH ?? join(env.HOME ?? homedir(), '.cache/ms-playwright');

export const corepackHome = (env: Env) =>
  env.COREPACK_HOME ?? join(env.HOME ?? homedir(), '.cache/node/corepack');

/** Where the machine's programs keep what they are asked by: its buses, containers and sessions; on
 * WSL the desktop's, and what starts programs of Windows. */
const HIDDEN = ['/run', '/mnt/wslg', '/mnt/wsl'];

/** Of `/run`: a system's own programs where it has them there (NixOS), and who its users are. */
const KEPT = ['/run/current-system', '/run/opengl-driver', '/run/nscd', '/run/systemd/userdb'];

export interface Confined {
  /** Where it starts; absent: where it is. */
  cwd?: string;
  /** Its temp folder, `/tmp` there: a test may show its path, and a socket's must be short. */
  tmp: string;
  /** All else that it may write in. */
  writes: readonly string[];
  /** What stands there in the place of one of these. */
  instead?: ReadonlyMap<string, string>;
  /** Read only all the same, inside those. */
  keeps: readonly string[];
  /** Read, also where it stands in `/tmp` or another folder that is hidden. */
  seen: readonly string[];
  /** It reaches what a program outside does (decision 1380): this machine's network, and the programs
   * that listen there or on a socket. Absent: neither. */
  reaches?: boolean;
}

/** bubblewrap's arguments, to `--`: the file system read only, but for what it may write in; devices
 * and processes of its own; and, unless it `reaches` what is outside, a loopback. */
export function confine({
  cwd,
  tmp,
  writes,
  instead,
  keeps,
  seen,
  reaches = false,
}: Confined): string[] {
  const hidden = reaches ? [] : HIDDEN.filter((path) => existsSync(path));
  const isAway = (path: string) => isIn(path, ['/tmp', ...hidden]);
  const back = seen.filter((path) => isAway(path) && existsSync(path));
  const sockets = reaches
    ? []
    : listening().filter((path) => (!isAway(path) || isIn(path, back)) && !isIn(path, writes));
  const each = (paths: readonly string[], how: string) => paths.flatMap((p) => [how, p, p]);
  return [
    ...['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc'],
    ...['--unshare-pid', '--unshare-ipc', '--die-with-parent'],
    ...(reaches ? [] : ['--unshare-net']),
    // Root's own keep what they may do, unless told.
    ...['--cap-drop', 'ALL'],
    ...hidden.flatMap((path) => ['--tmpfs', path]),
    ...each(KEPT, '--ro-bind-try'),
    ...['--bind', tmp, '/tmp'],
    ...each(back, '--ro-bind'),
    ...sockets.flatMap((path) => ['--ro-bind', '/dev/null', path]),
    ...writes.flatMap((path) => ['--bind', instead?.get(path) ?? path, path]),
    ...each(keeps, '--ro-bind'),
    ...(cwd === undefined ? [] : ['--chdir', cwd]),
  ];
}

/** Whether a path is one of these folders, or in one. */
export const isIn = (path: string, folders: readonly string[]) =>
  folders.some((folder) => path === folder || path.startsWith(`${folder}/`));

/** A socket younger than this may be gone again when bubblewrap covers it, which then starts nothing. */
const SETTLED_MS = 5_000;

/** The sockets that programs listen on in the file system, by their real paths, once they are so old:
 * that it is read only keeps nobody from calling them, and one of a container service or an agent does
 * what it is asked. */
export function listening(settledMs = SETTLED_MS): string[] {
  let table = '';
  try {
    table = readFileSync('/proc/net/unix', 'utf8');
  } catch {
    // A system without it.
  }
  const paths = [...table.matchAll(/^(?:\S+ +){6}\d+ (\/.*)$/gm)].map(([, path = '']) => path);
  return [...new Set(paths)].flatMap((path) => {
    try {
      const socket = lstatSync(path);
      // Who the users are, on a machine that asks a directory service.
      const isNames = path.startsWith('/var/lib/sss/');
      const settled = Date.now() - socket.mtimeMs >= settledMs;
      return socket.isSocket() && settled && !isNames ? [realpathSync(path)] : [];
    } catch {
      return []; // Gone, or the person may not see it: then nor may the box.
    }
  });
}
