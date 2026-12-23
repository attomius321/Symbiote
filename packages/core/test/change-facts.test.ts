import { describe, expect, it } from 'vitest';
import { codeFit, newPackages, newReaches } from '../src/index.js';

const sources = (files: Record<string, string>) =>
  Object.entries(files).map(([path, text]) => ({ path, text }));
const reach = (head: string, base = '') =>
  newReaches(sources({ 'src/a.ts': base }), sources({ 'src/a.ts': head }));

describe('newReaches (V120, decision 1307)', () => {
  it('finds new code that deletes, starts and ends programs, and calls the network', () => {
    const { reaches } = reach(`import { rm } from 'node:fs/promises';
import * as fs from 'fs';
import { spawn as start } from 'node:child_process';
import got from 'got';
await rm(dir, { recursive: true });
fs.promises.unlink(file);
start('git', ['push']);
process.kill(pid);
await fetch(url);
const s = new WebSocket(url);
await got.post(url);`);
    expect(reaches.map((r) => [r.kind, r.line, r.code])).toEqual([
      ['deletes', 5, 'rm(dir, { recursive: true })'],
      ['deletes', 6, 'fs.promises.unlink(file)'],
      ['runs', 7, "start('git', ['push'])"],
      ['ends', 8, 'process.kill(pid)'],
      ['network', 9, 'fetch(url)'],
      ['network', 10, 'new WebSocket(url)'],
      ['network', 11, 'got.post(url)'],
    ]);
  });

  it('says nothing of a name that is another thing, and of code that was there or moved', () => {
    const { reaches } = reach(`import { fetch, rm } from './own.js';
/a/.exec(text);
list.request();
fetch(url);
rm(node);
store.connect();
function f(spawn: () => void) { spawn(); }`);
    expect(reaches).toEqual([]);
    const code = `import { rm } from 'node:fs/promises';\nrm(dir);`;
    expect(
      newReaches(sources({ 'src/a.ts': code }), sources({ 'src/b.ts': code })).reaches,
    ).toEqual([]);
    // A second one is new.
    expect(reach(`${code}\nrm(dir);`, code).reaches.map((r) => r.line)).toEqual([3]);
  });

  it('finds a check switched off, in a comment alone', () => {
    const { silenced } = reach(`// @ts-expect-error the types are wrong
call(1);
other(); // eslint-disable-line no-console
const words = '@ts-ignore';`);
    expect(silenced.map((s) => [s.line, s.code])).toEqual([
      [1, '// @ts-expect-error the types are wrong'],
      [3, 'other(); // eslint-disable-line no-console'],
    ]);
  });
});

const LONG = (name: string, last = 'return out;') => `export function ${name}(rows: Row[]) {
  const out: string[] = [];
  for (const row of rows) {
    if (row.hidden || row.name === '') continue;
    const words = row.name.split(' ').map((w) => w.trim());
    out.push(words.join('-').toLowerCase());
  }
  out.sort((a, b) => a.localeCompare(b));
  ${last}
}`;

describe('codeFit (V120, decision 1307)', () => {
  const fit = (base: Record<string, string>, head: Record<string, string>) => {
    const changed = Object.keys(head).filter((path) => head[path] !== base[path]);
    return codeFit({
      head: new Map(Object.entries(head)),
      base: new Map(Object.entries(base).filter(([path, text]) => head[path] !== text)),
      changed: new Set(changed),
      packages: new Map([['@x/core', 'packages/core/src/index.ts']]),
    });
  };

  it('finds a new function that is another one’s copy, not one that moved', () => {
    const base = {
      'src/a.ts': LONG('slugs'),
      'src/use.ts': `import { slugs } from './a.js';\nslugs([]);`,
    };
    const { copies } = fit(base, {
      ...base,
      'src/b.ts': `${LONG('names', 'return out.slice(0, 9);')}\nnames([]);`,
    });
    expect(copies).toEqual([
      {
        path: 'src/b.ts',
        line: 1,
        code: 'names',
        of: { path: 'src/a.ts', line: 1, code: 'slugs' },
      },
    ]);
    expect(
      fit(base, { 'src/c.ts': LONG('slugs'), 'src/use.ts': base['src/use.ts'] }).copies,
    ).toEqual([]);
  });

  it('finds a new export that nothing uses, not one the package gives away', () => {
    const { unused } = fit(
      { 'src/index.ts': '' },
      {
        'src/index.ts': `export * from './given.js';\nexport const entry = 1;`,
        'src/given.ts': 'export const given = 1;',
        'src/a.ts': `export const alone = 1;\nexport const own = 2;\nexport const used = own;\nexport default 3;`,
        'src/b.ts': `import { used } from './a.js';\nused();`,
      },
    );
    expect(unused).toEqual([{ path: 'src/a.ts', line: 1, code: 'alone' }]);
  });

  it('says so only where one can see who takes what: not of what a framework loads by its place', () => {
    const page = `export const metadata = {};\nexport default () => null;`;
    const with_ = (other: string) => fit({}, { 'app/page.tsx': page, 'app/a.ts': other }).unused;
    expect(fit({}, { 'app/page.tsx': page }).unused).toEqual([]);
    // Whoever has the whole module may take anything of it.
    for (const whole of [
      `const lazy = () => import('./page');`,
      `const page = require("./page.js");`,
      `import * as page from './page';\nregister(page);`,
      `export * as page from './page';`,
    ])
      expect(with_(whole), whole).toEqual([]);
    for (const some of [`import page from './page';`, `export { default } from './page';`])
      expect(with_(some), some).toEqual([{ path: 'app/page.tsx', line: 1, code: 'metadata' }]);
  });

  it('finds a new ring of imports, across packages too, types apart', () => {
    const base = {
      'packages/core/src/index.ts': `export * from './a.js';`,
      'packages/core/src/a.ts': `import type { B } from './b.js';`,
      'packages/core/src/b.ts': `import { a } from './a.js';`,
    };
    expect(fit({}, base).cycles).toEqual([]);
    const head = {
      ...base,
      'packages/core/src/a.ts': `import { x } from '@x/core';\nimport './b';`,
    };
    expect(fit(base, head).cycles).toEqual([
      ['packages/core/src/a.ts', 'packages/core/src/b.ts', 'packages/core/src/index.ts'],
    ]);
    // It was there before.
    expect(
      fit(head, { ...head, 'packages/core/src/b.ts': `import { a } from './a.js';\na();` }).cycles,
    ).toEqual([]);
  });
});

describe('newPackages (V120)', () => {
  it('finds what a package.json asks for that none did before', () => {
    const base = [
      JSON.stringify({ dependencies: { react: '^19' }, devDependencies: { vite: '7' } }),
    ];
    const head = [
      JSON.stringify({ dependencies: { react: '^20', zod: '4' } }),
      JSON.stringify({ devDependencies: { vite: '7', got: '1' } }),
      'not json',
    ];
    expect(newPackages(base, head)).toEqual(['got', 'zod']);
  });
});
