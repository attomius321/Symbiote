// What a change may do to its packages before the person merged it (V120). They are installed outside
// the sandbox, by a package manager that runs what some of its files name, runs the scripts of a
// package from a git repository even when it is told to run none (yarn 1, npm), and writes where a
// link or a patch says. So a change that asks for such a thing waits.
import { posix } from 'node:path';
import { git, type GitRepo } from '@symbiote/core';
import { texts } from './to-check-read.js';
import { manifestOf } from './to-check-scripts.js';

/** A commit's files, each with its blob. */
export type Files = ReadonlyMap<string, string>;

export const MANIFEST = /(^|\/)package\.json$/;
const SETTINGS = /(^|\/)pnpm-workspace\.yaml$/;
const LOCKFILE =
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lock)$/;
/** What says how an install works, and may name programs for it to run. */
const HOW =
  /(^|\/)(bunfig\.toml|\.npmrc|\.yarnrc(\.yml)?|\.pnpmfile\.[cm]?js)$|(^|\/)\.yarn\/(?!cache\/|patches\/)/;
/** What says which packages an install puts in, and how. */
export const isOfPackages = (path: string) =>
  [MANIFEST, SETTINGS, LOCKFILE, HOW].some((files) => files.test(path)) ||
  /(^|\/)(bun\.lockb|[^/]+\.(patch|tgz))$|(^|\/)(patches|\.yarn)\//.test(path);

/** Why the packages of a change are not installed yet. `changed`: its files of packages. */
export async function whyPackagesWait(
  repo: GitRepo,
  head: string,
  changed: readonly string[],
  was: Files,
  now: Files,
): Promise<string | undefined> {
  if (changed.length === 0) return undefined;
  const how = changed.find((path) => HOW.test(path));
  if (how !== undefined) return changes(how);
  // An install writes in some of these, and would through a link.
  const tree = (await git(repo.root, ['ls-tree', '-r', '-z', head])).split('\0');
  const links = new Set(tree.filter((l) => l.startsWith('120000 ')).map((l) => l.split('\t')[1]));
  const link = changed.find((path) => links.has(path));
  if (link !== undefined) return `It makes ${link} a link`;

  const read = changed.filter((path) =>
    [MANIFEST, SETTINGS, LOCKFILE, /\.patch$/].some((files) => files.test(path)),
  );
  const [before, after] = await Promise.all([texts(repo, was, read), texts(repo, now, read)]);
  for (const [path, text] of after) {
    const why = whyFileWaits(path, before.get(path) ?? '', text);
    if (why !== undefined) return why;
  }
  return undefined;
}

const changes = (what: string) => `It changes ${what}, which says how its packages are installed`;

/** The same of one file: what it says now that it did not before. */
export function whyFileWaits(path: string, was: string, now: string): string | undefined {
  if (path.endsWith('.patch'))
    return LEADS_OUT.test(now) ? `It has ${path} write outside its package` : undefined;
  const [old, own] = [asked(path, was), asked(path, now)];
  const setting = [...new Set([...old.how.keys(), ...own.how.keys()])].find(
    (name) => old.how.get(name) !== own.how.get(name),
  );
  if (setting !== undefined) return changes(`${setting} in ${path}`);
  const folder = posix.dirname(path);
  const from = own.from.find((spec) => !old.from.includes(spec) && isElsewhere(folder, spec));
  if (from !== undefined)
    return `It takes a package from outside the project and its registry (${from})`;
  const at = own.paths.find((p) => !old.paths.includes(p) && isOutside(folder, p));
  return at === undefined ? undefined : `It names a path outside the project (${at})`;
}

/** A patch's file outside the package it is for: `a/../../x`, or whole, `a//home/x`. */
const LEADS_OUT =
  /^(diff --git|---|\+\+\+|(rename|copy) (from|to)) .*([\s/"]\.\.\/|[ab]\/\/| \/(?!dev\/null))/m;

/** What a file of packages asks for. */
interface Asked {
  /** How an install works, by setting. */
  how: ReadonlyMap<string, string>;
  /** Where packages come from: their versions, most of them. */
  from: readonly string[];
  /** Folders and files of the project's. */
  paths: readonly string[];
}

function asked(path: string, text: string): Asked {
  if (MANIFEST.test(path)) return ofManifest({ ...manifestOf(text) });
  if (SETTINGS.test(path)) return ofSettings(settingsOf(text));
  // Of a lockfile only a git repository matters: it names every package of a package.
  const words = text.replace(/\btype: git\b/g, 'type:git').split(/[\s"',[\]{}()]+/);
  return { how: new Map(), from: words.filter((word) => GIT.test(word)), paths: [] };
}

const GIT = /\bgit\+\w+:|\bgit:\/\/|\bgit@|\b(github|gitlab|bitbucket|gist):|\.git\b|^type:git$/;

type Json = Record<string, unknown>;
const fieldsOf = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};

function ofManifest(manifest: Json): Asked {
  const [pnpm, folders] = [fieldsOf(manifest.pnpm), fieldsOf(manifest.workspaces)];
  const hooks = JSON.stringify(pnpm.configDependencies);
  const all = { ...folders, ...manifest };
  const kinds = Object.keys(all).filter((field) => /dependencies$/i.test(field));
  const from = [...kinds, 'overrides', 'resolutions', 'catalog', 'catalogs'];
  return {
    how: new Map(hooks === undefined ? [] : [['configDependencies', hooks]]),
    from: [...from.map((field) => all[field]), pnpm.overrides, pnpm.packageExtensions].flatMap(
      stringsIn,
    ),
    // Older versions of pnpm link a package's commands wherever their names say.
    paths: [
      ...[folders.packages ?? manifest.workspaces, manifest.bin, manifest.directories],
      ...[Object.keys(fieldsOf(manifest.bin)), manifest.patchedDependencies],
      pnpm.patchedDependencies,
    ].flatMap(stringsIn),
  };
}

const stringsIn = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value !== null && typeof value === 'object'
      ? Object.values(value).flatMap(stringsIn)
      : [];

/** What `pnpm-workspace.yaml` says of which packages there are; all else in it says how pnpm works. */
const FROM = ['catalog', 'catalogs', 'overrides', 'packageExtensions'];
const PATHS = ['packages', 'patchedDependencies'];
const WHICH = new Set([
  ...[...FROM, ...PATHS, 'peerDependencyRules', 'allowedDeprecatedVersions'],
  ...['ignoredOptionalDependencies', 'supportedArchitectures', 'auditConfig', 'updateConfig'],
  ...['allowBuilds', 'onlyBuiltDependencies', 'ignoredBuiltDependencies'],
  ...['neverBuiltDependencies', 'minimumReleaseAge', 'minimumReleaseAgeExclude'],
  'trustPolicyExclude',
]);

function ofSettings(settings: ReadonlyMap<string, string>): Asked {
  const wordsOf = (names: readonly string[]) =>
    names
      .flatMap((name) => (settings.get(name) ?? '').split(/[\s'",[\]{}]+/))
      .filter((word) => !word.endsWith(':'));
  return {
    how: new Map([...settings].filter(([name]) => !WHICH.has(name))),
    from: wordsOf(FROM),
    paths: wordsOf(PATHS),
  };
}

/** A YAML file's settings by name, each with its text; a line that is none stands for itself. */
function settingsOf(yaml: string): Map<string, string> {
  const found = new Map<string, string>();
  let name = '';
  for (const whole of yaml.split('\n')) {
    const line = whole.replace(/(^|\s)#.*$/, '');
    if (line.trim() === '') continue;
    // An item of a list may stand as far left as the list's name. What is escaped is not read.
    if (line.includes('\\')) name = line;
    else if (!/^(\s|- )/.test(line)) name = /^(['"]?)([\w-]+)\1\s*:/.exec(line)?.[2] ?? line;
    found.set(name, `${found.get(name) ?? ''}${line}\n`);
  }
  return found;
}

/** The registry's packages, by their protocols, and the project's own. */
const REGISTRY = new Set(['npm', 'jsr', 'catalog', 'patch']);
const OWN = new Set(['file', 'link', 'portal', 'workspace']);

/** Whether a package comes from neither the project nor its registry. */
function isElsewhere(folder: string, spec: string): boolean {
  const [, protocol, path = ''] = /^([a-z][a-z\d+.-]*):(.*)$/is.exec(spec) ?? [];
  if (protocol !== undefined) {
    if (REGISTRY.has(protocol.toLowerCase())) return false;
    return !OWN.has(protocol.toLowerCase()) || isOutside(folder, path);
  }
  // git@host:owner/name, and owner/name, which is GitHub's.
  if (/^[\w.-]+@[\w-]+(\.[\w-]+)+:/.test(spec)) return true;
  return /^[\w-][\w.-]*\/[\w.-]+(#.*)?$/.test(spec) || isOutside(folder, spec);
}

/** Whether a path, or one of a pattern's, leads out of the project. */
const isOutside = (folder: string, pattern: string) =>
  pattern
    .split(/[{},()|]/)
    .map((path) => path.replace(/^!/, ''))
    .some((path) => /^~?\//.test(path) || /^\.\.(\/|$)/.test(posix.join(folder, path)));
