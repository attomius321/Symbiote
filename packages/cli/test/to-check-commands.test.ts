import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import type { Box } from '../src/to-check-box.js';
import {
  buildUnchecked,
  checkTypes,
  fromFirstError,
  lastLines,
  projectCommands,
} from '../src/to-check-project.js';
import { installFrom } from './to-check-project.js';

describe('projectCommands (V120)', () => {
  const of = (scripts: Record<string, string>, files: string[] = []) =>
    projectCommands({
      files: ['package.json', 'pnpm-lock.yaml', ...files],
      read: () => JSON.stringify({ scripts }),
    });
  it('has the project’s own type check by the names in use, and its build', async () => {
    for (const name of [
      'typecheck',
      'type-check',
      'check-types',
      'test:types',
      'lint:types',
      'tsc',
    ])
      expect(await of({ [name]: 'tsc --noEmit' })).toEqual({ types: `pnpm run ${name}` });
    expect(await of({ build: 'vite build', test: 'vitest' })).toEqual({ build: 'pnpm run build' });
  });
  it('finds the compiler in its other scripts, where none is for it alone', async () => {
    // Vite's own template.
    const app = {
      dev: 'vite',
      build: 'tsc -b && vite build',
      lint: 'eslint .',
      preview: 'vite preview',
    };
    const build = 'pnpm run build';
    expect(await of(app)).toEqual({ types: 'tsc -b', writes: true, build });
    // What `test` runs is before what a build does; all of it, once.
    expect(
      await of({
        ...app,
        test: 'run-p test:* && vitest run',
        'test:a': 'npx tsc -p a',
        'test:b': `cd b && NODE_OPTIONS="--expose-gc --no-warnings" pnpm exec vue-tsc -p "my conf.json"`,
        'test:c': 'tsc -p a',
      }),
    ).toEqual({
      types: `tsc -p a && (cd b && NODE_OPTIONS='--expose-gc --no-warnings' vue-tsc -p 'my conf.json')`,
      writes: true,
      build,
    });
    // A script of its own under another name, with what it needs first.
    expect(
      await of({ check: 'svelte-kit sync && svelte-check --tsconfig ./tsconfig.json' }),
    ).toEqual({
      types: 'pnpm run check',
    });
    expect(await of({ check: 'biome check', build: 'vite build' })).toEqual({ build });
  });
  it('checks the types of a Next.js app as its build does, where no script runs the compiler', async () => {
    const app = { dev: 'next dev', build: 'next build', lint: 'eslint' };
    const build = 'pnpm run build';
    const next = { writes: true, guess: true, build };
    expect(await of(app, ['tsconfig.json'])).toEqual({
      types: 'next typegen && tsc --noEmit',
      ...next,
    });
    expect(await of({ build: 'cd web && next build' }, ['web/tsconfig.json'])).toEqual({
      types: '(cd web && next typegen) && (cd web && tsc --noEmit)',
      ...next,
    });
    // Its own check goes before; and one in JavaScript has no types.
    expect(await of({ ...app, lint: 'eslint && tsc' }, ['tsconfig.json'])).toEqual({
      types: 'tsc',
      writes: true,
      build,
    });
    expect(await of(app)).toEqual({ build });
  });
  it('has none of a watcher', async () => {
    expect(await of({ 'typecheck:watch': 'tsc -w', dev: 'tsc --watch' })).toEqual({});
  });
});

describe('checkTypes', () => {
  /** A box where each command says these things, one after another. */
  const boxOf = (says: Record<string, [code: number, output?: string][]>) => {
    const ran: string[] = [];
    const start = (_name: string, [, , command = '']: string[]) => {
      ran.push(command);
      const [code = 0, output = ''] = says[command]?.shift() ?? [];
      return { done: Promise.resolve({ code, output }) };
    };
    const nothing = () => Promise.resolve();
    const box = { copy: '/copy', start, ownFiles: () => Promise.resolve(true), dropFiles: nothing };
    return { box: box as unknown as Box, ran };
  };
  const ERROR = '> tsc\nsrc/a.ts(1,2): error TS2322: Not a string.\n';
  const types = 'pnpm run typecheck';
  const build = 'pnpm run build';

  it('says what does not fit, once it is built too', async () => {
    const { box, ran } = boxOf({
      [types]: [
        [2, ERROR],
        [2, ERROR],
      ],
    });
    expect(await checkTypes(box, { types, build })).toEqual({
      command: types,
      ok: false,
      output: 'src/a.ts(1,2): error TS2322: Not a string.',
    });
    expect(ran).toEqual([types, build, types]);
    const second = boxOf({ [types]: [[2, ERROR], [0]] });
    expect(await checkTypes(second.box, { types, build })).toEqual({ command: types, ok: true });
  });

  it('says that it did not run, where it ends without a word of types', async () => {
    const { box } = boxOf({ [types]: [[127, 'sh: 1: turbo: not found\n']] });
    expect(await checkTypes(box, { types })).toEqual({
      command: types,
      ok: false,
      broken: true,
      output: 'sh: 1: turbo: not found',
    });
    const svelte = 'svelte-check found 2 errors and 1 warning in 1 file';
    const other = boxOf({ [types]: [[1, svelte]] });
    expect(await checkTypes(other.box, { types })).toEqual({
      command: types,
      ok: false,
      output: svelte,
    });
  });

  it('says nothing where a command that Symbiote made up does not work', async () => {
    const guess = { types: 'next typegen && tsc --noEmit', writes: true, guess: true } as const;
    const old = 'Invalid project directory provided, no such directory: /copy/typegen';
    const { box, ran } = boxOf({ [guess.types]: [[1, old]] });
    expect(await checkTypes(box, { ...guess, build })).toBeUndefined();
    expect(ran).toEqual([guess.types]);
    const wrong = boxOf({
      [guess.types]: [
        [2, ERROR],
        [2, ERROR],
      ],
    });
    expect(await checkTypes(wrong.box, { ...guess, build })).toMatchObject({ ok: false });
  });
});

describe('lastLines', () => {
  it('is the end of what a command wrote, as plain text', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `line ${i}`);
    expect(lastLines(`${lines.join('\n')}\n\n`).split('\n')).toEqual(lines.slice(-60));
    const coloured =
      '\x1b[31m✘ \x1b[41;31m[\x1b[41;97mERROR\x1b[41;31m]\x1b[0m \x1b[1mCould not resolve\x1b[0m\r\n';
    expect(lastLines(coloured)).toBe('✘ [ERROR] Could not resolve');
    const link = '\x1b]8;;https://a.test\x07here\x1b]8;;\x07';
    expect(lastLines(link)).toBe('here');
    // A line that a program wrote over and over is what it said last.
    expect(lastLines('10 %\r50 %\r100 %\ndone')).toBe('100 %\ndone');
  });
});

describe('buildUnchecked', () => {
  it('tells every TypeScript configuration not to check, but one that is broken', async () => {
    const copy = tempDir();
    const files = {
      'tsconfig.json': '{ "compilerOptions" : { "strict": true } }',
      'web/tsconfig.app.json': '{\n  // Ours.\n  "extends": "../tsconfig.json"\n}',
      'test/broken/tsconfig.json': '{ "compilerOptions": }',
      'web/settings.json': '{ "compilerOptions": {} }',
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(copy, path)), { recursive: true });
      writeFileSync(join(copy, path), text);
    }
    let written = new Map<string, string>();
    const box = {
      copy,
      write: (texts: Map<string, string>) => Promise.resolve(void (written = texts)),
    } as unknown as Box;
    // Without a TypeScript there is nothing to tell.
    expect(await buildUnchecked(box, Object.keys(files))).toEqual([]);
    installFrom(copy, ['typescript']);
    expect(await buildUnchecked(box, [...Object.keys(files), 'gone/tsconfig.json'])).toEqual([
      'tsconfig.json',
      'web/tsconfig.app.json',
    ]);
    expect([...written.values()]).toEqual([
      '{ "compilerOptions" : {"noCheck":true, "strict": true } }',
      '{"compilerOptions":{"noCheck":true},\n  // Ours.\n  "extends": "../tsconfig.json"\n}',
    ]);
  });
});

describe('what a package manager says of its own', () => {
  it('is left out: the script it ran, and that this failed', () => {
    const turbo = [
      ...['', '> shop@ check-types /copy', '> turbo run check-types', ''],
      ...['• turbo 2.9.12', '  x Missing tasks in project', '  `-> x Could not find task `types`'],
      ...['', ' ELIFECYCLE  Command failed with exit code 1.', ''],
    ];
    expect(lastLines(turbo.join('\n')).split('\n')).toEqual(turbo.slice(4, 7));
    const npm = [
      ...['', '> shop@1.0.0 build', '> node build.js', '', '> 3 | const a', 'Error: no'],
      ...['npm error Lifecycle script `build` failed with error:', 'npm error code 1'],
    ];
    expect(fromFirstError(npm.join('\n'))).toBe('> 3 | const a\nError: no');
    expect(lastLines('$ tsc --noEmit\ntsc: not found\n')).toBe('tsc: not found');
  });
});

describe('fromFirstError', () => {
  it('is what a type check found from its first error on', () => {
    const more = Array.from({ length: 80 }, (_, i) => `a.ts(${i},1): error TS2304: No name.`);
    const said = ['> tsc', '', '\x1b[31mb.ts(1,2)\x1b[0m: error TS2322: Not a string.', ...more];
    expect(fromFirstError(said.join('\n')).split('\n')).toEqual([
      'b.ts(1,2): error TS2322: Not a string.',
      ...more.slice(0, 59),
    ]);
    // Another program's: the end, where most say what went wrong.
    expect(fromFirstError('checking\nError: no\n')).toBe('checking\nError: no');
  });
});
