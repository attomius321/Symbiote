// The project's own commands in `symbiote to-check`'s copy (V120): its packages, its type check, its
// build. They run as the merger runs them, outside the sandbox, on code that does what it did: with
// no break on.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { CheckFacts, GitRepo } from '@symbiote/core';
import { packageScripts } from './check.js';
import { installCommands } from './hive-review.js';
import { projectCheck } from './merge-config.js';
import { runGroup } from './programs.js';
import type { ChangeRead } from './to-check-read.js';

export interface ProjectCommands {
  /** What the check starts with, else the package manager's install. */
  installs: string[];
  types?: string;
  build?: string;
}

const TYPES = ['typecheck', 'type-check', 'check-types', 'check:types', 'types:check', 'tsc'];

/** What the project says of itself at `head`. */
export async function projectCommands(
  repo: GitRepo,
  change: Pick<ChangeRead, 'files' | 'read'>,
  head: string,
): Promise<ProjectCommands> {
  const found = await packageScripts({
    names: new Set(change.files.filter((path) => !path.includes('/'))),
    read: (path) => Promise.resolve(change.read(path) ?? null),
  });
  const check = await projectCheck(repo, repo.root, head);
  const installs = installCommands(check?.commands ?? []);
  if (!found) return { installs };
  const { manager, scripts } = found;
  const types = TYPES.find((name) => scripts[name] !== undefined);
  return {
    installs: installs.length > 0 ? installs : [`${manager} install`],
    ...(types ? { types: `${manager} run ${types}` } : {}),
    ...(scripts.build === undefined ? {} : { build: `${manager} run build` }),
  };
}

/** Runs one of them in the copy; stopped with the check. */
export async function runCommand(
  command: string,
  copy: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; output: string }> {
  const run = runGroup(command, copy);
  const stop = () => run.kill();
  signal?.addEventListener('abort', stop, { once: true });
  const { code, output } = await run.done;
  signal?.removeEventListener('abort', stop);
  signal?.throwIfAborted();
  return { ok: code === 0, output: output.trimEnd().split('\n').slice(-60).join('\n') };
}

/** The project's own type check of the change, before anything in it is broken. */
export async function checkTypes(
  command: string,
  copy: string,
  signal?: AbortSignal,
): Promise<NonNullable<CheckFacts['types']>> {
  const { ok, output } = await runCommand(command, copy, signal);
  return { command, ok, ...(ok ? {} : { output }) };
}

/**
 * Tells the project's TypeScript to build without checking: a break leaves the types behind it
 * wrong, and types are not what is asked. TypeScript knows the option from 5.6.
 */
export function buildUnchecked(copy: string, files: readonly string[]): void {
  if (!knowsNoCheck(copy)) return;
  for (const path of files) {
    if (!/(^|\/)[^/]*tsconfig[^/]*\.json$/.test(path) || !existsSync(join(copy, path))) continue;
    const text = readFileSync(join(copy, path), 'utf8');
    const open = /"compilerOptions"\s*:\s*\{/;
    writeFileSync(
      join(copy, path),
      open.test(text)
        ? text.replace(open, (found) => `${found}"noCheck":true,`)
        : text.replace('{', '{"compilerOptions":{"noCheck":true},'),
    );
  }
}

function knowsNoCheck(copy: string): boolean {
  try {
    const require = createRequire(join(copy, 'package.json'));
    const { version } = require('typescript/package.json') as { version: string };
    const [major = 0, minor = 0] = version.split('.').map(Number);
    return major > 5 || (major === 5 && minor >= 6);
  } catch {
    return false;
  }
}
