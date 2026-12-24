// What a project's scripts run (V120): their commands, through the scripts that they call, each with its
// folder and the variables set for it. Read, never run.
import { posix } from 'node:path';

/** A manifest's scripts, as they are written. */
export type Scripts = Readonly<Record<string, unknown>>;

/** What is read of a `package.json`. */
export interface Manifest {
  scripts?: Scripts;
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

/** A command of a script: its words without their quotes, where it runs, and what is set for it. */
export interface Command {
  words: string[];
  folder: string;
  env: Record<string, string>;
}

/** What a script runs: its own commands, and those of the project's scripts that it calls. */
export function commandsOf(
  scripts: Scripts,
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
