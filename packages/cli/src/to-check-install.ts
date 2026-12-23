// The packages of `symbiote to-check`'s copy (V120). An install needs the network and runs scripts,
// so it cannot run in the sandbox. What runs outside it is the default branch's own install, code
// the person merged, in a copy that starts empty. What a change adds to that is fetched with no
// script run and nothing of the change there but what says which packages it has. Its own scripts run
// in the sandbox.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import {
  defaultBranch,
  forkPoint,
  git,
  listRefs,
  SymbioteError,
  type GitRepo,
} from '@symbiote/core';
import { packageScripts } from './check.js';
import { installCommands } from './hive-review.js';
import { projectCheck } from './merge-config.js';
import { runGroup } from './programs.js';
import type { Box } from './to-check-box.js';
import { lastLines, NoCheck, runCommand } from './to-check-project.js';
import { blobs, texts } from './to-check-read.js';
import { manifestOf } from './to-check-unit.js';

/** What says which packages an install puts in, and how. */
const PACKAGES =
  /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|bunfig\.toml|\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.[cm]?js|[^/]+\.(patch|tgz))$|(^|\/)(patches|\.yarn)\//;
/** Of those, what says how an install works, and may name programs for it to run. */
const HOW =
  /(^|\/)(bunfig\.toml|\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.[cm]?js)$|(^|\/)\.yarn\/(?!cache\/|patches\/)/;
/** What `pnpm-workspace.yaml` says of which packages there are; all else in it says how pnpm works. */
const WHICH = new Set([
  ...['packages', 'catalog', 'catalogs', 'overrides', 'packageExtensions', 'patchedDependencies'],
  ...['peerDependencyRules', 'allowedDeprecatedVersions', 'ignoredOptionalDependencies'],
  ...['allowBuilds', 'onlyBuiltDependencies', 'ignoredBuiltDependencies'],
  ...['neverBuiltDependencies', 'supportedArchitectures', 'minimumReleaseAge'],
  ...['minimumReleaseAgeExclude', 'trustPolicyExclude', 'auditConfig', 'updateConfig'],
]);

export interface InstallOptions {
  repo: GitRepo;
  /** The change's two commits. */
  base: string;
  head: string;
  env: Readonly<Record<string, string | undefined>>;
  signal?: AbortSignal;
}

type Files = ReadonlyMap<string, string>;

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

  const kept = join(box.folder, 'installed.json');
  const state = JSON.stringify([installs, keyOf(was), keyOf(now)]);
  if (!isInstalled(box.copy, kept, state)) {
    const changed = [...new Set([...was.keys(), ...now.keys()])].filter(
      (path) => PACKAGES.test(path) && was.get(path) !== now.get(path),
    );
    const why = await notInstalled(repo, head, changed, was, now);
    if (why !== undefined) throw new NoCheck(`${why}: Symbiote leaves that until it is merged.`);
    rmSync(kept, { force: true });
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
      await install(withoutScripts(installs, manager, now), box.copy, env, signal);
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

const keyOf = (files: Files) =>
  [...files]
    .filter(([path]) => PACKAGES.test(path))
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

const MANIFEST = /(^|\/)package\.json$/;

/** Why the packages of a change are not installed before the person merged it: how it has them
 * installed would run, or reach, what is not theirs. */
async function notInstalled(
  repo: GitRepo,
  head: string,
  changed: readonly string[],
  was: Files,
  now: Files,
): Promise<string | undefined> {
  const how = 'which says how its packages are installed';
  const file = changed.find((path) => HOW.test(path));
  if (file !== undefined) return `It changes ${file}, ${how}`;
  if (changed.length === 0) return undefined;

  // An install writes in some of these, and would through a link.
  const tree = (await git(repo.root, ['ls-tree', '-r', '-z', head])).split('\0');
  const links = new Set(tree.filter((l) => l.startsWith('120000 ')).map((l) => l.split('\t')[1]));
  const link = changed.find((path) => links.has(path));
  if (link !== undefined) return `It makes ${link} a link`;

  const settings = changed.filter((path) => path.endsWith('pnpm-workspace.yaml'));
  const before = await texts(repo, was, settings);
  for (const [path, text] of await texts(repo, now, settings)) {
    const [old, own] = [settingsOf(before.get(path) ?? ''), settingsOf(text)];
    const setting = [...new Set([...old.keys(), ...own.keys()])].find(
      (name) => !WHICH.has(name) && old.get(name) !== own.get(name),
    );
    if (setting !== undefined) return `It changes ${setting} in ${path}, ${how}`;
  }

  const manifests = changed.filter((path) => MANIFEST.test(path));
  for (const [path, text] of await texts(repo, now, manifests)) {
    const manifest = manifestOf(text);
    if (/"configDependencies"/.test(JSON.stringify(manifest)))
      return `It changes configDependencies in ${path}, ${how}`;
    const spec = specsOf(manifest).find((s) => isOutside(posix.dirname(path), s));
    if (spec !== undefined) return `It takes a package from outside the project (${spec})`;
  }
  return undefined;
}

/** A YAML file's settings by name, each with its text; a line that is none stands for itself. */
function settingsOf(yaml: string): Map<string, string> {
  const found = new Map<string, string>();
  let name = '';
  for (const line of yaml.split('\n')) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    // An item of a list may stand as far left as the list's name.
    if (!/^(\s|- )/.test(line)) name = /^(['"]?)([\w-]+)\1\s*:/.exec(line)?.[2] ?? line;
    found.set(name, `${found.get(name) ?? ''}${line}\n`);
  }
  return found;
}

/** What a manifest asks for of each package: a version, or where it is. */
const specsOf = (manifest: object): string[] =>
  Object.entries<unknown>({ ...manifest })
    .filter(([field]) => /dependencies$|^(overrides|resolutions|pnpm)$/i.test(field))
    .flatMap(([, value]) => stringsIn(value));

const stringsIn = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value !== null && typeof value === 'object'
      ? Object.values(value).flatMap(stringsIn)
      : [];

/** Whether a package is a folder or a file, and not one of the project's. */
function isOutside(folder: string, spec: string): boolean {
  const path = spec.replace(/^(file|link|portal|workspace):/, '');
  if (/^[/~]/.test(path)) return true;
  if (path === spec && !path.startsWith('.')) return false;
  return /^\.\.(\/|$)/.test(posix.join(folder, path));
}

/** The install again for what a change adds, with no script run. */
function withoutScripts(installs: readonly string[], manager: string, files: Files): string {
  const plain = installs.at(-1);
  const command = plain && !/[;&|<>$`(){}\n]/.test(plain) ? plain : `${manager} install`;
  // yarn 2 and later have a setting for scripts, and run the project's own all the same.
  if (/^\s*yarn\b/.test(command) && files.has('.yarnrc.yml')) return `${command} --mode=skip-build`;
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
  const manifests = [...files.keys()]
    .filter((path) => /(^|\/)package\.json$/.test(path) && !path.includes('node_modules/'))
    .sort((a, b) => isRoot(a) - isRoot(b) || (a < b ? -1 : 1));
  for (const [path, text] of await texts(repo, files, manifests)) {
    const folder = isRoot(path) ? '' : posix.dirname(path);
    const { scripts = {} } = manifestOf(text);
    for (const name of ['postinstall', 'prepare']) {
      const script = scripts[name];
      if (typeof script !== 'string') continue;
      await runCommand(box, script, { folder, timeoutMs: 120_000 });
    }
  }
}
