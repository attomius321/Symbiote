// The project's own commands in `symbiote to-check`'s copy (V120): its type check and its build. They
// run in the sandbox, as its tests do: nobody has read this change yet, and it may change them too.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { SymbioteError, type CheckFacts } from '@symbiote/core';
import { packageScripts } from './check.js';
import type { Box } from './to-check-box.js';
import type { ChangeRead } from './to-check-read.js';

/** There is no check for this change here, and why: nothing went wrong. */
export class NoCheck extends SymbioteError {
  override name = 'NoCheck';
}

export interface ProjectCommands {
  types?: string;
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
    ...(types ? { types: `${manager} run ${types}` } : {}),
    ...(scripts.build === undefined ? {} : { build: `${manager} run build` }),
  };
}

/** The name of the runs of these commands in the box. */
const PROJECT = 'project';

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

/** What a program wrote, without its colours; of a line that it wrote over, what it said last. */
export const plainText = (output: string) =>
  stripVTControlCharacters(output)
    .replace(/\r+\n/g, '\n')
    .replace(/^.*\r(?=.)/gm, '');

/** The end of what a command wrote: what went wrong stands there. */
export const lastLines = (output: string) =>
  plainText(output).trimEnd().split('\n').slice(-60).join('\n');

/** What a type check found, from its first error on; of another program than TypeScript, its end. */
export function fromFirstError(output: string): string {
  const lines = plainText(output).trimEnd().split('\n');
  const first = lines.findIndex((line) => /\berror TS\d+/.test(line));
  return (first < 0 ? lines.slice(-60) : lines.slice(first, first + 60)).join('\n');
}

/** The project's own type check of the change, before anything in it is broken. What does not fit may
 * want what the project builds: it is built then, in files of the run's own. */
export async function checkTypes(
  box: Box,
  { types: command, build }: ProjectCommands,
): Promise<CheckFacts['types']> {
  if (command === undefined) return undefined;
  const check = () => runCommand(box, command);
  let run = await check();
  if (!run.ok && build !== undefined) {
    await box.ownFiles(PROJECT);
    if ((await runCommand(box, build)).ok) run = await check();
    await box.dropFiles();
  }
  return { command, ok: run.ok, ...(run.ok ? {} : { output: fromFirstError(run.output) }) };
}

/**
 * Tells the project's TypeScript to build without checking: a break leaves the types behind it
 * wrong, and types are not what is asked. TypeScript knows the option from 5.6.
 */
export async function buildUnchecked(box: Box, files: readonly string[]): Promise<void> {
  const { copy } = box;
  if (!knowsNoCheck(copy)) return;
  const written = new Map<string, string>();
  for (const path of files) {
    if (!/(^|\/)[^/]*tsconfig[^/]*\.json$/.test(path) || !existsSync(join(copy, path))) continue;
    const text = readFileSync(join(copy, path), 'utf8');
    const open = /"compilerOptions"\s*:\s*\{/;
    written.set(
      path,
      open.test(text)
        ? text.replace(open, (found) => `${found}"noCheck":true,`)
        : text.replace('{', '{"compilerOptions":{"noCheck":true},'),
    );
  }
  await box.write(written);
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
