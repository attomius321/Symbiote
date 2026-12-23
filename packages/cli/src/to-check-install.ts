// The packages of `symbiote to-check`'s copy (V120). An install needs the network and runs scripts,
// so it cannot run in the sandbox. What runs outside it is the default branch's own install: code
// the person merged. What a change adds to that is fetched without running a script, and the
// project's own scripts run in the sandbox.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { defaultBranch, forkPoint, listRefs, SymbioteError, type GitRepo } from '@symbiote/core';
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
  /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|bunfig\.toml|\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.[cm]?js)$|(^|\/)(patches|\.yarn)\//;
/** Through these an install runs what stands in the repository, its scripts off or on. */
const RUNS = /(^|\/)(bunfig\.toml|\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.[cm]?js)$|(^|\/)\.yarn\//;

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
  const keys = [keyOf(was), keyOf(now)];
  const state = JSON.stringify([installs, ...keys]);
  const same =
    existsSync(join(box.copy, 'node_modules')) &&
    existsSync(kept) &&
    readFileSync(kept, 'utf8') === state;
  if (!same) {
    await refuseWhatRuns(repo, was, now);
    rmSync(kept, { force: true });
    await box.checkout(merged);
    for (const command of installs) await install(command, true, box.copy, env, signal);
  }
  await box.checkout(head);
  // Of a change that is in it already: as it was before.
  if (into !== null) await box.branch(into, merged === head ? base : merged);
  if (!same) {
    if (keys[0] !== keys[1])
      await install(withoutScripts(installs, manager, now), false, box.copy, env, signal);
    writeFileSync(kept, state);
  }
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

/** A change to what an install itself runs waits until the person merged it. */
async function refuseWhatRuns(repo: GitRepo, was: Files, now: Files): Promise<void> {
  const changed = [...now.keys()].filter((path) => was.get(path) !== now.get(path));
  const workspace = changed.filter((path) => path === 'pnpm-workspace.yaml');
  const [runs] = [...(await texts(repo, now, workspace))].filter(([, text]) =>
    /pnpmfile|configDependencies/i.test(text),
  );
  const file = changed.find((path) => RUNS.test(path)) ?? runs?.[0];
  if (file !== undefined)
    throw new NoCheck(
      `It changes ${file}, which an install of its packages runs: Symbiote leaves that until it is merged.`,
    );
}

/** The install again for what a change adds, with no script run. */
function withoutScripts(installs: readonly string[], manager: string, files: Files): string {
  const plain = installs.at(-1);
  const command = plain && !/[;&|<>$`(){}\n]/.test(plain) ? plain : `${manager} install`;
  // yarn 2 and later have it as a setting only (`YARN_ENABLE_SCRIPTS`).
  if (/^\s*yarn\b/.test(command) && files.has('.yarnrc.yml')) return command;
  // npm ci starts from nothing: it would take away what the first install built.
  return `${command.replace(/^(\s*npm\s+)ci\b/, '$1install')} --ignore-scripts`;
}

async function install(
  command: string,
  scripts: boolean,
  copy: string,
  env: InstallOptions['env'],
  signal: AbortSignal | undefined,
): Promise<void> {
  // Files of the copy's own: linked to the store's, a test that writes in one would change it in
  // every project of the machine.
  const run = runGroup(
    /^\s*bun\b/.test(command) ? `${command} --backend=copyfile` : command,
    copy,
    {
      env: {
        ...env,
        npm_config_package_import_method: 'copy',
        pnpm_config_package_import_method: 'copy',
        ...(scripts ? {} : { YARN_ENABLE_SCRIPTS: 'false' }),
      },
    },
  );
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
      const bins = [folder, ''].map((at) => join(box.copy, at, 'node_modules/.bin'));
      const env = { PATH: [...bins, process.env.PATH ?? ''].join(':') };
      await runCommand(box, script, { folder, env, timeoutMs: 120_000 });
    }
  }
}
