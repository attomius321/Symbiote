import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { breakFile, refusedBreaks } from '../src/index.js';
import { tempDir } from './helpers/git-repo.js';

/** The breaks of `path` that the compiler refuses, in a folder holding `files`. */
function refused(files: Record<string, string>, path: string): string[] {
  const root = tempDir();
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  const text = files[path] ?? '';
  const lines = new Set(text.split('\n').map((_, i) => i + 1));
  const { breaks } = breakFile(path, text, lines);
  const found = refusedBreaks(root, [{ path, text, lines, breaks }]);
  return breaks.filter((b) => found.has(b.id)).map((b) => `${b.code} ${b.said}`);
}
const strict = JSON.stringify({
  compilerOptions: { strict: true, target: 'ES2022', module: 'NodeNext', types: [] },
  include: ['src'],
});

describe('refusedBreaks (V120)', () => {
  it('finds those that no longer compile, and none that a person could write', () => {
    const text = `export function size(list?: string[], max = 3): number {
  if (!list) return 0;
  if (list.length > max) return max;
  return list.length;
}`;
    // A value left empty is not asked about: a wrong one of the same type would pass.
    expect(refused({ 'tsconfig.json': strict, 'src/a.ts': text }, 'src/a.ts')).toEqual([
      '!list turned round',
    ]);
  });

  it('knows the language’s own types: a promise’s value, a list’s entry', () => {
    const text = `declare const one: (id: number) => Promise<{ hash?: string }>;
export async function hashOf(id: number): Promise<{ hash: string } | null> {
  const read = await one(id);
  if (!read.hash) return null;
  return { hash: read.hash };
}
export function longest(names: string[]): number {
  const found = names.find((name) => name.length > 9);
  if (found === undefined) return 0;
  return found.length;
}`;
    expect(refused({ 'tsconfig.json': strict, 'src/a.ts': text }, 'src/a.ts')).toEqual([
      '!read.hash turned round',
      'found === undefined turned round',
    ]);
  });

  it('asks a compiler that was told to build without checking', () => {
    const text = 'export const size = (list?: string[]) => (list ? list.length : 0);';
    const { compilerOptions, include } = JSON.parse(strict) as Record<string, object>;
    const unchecked = JSON.stringify({
      compilerOptions: { noCheck: true, ...compilerOptions },
      include,
    });
    expect(refused({ 'tsconfig.json': unchecked, 'src/a.ts': text }, 'src/a.ts')).toEqual([
      'list turned round',
    ]);
  });

  it('counts only what a break adds to the errors a file has already', () => {
    const text = `const wrong: number = 'text';
export const size = (list?: string[]) => (list ? list.length : 0);`;
    expect(refused({ 'tsconfig.json': strict, 'src/a.ts': text }, 'src/a.ts')).toEqual([
      'list turned round',
    ]);
  });

  it('reads a workspace’s own packages from their sources, through a config that only refers', () => {
    const files = {
      'package.json': JSON.stringify({ name: 'root', workspaces: ['packages/*'] }),
      'packages/core/package.json': JSON.stringify({
        name: '@x/core',
        types: './dist/index.d.ts',
        main: './dist/index.js',
      }),
      'packages/core/src/index.ts': `export const find = (name: string): { id: number } | null => (name ? { id: 1 } : null);`,
      'packages/app/package.json': JSON.stringify({ name: '@x/app' }),
      'packages/app/tsconfig.json': JSON.stringify({
        files: [],
        references: [{ path: './tsconfig.app.json' }],
      }),
      'packages/app/tsconfig.app.json': strict,
      'packages/app/src/a.ts': `import { find } from '@x/core';
export function idOf(name: string) {
  const found = find(name);
  if (found === null) return 0;
  return found.id;
}`,
    };
    expect(refused(files, 'packages/app/src/a.ts')).toEqual(['found === null turned round']);
  });

  it('says nothing of a file that no config holds', () => {
    expect(
      refused({ 'src/a.js': `export const a = (b) => (b ? b.length : 0);` }, 'src/a.js'),
    ).toEqual([]);
  });
});
