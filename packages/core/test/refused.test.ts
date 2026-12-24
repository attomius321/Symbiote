import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { breakFile, refusedBreaks } from '../src/index.js';
import { tempDir } from './helpers/git-repo.js';

/** The breaks of `paths` that the compiler refuses, in a folder holding `files`; `asked`: of these
 * alone, by their words. */
function refused(
  files: Record<string, string>,
  paths: string | string[],
  { root = tempDir(), asked }: { root?: string; asked?: (words: string) => boolean } = {},
): string[] {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  let first = 1;
  const broken = [paths].flat().map((path) => {
    const text = files[path] ?? '';
    const lines = new Set(text.split('\n').map((_, i) => i + 1));
    const { breaks } = breakFile(path, text, lines, { first });
    first += breaks.length;
    return { path, text, lines, breaks };
  });
  const all = broken.flatMap((file) => file.breaks);
  const words = new Map(all.map((b) => [b.id, `${b.code} ${b.said}`]));
  const found = refusedBreaks(root, broken, (id) => !asked || asked(words.get(id) ?? ''));
  return all.filter((b) => found.has(b.id)).map((b) => words.get(b.id) ?? '');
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

  it('answers for each file, and has each whole again for the next', () => {
    const files = {
      'tsconfig.json': strict,
      'src/a.ts': `export const first = (a?: string) => a || 'x';`,
      'src/b.ts': `import { first } from './a.js';
export function size(b?: string) {
  const c = first(b);
  if (!c) return 0;
  return c.length;
}
export const long = (b?: string) => (b ? b.length : 0);`,
      'src/c.ts': `export const wide = (c?: string) => (c ? c.length : 0);`,
    };
    // With `|| 'x'` left out in the first, the second's `!c` would be refused turned round.
    const paths = ['src/a.ts', 'src/b.ts', 'src/c.ts'];
    expect(refused(files, paths)).toEqual(['b turned round', 'c turned round']);
    expect(refused(files, paths, { asked: (words) => words.startsWith('c') })).toEqual([
      'c turned round',
    ]);
  });

  it('goes by the project’s own options: how strict it is, its short paths, its packages', () => {
    const text = `import { box } from '@/box';
import { lid } from 'lids';
export const size = () => (box ? box.length : 0);
export const cover = () => (lid ? lid.length : 0);`;
    const files = (options: object) => ({
      'tsconfig.json': JSON.stringify({
        compilerOptions: { target: 'ES2022', module: 'ESNext', types: [], ...options },
        include: ['src'],
      }),
      'src/a.ts': text,
      'src/box.ts': 'export declare const box: string | null;',
      'node_modules/lids/package.json': JSON.stringify({ name: 'lids', types: './own.d.ts' }),
      'node_modules/lids/own.d.ts': 'export declare const lid: string | null;',
    });
    const paths = { '@/*': ['./src/*'] };
    const both = ['box turned round', 'lid turned round'];
    const module = { moduleResolution: 'bundler' };
    expect(refused(files({ strict: true, paths, ...module }), 'src/a.ts')).toEqual(both);
    expect(refused(files({ strict: false, paths, ...module }), 'src/a.ts')).toEqual([]);
    // One that a built project needs changes no answer.
    const built = { composite: true, declarationMap: true, rootDir: './src', outDir: './dist' };
    expect(refused(files({ strict: true, paths, ...module, ...built }), 'src/a.ts')).toEqual(both);
  });

  it('does not take what is left unused for a refusal', () => {
    const text = `import { left, right } from './both.js';
import { made } from './made.js';
type Own = { n: number };
export function open(a?: number, b?: object) {
  const one = made(), { x, y } = made();
  if (a && one) return 1;
  if (a && x > y) return 2;
  if (a && left() > right()) return 3;
  if (a && (b as Own).n > 9) return 4;
  return 0;
}`;
    const files = {
      'tsconfig.json': strict.replace('"strict":true', '"strict":true,"noUnusedLocals":true'),
      'src/a.ts': text,
      'src/both.ts': 'export const left = () => 1;\nexport const right = () => 2;',
      'src/made.ts': 'export const made = () => ({ x: 1, y: 2 });',
    };
    expect(strict).toContain('"strict":true');
    const isLeftOut = (words: string) => words.startsWith('&&');
    expect(refused(files, 'src/a.ts', { asked: isLeftOut })).toEqual([]);
    // One that is not there is another matter.
    const wrong = { ...files, 'src/a.ts': 'export const f = (a?: string) => (a ? a.length : 0);' };
    expect(refused(wrong, 'src/a.ts')).toEqual(['a turned round']);
  });

  it('looks for no configuration above the project', () => {
    const above = tempDir();
    writeFileSync(join(above, 'tsconfig.json'), strict.replace('"src"', '"in/src"'));
    const text = 'export const size = (list?: string[]) => (list ? list.length : 0);';
    expect(refused({ 'src/a.ts': text }, 'src/a.ts', { root: join(above, 'in') })).toEqual([]);
    expect(refused({ 'in/src/a.ts': text }, 'in/src/a.ts', { root: above })).toEqual([
      'list turned round',
    ]);
  });

  it('says nothing of a file that no config holds', () => {
    expect(
      refused({ 'src/a.js': `export const a = (b) => (b ? b.length : 0);` }, 'src/a.js'),
    ).toEqual([]);
  });
});
