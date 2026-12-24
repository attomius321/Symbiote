// The project's own commands in `symbiote to-check`'s copy (V120): its type check and its build. They
// run in the sandbox, as its tests do: nobody has read this change yet, and it may change them too.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { SymbioteError, type CheckFacts } from '@symbiote/core';
import { packageScripts } from './check.js';
import type { Box } from './to-check-box.js';
import type { ChangeRead } from './to-check-read.js';
import { commandsOf, type Command } from './to-check-scripts.js';

/** There is no check for this change here, and why: nothing went wrong. */
export class NoCheck extends SymbioteError {
  override name = 'NoCheck';
}

export interface ProjectCommands {
  types?: string;
  /** It may write what it compiles: tests that want a build would take that, with nothing broken. */
  writes?: true;
  /** No script has it: where it does not work, there is nothing to say. */
  guess?: true;
  build?: string;
}

const TYPES = [
  ...['typecheck', 'type-check', 'check-types', 'check:types', 'types:check', 'type:check'],
  ...['test:types', 'lint:types', 'ts:check', 'tsc'],
];

/** What the project's own scripts are at the change's head. */
export async function projectCommands(
  change: Pick<ChangeRead, 'files' | 'read'>,
): Promise<ProjectCommands> {
  const found = await packageScripts({
    names: new Set(change.files.filter((path) => !path.includes('/'))),
    read: (path) => Promise.resolve(change.read(path) ?? null),
  });
  if (!found) return {};
  const { manager, scripts } = found;
  const types = TYPES.find((name) => scripts[name] !== undefined);
  return {
    ...(types
      ? { types: `${manager} run ${types}` }
      : (compilerIn(scripts, manager) ?? nextTypes(scripts, change.files))),
    ...(scripts.build === undefined ? {} : { build: `${manager} run build` }),
  };
}

const COMPILER = /(^|\/)(tsc|tsgo|vue-tsc|svelte-check)$/;
const RUNNER = /^(npx|bunx|npm|pnpm|yarn|bun|exec|x|run|--)$/;

/** A type check that stands in a script for something else, as `tsc -b && vite build` does: those of
 * the first script with one. */
function compilerIn(
  scripts: Readonly<Record<string, string>>,
  manager: string,
): Pick<ProjectCommands, 'types' | 'writes'> | undefined {
  for (const name of ['test', 'check', 'lint', 'build', ...Object.keys(scripts)]) {
    const all = commandsOf(scripts, name).map((command) => {
      const from = command.words.findIndex((word) => !RUNNER.test(word));
      return { ...command, words: command.words.slice(Math.max(0, from)) };
    });
    const checks = all.filter(
      ({ words: [program = '', ...rest] }) =>
        (COMPILER.test(program) || (program === 'node' && rest.some((w) => COMPILER.test(w)))) &&
        !rest.some((word) => /^(-w|--watch|--init|--version|--clean)$/.test(word)),
    );
    if (checks.length === 0) continue;
    // `svelte-kit sync && svelte-check`: a type check of its own, and what it needs first.
    const isAlone = all.every(
      (c) => checks.includes(c) || /^(sync|typegen)$/.test(c.words[1] ?? ''),
    );
    if (isAlone && all.length > checks.length) return { types: `${manager} run ${name}` };
    return { types: [...new Set(checks.map(shellOf))].join(' && '), writes: true };
  }
  return undefined;
}

/** A Next.js app has its types checked as it is built, and by no script: the same check without the
 * build, which knows the app's routes from version 15.5 on. */
function nextTypes(
  scripts: Readonly<Record<string, string>>,
  files: readonly string[],
): Pick<ProjectCommands, 'types' | 'writes' | 'guess'> {
  const at = ['build', ...Object.keys(scripts)]
    .flatMap((name) => commandsOf(scripts, name))
    .find(({ words }) => words[words.indexOf('next') + 1] === 'build' && words.includes('next'));
  if (!at || !files.includes(posix.join(at.folder, 'tsconfig.json'))) return {};
  const steps = [
    ['next', 'typegen'],
    ['tsc', '--noEmit'],
  ].map((words) => shellOf({ words, folder: at.folder, env: {} }));
  return { types: steps.join(' && '), writes: true, guess: true };
}

/** A command as a shell reads it. */
function shellOf({ words, env, folder }: Command): string {
  const quoted = (word: string) =>
    /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;
  const set = Object.entries(env).map(([name, value]) => `${name}=${quoted(value)}`);
  const line = [...set, ...words.map(quoted)].join(' ');
  return folder === '' ? line : `(cd ${quoted(folder)} && ${line})`;
}

/** The name of the runs of these commands in the box. */
export const PROJECT = 'project';

/** A build or a type check that takes longer never ends. */
const LONGEST_MS = 20 * 60_000;

/** Runs a command of the project's in its copy, through the shell: what it wrote, all of it. */
export async function runCommand(
  box: Box,
  command: string,
  {
    folder = '',
    env = {},
    timeoutMs = LONGEST_MS,
  }: { folder?: string; env?: Readonly<Record<string, string>>; timeoutMs?: number } = {},
): Promise<{ ok: boolean; output: string }> {
  const cwd = join(box.copy, folder);
  const run = box.start(PROJECT, ['sh', '-c', command], { cwd, env, timeoutMs });
  const { code, output } = await run.done;
  return { ok: code === 0, output };
}

/** The project built with the breaks in it. */
export interface BuiltApp {
  command: string;
  ok: boolean;
  output: string;
  ms: number;
  /** The breaks that it ran: a page that it makes, it makes once, with them off. */
  ran: ReadonlySet<number>;
}

/** Builds the project with the breaks in it, all of them off. */
export async function buildApp(box: Box, command: string): Promise<BuiltApp> {
  const notes = join(box.out(PROJECT), 'build.txt');
  rmSync(notes, { force: true });
  const from = Date.now();
  const env = { SYMBIOTE_BREAK: 'off', SYMBIOTE_BREAK_NOTES: notes };
  const { ok, output } = await runCommand(box, command, { env });
  const lines = existsSync(notes) ? readFileSync(notes, 'utf8').trim().split('\n') : [];
  const ran = new Set(lines.map((line) => Number.parseInt(line, 10)));
  return { command, ok, output, ms: Date.now() - from, ran };
}

/** What a program wrote, without its colours; of a line that it wrote over, what it said last. */
export const plainText = (output: string) =>
  stripVTControlCharacters(output)
    .replace(/\r+\n/g, '\n')
    .replace(/^.*\r(?=.)/gm, '');

/** What a script wrote, without its package manager's own words round it: which script it runs, and
 * that this failed. */
function scriptLines(output: string): string[] {
  const echo = /^\s*(?:(?:> |\$ ).*\n){1,2}(?:\s*\n)?/;
  const lines = plainText(output).replace(echo, '').split('\n');
  const isIts = (line: string) => !/^\s*(?:(?:ELIFECYCLE|npm error|npm ERR!).*)?$/.test(line);
  return lines.slice(0, lines.findLastIndex(isIts) + 1);
}

/** The end of what a command wrote: what went wrong stands there. */
export const lastLines = (output: string) => scriptLines(output).slice(-60).join('\n');

/** What a type check found, from its first error on; of another program than TypeScript, its end. */
export function fromFirstError(output: string): string {
  const lines = scriptLines(output);
  const first = lines.findIndex((line) => /\berror TS\d+/.test(line));
  return (first < 0 ? lines.slice(-60) : lines.slice(first, first + 60)).join('\n');
}

/** What a type check that found something says: TypeScript's errors, or another's count of them. */
const FOUND = /\berror (?:TS\d+|ts\(\d+\))|\bfound [1-9]\d* errors?\b/i;

/** The project's own type check of the change, before anything in it is broken, in files of its own:
 * nothing that it writes stays. What does not fit may want what the project builds, so it is built
 * then, and checked again. */
export async function checkTypes(
  box: Box,
  { types: command, writes, guess, build }: ProjectCommands,
): Promise<CheckFacts['types']> {
  if (command === undefined) return undefined;
  const isApart = await box.ownFiles(PROJECT);
  if (writes && !isApart) return undefined;
  try {
    let run = await runCommand(box, command);
    const isBroken = () => !run.ok && !FOUND.test(plainText(run.output));
    if (guess && isBroken()) return undefined;
    if (!run.ok && isApart && build !== undefined && (await runCommand(box, build)).ok)
      run = await runCommand(box, command);
    if (run.ok) return { command, ok: true };
    const broken = isBroken() ? { broken: true as const } : {};
    return { command, ok: false, output: fromFirstError(run.output), ...broken };
  } finally {
    await box.dropFiles();
  }
}

/**
 * Tells the project's TypeScript to build without checking: a break leaves the types behind it
 * wrong, and types are not what is asked. TypeScript knows the option from 5.6. Gives the
 * configurations that say so now; one that is broken, as a test may have it, stays as it is.
 */
export async function buildUnchecked(box: Box, files: readonly string[]): Promise<string[]> {
  const { copy } = box;
  if (!knowsNoCheck(copy)) return [];
  const written = new Map<string, string>();
  for (const path of files) {
    if (!/(^|\/)[^/]*tsconfig[^/]*\.json$/.test(path) || !existsSync(join(copy, path))) continue;
    const text = readFileSync(join(copy, path), 'utf8');
    const open = /"compilerOptions"\s*:\s*\{/;
    if (open.test(text))
      written.set(
        path,
        text.replace(open, (found) => `${found}"noCheck":true,`),
      );
    else if (!text.includes('"compilerOptions"'))
      written.set(path, text.replace('{', '{"compilerOptions":{"noCheck":true},'));
  }
  await box.write(written);
  return [...written.keys()];
}

function knowsNoCheck(copy: string): boolean {
  try {
    // Read, never loaded: what a package says its manifest is may be a program.
    const manifest = createRequire(join(copy, 'package.json')).resolve('typescript/package.json');
    const { version } = JSON.parse(readFileSync(manifest, 'utf8')) as { version: string };
    const [major = 0, minor = 0] = version.split('.').map(Number);
    return major > 5 || (major === 5 && minor >= 6);
  } catch {
    return false;
  }
}
