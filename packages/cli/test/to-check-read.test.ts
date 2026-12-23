import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { readChange, whyNotChecked } from '../src/to-check-read.js';

let repo: TestRepo;
afterEach(() => repo.cleanup());

const BEFORE = {
  'package.json': JSON.stringify({ name: 'root', workspaces: ['packages/*'] }),
  'packages/core/package.json': JSON.stringify({ name: '@x/core', main: './src/index.ts' }),
  'packages/core/src/index.ts': `export const size = (list: string[]) => list.length;\n`,
  'src/old.ts': `export const a = (n: number) => n + 1;\n`,
  'src/moved.ts': `import { a } from './old';\nexport const b = (n: number) => a(n) * 2;\nexport const c = 'x';\n`,
  'src/look.css': `.a { color: red; }\n`,
  'test/moved.test.ts': `import { expect, it } from 'vitest';
import { b } from '../src/moved';
it('doubles', () => { expect(b(1)).toBe(4); });
it('holds nothing', () => { expect(b(0)).toBe(2); });
`,
  'test/gone.test.ts': `import { it } from 'vitest';\nit('was here', () => {});\n`,
  'README.md': 'one\n',
  'pnpm-lock.yaml': 'a: 1\n',
};

async function read(after: Record<string, string>, removed: string[] = []) {
  repo = createRepo();
  repo.write(BEFORE);
  const base = repo.commit('base');
  repo.write(after);
  for (const path of removed) repo.git('rm', '--quiet', path);
  return readChange(await openRepo(repo.root), base, repo.commit('head'));
}

describe('readChange (V120)', () => {
  it('sorts a change into what is broken, its tests, and what is not read', async () => {
    const change = await read(
      {
        'src/new.ts': `import { rmSync } from 'node:fs';
import { size } from '@x/core';
import left from 'left-pad';
export function clean(path: string) {
  if (size([path]) > 1) return left(path);
  rmSync(path, { recursive: true });
}
`,
        'src/away.ts': BEFORE['src/moved.ts'].replace('* 2', '* 3'),
        'src/look.css': `.a { color: blue; }\n.b { color: red; }\n`,
        'src/data.json': '{\n}\n',
        'src/types.d.ts': 'declare const x: number;\n',
        'vite.config.ts': 'export default {};\n',
        'fixtures/x.ts': 'export const x = 1;\n',
        'test/moved.test.ts': BEFORE['test/moved.test.ts']
          .replace("'../src/moved'", "'../src/away'")
          .replace('toBe(4)', 'toBe(6)')
          .concat(`it('is new', () => { expect(b(2)).toBe(9); });\n`),
        'package.json': JSON.stringify({
          name: 'root',
          workspaces: ['packages/*'],
          dependencies: { 'left-pad': '^1.0.0' },
        }),
        'README.md': 'two\n',
        'pnpm-lock.yaml': 'a: 2\n',
      },
      ['src/moved.ts', 'test/gone.test.ts'],
    );
    expect(change.broken.map((f) => [f.path, [...f.lines]])).toEqual([
      ['src/away.ts', [2]],
      ['src/new.ts', [1, 2, 3, 4, 5, 6, 7]],
    ]);
    expect([...change.tests]).toEqual(['test/moved.test.ts']);
    expect(change.fresh).toEqual([{ name: 'is new', path: 'test/moved.test.ts', line: 5, end: 5 }]);
    expect(change.expectations.map((e) => e.parts.map((p) => `${p.kind} ${p.text}`))).toEqual([
      ['old 4', 'new 6'],
    ]);
    expect(change.facts).toEqual({
      removed: [{ name: 'was here', path: 'test/gone.test.ts', line: 2 }],
      off: [],
      copies: [],
      unused: [{ path: 'src/new.ts', line: 4, code: 'clean' }],
      cycles: [],
      packages: ['left-pad'],
      reaches: [
        { kind: 'deletes', path: 'src/new.ts', line: 6, code: 'rmSync(path, { recursive: true })' },
      ],
      silenced: [],
      unread: [
        { path: 'package.json', lines: 1 },
        { path: 'src/data.json', lines: 2 },
        { path: 'src/look.css', lines: 2 },
        { path: 'vite.config.ts', lines: 1 },
      ],
    });
    expect(change.files).toContain('packages/core/package.json');
    expect(change.read('package.json')).toContain('left-pad');
  });

  it('finds nothing to break where only words changed', async () => {
    const change = await read({ 'README.md': 'two\n' });
    expect(change.broken).toEqual([]);
    expect(change.facts.unread).toEqual([]);
  });
});

describe('whyNotChecked (V120d)', () => {
  const why = async (files: Record<string, string>, after: Record<string, string>) => {
    repo = createRepo();
    repo.write(files);
    const base = repo.commit('base');
    repo.write(after);
    return whyNotChecked(await openRepo(repo.root), base, repo.commit('head'));
  };
  const tested = {
    'package.json': JSON.stringify({ scripts: { test: 'vitest run' } }),
    'src/a.ts': 'export const a = 1;\n',
    'README.md': 'one\n',
  };

  it('is nothing for a change of code under a Vitest', async () => {
    expect(await why(tested, { 'src/a.ts': 'export const a = 2;\n' })).toBeNull();
  });

  it('says that no code changed, or that there is no Vitest', async () => {
    expect(await why(tested, { 'README.md': 'two\n' })).toBe('No code changed.');
    repo.cleanup();
    const plain = { ...tested, 'package.json': '{}' };
    expect(await why(plain, { 'src/a.ts': 'export const a = 2;\n' })).toMatch(/Vitest/);
  });
});
