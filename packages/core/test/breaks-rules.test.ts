// The small rules of breakFile (V120, decision 1296), a line or two of code for each. What a break of
// each kind is, and that nothing changes while none is on, is in breaks.test.ts.
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { BREAK_SWITCH, breakFile } from '../src/index.js';

const all = (text: string) => text.split('\n').map((_, i) => i + 1);
/** What is broken in a piece of code on the changed `lines`: `kind: code said`, a break a line. */
const said = (text: string, lines = all(text), path = 'src/a.tsx') =>
  breakFile(path, text, new Set(lines)).breaks.map((b) => `${b.kind}: ${b.code} ${b.said}`);
const breaksOf = (text: string, lines = all(text)) =>
  breakFile('src/a.ts', text, new Set(lines)).breaks;

describe('the rules of what is broken (V120)', () => {
  it('leaves out a jump, and a call but for super(…)', () => {
    expect(
      said(`for (const one of all) {
  if (one) continue;
  if (two) throw new Error(why);
}`),
    ).toEqual([
      'condition: one turned round',
      'line: continue left out',
      'condition: two turned round',
      'line: throw new Error(why) left out',
    ]);
    expect(
      said(`class Shop extends mixin(
  Base,
) {
  constructor(on) {
    super(on);
    if (on) return;
    this.on = false;
  }
}`),
    ).toEqual([
      'condition: on turned round',
      'line: return left out',
      'line: this.on = false left out',
    ]);
  });

  it('turns a condition round where nothing in it is a break of its own', () => {
    expect(said('while (open) step();\ndo step(); while (more);')).toEqual([
      'condition: open turned round',
      'line: step() left out',
      'condition: more turned round',
      'line: step() left out',
    ]);
    // Turned round, the first would never run and the other never end: both are found at once.
    expect(said('while (true) step();\ndo step(); while (false);')).toEqual([
      'line: step() left out',
      'line: step() left out',
    ]);
    expect(said('if (total > max) stop();')).toEqual([
      'condition: total > max turned round',
      'limit: total > max with >= for >',
      'line: stop() left out',
    ]);
    expect(said('if ((a && b)) stop();\nif (a !== b) stop();')).toEqual([
      'half: a && left out',
      'half: && b left out',
      'line: stop() left out',
      'condition: a !== b turned round',
      'line: stop() left out',
    ]);
    expect(said('const is = a instanceof B;\nconst has = key in box;')).toEqual([
      'condition: a instanceof B turned round',
      'condition: key in box turned round',
    ]);
  });

  it('breaks an operator on its own line only', () => {
    const text = 'const same = a\n  === b;\nconst less = a\n  < b;\nconst both = a\n  - b;';
    expect(said(text, [1, 3, 5])).toEqual(['value: both left empty']);
    expect(said(text, [2, 4, 6])).toEqual([
      'condition: a === b turned round',
      'limit: a < b with <= for <',
      'sum: a - b with + for -',
    ]);
    // Its right side is new alone: broken as any part of an older statement.
    const right = `const same =
  one.kind ===
  NEW;
const less = one.size <
  two.size;
const left = all -
  read();
state.sum +=
  read(one);`;
    expect(said(right, [3, 5, 7, 9])).toEqual([
      ...['value: NEW left empty', 'value: two.size left empty', 'value: read() left empty'],
      'value: read(one) left empty',
    ]);
    // Not of a text for people.
    expect(said("const text = 'It is ' +\n  name;", [2])).toEqual([]);
    // Two texts put together are no sum.
    expect(said('const id = a + b;\nconst next = a + 1;\nconst more = 1 + a;')).toEqual([
      'value: id left empty',
      ...['value: next left empty', 'sum: a + 1 with - for +'],
      ...['value: more left empty', 'sum: 1 + a with - for +'],
    ]);
  });

  it('breaks no half and no fallback that says or shows something, or is nothing', () => {
    expect(
      said(`const a = open && <Panel />;
const b = open && <>{name}</>;
const c = open && <p>text</p>;
const d = name || 'No name yet';
const e = name || null;
const f = name ?? 'No name yet';
const g = name ?? undefined;
const h = name ?? void 0;
const i = name ?? false;`),
    ).toEqual([
      ...['half: open && left out', 'half: open && left out', 'half: open && left out'],
      ...['half: name || left out', 'half: name || left out'],
      ...['value: f left empty', 'value: g left empty', 'value: h left empty'],
      'value: i left empty',
    ]);
  });

  it('gives back nothing, or the other of true and false', () => {
    expect(said('function a() {\n  return true;\n}\nfunction b() {\n  return false;\n}')).toEqual([
      'function: a() does nothing',
      'value: return true made false',
      'function: b() does nothing',
      'value: return false made true',
    ]);
    const given = (code: string) => said(`function a() {\n  ${code}\n}`, [2]);
    expect(given("return 'Not found';")).toEqual([]);
    expect(given("return label ?? 'Not found';")).toEqual([
      "value: return label ?? 'Not found' gives nothing",
    ]);
    expect(given('return void save();')).toEqual(['value: return void save() gives nothing']);
    expect(given('return void 0;')).toEqual([]);
    expect(given('return;')).toEqual(['line: return left out']);
    // What it gives stands on a line of its own, and is new alone.
    const text = 'function a() {\n  return (\n    read()\n  );\n}';
    const [value] = breaksOf(text, [3]);
    expect(value?.said).toBe('gives nothing');
    expect(text.slice(...(value?.at ?? []))).toBe('read()');
    expect(text.slice(...(breaksOf(text, [2])[0]?.at ?? []))).toMatch(/^return \([^]*\);$/);
  });

  it('breaks what a variable holds, not where a loop begins', () => {
    expect(said('for (let i = first; i < max; i += 1) step(i);')).toEqual([
      'limit: i < max with <= for <',
      'line: step(i) left out',
    ]);
    expect(said('for ([one, two] of pairs) step(one);\nfor (const key in box) step(key);')).toEqual(
      ['line: step(one) left out', 'line: step(key) left out'],
    );
    expect(
      said(`const shut = !open;
const minus = -total;
const both = a && b;
const run = () => go();
const all = [first] ?? rest;
const says = on ? 'It is on' : 'It is off';
const some = on ? 'It is on' : load();
const more = on ? load() : 'It is off';
const plus = 'It is ' + name;
const also = name + ' is here';
const tag = \`\${name} is here\`;
const path = \`a \${name}\`;`),
    ).toEqual([
      'condition: !open turned round',
      'value: minus left empty',
      ...['half: a && left out', 'half: && b left out'],
      'function: run() does nothing',
      ...['value: all left empty', 'fallback: ?? rest left out', 'item: first left out'],
      'condition: on turned round',
      ...['value: some left empty', 'condition: on turned round'],
      ...['value: more left empty', 'condition: on turned round'],
    ]);
    expect(said('for ([one] in box) step(one);')).toEqual(['line: step(one) left out']);
    const text = 'const kept =\n  load();';
    const at = (line: number) => text.slice(...(breaksOf(text, [line])[0]?.at ?? []));
    expect([at(1), at(2)]).toEqual(['kept =\n  load()', 'load()']);
  });

  it('breaks a field unless what it holds has breaks of its own', () => {
    expect(
      said(`const box = {
  shut: !open,
  run: () => go(),
  size: { width },
  ...(a && b),
  many: on ? 1 : 2,
};
const view = <Panel size={on ? 1 : 2} rows={items.map((i) => i.id)} run={() => go()} />;
const list = <ul>{/* none yet */}</ul>;`),
    ).toEqual([
      'value: box left empty',
      'condition: !open turned round',
      'function: run() does nothing',
      'field: width left out',
      ...['half: a && left out', 'half: && b left out'],
      ...['field: many left out', 'condition: on turned round'],
      'value: view left empty',
      'condition: on turned round',
      'field: rows left out',
      // A function in a page has no name to be broken by: it is left out as the prop it is.
      ...['field: run left out', 'line: go() left out'],
      'value: list left empty',
    ]);
    const text = `const box = {
  a: one,
  b,
  c:
    three,
  ...four,
};
const [d = one,
  e = two] = box;
const list = (
  <ul>{items.map((i) => i.id)}
  </ul>
);
const none = /a/;`;
    expect(said(text, [1, 8, 10, 12])).toEqual([
      'value: box left empty',
      ...['value: [d = one, e = two] left empty', 'fallback: d = one without its default'],
      'value: list left empty',
    ]);
    expect(said(text, [5])).toEqual(['field: c left out']);
    const at = (line: number) => text.slice(...(breaksOf(text, [line])[0]?.at ?? []));
    expect([at(2), at(4), at(5)]).toEqual(['a: one', 'c:\n    three', 'three']);
    // A part of what they hold is new, and they are not.
    const deep = `const box = {
  a: read(
    one,
  ),
  ...read(
    two,
  ),
};
function go(depth = read(
  three,
), run = () => {}) {}
const list = (
  <ul>
    {items.map((i) => (
      <li key={i.id}>{nameOf(i)}{i.on && <b />}</li>
    ))}
  </ul>
);`;
    expect(said(deep, [3, 6, 10, 15])).toEqual([
      ...['value: one left empty', 'value: two left empty', 'value: three left empty'],
      'half: i.on && left out',
    ]);
    expect(said('function go(run = () => {}) {\n  run();\n}', [1])).toEqual([
      'function: go() does nothing',
    ]);
    expect(said('const all = [/a/, false, b];')).toEqual([
      ...['value: all left empty', 'item: b left out', 'pattern: /a/ matches nothing'],
    ]);
  });

  it('breaks a part of an older statement where it says something', () => {
    const text = `draw(
  !open,
  { id: 1 },
  [id],
  on ? a : b,
  ...rest,
  <Panel />,
  /a+/,
  text,
);
run(first, x
);
state.left += 1;
go(async () => await save(),
  () => void send(),
  () =>
    read(),
);`;
    const at = (...lines: number[]) => said(text, lines);
    expect(at(2)).toEqual(['condition: !open turned round']);
    expect(at(3)).toEqual(['field: id left out']);
    expect(at(4)).toEqual(['item: id left out']);
    expect(at(5)).toEqual(['condition: on turned round']);
    expect(at(6)).toEqual([]);
    expect(at(7)).toEqual([]);
    expect(at(8)).toEqual(['pattern: /a+/ matches nothing']);
    expect(at(9)).toEqual(['value: text left empty']);
    expect(at(11, 12)).toEqual(['line: run(first, x ) left out']);
    expect(at(13)).toEqual(['line: state.left += 1 left out']);
    expect(at(14)).toEqual(['line: go(…) left out', 'line: await save() left out']);
    expect(at(15)).toEqual(['line: void send() left out']);
    expect(at(16)).toEqual([]);
    expect(at(17)).toEqual(['line: read() left out']);
    // The whole of it is new: what stands behind the `=` is no part.
    expect(said('kept =\n  load();')).toEqual(['line: kept = load() left out']);
  });

  it('says what it breaks on one line, cut where it is too long', () => {
    const line = (code: string) => said(code)[0]?.replace(/^\w+: | left out$/g, '');
    const name = (length: number) => 'a'.repeat(length);
    expect(line('save(\n  total,\n);')).toBe('save( total, )');
    // 46 characters are its room.
    expect(line(`${name(40)} += 12;`)).toBe(`${name(40)} += 12`);
    expect(line(`${name(41)} += 12;`)).toBe(`${name(41)} +=…`);
    expect(line(`${name(40)}(four);`)).toBe(`${name(40)}(four)`);
    expect(line(`${name(41)}(four);`)).toBe(`${name(41)}(…)`);
    expect(line(`${name(46)}(total);`)).toBe(`${name(46)}(…)`);
    expect(line(`${name(47)}(total);`)).toBe(`${name(45)}…`);
    expect(line(`void ${name(30)}(total, others);`)).toBe(`${name(30)}(…)`);
    expect(line(`await ${name(30)}(total, others);`)).toBe(`await ${name(30)}(…)`);
    // And 56 for what is given back.
    const given = (code: string) => said(`function a() {\n  return ${code};\n}`, [2])[0];
    expect(given(name(49))).toBe(`value: return ${name(49)} gives nothing`);
    expect(given(name(50))).toBe(`value: return ${name(48)}… gives nothing`);
  });

  it('takes 40 new rows for code, and more for a table', () => {
    const rows = (count: number) =>
      said(
        `const ROWS = [\n${Array.from({ length: count }, (_, i) => `  row${i},`).join('\n')}\n];`,
      );
    expect(rows(40)).toHaveLength(41);
    expect(rows(41)).toEqual(['value: ROWS left empty']);
  });

  it('breaks a list that a hook does not only watch', () => {
    expect(
      said(`const [on] = useState([a, b]);
useList(() => go(), [a], b);
useQuery(() => read(), { every });
const kept = build(() => read(), [a]);`),
    ).toEqual([
      ...['value: [on] left empty', 'item: a left out', 'item: b left out'],
      ...['line: useList(() => go(), [a], b) left out', 'line: go() left out', 'item: a left out'],
      ...['line: useQuery(() => read(), { every }) left out', 'line: read() left out'],
      'field: every left out',
      ...['value: kept left empty', 'function: kept() does nothing', 'item: a left out'],
    ]);
  });

  it('knows a log line by who says it', () => {
    expect(
      said(`await log.info('read');
void console.log('read');
dialog.error('read');
store.time();
console.time('a');
for (const one of all) {
  ctx.log(one);
  ctx.debug(one);
  ctx.info(one);
  ctx.warn(one);
  ctx.trace(one);
}`),
    ).toEqual(["line: dialog.error('read') left out", 'line: store.time() left out']);
  });

  it('takes a flag for one only in the block whose function puts it out', () => {
    // The state of a thing that is given back, not whether it still stands.
    expect(
      said(`function door() {
  let open = true;
  if (open) go();
  return { shut: () => { open = false; } };
}`),
    ).toEqual(
      expect.arrayContaining(['condition: open turned round', 'line: open = false left out']),
    );
    // Nothing puts it out: it says that this is the first time.
    expect(
      said(`effect(() => {
  let first = true;
  if (first) go();
  return () => stop();
});`),
    ).toContain('condition: first turned round');
    const effect = (first: string, more = '') => `const live = ready();
use(live);
effect(() => {
  ${first}
  if (live) go();
  if (!live) return;
  put({ live, on: live, a: a && live }, live);
  draw(
    live,
  );${more}
  return () => {
    live = false;
  };
});`;
    const inside = (first: string, more?: string) => said(effect(first, more));
    expect(inside('let live = true;')).toEqual([
      ...['value: live left empty', 'line: use(live) left out', 'line: effect(…) left out'],
      ...['line: go() left out', 'line: return left out'],
      'line: put({ live, on: live, a: a && live }, live) left out',
      ...['half: a && left out', 'line: draw( live, ) left out'],
    ]);
    // What is given back does something else with it, or puts another out.
    for (const back of ['check(live === false)', 'live = other', 'on = false'])
      expect(
        said(`effect(() => {
  let live = true;
  if (live) go();
  return () => { ${back}; };
});`),
        back,
      ).toContain('condition: live turned round');
    // It is true for another reason, or nothing puts it out.
    for (const first of ['let live = ready();', 'let on = true;'])
      expect(inside(first)).toEqual(
        expect.arrayContaining(['condition: live turned round', 'line: live = false left out']),
      );
    expect(inside('let live = true;', '\n  live = true;')).toContain('line: live = true left out');
  });

  it('leaves as it is written only what a bundler or a framework reads', () => {
    const only = (text: string) => said(text, undefined, 'src/a.ts');
    expect(
      only(`import './globals.css';
import local from 'next/font/local';
import { Inter } from './fonts.js';
export const text = local({ src: FILE });
export const title = Inter({ preload });
function other() {
  const kept = local({ src: FILE });
  return kept;
}`),
    ).toEqual([
      ...['value: title left empty', 'field: preload left out'],
      ...['function: other() does nothing', 'value: kept left empty', 'field: src left out'],
      'value: return kept gives nothing',
    ]);
    expect(
      only(`export const dynamicParams = true;
export const config = { regions: null, runtime: 'edge' };
export const other = { runtime: 'edge' };`),
    ).toEqual(['value: other left empty']);
    expect(only('export const config = { matcher: find() };')).toEqual([
      ...['value: config left empty', 'field: matcher left out'],
    ]);
    expect(only(`import { Card } from '@angular/core';\nconst NONE = [];`)).toEqual([
      'value: NONE left empty',
    ]);
    // Only a file beside this one, and what the bundler gives with it.
    expect(
      only(`const at = new URL(
  \`./\${name}.ts\`,
  import.meta.url
);
const job = new Thing(
  name,
  import.meta.url
);
load(
  new URL('./a.ts', import.meta.url),
  depth,
);`),
    ).toEqual([
      'value: at left empty',
      ...['value: job left empty', 'value: name left empty', 'value: import.meta.url left empty'],
      ...['line: load(…) left out', "value: new URL('./a.ts', import.meta.url) left empty"],
      'value: depth left empty',
    ]);
    // Angular's own calls are its own in a class only.
    expect(only('const size = input(12);')).toEqual(['value: size left empty']);
    expect(only('namespace Shop {\n  export const size = read();\n}')).toEqual([
      'value: size left empty',
    ]);
  });
});

describe('what a break is called (V120)', () => {
  const names = (text: string) => breaksOf(text).map((b) => b.name ?? '');

  it('has the name of the function round it, and none after it', () => {
    expect(names('function a() {\n  go();\n}\ngo();')).toEqual(['a', 'a', '']);
    expect(names('class Shop {\n  constructor() {\n    go();\n  }\n}')).toEqual([
      'Shop.constructor',
    ]);
    expect(names('run = () => go();\nstate.stop = () => go();')).toEqual([
      ...['', 'run', '', 'stop'],
    ]);
    expect(
      names(`const a = (() => go())!;
const b = (() => go()) as Fn;
const c = (() => go()) satisfies Fn;`),
    ).toEqual(['a', 'b', 'c']);
  });

  it('has none where nothing in the code names it', () => {
    expect(names('(() => {\n  go();\n})();')).toEqual(['', '']);
    // The variable has what it gives, not the function.
    expect(names('const kept = (() => go())();')).toEqual(['', '']);
    expect(names('const kept = function () {\n  go();\n}();')).toEqual(['', '']);
    expect(
      names(`const box = { [key]: () => go(), [other]() { go(); } };
class Shop { [key] = () => go(); }
const run = given ?? (() => go());`).filter((name) => name !== ''),
    ).toEqual([]);
    const given = [
      ...['map', 'flatMap', 'filter', 'find', 'findIndex', 'findLast', 'findLastIndex', 'some'],
      ...['every', 'reduce', 'reduceRight', 'forEach', 'sort', 'toSorted', 'then', 'catch'],
      ...['finally', 'from'],
    ];
    for (const method of given)
      expect(names(`const kept = all.${method}((x) => go(x));`), method).toEqual(['', '']);
    // A hook, or a function that wraps one, gives it back under the variable's name.
    expect(names('const kept = useCallback((x) => go(x));')).toEqual(['', 'kept']);
  });

  it('has a key that stays when another break goes, and that no other file has', () => {
    const lines = [
      ...['const f = (x) => go(x)', 'function a(n = 3) {', '  open && go()', '  go()'],
      ...['  return n ?? 3', '}', 'function b() {', '  go()', '  go()', '}'],
    ];
    /** Each break by all that a person reads of it, the second of two as such. */
    const keys = (text: string, path = 'src/a.ts') => {
      const by = new Map<string, string>();
      for (const b of breakFile(path, text, new Set(all(text))).breaks) {
        const as = [b.kind, b.name, b.code, b.said].join();
        by.set(by.has(as) ? `${as} again` : as, b.key);
      }
      return by;
    };
    const whole = keys(lines.join('\n'));
    expect(whole.size).toBe(12);
    expect(new Set(whole.values()).size).toBe(12);
    for (const gone of [0, 2, 3, 4, 7]) {
      const rest = keys(lines.filter((_, i) => i !== gone).join('\n'));
      expect(rest.size, lines[gone]).toBeLessThan(12);
      for (const [as, key] of rest) expect([as, key]).toEqual([as, whole.get(as)]);
    }
    // Of two that differ in their words alone, the second is not the first once that one is gone.
    const without = keys(lines.join('\n').replace('a(n = 3)', 'a(n)'));
    const [kept] = [...without].filter(([as]) => as.startsWith('fallback,'));
    expect(kept).toEqual(['fallback,a,?? 3,left out', whole.get('fallback,a,?? 3,left out')]);
    const same = breaksOf('function a() {\n  go();\n  go();\n  go();\n}').map((b) => b.key);
    expect(new Set(same).size).toBe(4);
    const there = [...keys(lines.join('\n'), 'src/b.ts').values()];
    expect(there.filter((key) => [...whole.values()].includes(key))).toEqual([]);
    // A function that does nothing is the same slip, whatever stands in it.
    const other = keys('const f = (x) => other(x)\nfunction b() {\n  other()\n}');
    for (const name of ['f', 'b']) {
      const as = `function,${name},${name}(),does nothing`;
      expect(other.get(as)).toBe(whole.get(as));
    }
  });
});

describe('what a break is in the file (V120)', () => {
  it('says what a person could have written, for the compiler to judge', () => {
    expect(breaksOf('go();')).toMatchObject([{ path: 'src/a.ts', at: [0, 5], other: '{}' }]);
    const others = breaksOf(`if (a === b || a !== c) stop();
const less = a <= b;
let on = false;
const is = a in b;
const of = a instanceof B;
list([a, b]);`).map((b) => b.other);
    expect(others).toEqual([
      ...['false', 'false', '(a) !== (b)', '(a) === (c)', '{}'],
      '(a) < (b)',
      'on = true',
      ...['!(a in b)', '!(a instanceof B)'],
      ...['{}', '...[]', '...[]'],
    ]);
  });

  it('is put in so that what stands outside stays outside', () => {
    const on = (id: number) => `globalThis.${BREAK_SWITCH}?.(${id})`;
    const text = `const f = () => {
  a > 1 || go()
  go();go();
  return [b]
}`;
    expect(breakFile('src/a.ts', text, new Set(all(text))).text).toBe(`const f = () => {
  if (${on(1)}) return; { if (!${on(2)}) { (${on(3)} ? (false) : ((${on(5)} ? ((a) >= (1)) : (a > 1)))) || (${on(4)} ? (false) : (go())) } }
  { if (!${on(6)}) { go(); } }{ if (!${on(7)}) { go(); } }
  return (${on(8)} ? (undefined) : ([...(${on(9)} ? [] : [b])]))
}`);
  });

  it('has what the breaks need before all else, and nothing round a line that has none', () => {
    const on = (id: number) => `globalThis.${BREAK_SWITCH}?.(${id})`;
    const text = `'use client';
import { b } from './b.js';
b();
function f() {
  b();
}`;
    const { text: rewritten } = breakFile('src/a.ts', text, new Set([3, 4]), { prelude: 'P; ' });
    // The first runs as the file is loaded.
    expect(rewritten).toBe(`'use client';
import { b } from './b.js';
P; { if (!globalThis.${BREAK_SWITCH}?.(1, 1)) { b(); } }
function f() {
  if (${on(2)}) return; b();
}`);
    expect(breakFile('src/a.ts', text, new Set([2]), { prelude: 'P; ' })).toEqual({
      breaks: [],
      text,
    });
  });

  it('keeps a line that begins with a parenthesis now apart from the line before', () => {
    // The statement begins on a line that is not the change's.
    const text = `const all = []
const more = (b) => {
  const c = b
  c
    === 1 || all.push(b)
}
more(1), more(2)`;
    const { text: rewritten, breaks } = breakFile('src/a.js', text, new Set([5]));
    expect(breaks.map((b) => b.said)).toEqual(['left out', 'turned round']);
    expect(runInNewContext(`${rewritten}\nall`) as number[]).toEqual([2]);
    expect(rewritten).toContain('  { (');
  });
});
