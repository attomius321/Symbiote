// The test suites of a project (V120): what its scripts run of Vitest and Playwright, each with its
// folder, its configuration, its arguments and the variables set for it. Read, never run.
import { posix } from 'node:path';

/** A Vitest that a project runs. */
export interface VitestAt {
  /** `''`: the root. */
  folder: string;
  /** The configuration that its script names. */
  config?: string;
  /** Its other arguments that say what is tested and how. */
  args?: string[];
  /** The variables that its script sets. */
  env?: Record<string, string>;
}

export interface PlaywrightAt {
  folder: string;
  config: string;
  env?: Record<string, string>;
}

/** What is read of a `package.json`. */
export interface Manifest {
  scripts?: Record<string, unknown>;
  dependencies?: Record<string, unknown>;
  devDependencies?: Record<string, unknown>;
}

export function manifestOf(text: string | undefined): Manifest {
  try {
    return (JSON.parse(text ?? '{}') ?? {}) as Manifest;
  } catch {
    return {};
  }
}

/** The text of a file; undefined where it is not read. */
type Read = (path: string) => string | undefined;

const EXTENSIONS = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'];

/** The folders of a project's packages, the root first. */
const packagesIn = (files: Iterable<string>): string[] =>
  [...files]
    .filter((path) => /(^|\/)package\.json$/.test(path) && !path.includes('node_modules/'))
    .map((path) => (path === 'package.json' ? '' : posix.dirname(path)))
    .sort();

/** The Vitests of a project: the root's where a script runs it or it runs its packages' too, else
 * each package's. */
export function vitestsIn(files: Iterable<string>, read: Read): VitestAt[] {
  const all = new Set(files);
  const fileOf = (folder: string, stem: string) =>
    EXTENSIONS.map((ext) => posix.join(folder, `${stem}.${ext}`)).find((path) => all.has(path));
  const at = (folder: string): { named: VitestAt[]; used: VitestAt[] } => {
    const manifest = manifestOf(read(posix.join(folder, 'package.json')));
    const uses = { ...manifest.dependencies, ...manifest.devDependencies }.vitest;
    if (isOld(uses)) return { named: [], used: [] };
    const named = suitesOf(manifest.scripts ?? {}).map((suite) => ({
      ...suite,
      folder: posix.join(folder, suite.folder).replace(/^\.$/, ''),
    }));
    // None that only measures or checks types: a configuration alone says that there are tests.
    const isUsed =
      fileOf(folder, 'vitest.config') !== undefined ||
      fileOf(folder, 'vitest.workspace') !== undefined ||
      (uses !== undefined && fileOf(folder, 'vite.config') !== undefined);
    return { named, used: named.length > 0 ? named : isUsed ? [{ folder }] : [] };
  };
  const root = at('');
  if (root.named.length > 0) return root.named;
  const own = packagesIn(all).filter(Boolean).map(at);
  const config = fileOf('', 'vitest.config') ?? fileOf('', 'vite.config');
  const runsThem =
    fileOf('', 'vitest.workspace') !== undefined ||
    (config !== undefined && /\b(projects|workspace)\s*:/.test(read(config) ?? ''));
  if (root.used.length > 0 && (runsThem || own.every(({ named }) => named.length === 0)))
    return root.used;
  return own.flatMap(({ used }) => used);
}

/** The Playwrights of a project: one in each folder whose own script runs it. */
export function playwrightsIn(files: Iterable<string>, read: Read): PlaywrightAt[] {
  const all = new Set(files);
  return packagesIn(all).flatMap((folder) => {
    const { scripts = {} } = manifestOf(read(posix.join(folder, 'package.json')));
    const [first] = ['test', ...Object.keys(scripts)]
      .flatMap((name) => commandsOf(scripts, name))
      .flatMap(({ words, env, folder: inside }) => {
        const at = words.findIndex((word) => /(^|\/)playwright$/.test(word));
        if (at < 0 || words[at + 1] !== 'test') return [];
        const { config } = optionsOf(words.slice(at + 2));
        return [{ folder: posix.join(folder, inside).replace(/^\.$/, ''), env, config }];
      });
    if (!first) return [];
    const { folder: at, env, config: named } = first;
    const config = [named, ...EXTENSIONS.map((ext) => `playwright.config.${ext}`)].find(
      (name) => name !== undefined && all.has(posix.join(at, name)),
    );
    return config ? [{ folder: at, config, ...given({ env }) }] : [];
  });
}

/** Why a project has no Vitest that can run here. */
export function whyNoVitest(files: Iterable<string>, read: Read): string {
  const uses = packagesIn(files).some((folder) => {
    const manifest = manifestOf(read(posix.join(folder, 'package.json')));
    const { vitest } = { ...manifest.dependencies, ...manifest.devDependencies };
    return vitest !== undefined && !isOld(vitest);
  });
  return uses
    ? 'No script of the project runs Vitest, and it has no configuration for it.'
    : 'The project has no Vitest of version 3 or later.';
}

/** What tells a project's Vitests apart, as a person reads it. */
export const suiteName = ({ folder, config, args = [], env = {} }: VitestAt): string =>
  [folder, ...Object.entries(env).map(([k, v]) => `${k}=${v}`), config, ...args]
    .filter(Boolean)
    .join(' ');

/** Whether a range allows only a Vitest before 3, whose API is another; `catalog:` does not say. */
function isOld(range: unknown): boolean {
  if (typeof range !== 'string' || /[<>*:]|\s-\s/.test(range)) return false;
  return range.split('||').every((part) => Number(/^[\sv^~=]*(\d+)/.exec(part)?.[1]) < 3);
}

/** The Vitests that a manifest's scripts run: those of its `test`, then each configuration that only
 * another names. Where several others run a part of one, all of it, with what they all set. */
function suitesOf(scripts: NonNullable<Manifest['scripts']>): VitestAt[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const ofOneConfig = (a: VitestAt, b: VitestAt) => a.folder === b.folder && a.config === b.config;
  const own: VitestAt[] = [];
  for (const suite of commandsOf(scripts, 'test').flatMap(vitestOf))
    if (!own.some((other) => same(other, suite))) own.push(suite);
  const others = Object.keys(scripts)
    .flatMap((name) => commandsOf(scripts, name))
    .flatMap(vitestOf)
    .filter((suite) => !own.some((other) => ofOneConfig(other, suite)));
  const more = others
    .filter((suite, i) => others.findIndex((other) => ofOneConfig(other, suite)) === i)
    .map(({ folder, config, args, env = {} }) => {
      const all = others.filter((other) => ofOneConfig(other, { folder, config }));
      const shared = Object.entries(env).filter(([k, v]) => all.every((s) => s.env?.[k] === v));
      return {
        folder,
        ...(config === undefined ? {} : { config }),
        ...given({
          args: all.every((s) => same(s.args, args)) ? args : [],
          env: Object.fromEntries(shared),
        }),
      };
    });
  return [
    ...own,
    ...more.filter(({ config }) => config === undefined),
    ...more.filter(({ config }) => config !== undefined),
  ];
}

/** Those of them that a script gives. */
function given({ args = [], env = {} }: Partial<Pick<VitestAt, 'args' | 'env'>>): {
  args?: string[];
  env?: Record<string, string>;
} {
  return {
    ...(args.length > 0 ? { args } : {}),
    ...(Object.keys(env).length > 0 ? { env } : {}),
  };
}

/** The tests that a command runs with Vitest, if it does. */
function vitestOf({ words, env, folder }: Command): VitestAt[] {
  const from = words.findIndex((word) => /(^|\/)vitest(\.mjs)?$/.test(word));
  if (from < 0) return [];
  const [first = '', ...more] = words.slice(from + 1);
  if (/^(bench|list|init|related)$/.test(first) || words.includes('--typecheck.only')) return [];
  const {
    config,
    root = '',
    args,
  } = optionsOf(/^(run|watch|dev)$/.test(first) ? more : words.slice(from + 1));
  const at = posix.join(folder, root);
  if (at.startsWith('..')) return [];
  const isDefault = config === undefined || /^vitest\.config\.[cm]?[jt]s$/.test(config);
  return [
    { folder: at === '.' ? '' : at, ...(isDefault ? {} : { config }), ...given({ args, env }) },
  ];
}

/** Options for how tests are shown and watched, or how many run: Symbiote has its own. */
const SHOWN =
  /^(-[wu]|--(no-)?(run|watch|ui|open|update|silent|color|clearScreen|coverage|changed|inspect|inspect-brk|passWithNoTests|hideSkippedTests|logHeapUsage|allowOnly|typecheck)(=.*)?)$/;
/** Of these, those that have their value behind them. */
const SHOWN_WITH =
  /^--(coverage\.[\w.]+|reporter|outputFile(\.\w+)?|shard|bail|minWorkers|maxWorkers)(?:=(.*))?$/;

/** A test program's arguments: its configuration and its root, and those that say what is tested. */
function optionsOf(words: readonly string[]): { config?: string; root?: string; args: string[] } {
  const args: string[] = [];
  const found: { config?: string; root?: string } = {};
  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? '';
    const [, name, value] = /^(--config|-c|--root|-r)(?:=(.*))?$/s.exec(word) ?? [];
    if (name !== undefined) {
      const given = value ?? words[++i];
      if (given) found[/c/.test(name) ? 'config' : 'root'] = posix.normalize(given);
    } else if (SHOWN_WITH.test(word)) {
      if (!word.includes('=') && !(words[i + 1] ?? '-').startsWith('-')) i++;
    } else if (word !== '--' && !SHOWN.test(word)) args.push(word);
  }
  return { ...found, args };
}

/** A command of a script: its words without their quotes, where it runs, and what is set for it. */
interface Command {
  words: string[];
  folder: string;
  env: Record<string, string>;
}

/** What a script runs: its own commands, and those of the project's scripts that it calls. */
function commandsOf(
  scripts: NonNullable<Manifest['scripts']>,
  name: string,
  { folder, env }: Omit<Command, 'words'> = { folder: '', env: {} },
  inside: readonly string[] = [],
): Command[] {
  const script = scripts[name];
  if (typeof script !== 'string' || inside.includes(name)) return [];
  const commands: Command[] = [];
  let at = folder;
  for (const all of wordsOf(script)) {
    const { words, set } = variables(all);
    const more = { folder: at, env: { ...env, ...set } };
    if (words[0] === 'cd') {
      at = posix.join(at, words[1] ?? '');
      continue;
    }
    const { called, extra } = scriptsCalled(words, Object.keys(scripts));
    const ran = called.flatMap((other) => commandsOf(scripts, other, more, [...inside, name]));
    ran.at(-1)?.words.push(...extra);
    commands.push(...(called.length > 0 ? ran : [{ words, ...more }]));
  }
  return commands.filter((c) => !posix.normalize(c.folder).startsWith('..'));
}

/** A script's commands, each as its words; what it writes to a file is not among them. */
function wordsOf(script: string): string[][] {
  const commands: string[][] = [[]];
  const token =
    /&&|\|\||[;|()\n]|(?:\d*|&)[<>]{1,2}\s*(?:&\d|[^\s&|;]+)|&|(?:[^\s"'&|;()<>]|"[^"]*"|'[^']*')+/g;
  for (const [word] of script.matchAll(token))
    if (/^(&&|\|\||[;|()\n&])$/.test(word)) commands.push([]);
    else if (!/^(\d*|&)[<>]/.test(word))
      commands.at(-1)?.push(word.replace(/"([^"]*)"|'([^']*)'/g, '$1$2'));
  return commands.filter((words) => words.length > 0);
}

/** The variables set in front of a command, with `cross-env` too; one whose value the shell makes is
 * not known. */
function variables(all: readonly string[]): { words: string[]; set: Record<string, string> } {
  const by = all.findIndex((word) => /^(cross-env(-shell)?|env)$/.test(word));
  const isFirst = all.slice(0, Math.max(0, by)).every((w) => /^(npx|pnpm|yarn|bunx|exec)$/.test(w));
  const words = all.slice(by >= 0 && isFirst ? by + 1 : 0);
  const set: Record<string, string> = {};
  for (;;) {
    const [, name, value = ''] = /^([A-Za-z_]\w*)=(.*)$/s.exec(words[0] ?? '') ?? [];
    if (name === undefined) return { words, set };
    if (!/[$`]/.test(value)) set[name] = value;
    words.shift();
  }
}

/** The project's scripts that a command calls (`pnpm test:unit`, `run-s "test:*"`), and the words it
 * gives them. */
function scriptsCalled(
  [program = '', ...rest]: readonly string[],
  names: readonly string[],
): { called: string[]; extra: string[] } {
  if (/^(npm|pnpm|yarn|bun)$/.test(program)) {
    const [name = '', ...extra] = /^run(-script)?$/.test(rest[0] ?? '') ? rest.slice(1) : rest;
    if (names.includes(name)) return { called: [name], extra: extra.filter((w) => w !== '--') };
  }
  if (!/^(run-[sp]|npm-run-all2?)$/.test(program)) return { called: [], extra: [] };
  const called = rest.flatMap((word) => {
    const pattern = word
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*+/g, (stars) => (stars.length > 1 ? '.*' : '[^:]*'));
    return names.filter((name) => new RegExp(`^${pattern}$`).test(name));
  });
  return { called, extra: [] };
}
