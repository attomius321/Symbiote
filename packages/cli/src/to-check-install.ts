// The packages of `symbiote to-check`'s copy (V120). An install needs the network and runs scripts,
// so it cannot run in the sandbox. What runs outside it is the default branch's own install, code
// the person merged, in a copy that starts empty. What a change adds to that is fetched with no
// script run and nothing of the change there but what says which packages it has. Its own scripts run
// in the sandbox.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { defaultBranch, forkPoint, listRefs, SymbioteError, type GitRepo } from '@symbiote/core';
import { packageScripts } from './check.js';
import { projectCheck } from './merge-config.js';
import { runGroup } from './programs.js';
import type { Box } from './to-check-box.js';
import { lastLines, NoCheck, PROJECT, runCommand } from './to-check-project.js';
import { isOfPackages, MANIFEST, whyPackagesWait, type Files } from './to-check-packages.js';
import { blobs, texts } from './to-check-read.js';
import { manifestOf } from './to-check-scripts.js';

export interface InstallOptions {
  repo: GitRepo;
  /** The change's two commits. */
  base: string;
  head: string;
  env: Readonly<Record<string, string | undefined>>;
  signal?: AbortSignal;
}

/** What is noted of the packages in a copy: which they are, once all are in. */
const notedAt = (box: Pick<Box, 'folder'>) => join(box.folder, 'installed.json');

/** The next check puts the packages in anew: a run may have taken one away. */
export const forgetPackages = (box: Pick<Box, 'folder'>) => rmSync(notedAt(box), { force: true });

/** Puts the copy at `head`, with its packages. */
export async function installPackages(
  box: Box,
  { repo, base, head, env, signal }: InstallOptions,
): Promise<void> {
  const refs = await listRefs(repo);
  const into = await defaultBranch(repo, refs);
  const merged = (into !== null && (await forkPoint(repo, head, into, refs))) || base;
  const [was, now] = await Promise.all([blobs(repo, merged), blobs(repo, head)]);
  const { manager, installs } = await commandsAt(repo, merged, was);

  const kept = notedAt(box);
  const state = JSON.stringify([installs, keyOf(was), keyOf(now)]);
  if (!isInstalled(box.copy, kept, state)) {
    const changed = [...new Set([...was.keys(), ...now.keys()])].filter(
      (path) => isOfPackages(path) && was.get(path) !== now.get(path),
    );
    const why = await whyPackagesWait(repo, head, changed, was, now);
    if (why !== undefined) throw new NoCheck(`${why}: Symbiote leaves that until it is merged.`);
    forgetPackages(box);
    await box.empty();
    await box.checkout(merged);
    for (const command of installs) await install(command, box.copy, env, signal);
    if (changed.length > 0) {
      const gone = changed.filter((path) => !now.has(path));
      if (gone.length > 0) await box.git(['rm', '--quiet', '--force', '--', ...gone]);
      await box.take(
        head,
        changed.filter((path) => now.has(path)),
      );
      const none = { ...env, npm_config_ignore_scripts: 'true', npm_config_git: 'git' };
      await install(withoutScripts(installs, manager, now), box.copy, none, signal);
    }
    writeFileSync(kept, JSON.stringify({ state, folders: foldersOf(box.copy, now) }));
  }
  await box.checkout(head);
  // A build may ask git what is not in the default branch, there or at a remote. Of a change that is
  // in it already: as it was before.
  if (into !== null)
    for (const ref of [`refs/heads/${into}`, `refs/remotes/origin/${into}`])
      await box.git(['update-ref', ref, merged === head ? base : merged]);
  await ownScripts(box, repo, now);
  signal?.throwIfAborted();
}

/** The project's install as its check has it at a commit, else its package manager's. */
async function commandsAt(
  repo: GitRepo,
  sha: string,
  files: Files,
): Promise<{ manager: string; installs: string[] }> {
  const found = await packageScripts({
    names: new Set([...files.keys()].filter((path) => !path.includes('/'))),
    read: async (path) => (await texts(repo, files, [path])).get(path) ?? null,
  });
  const manager = found?.manager ?? 'npm';
  const installs = installCommands((await projectCheck(repo, repo.root, sha))?.commands ?? []);
  return { manager, installs: installs.length > 0 ? installs : [`${manager} install`] };
}

/** The install commands among a check's: its leading package-manager installs. */
export function installCommands(commands: readonly string[]): string[] {
  const end = commands.findIndex(
    (command) => !/^\s*(npm|pnpm|yarn|bun)\s+(install|ci|i)(\s|$)/.test(command),
  );
  return commands.slice(0, end === -1 ? commands.length : end);
}

const keyOf = (files: Files) =>
  [...files]
    .filter(([path]) => isOfPackages(path))
    .map(([path, blob]) => `${path} ${blob}`)
    .join('\n');

/** Whether the copy has these packages. */
function isInstalled(copy: string, kept: string, state: string): boolean {
  let was: { state: string; folders: string[] };
  try {
    was = JSON.parse(readFileSync(kept, 'utf8')) as typeof was;
  } catch {
    return false; // Never noted, or half.
  }
  const has = (folder: string) => existsSync(join(copy, folder, 'node_modules'));
  return was.state === state && was.folders.length > 0 && was.folders.every(has);
}

/** Where an install put packages: a project may have them in a folder of its own alone. */
const foldersOf = (copy: string, files: Files) =>
  [...files.keys()]
    .filter((path) => MANIFEST.test(path))
    .map((path) => posix.dirname(path))
    .filter((folder) => existsSync(join(copy, folder, 'node_modules')));

/** The install again for what a change adds, with no script run. */
function withoutScripts(installs: readonly string[], manager: string, files: Files): string {
  const plain = installs.at(-1);
  const command = plain && !/[;&|<>$`(){}\n]/.test(plain) ? plain : `${manager} install`;
  if (/^\s*yarn\b/.test(command)) {
    // yarn 2 and later have a setting for scripts, and run the project's own all the same. Either has
    // to keep to the lockfile: that no package of a package comes from elsewhere was read there.
    const flags = files.has('.yarnrc.yml')
      ? ['--mode=skip-build', '--immutable']
      : ['--ignore-scripts', '--frozen-lockfile'];
    const wanted = flags.slice(0, files.has('yarn.lock') ? 2 : 1);
    return [command, ...wanted.filter((flag) => !command.includes(flag))].join(' ');
  }
  // npm ci starts from nothing: it would take away what the first install built.
  return `${command.replace(/^(\s*npm\s+)ci\b/, '$1install')} --ignore-scripts`;
}

async function install(
  command: string,
  copy: string,
  env: InstallOptions['env'],
  signal: AbortSignal | undefined,
): Promise<void> {
  // Files of the copy's own: linked to the store's, a test that writes in one would change it in
  // every project of the machine.
  const own = /^\s*bun\b/.test(command) ? `${command} --backend=copyfile` : command;
  const run = runGroup(own, copy, {
    env: {
      ...env,
      npm_config_package_import_method: 'copy',
      pnpm_config_package_import_method: 'copy',
      // A Playwright that installs its browser deletes the machine's others that no project it knows
      // of uses, and it does not know all.
      PLAYWRIGHT_SKIP_BROWSER_GC: '1',
    },
  });
  const stop = () => run.kill();
  signal?.addEventListener('abort', stop, { once: true });
  const { code, output } = await run.done;
  signal?.removeEventListener('abort', stop);
  signal?.throwIfAborted();
  if (code === 0) return;
  const said = lastLines(output);
  throw new SymbioteError(`The project’s packages do not install (${command}):\n${said}`);
}

/** What packages of the project run once installed, in the sandbox: they make files that its tests
 * need. The root's last, as an install has it; one that fails is the tests' to say. */
async function ownScripts(box: Box, repo: GitRepo, files: Files): Promise<void> {
  const isRoot = (path: string) => Number(path === 'package.json');
  // `playwright install` waits ten minutes to lock a folder it cannot write in. It fails at once
  // where it can, for want of a network.
  const env = { PLAYWRIGHT_BROWSERS_PATH: join(box.out(PROJECT), 'browsers') };
  mkdirSync(env.PLAYWRIGHT_BROWSERS_PATH, { recursive: true });
  const manifests = [...files.keys()]
    .filter((path) => /(^|\/)package\.json$/.test(path) && !path.includes('node_modules/'))
    .sort((a, b) => isRoot(a) - isRoot(b) || (a < b ? -1 : 1));
  for (const [path, text] of await texts(repo, files, manifests)) {
    const folder = isRoot(path) ? '' : posix.dirname(path);
    const { scripts = {} } = manifestOf(text);
    for (const name of ['postinstall', 'prepare']) {
      const script = scripts[name];
      if (typeof script !== 'string') continue;
      await runCommand(box, script, { folder, env, timeoutMs: 120_000 });
    }
  }
}
