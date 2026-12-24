import { runInNewContext } from 'node:vm';
import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { BREAK_SWITCH, breakFile, type CodeBreak } from '../src/index.js';

/** A file whose every line is changed, broken. */
function broken(text: string, path = 'src/a.ts', lines?: number[]) {
  const all = text.split('\n').map((_, i) => i + 1);
  return breakFile(path, text, new Set(lines ?? all));
}

/** `kind: code said`, a break a line. */
const words = (breaks: readonly CodeBreak[]) => breaks.map((b) => `${b.kind}: ${b.code} ${b.said}`);

/** A module's exports, with the break `on`. */
function load(
  text: string,
  on = 0,
  path = 'src/a.ts',
): Record<string, (...a: unknown[]) => unknown> {
  const js = ts.transpileModule(text, {
    reportDiagnostics: true,
    fileName: path,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
  });
  expect(js.diagnostics?.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '))).toEqual(
    [],
  );
  const exports = {};
  runInNewContext(js.outputText, {
    exports,
    // The test's own, so an error thrown out here is one in there.
    Error,
    [BREAK_SWITCH]: (id: number) => id === on,
  });
  return exports;
}

describe('breakFile (V120, decision 1296)', () => {
  it('breaks each kind of slip, and says it in words', () => {
    const { breaks } = broken(`export function price(items: Item[], max: number) {
  const total = sum(items);
  if (total === 0) return null;
  if (total <= max && open) save(total);
  log.info('priced');
  return { total, left: max - total, name: items.name ?? other };
}`);
    expect(words(breaks)).toEqual([
      'function: price() does nothing',
      'value: total left empty',
      'condition: total === 0 turned round',
      'half: total <= max && left out',
      'half: && open left out',
      'limit: total <= max with < for <=',
      'line: save(total) left out',
      'value: return { total, left: max - total, name: items.name ??… gives nothing',
      'field: total left out',
      'field: left left out',
      'sum: max - total with + for -',
      'field: name left out',
      'fallback: ?? other left out',
    ]);
    expect(breaks.map((b) => b.id)).toEqual(breaks.map((_, i) => i + 1));
    expect(new Set(breaks.map((b) => b.name))).toEqual(new Set(['price']));
  });

  it('breaks the items of a list, and a pattern', () => {
    const { breaks } = broken(`const KINDS = new Set(['unit', 'browser']);
const CODE = /\\.[jt]sx?$/i;
const all = [first, ...rest, 'Two words', undefined, , { id: 1 }];
const clean = (text) => text.replace(/x+/g, '');
const [one, two] = pair;
[one, two] = [two, one];`);
    expect(words(breaks)).toEqual([
      'value: KINDS left empty',
      "item: 'unit' left out",
      "item: 'browser' left out",
      'pattern: /\\.[jt]sx?$/i matches nothing',
      'value: all left empty',
      'item: first left out',
      'item: ...rest left out',
      'item: { id: 1 } left out',
      'field: id left out',
      'function: clean() does nothing',
      'pattern: /x+/g matches nothing',
      'value: [one, two] left empty',
      'line: [one, two] = [two, one] left out',
      'item: two left out',
      'item: one left out',
    ]);
    // One new name in a list that was there: the change is that name.
    const text = `const TRACKED = [
  'getOffsetForIndex',
  'isAtEnd',
];`;
    expect(words(broken(text, 'src/a.ts', [3]).breaks)).toEqual(["item: 'isAtEnd' left out"]);
  });

  it('leaves alone what a hook only watches, and a table of data', () => {
    const watches = `useEffect(() => save(a), [a, b]);
const sum = React.useMemo(() => a + b, [a, b]);`;
    expect(words(broken(watches).breaks).filter((w) => w.startsWith('item'))).toEqual([]);
    const rows = Array.from({ length: 60 }, (_, i) => `  { id: ${i}, on: read(${i}) },`);
    const table = ['const ROWS = [', ...rows, '];'].join('\n');
    expect(words(broken(table).breaks)).toEqual(['value: ROWS left empty']);
    // A few rows more in it are read as code.
    expect(words(broken(table, 'src/a.ts', [4]).breaks)).toEqual([
      'item: { id: 2, on: read(2) } left out',
      'field: id left out',
      'field: on left out',
    ]);
    // Many functions in an object are no table.
    const acts = Array.from({ length: 60 }, (_, i) => `  act${i}: () => run(${i}),`);
    expect(broken(['const ACTS = {', ...acts, '};'].join('\n')).breaks.length).toBeGreaterThan(60);
    const words60 = Array.from({ length: 60 }, (_, i) => `  k${i}: ${i},`);
    expect(words(broken(['const BY = {', ...words60, '};'].join('\n')).breaks)).toEqual([
      'value: BY left empty',
    ]);
  });

  it('breaks nothing that the change did not touch, also beside what it did', () => {
    const text = `function close(store, all, open, more) {
  if (
    (store === undefined || !all.has(store)) &&
    open &&
    open.size > 0
  )
    open.end();
  const left = all.size -
    open.size;
  return {
    left: left ??
      more,
  };
}`;
    const lineOf = (at: number) => text.slice(0, at).split('\n').length;
    const beside = text.split('\n').flatMap((_, i) =>
      broken(text, 'src/a.ts', [i + 1])
        .breaks.filter(({ at: [from, to] }) => lineOf(from) > i + 1 || lineOf(to) < i + 1)
        .map((b) => `line ${i + 1}: ${words([b]).join('')}`),
    );
    expect(beside).toEqual([]);
    // The new half is broken, and the condition it is in.
    expect(words(broken(text, 'src/a.ts', [3]).breaks)).toContain(
      'half: (store === undefined || !all.has(store)) && left out',
    );
  });

  it('leaves alone words, looks, types, imports, log lines and what changes nothing', () => {
    const { breaks, text } = broken(
      `import { useState } from 'react';
export { other } from './other.js';
export interface Props { max: number }
type Pair = [number, number];
declare const version: string;
enum Size { Small = 2 * 2 }
const title = 'Two words';
const about = \`Issue \${title} could not be read\`;
const none = undefined;
console.log(title);
log.warn({ title }, 'slow');
performance.mark('start');
const view = { live: 'no', message: 'Not found', more: null };
const box = <p className={cls} style={look} key={id} title={tipOf(id)}>text</p>;`,
      'src/a.tsx',
    );
    expect(words(breaks)).toEqual(['value: view left empty', 'value: box left empty']);
    // The rest of the file stands as it was.
    expect(text.split('\n').slice(0, 12).join('\n')).toBe(
      `import { useState } from 'react';
export { other } from './other.js';
export interface Props { max: number }
type Pair = [number, number];
declare const version: string;
enum Size { Small = 2 * 2 }
const title = 'Two words';
const about = \`Issue \${title} could not be read\`;
const none = undefined;
console.log(title);
log.warn({ title }, 'slow');
performance.mark('start');`,
    );
  });

  it('breaks text made for a program: a key, a path', () => {
    const { breaks } = broken(
      'const key = `day:${day}`;\nconst url = `/api/days/${day}`;\nconst also = "/api/" + day;',
    );
    expect(words(breaks)).toEqual([
      'value: key left empty',
      'value: url left empty',
      'value: also left empty',
    ]);
  });

  it('breaks what tells the person something, whatever its method is called', () => {
    const { breaks } = broken(`toast.info('Saved');
this.messageService.warn(text);
notifications.log(entry);
this.logService.info('read');
getLogger('a').debug('read');
ctx.warn('slow');`);
    expect(words(breaks)).toEqual([
      "line: toast.info('Saved') left out",
      'line: this.messageService.warn(text) left out',
      'line: notifications.log(entry) left out',
    ]);
    // A log that is ended is no line in it.
    expect(
      words(broken(`log.end(true);\nlog.error('no');\nperformance.mark('a');`).breaks),
    ).toEqual(['line: log.end(true) left out']);
  });

  it('leaves the "still mounted" flag of an effect alone', () => {
    const { breaks } = broken(`useEffect(() => {
  let current = true;
  read().then((value) => current && setValue(value));
  return () => {
    current = false;
  };
}, []);`);
    // The effect itself, what it does, and what it gives back; never `current`.
    expect(words(breaks)).toEqual([
      'line: useEffect(…) left out',
      'line: read().then(…) left out',
      'half: && setValue(value) left out',
    ]);
  });

  it('takes no other variable of that name in the file for the flag', () => {
    const { breaks } = broken(`function Panel({ active }: { active: boolean }) {
  useEffect(() => {
    let active = true;
    read().then((value) => active && setValue(value));
    return () => {
      active = false;
    };
  }, []);
  const shown = active && ready();
  if (active) focus();
  return { active, shown };
}
function other() {
  const active = find();
  return active;
}`);
    const said = words(breaks);
    expect(said).toContain('half: active && left out');
    expect(said).toContain('condition: active turned round');
    expect(said).toContain('field: active left out');
    expect(said).toContain('value: active left empty');
    // In the effect itself the flag is let alone, as before: once each, all outside it.
    expect(said.filter((s) => /active (&&|turned|left)/.test(s))).toHaveLength(4);
  });

  it('breaks the fields of a class, as it breaks a variable', () => {
    const { breaks, text } = broken(`export class Store {
  retries = 3;
  readonly items = load();
  on = true;
  off = false;
  kind = 'store';
  none: string | null = null;
  #handler = notFound;
  static max = limit * 2;
  save = () => write(this.items);
  open = this.items > 0;
}`);
    expect(words(breaks)).toEqual([
      'value: retries left empty',
      'value: items left empty',
      'value: on left empty',
      'value: off made true',
      'value: #handler left empty',
      'value: max left empty',
      'sum: limit * 2 with / for *',
      'function: save() does nothing',
      'limit: this.items > 0 with >= for >',
    ]);
    const code = `const load = () => 2, notFound = 0, limit = 1;\n${text}\nexport const read = () => { const { retries, off } = new Store(); return { retries, off }; };`;
    expect(load(code)['read']?.()).toEqual({ retries: 3, off: false });
    expect(load(code, 1)['read']?.()).toEqual({ retries: undefined, off: false });
    expect(load(code, 4)['read']?.()).toEqual({ retries: 3, off: true });
    // Angular reads these where they stand: wrapped, they would be no inputs. Styles are looks.
    const angular = `class Panel {
  size = input(12);
  label = input.required<string>();
  list = viewChild(List);
  picked = output<string>();
  static styles = css\`p { margin: 0 }\`;
}`;
    expect(broken(angular).breaks).toEqual([]);
  });

  it('breaks what a parameter or a name is by itself', () => {
    const { breaks, text } = broken(
      `export function read(path, depth = 3, all = false, { max = LIMIT, kind = 'a' } = {}) {
  const { size = 1 } = path;
  return [depth, all, max, size];
}`,
    );
    expect(words(breaks)).toEqual([
      'function: read() does nothing',
      'fallback: depth = 3 without its default',
      'fallback: all = false made true',
      'fallback: max = LIMIT without its default',
      'value: { size = 1 } left empty',
      'fallback: size = 1 without its default',
      'value: return [depth, all, max, size] gives nothing',
      'item: depth left out',
      'item: all left out',
      'item: max left out',
      'item: size left out',
    ]);
    const code = `const LIMIT = 9;\n${text}`;
    expect(load(code)['read']?.({})).toEqual([3, false, 9, 1]);
    expect(load(code, 2)['read']?.({})).toEqual([undefined, false, 9, 1]);
    expect(load(code, 3)['read']?.({})).toEqual([3, true, 9, 1]);
    expect(load(code, 4)['read']?.({})).toEqual([3, false, undefined, 1]);
    expect(load(code, 2)['read']?.({}, 7)).toEqual([7, false, 9, 1]);
  });

  it('makes a plain false true, and breaks what is spread into an object', () => {
    const { breaks } = broken(
      `let warned = false;
const view = { live: false, ...base, ...(on ? { on } : {}) };
const box = <Panel open={false} {...rest} />;`,
      'src/a.tsx',
    );
    expect(words(breaks)).toEqual([
      'value: warned made true',
      'value: view left empty',
      'field: live made true',
      'field: ...base left out',
      'condition: on turned round',
      'field: on left out',
      'value: box left empty',
      'field: open made true',
    ]);
  });

  it('leaves styles and class names alone, however they are written', () => {
    const { breaks } = broken(
      `const card = css({ width: 12 });
const Box = styled.div({ margin: 4 });
const Row = styled(Box)(({ on }) => ({ margin: on ? 4 : 8 }));
const Text = styled.p.attrs({ dir })\`color: \${ink};\`;
const button = cva(BASE, { variants: SIZES });
const sheet = StyleSheet.create({ row: { flex: 1 } });
const names = clsx('row', on && 'on');
draw(<Stack sx={{ width: 12 }} css={wide} className={cx(on && 'on')} gap={gap} />);
const cssOf = read(css);
const sheetOf = css.parse(text);`,
      'src/a.tsx',
    );
    expect(words(breaks)).toEqual([
      'line: draw(…) left out',
      'field: gap left out',
      'value: cssOf left empty',
      // A package of that name reads styles: logic.
      'value: sheetOf left empty',
    ]);
  });

  it('leaves as it is written what is read from the file and never run', () => {
    const all = (text: string, path = 'src/a.ts') => words(broken(text, path).breaks);
    // A bundler finds these by how they are written.
    expect(
      all(`const pages = import.meta.glob('./*.ts', {
  eager: true,
  import: NAME,
});
const words = await import(
  \`./words/\${language}.ts\`
);
start(
  new Worker(
    new URL('./job.ts', import.meta.url),
    { name: NAME },
  ),
);`),
    ).toEqual([
      'value: pages left empty',
      'value: words left empty',
      'line: start(…) left out',
      'value: new Worker(…) left empty',
    ]);
    expect(all(`const at = new URL(\n  path,\n  origin,\n);`)).toEqual([
      'value: at left empty',
      'value: path left empty',
      'value: origin left empty',
    ]);
    // Next and Astro read a page's settings, and Next its fonts.
    expect(
      all(`import { Inter } from 'next/font/google';
export const revalidate = 60;
export const dynamicParams = false;
export const inter = Inter({
  preload: false,
  weight: WEIGHT,
});
export const config = {
  matcher: ['/((?!api).*)'],
  regions: ['fra1'],
};`),
    ).toEqual([]);
    expect(
      all(`const revalidate = 60;
export const runtime = createRuntime();
export const config = { retries: 3 };`),
    ).toEqual([
      'value: revalidate left empty',
      'value: runtime left empty',
      'value: config left empty',
      'field: retries left out',
    ]);
    // Angular reads what its decorators name.
    const angular = `import { Component } from '@angular/core';
const SIZES = [3, 4];
const HOST = { tabindex: 0 };
export const SHARED = [RouterLink, Card] as const;
@Component({ host: HOST })
export class Page {
  sizes = SIZES;
}`;
    expect(all(angular)).toEqual([
      'value: SIZES left empty',
      'item: 3 left out',
      'item: 4 left out',
      'value: sizes left empty',
    ]);
    expect(all('export const SHARED = [User, Post];')).toEqual([
      'value: SHARED left empty',
      'item: User left out',
      'item: Post left out',
    ]);
  });

  it('leaves a list out of a page, not a word', () => {
    const { breaks } = broken(
      `const Panel = () => (
  <ul>
    {title}
    {wordsOf(items)}
    {items.map((i) => (
      <li key={i.id}>{i.name}</li>
    ))}
    {more && items.map(rowOf)}
  </ul>
);`,
      'src/a.tsx',
    );
    expect(words(breaks)).toEqual([
      'function: Panel() does nothing',
      'item: items.map(…) left out',
      'half: more && left out',
      'half: && items.map(rowOf) left out',
    ]);
  });

  it('breaks what is new in an older statement, a part at a time', () => {
    const text = `compute(
  path,
  options.depth,
  'plain',
  () => done(),
  false,
);
const name = known
  ? path.name
  : other;
const isMode = (value) =>
  MODES.includes(value);
const total =
  sum(all);
export function View() {
  return (
    <p>text</p>
  );
}
const box = {
  size:
    read(1),
};`;
    const at = (line: number) => words(broken(text, 'src/a.tsx', [line]).breaks);
    expect(at(2)).toEqual(['value: path left empty']);
    expect(at(3)).toEqual(['value: options.depth left empty']);
    expect(at(4)).toEqual([]);
    expect(at(5)).toEqual(['line: done() left out']);
    expect(at(6)).toEqual(['value: false made true']);
    expect(at(9)).toEqual(['value: path.name left empty']);
    expect(at(10)).toEqual(['value: other left empty']);
    expect(at(12)).toEqual(['value: MODES.includes(value) left empty']);
    expect(at(14)).toEqual(['value: total left empty']);
    // A tag of a page that was there is its looks.
    expect(at(17)).toEqual([]);
    expect(at(22)).toEqual(['field: size left out']);
    const given = `state.all =
  compute(path);
cache.set(
  key,
  className,
);`;
    expect(words(broken(given, 'src/a.ts', [2, 4, 5]).breaks)).toEqual([
      'value: compute(path) left empty',
      'value: key left empty',
    ]);
    // New as a whole, it is broken as a whole too.
    const whole = words(broken(text, 'src/a.tsx').breaks);
    expect(whole.slice(0, 3)).toEqual([
      'line: compute(…) left out',
      'value: path left empty',
      'value: options.depth left empty',
    ]);
    // On one line, a call or a `?:` is broken as a whole only.
    expect(words(broken('run(path, options.depth);\nconst a = b ? c : d;').breaks)).toEqual([
      'line: run(path, options.depth) left out',
      'value: a left empty',
      'condition: b turned round',
    ]);
  });

  it('breaks only what starts on a changed line, nested ones too', () => {
    const text = `export function outer(a: number) {
  const inner = () => {
    return a > 1;
  };
  keep();
  return inner();
}`;
    expect(words(broken(text, 'src/a.ts', [3]).breaks)).toEqual([
      'value: return a > 1 gives nothing',
      'limit: a > 1 with >= for >',
    ]);
    expect(broken(text, 'src/a.ts', [3]).breaks.map((b) => b.name)).toEqual(['inner', 'inner']);
    expect(words(broken(text, 'src/a.ts', [2]).breaks)).toEqual(['function: inner() does nothing']);
    expect(broken(text, 'src/a.ts', []).text).toBe(text);
  });

  it('breaks what a short callback calls, and no empty list that is given back', () => {
    const { breaks, text } = broken(`function read(key: string) {
  if (!key) return [];
  const kept = load(key).finally(() => reading.delete(key));
  const names = kept.map((k) => k.name);
  return kept ?? {};
}`);
    expect(words(breaks)).toEqual([
      'function: read() does nothing',
      'condition: !key turned round',
      'value: kept left empty',
      'line: reading.delete(key) left out',
      'value: names left empty',
      'value: return kept ?? {} gives nothing',
      'fallback: ?? {} left out',
    ]);
    expect(text).toContain('.finally(() => (globalThis.__symbioteBreak?.(4) ? (undefined) : (');
  });

  it('says a line’s words whole, and `Math.log` is no log line', () => {
    const { breaks } = broken(`await new Promise((resolve) => setTimeout(resolve, options.wait));
const sizes = values.map((v) => Math.log(v));`);
    expect(words(breaks)).toEqual([
      'line: await new Promise(…) left out',
      'line: setTimeout(resolve, options.wait) left out',
      'value: sizes left empty',
      'line: Math.log(v) left out',
    ]);
  });

  it('tells the switch what runs once only, as the file is loaded', () => {
    const { breaks, text } = broken(`const most = read(3);
const label = (n) => n + most;
class Box {
  static size = read(4);
  room = read(5);
}
export const rules = object({ name: text().min(1) });
items.forEach((item) => add(item));`);
    const once = breaks.filter(({ id }) => text.includes(`.${BREAK_SWITCH}?.(${id}, 1)`));
    expect(once.map((b) => `${b.code} ${b.said}`)).toEqual([
      'most left empty',
      'size left empty',
      'rules left empty',
      'name left out',
      'items.forEach((item) => add(item)) left out',
    ]);
    expect(breaks.filter((b) => !once.includes(b)).map((b) => `${b.code} ${b.said}`)).toEqual([
      'label() does nothing',
      'room left empty',
      'add(item) left out',
    ]);
  });

  it('names a method by its class, and a function by what holds it', () => {
    const { breaks } = broken(`class Store {
  save(x: number) {
    write(x);
  }
  load = () => {
    read();
  };
}
export const handlers = { open() { show(); }, close: () => hide() };
const saved = useCallback((x: number) => {
  keep(x);
}, []);
module.exports.run = function () {
  start();
};`);
    expect(
      breaks.filter((b) => b.kind === 'line' || b.kind === 'function').map((b) => b.name),
    ).toEqual(
      expect.arrayContaining(['Store.save', 'Store.load', 'open', 'close', 'saved', 'run']),
    );
  });

  it('leaves a decorator alone: a framework reads it before anything runs', () => {
    const { breaks } = broken(`@Component({ selector: 'x', template: view, limit: 3 + 1 })
export class View {
  open = this.max > 3;
}`);
    expect(words(breaks)).toEqual(['limit: this.max > 3 with >= for >']);
  });

  it('knows a break again after lines moved, and tells apart two that read the same', () => {
    const text = `export function a() {
  save();
  save();
  return one ?? two;
}`;
    const before = broken(text).breaks;
    const after = broken(`// A new line.\n\n${text}`).breaks;
    expect(after.map((b) => b.key)).toEqual(before.map((b) => b.key));
    expect(new Set(before.map((b) => b.key)).size).toBe(before.length);
    const other = broken(text.replace('?? two', '?? three')).breaks;
    expect(other.filter((b) => before.some((x) => x.key === b.key)).map((b) => b.kind)).toEqual([
      'function',
      'line',
      'line',
    ]);
  });
});

describe('a file broken, its switches off (V120, decision 1297)', () => {
  const SOURCE = `import { join } from 'node:path';
export const path = (a: string) => join(a);
export function sign(x: number) {
  if (x > 0) return 'plus'; else if (x < 0) return 'minus';
  return 'none';
}
export function either(yes: boolean) {
  const said: string[] = [];
  if (yes) said.push('yes'); else said.push('no');
  for (const word of ['a', 'b']) if (word === 'a') said.push(word); else said.push('not a');
  return said;
}
export function chain(o?: { a?: { b: number }; list?: number[] }) {
  return [o?.a?.b ?? 'none', o?.list?.length || 0, (o?.a?.b ?? 0) * 2 - 1];
}
export async function late(x: number) {
  'use server';
  const y = await Promise.resolve(x);
  if (!y) throw new Error('nothing');
  return y;
}
export function* steps(n: number) {
  for (let i = 0; i < n; i++) {
    if (i === 1) continue;
    yield i;
  }
}
export const makeAdder = (by: number) => (x: number) => x + by;
export function pick({ a, b = 2 }: { a: number; b?: number }) {
  let c = 0;
  if (a) ({ a: c } = { a });
  const both = { a, b, c, ...(a > 1 ? { more: true } : {}) };
  return both;
}
export function tries(run: () => void) {
  try {
    run();
    return true;
  } catch (error) {
    return error instanceof Error && error.message !== '' ? error.message : false;
  }
}
export function named() {
  const inner = () => 1;
  class Local {}
  const Made = class {};
  return [inner.name, Local.name, Made.name];
}
const KINDS = ['one', 'two'] as const;
export function lists(kind: string, more: string[]) {
  const all: string[] = [...KINDS, kind, ...more];
  const [first = ''] = all;
  return [all.join(), first.replace(/n/g, 'm'), all.map((k) => [k, k.length])];
}
export function loops(max: number) {
  let n = 0;
  do n++; while (n < max);
  while (n > 0 && n !== 3) n--;
  label: for (;;) {
    for (;;) break label;
  }
  return n;
}`;
  /** Each function with arguments that go down its several ways. */
  const CALLS: [string, unknown[]][] = [
    ['sign', [1]],
    ['sign', [-1]],
    ['sign', [0]],
    ['either', [true]],
    ['either', [false]],
    ['chain', []],
    ['chain', [{ a: { b: 4 }, list: [1, 2] }]],
    ['pick', [{ a: 1 }]],
    ['pick', [{ a: 3, b: 4 }]],
    ['tries', [() => undefined]],
    [
      'tries',
      [
        () => {
          throw new Error('no');
        },
      ],
    ],
    [
      'tries',
      [
        () => {
          throw new Error('');
        },
      ],
    ],
    ['named', []],
    ['lists', ['three', ['four']]],
    ['loops', [5]],
    ['loops', [0]],
  ];
  const results = async (module: Record<string, (...a: unknown[]) => unknown>) => ({
    ...Object.fromEntries(
      CALLS.map(([name, args], i) => {
        try {
          return [`${i} ${name}`, JSON.stringify(module[name]?.(...args))];
        } catch (error) {
          return [`${i} ${name}`, `threw ${(error as Error).message}`];
        }
      }),
    ),
    late: await Promise.allSettled([module.late?.(2), module.late?.(0)]).then((all) =>
      JSON.stringify(
        all.map((r) => (r.status === 'fulfilled' ? r.value : (r.reason as Error).message)),
      ),
    ),
    steps: JSON.stringify([...((module.steps?.(4) ?? []) as Iterable<number>)]),
    adder: (module.makeAdder?.(2) as ((x: number) => number) | undefined)?.(3),
  });
  // The import is not run here: the rest is.
  const run = (text: string, on = 0) =>
    load(text.replace(/import { join } from 'node:path';?/, 'const join = String;'), on);

  it('does what it did before, an else and a name with it', async () => {
    const { text, breaks } = broken(SOURCE);
    expect(breaks.length).toBeGreaterThan(60);
    expect(await results(run(text))).toEqual(await results(run(SOURCE)));
  });

  it('does what it did before without semicolons', async () => {
    const bare = SOURCE.replace(/;$/gm, '');
    expect(await results(run(broken(bare).text))).toEqual(await results(run(SOURCE)));
    const text = `export function a(x) {
  const out = []
  out.push(1)
  x === 1 && out.push(2)
  x
    || out.push(3)
  return out
}`;
    for (const lines of [[4], [5, 6], [6], [2, 3, 4, 5, 6]]) {
      const file = breakFile('src/a.js', text, new Set(lines));
      expect(file.breaks.length).toBeGreaterThan(0);
      const module = load(file.text, 0, 'src/a.js');
      expect([module.a?.(1), module.a?.(0)], lines.join()).toEqual([
        [1, 2],
        [1, 3],
      ]);
    }
  });

  it('puts no parenthesis right before a pattern that begins as an HTML comment does', () => {
    // Vite's parser (oxc) reads a comment there: the file is no code to it, and no test loads it.
    const text = `export const clean = (text) => text.replace(/<!--.*?-->/g, '');
export const has = (text) => text !== '' && /<!--/.test(text);
export const early = (text, most) => /<!--/.exec(text).index < most;
export const after = (text) => /<!--/.exec(text).index + 4;
export function none(text) {
  if (/<!--/.test(text)) return false;
  return /-->/.test(text) ? /<!--/ : null;
}
`;
    const { text: rewritten, breaks } = broken(text, 'src/a.js');
    expect(breaks.filter((b) => b.kind === 'pattern')).toHaveLength(7);
    expect(rewritten).not.toMatch(/\(\s*\/<!--/);
    const said = ({ clean, has, early, after, none }: ReturnType<typeof load>) => [
      ...[clean?.('a<!-- b -->c'), has?.('<!--'), has?.('a'), early?.('a<!--', 2)],
      ...[early?.('a<!--', 1), after?.('a<!--'), none?.('<!--'), none?.('a')],
    ];
    expect(said(load(rewritten, 0, 'src/a.js'))).toEqual(said(load(text, 0, 'src/a.js')));
    const limit = breaks.find((b) => b.kind === 'limit');
    expect(load(rewritten, limit?.id, 'src/a.js').early?.('a<!--', 1)).toBe(true);
    // What the compiler is asked about stays plain: it refuses a comma that does nothing.
    expect(breaks.some((b) => b.other?.includes('0, '))).toBe(false);
  });

  it('with one switch on does another thing: nearly every break changes a result', async () => {
    const { text, breaks } = broken(SOURCE);
    const plain = JSON.stringify(await results(run(SOURCE)));
    const same: string[] = [];
    for (const b of breaks) {
      // These two never end once turned round or off by one.
      if (b.name === 'loops' || b.name === 'steps') continue;
      if (JSON.stringify(await results(run(text, b.id))) === plain)
        same.push(`${b.name}: ${b.code}`);
    }
    expect(same).toEqual([
      'path: path()', // not run here
      'pick: c', // given a value again before it is read
      'tries: error instanceof Error &&', // no call throws what is not one
      'inner: inner()', // only its name is read
    ]);
  });

  it('keeps a directive first, and puts the prelude before the first statement that is not one', () => {
    const text = `#!/usr/bin/env node
'use client';
import { a } from './a.js';
import b from './b.js';

export const both = () => a(b);
export function act() {
  'use server';
  a(1);
}`;
    const file = breakFile('src/a.ts', text, new Set([6, 7, 8, 9]), { prelude: 'PRELUDE;' });
    expect(file.text.split('\n').slice(0, 5)).toEqual(text.split('\n').slice(0, 5));
    expect(file.text.split('\n')[5]).toMatch(/^PRELUDE;/);
    expect(file.text).toMatch(/'use server';\n {2}if \(/);
    // Nothing to break: the file as it was, no prelude.
    expect(breakFile('src/a.ts', text, new Set([3]), { prelude: 'PRELUDE;' }).text).toBe(text);
  });

  it('numbers its breaks on from the file before', () => {
    const first = breakFile('src/a.ts', 'save();', new Set([1]));
    const next = breakFile('src/b.ts', 'save();', new Set([1]), { first: 2 });
    expect([first.breaks[0]?.id, next.breaks[0]?.id]).toEqual([1, 2]);
    expect(next.text).toContain(`${BREAK_SWITCH}?.(2, 1)`);
  });
});
