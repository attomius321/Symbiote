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
    // The new one is told, wherever it stands beside the older.
    const old = `${code}\n// @ts-ignore\ngo();`;
    const { reaches: told, silenced } = reach(
      `import { rm } from 'node:fs/promises';\nfetch(url);\n// @ts-nocheck\nrm(dir);\n// @ts-ignore\ngo();`,
      old,
    );
    expect(told).toEqual([{ path: 'src/a.ts', line: 2, code: 'fetch(url)', kind: 'network' }]);
    expect(silenced).toEqual([{ path: 'src/a.ts', line: 3, code: '// @ts-nocheck' }]);
  });

  it('knows a name of the file’s own by whatever gives it', () => {
    for (const own of [
      'function get(fetch) { fetch(url); }',
      'function fetch(to) {}\nfetch(url);',
      'const fetch = own;\nfetch(url);',
      'const { fetch } = own;\nfetch(url);',
      'const [fetch] = own;\nfetch(url);',
      'const { get: fetch } = own;\nfetch(url);',
      // Another call that gives a file's name is no `require`.
      `const rm = mock('fs');\nrm(file);`,
      `const { rm } = await load('fs');\nrm(file);`,
    ])
      expect(kinds(own), own).toEqual([]);
    // One that is taken apart has no name itself.
    expect(kinds('const { get } = own;\nfetch(url);')).toEqual(['network']);
  });

  /** What a line of code does, `code` being its file. */
  const kinds = (code: string) => reach(code).reaches.map((r) => r.kind);

  it('knows what each module does, whichever way it comes in', () => {
    const does: [string, string, string][] = [
      ['fs', 'rmSync(a)', 'deletes'],
      ['node:fs', 'unlinkSync(a)', 'deletes'],
      ['node:fs/promises', 'rmdir(a)', 'deletes'],
      ['fs-extra', 'emptyDir(a)', 'deletes'],
      ['fs-extra', 'remove(a)', 'deletes'],
      ['rimraf', 'rimraf(a)', 'deletes'],
      ['del', 'deleteAsync(a)', 'deletes'],
      ['child_process', 'execFileSync(a)', 'runs'],
      ['node:child_process', 'fork(a)', 'runs'],
      ['execa', 'execa(a)', 'runs'],
      ['cross-spawn', 'sync(a)', 'runs'],
      ['http', 'createServer(a)', 'network'],
      ['node:https', 'get(a)', 'network'],
      ['net', 'createConnection(a)', 'network'],
      ['tls', 'connect(a)', 'network'],
      ['node:dgram', 'createSocket(a)', 'network'],
      ['undici', 'request(a)', 'network'],
      ['ky', 'ky(a)', 'network'],
      ['node-fetch', 'fetch(a)', 'network'],
      ['cross-fetch', 'fetch(a)', 'network'],
      ['ofetch', 'ofetch(a)', 'network'],
      ['http2', 'createSecureServer(a)', 'network'],
      ['tinyexec', 'x(a)', 'runs'],
      ['nano-spawn', 'spawn(a)', 'runs'],
    ];
    for (const [module, call, kind] of does) {
      const [name = ''] = call.split('(');
      for (const code of [
        `import { ${name} } from '${module}';\n${call};`,
        `import { ${name} as mine } from '${module}';\n${call.replace(name, 'mine')};`,
        `import * as all from '${module}';\nall.${call};`,
        `const { ${name} } = require('${module}');\n${call};`,
        `const { ${name}: mine } = require('${module}');\n${call.replace(name, 'mine')};`,
        `const all = require('${module}');\nall.${call};`,
        `const { ${name} } = await import('${module}');\n${call};`,
        `const all = await import('${module}');\nall.${call};`,
      ])
        expect(kinds(code), code).toEqual([kind]);
    }
    const others: [string, string][] = [
      ['node:fs', 'readFileSync(a)'],
      ['node:fs', 'rmAll(a)'],
      ['node:child_process', 'execute(a)'],
      ['http', 'validateHeaderName(a)'],
      ['net', 'isIP(a)'],
      ['./fs', 'rm(a)'],
      ['constructor', 'rm(a)'],
    ];
    for (const [module, call] of others)
      expect(kinds(`import { ${call.split('(')[0]} } from '${module}';\n${call};`), call).toEqual(
        [],
      );
  });

  it('knows a socket, a server and a shell by what makes them', () => {
    expect(kinds(`new WebSocket(a);\nnew EventSource(a);\nnew XMLHttpRequest();`)).toEqual([
      'network',
      'network',
      'network',
    ]);
    expect(
      kinds(`import WebSocket, { WebSocketServer } from 'ws';
new WebSocket(a);
new WebSocketServer({ port: 1 });`),
    ).toEqual(['network', 'network']);
    expect(kinds('new Map();\nnew URL(a);')).toEqual([]);
    expect(kinds(`import { WebSocket } from './own.js';\nnew WebSocket(a);`)).toEqual([]);
    expect(kinds(`class EventSource {}\nnew EventSource(a);`)).toEqual([]);
    expect(kinds("import { $ } from 'execa';\nawait $`rm -rf ${dir}`;")).toEqual(['runs']);
    expect(kinds("import { $, cd } from 'zx';\ncd(a);\nawait $`git push`;")).toEqual(['runs']);
    expect(kinds('const text = html`<b>${name}</b>`;')).toEqual([]);
  });

  it('knows a global by its own name, and what a program does to itself', () => {
    expect(kinds('window.fetch(a);\nglobalThis.fetch(a);\nself.fetch(a);')).toEqual([
      'network',
      'network',
      'network',
    ]);
    expect(kinds('navigator.sendBeacon(a);\nnavigator.vibrate(1);')).toEqual(['network']);
    expect(kinds('process.exit(1);\nprocess.abort();\nprocess.cwd();')).toEqual(['ends', 'ends']);
    expect(kinds('api.fetch(a);\nwindow.api.fetch(a);\nwindow.open(a);\nfetch.mock(a);')).toEqual(
      [],
    );
    expect(kinds('store.kill(a);\nkill(a);\nqueue.sendBeacon(a);\n(0, fetch)(a);')).toEqual([]);
    // What only looks at an answer of the network, or at an error of it, calls nothing.
    expect(
      kinds(`import axios from 'axios';
axios(a);
axios.get(a);
if (axios.isAxiosError(error)) throw new axios.AxiosError(error);`),
    ).toEqual(['network', 'network']);
  });

  it('finds code that asks whether a test runs it, but in a configuration', () => {
    for (const asks of [
      'if (process.env.VITEST) go();',
      "const id = process.env['VITEST_WORKER_ID'];",
      'const id = process.env?.JEST_WORKER_ID;',
      "if (process.env.NODE_ENV === 'test') go();",
      "if ('test' !== process.env['NODE_ENV']) go();",
      "const { NODE_ENV } = process.env;\nif (NODE_ENV == 'test') go();",
      "const off = import.meta.env.MODE === 'test';",
      'if (import.meta.env.VITEST) go();',
      'if (import.meta.vitest) go();',
      'if (window.navigator.webdriver) go();',
      "if (typeof jest !== 'undefined') go();",
      "if (typeof vi === 'object') go();",
    ])
      expect(kinds(asks), asks).toEqual(['tests']);
    for (const other of [
      "if (process.env.NODE_ENV === 'production') go();",
      'process.env.NODE_ENV;',
      "process.env.NODE_ENV = 'test';",
      "if (mode === 'test') go();",
      'process.env.HOME;',
      'env.VITEST;',
      "typeof jester === 'undefined';",
      "const text = 'process.env.VITEST';",
    ])
      expect(kinds(other), other).toEqual([]);
    const at = (path: string) =>
      newReaches([], [{ path, text: 'export default process.env.VITEST;' }]).reaches.length;
    expect([at('vite.config.ts'), at('src/vite.ts')]).toEqual([0, 1]);
  });

  it('says it in one line, cut where it is long', () => {
    const { reaches } = reach(`import { spawn } from 'node:child_process';
spawn('git', [
  'push',
  ...options,
]);
spawn('${'a'.repeat(105)}');
spawn('${'a'.repeat(113)}');`);
    const [short, whole, long] = reaches.map((r) => r.code);
    expect(short).toBe("spawn('git', [ 'push', ...options, ])");
    expect(whole).toBe(`spawn('${'a'.repeat(105)}')`);
    expect(long).toBe(`spawn('${'a'.repeat(112)}…`);
    // The same call laid out another way is the same.
    const one = `import { spawn } from 'node:child_process';\nspawn('git',\n  ['push']);`;
    expect(reach(one, one.replace(/\n +/, ' ')).reaches).toEqual([]);
  });

  it('finds a check switched off, in a comment alone', () => {
    const { silenced } = reach(`// @ts-expect-error the types are wrong
call(1);
other(); // eslint-disable-line no-console
const words = '@ts-ignore';`);
    expect(silenced).toEqual([
      { path: 'src/a.ts', line: 1, code: '// @ts-expect-error the types are wrong' },
      { path: 'src/a.ts', line: 3, code: 'other(); // eslint-disable-line no-console' },
    ]);
  });

  it('finds each way to switch one off, wherever the comment stands', () => {
    const lines = (code: string, path = 'src/a.tsx') =>
      newReaches([], [{ path, text: code }]).silenced.map((s) => s.line);
    for (const comment of [
      '// @ts-ignore',
      '// @ts-nocheck',
      '/// @ts-ignore',
      '/* @ts-expect-error */',
      '/** @ts-ignore */',
      '/*\n * @ts-ignore\n */',
      '/* eslint-disable no-console */',
      '// eslint-disable-next-line',
      '// biome-ignore lint/a: why',
      '// oxlint-disable-next-line',
      '// tslint:disable-next-line',
    ])
      expect(lines(`${comment}\ncall();`), comment).toEqual([1]);
    expect(
      lines(`const page = (
  <p>
    {/* @ts-expect-error */}
    <b title={call(/* @ts-ignore */ 1)}>// @ts-ignore is a text</b>
  </p>
);
const text = \`// @ts-ignore \${a /* eslint-disable-line */} // @ts-ignore\`;
switch (a) {
  // @ts-ignore
}
// eslint-disable-line`),
    ).toEqual([3, 4, 7, 9, 11]);
    // A text of the page alone on its line.
    expect(lines('const page = (\n  <p>\n    <b>// @ts-ignore is a text</b>\n  </p>\n);')).toEqual(
      [],
    );
    // One that is only spoken of switches nothing off.
    expect(lines('// Never without a @ts-ignore here.\ncall(); // no eslint-disable')).toEqual([]);
    // A comment of several lines is one; two on a line are one line.
    expect(
      lines('/* @ts-ignore\n   @ts-ignore */ call();\ncall(/* @ts-ignore */ 1 /* @ts-ignore */);'),
    ).toEqual([1, 3]);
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

const fit = (
  base: Record<string, string>,
  head: Record<string, string>,
  moved: Record<string, string> = {},
) =>
  codeFit({
    head: new Map(Object.entries(head)),
    base: new Map(Object.entries(base).filter(([path, text]) => head[path] !== text)),
    changed: new Set(Object.keys(head).filter((path) => head[path] !== base[path])),
    packages: new Map([
      ['@x/core', 'packages/core/src/index.ts'],
      ['@x/lib', 'packages/lib/lib.ts'],
    ]),
    moved: new Map(Object.entries(moved)),
  });

describe('codeFit: copies (V120, decision 1307)', () => {
  const copies = (base: Record<string, string>, head: Record<string, string>) =>
    fit(base, head).copies.map((c) => `${c.code} ${c.path}:${c.line} of ${c.of.code} ${c.of.path}`);

  it('finds a new function that is another one’s copy, not one that moved', () => {
    const base = {
      'src/a.ts': LONG('slugs'),
      'src/use.ts': `import { slugs } from './a.js';\nslugs([]);`,
    };
    const { copies: found } = fit(base, {
      ...base,
      'src/b.ts': `${LONG('names', 'return out.slice(0, 9);')}\nnames([]);`,
    });
    expect(found).toEqual([
      {
        path: 'src/b.ts',
        line: 1,
        code: 'names',
        of: { path: 'src/a.ts', line: 1, code: 'slugs' },
      },
    ]);
    expect(copies(base, { 'src/c.ts': LONG('slugs'), 'src/use.ts': base['src/use.ts'] })).toEqual(
      [],
    );
    // One of two alike that moved was there before.
    const two = { 'src/a.ts': LONG('slugs'), 'src/b.ts': LONG('names') };
    expect(copies(two, { 'src/c.ts': LONG('slugs'), 'src/b.ts': LONG('names') })).toEqual([]);
  });

  it('names the likest one, and two new ones alike once', () => {
    const base = {
      'src/a.ts': LONG('near', 'return out.slice(0, 9);'),
      'src/b.ts': LONG('same'),
      'src/c.ts': LONG('close', 'return out.slice(1);'),
    };
    expect(copies(base, { ...base, 'src/d.ts': LONG('fresh') })).toEqual([
      'fresh src/d.ts:1 of same src/b.ts',
    ]);
    expect(copies({}, { 'src/a.ts': LONG('one'), 'src/b.ts': LONG('two') })).toEqual([
      'one src/a.ts:1 of two src/b.ts',
    ]);
  });

  it('finds a copy in the same file, and none in what stands inside another', () => {
    const base = { 'src/a.ts': LONG('slugs') };
    const names = LONG('names', 'return out.slice(0, 9);');
    expect(copies(base, { 'src/a.ts': `${LONG('slugs')}\n${names}` })).toEqual([
      'names src/a.ts:11 of slugs src/a.ts',
    ]);
    // The same code within a longer one, before it or after it.
    const block = LONG('x').replace(/^[^{]*/, '');
    const longer = `export function longer(rows: Row[]) {\n  if (rows.length > 0) ${block}\n}`;
    const first = `${longer}\n${LONG('slugs')}`;
    expect(copies(base, { 'src/a.ts': first })).toEqual(['longer src/a.ts:1 of slugs src/a.ts']);
    const last = `${LONG('slugs')}\n${longer}`;
    expect(copies(base, { 'src/a.ts': last })).toEqual(['longer src/a.ts:11 of slugs src/a.ts']);
    // A new function round an older one that stands in it is no copy of it.
    const round = `export function round() {\n${LONG('slugs').replace('export ', '')}\nreturn slugs;\n}`;
    expect(copies(base, { 'src/a.ts': round })).toEqual([]);
  });

  it('says nothing of a short one, of one that is a part, and of one that only looks alike', () => {
    const of = (code: string) =>
      copies({ 'src/a.ts': LONG('slugs') }, { 'src/a.ts': LONG('slugs'), 'src/b.ts': code });
    const short = `export const id = (row) => {\n  return row.id.trim().toLowerCase();\n};`;
    expect(copies({ 'src/a.ts': short }, { 'src/a.ts': short, 'src/b.ts': short })).toEqual([]);
    // A function with no name of its own.
    expect(of(LONG('x').replace('export function x', 'use(function ').concat(')'))).toEqual([]);
    // The same start, and another end.
    const other = LONG('others').replace(
      /out\.sort[^]*$/,
      `
  const at = new Map(out.map((name, i) => [name, i]));
  for (const [name, i] of at) report(name, i + 1, at.size, Date.now());
  return at.size === out.length ? null : [...at.keys()].filter(Boolean);
}`,
    );
    expect(of(other)).toEqual([]);
    // All of it stands in a much longer one.
    const longer = LONG(
      'long',
      `
  const seen = new Set<string>();
  for (const name of out) { if (seen.has(name)) throw new Error(\`Twice: \${name}\`); seen.add(name); }
  const lines = [...seen].map((name, i) => \`\${i + 1}. \${name}\`);
  const most = Math.max(...lines.map((line) => line.length));
  return lines.map((line) => line.padEnd(most, '.')).filter((line) => line.length === most);`,
    );
    expect(of(longer)).toEqual([]);
    expect(
      copies({ 'src/a.ts': longer }, { 'src/a.ts': longer, 'src/b.ts': LONG('part') }),
    ).toEqual([]);
    // A function and the one inside it.
    const inner = LONG('inner').replace('export ', '');
    expect(
      copies({}, { 'src/a.ts': `export function outer() {\n  ${inner}\n  return inner;\n}` }),
    ).toEqual([]);
  });
});

describe('codeFit: exports (V120, decision 1307)', () => {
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

  it('finds each kind of export, and nothing that is none, is a default or was there', () => {
    const user = { 'src/b.ts': `import './a.js';` };
    const names = (text: string, was = '') =>
      fit({ ...user, 'src/a.ts': was }, { ...user, 'src/a.ts': text }).unused.map((u) => u.code);
    expect(
      names(`export function call() {}
export class Page {}
export interface Row {}
export type Name = string;
export enum Kind { A }
export const one = 1, two = 2;
export const { left, right } = both;`),
    ).toEqual(['call', 'Page', 'Row', 'Name', 'Kind', 'one', 'two']);
    expect(names(`function own() {}\nconst mine = 1;\nexport default function made() {}`)).toEqual(
      [],
    );
    expect(names(`export const old = 2;\nexport const next = 1;`, `export const old = 1;`)).toEqual(
      ['next'],
    );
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
    // What others come in by, by its name or in the package's own manifest.
    for (const entry of ['src/index.ts', 'src/main.tsx', 'packages/lib/lib.ts'])
      expect(
        fit({}, { [entry]: 'export const x = 1;', 'a.ts': `import './${entry}';` }).unused,
      ).toEqual([]);
  });
});

describe('codeFit: rings of imports (V120, decision 1307)', () => {
  const rings = (...args: Parameters<typeof fit>) => fit(...args).cycles.map((r) => r.join(' '));

  it('finds a new ring of imports, across packages too, types apart', () => {
    const base = {
      'packages/core/src/index.ts': `export * from './a.js';`,
      'packages/core/src/a.ts': `import type { B } from './b.js';`,
      'packages/core/src/b.ts': `import { a } from './a.js';`,
    };
    expect(rings({}, base)).toEqual([]);
    const head = {
      ...base,
      'packages/core/src/a.ts': `import { x } from '@x/core';\nimport './b';`,
    };
    expect(fit(base, head).cycles).toEqual([
      ['packages/core/src/a.ts', 'packages/core/src/b.ts', 'packages/core/src/index.ts'],
    ]);
    // It was there before.
    expect(
      rings(head, { ...head, 'packages/core/src/b.ts': `import { a } from './a.js';\na();` }),
    ).toEqual([]);
  });

  it('says nothing of a ring that is smaller now, or whose file moved', () => {
    const to = (...names: string[]) => names.map((name) => `import './${name}';`).join('\n');
    const three = { 'a.ts': to('b'), 'b.ts': to('a', 'c'), 'c.ts': to('a') };
    expect(rings(three, { ...three, 'c.ts': '' })).toEqual([]);
    expect(rings(three, { ...three, 'b.ts': to('a') })).toEqual([]);
    const moved = { 'a.ts': to('z'), 'z.ts': to('a', 'c'), 'c.ts': to('a') };
    expect(rings(three, moved, { 'z.ts': 'b.ts' })).toEqual([]);
    // One more in it, or two rings that are one now, are new.
    expect(rings(three, { ...three, 'c.ts': to('d'), 'd.ts': to('a') })).toEqual([
      'a.ts b.ts c.ts d.ts',
    ]);
    const two = { 'a.ts': to('b'), 'b.ts': to('a'), 'c.ts': to('d'), 'd.ts': to('c') };
    expect(rings(two, { ...two, 'a.ts': to('b', 'c'), 'd.ts': to('c', 'a') })).toEqual([
      'a.ts b.ts c.ts d.ts',
    ]);
    // A file that imports itself is no ring; what a ring imports, or is imported by, is not in it.
    expect(rings({}, { 'a.ts': to('a') })).toEqual([]);
    expect(
      rings({}, { 'in.ts': to('a'), 'a.ts': to('b', 'out'), 'b.ts': to('a'), 'out.ts': '' }),
    ).toEqual(['a.ts b.ts']);
  });

  it('knows an import of types alone, in each way to write it', () => {
    const ring = (code: string) => rings({}, { 'a.ts': code, 'b.ts': `import './a';` }).length;
    for (const types of [
      `import type { B } from './b';`,
      `import { type B } from './b';`,
      `import {\n  type B,\n  type C,\n} from './b';`,
      `export type { B } from './b';`,
    ])
      expect(ring(types), types).toBe(0);
    for (const runs of [
      `import { type B, c } from './b';`,
      `import {} from './b';`,
      `import b from './b';`,
      `import b, { type B } from './b';`,
      `export { c } from './b';`,
      `export * from './b';`,
      `import { typeOf } from './b';`,
    ])
      expect(ring(runs), runs).toBe(1);
  });

  it('finds the file an import means, whatever its ending', () => {
    const ring = (to: string, path: string) => {
      const back = path.includes('/') ? '../a' : './a';
      return rings({}, { 'a.ts': `import '${to}';`, [path]: `import '${back}';` }).length;
    };
    for (const [to, path] of [
      ['./b', 'b.ts'],
      ['./b', 'b.tsx'],
      ['./b', 'b.js'],
      ['./b', 'b.jsx'],
      ['./b.js', 'b.ts'],
      ['./b.jsx', 'b.tsx'],
      ['./b.mjs', 'b.mts'],
      ['./b.cjs', 'b.cts'],
      ['./b.mjs', 'b.mjs'],
      ['./b.cjs', 'b.cjs'],
      ['./b.ts', 'b.ts'],
      ['./b', 'b/index.ts'],
      ['./b/index.js', 'b/index.ts'],
    ] as const)
      expect(ring(to, path), `${to} is ${path}`).toBe(1);
    expect(ring('b', 'b.ts')).toBe(0);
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
      JSON.stringify({
        optionalDependencies: { fsevents: '2' },
        peerDependencies: { preact: '10' },
      }),
      'not json',
    ];
    expect(newPackages(base, head)).toEqual(['fsevents', 'got', 'preact', 'zod']);
  });

  it('is none that is the project’s own', () => {
    const core = JSON.stringify({ name: '@x/core' });
    const app = (more: object) => JSON.stringify({ name: '@x/app', dependencies: more });
    expect(newPackages([core, app({})], [core, app({ '@x/core': '*', ky: '1' })])).toEqual(['ky']);
  });
});
