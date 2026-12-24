// The small rules of checkPlaces (V120, decisions 1295 and 1304), a few lines of code for each: what
// counts as held, what is one place, what is shown round it, and in which order.
import { describe, expect, it } from 'vitest';
import {
  breakFile,
  checkPlaces,
  type BreakEnd,
  type BreakKind,
  type CodeBreak,
} from '../src/index.js';

interface Changed {
  path?: string;
  text: string;
  lines?: number[];
}
const allLines = (text: string) => text.split('\n').map((_, i) => i + 1);

/** The places of a change's files: `end` for a break that is not held by a test. */
function check(
  files: readonly Changed[],
  end: (b: CodeBreak) => BreakEnd | undefined,
  options?: Parameters<typeof checkPlaces>[2],
) {
  let first = 1;
  const broken = files.map(({ path = 'src/a.tsx', text, lines = allLines(text) }) => {
    const { breaks } = breakFile(path, text, new Set(lines), { first });
    first += breaks.length;
    return { path, text, lines: new Set(lines), breaks };
  });
  const ends = new Map(
    broken.flatMap(({ breaks }) =>
      breaks.map((b) => [b.id, end(b) ?? { state: 'held' as const, tests: 1 }] as const),
    ),
  );
  return checkPlaces(broken, ends, options);
}
const open: BreakEnd = { state: 'open', tests: 3 };
const unrun: BreakEnd = { state: 'unrun', tests: 0 };
/** The breaks that no test noticed, by their code. */
const left =
  (...code: string[]) =>
  (b: CodeBreak) =>
    code.includes(b.code) ? open : undefined;
/** What each place says was tried. */
const tried = (text: string, end: (b: CodeBreak) => BreakEnd | undefined) =>
  check([{ text }], end).places.map((p) => p.tries.map((t) => `${t.code} ${t.said}`));
/** `count` lines that do something each. */
const steps = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => `  step${from + i}(x);`);

describe('which lines a break holds (V120)', () => {
  /** The lines held, of the whole text changed: a line held is one less in the count without it. */
  const held = (text: string) => {
    const { lines } = check([{ text }], () => undefined);
    const own = allLines(text).filter((line) => {
      const { breaks } = breakFile('src/a.tsx', text, new Set(allLines(text)));
      const rest = allLines(text).filter((l) => l !== line);
      const ends = new Map(breaks.map((b) => [b.id, { state: 'held' as const, tests: 1 }]));
      const file = { path: 'src/a.tsx', text, breaks };
      const of = (changed: number[]) =>
        checkPlaces([{ ...file, lines: new Set(changed) }], ends).lines.held;
      return of(rest) < of(allLines(text));
    });
    expect(own).toHaveLength(lines.held);
    return own;
  };

  it('holds the code inside it that has no break of its own', () => {
    expect(
      held(`const box = {
  name: 'Some words',
  // A comment.
  kind: read<
    Shape
  >(one),
};`),
    ).toEqual([1, 2, 4, 6]);
  });

  it('holds to its last line, and none after it', () => {
    expect(held(`const a = read(\n  'One',\n  'Two');\nexport default a;`)).toEqual([1, 2, 3]);
    expect(
      held(`run(() => {
  let kept;
  type Shape = string;
  interface Box {
    a: Shape;
  }
});`),
    ).toEqual([1, 2]);
  });

  it('holds no line that has a bracket, a sign or an empty block alone', () => {
    expect(
      held(`start(
  (
    one,
  ) => {
    try {
      go(one);
    } catch {
      // Nothing to say.
    }
  },
  two
    ? 'Some words'
    : 'Other words',
);`),
    ).toEqual([1, 3, 6, 11, 12, 13]);
  });

  it('holds in a page what stands beside it, not what is in a tag of its own', () => {
    expect(
      held(`const view = (
  <>
    {/* A comment. */}
    <ul>
      {items.map((i) => (
        <li>
          {i.name}
        </li>
      ))}
    </ul>
    <Save
      more={
        two
      }
    />
    Some words
  </>
);`),
    ).toEqual([1, 5, 12, 13]);
    // In a tag of its own, whichever it is; and nothing but its end on the last line.
    expect(
      held(`const view = (
  <ul>
    {items.map((i) => (
      <Save
        name={'Some words'}
      />
    ))} Some words
    {items.map((i) => (
      <>
        {'Some words'}
      </>
    ))} {/* A comment. */}
    <>{items.map((i) => (
      i.name
    ))}</>
    <b>{items.map((i) => (
      i.name
    ))}</b>
  </ul>
);`),
    ).toEqual([1, 3, 8, 13, 14, 16, 17]);
    expect(held(`const all = [\n  <b>\n    {'Some words'}\n  </b>,\n];`)).toEqual([1, 2]);
    // Of two on one line, the one beside it.
    expect(
      held(`const view = (
  <p>
    {list(
      'Some words', <b>{name}</b>,
      <b>{name}</b>, 'Some words',
      <b>{name}</b>,
      (i) => i,
    )}
  </p>
);`),
    ).toEqual([1, 3, 4, 5, 7]);
  });
});

describe('what is one place (V120)', () => {
  it('says only the bigger of two that went unnoticed, where that one holds it', () => {
    for (const [text, bigger, smaller] of [
      ['a && go();', 'a && go() left out', 'a && left out'],
      ['a && go()', 'a && go() left out', '&& go() left out'],
      ['go(b > c);', 'go(b > c) left out', 'b > c with >= for >'],
      ['const a = b && c(d > e)', '&& c(d > e) left out', 'd > e with >= for >'],
      ['run({ a: b(c > d) });', 'a left out', 'c > d with >= for >'],
      ['const a = [b(c > d)];', 'b(c > d) left out', 'c > d with >= for >'],
    ] as const) {
      const words = (b: CodeBreak) => `${b.code} ${b.said}`;
      const both = (b: CodeBreak) => words(b) === bigger || words(b) === smaller;
      expect(tried(text, (b) => (both(b) ? open : undefined))).toEqual([[bigger]]);
      // It was there to say.
      expect(tried(text, (b) => (words(b) === smaller ? open : undefined))).toEqual([[smaller]]);
    }
  });

  it('says both where the one does not say the other', () => {
    // Another value in place of a missing one is not that value itself.
    expect(tried('const a = b ?? c(d > e);', left('?? c(d > e)', 'd > e'))).toEqual([
      ['?? c(d > e) left out', 'd > e with >= for >'],
    ]);
    // The same code left out, and turned round.
    expect(tried('const a = b || c === d;', left('|| c === d', 'c === d'))).toEqual([
      ['|| c === d left out', 'c === d turned round'],
    ]);
  });

  it('says what no test runs in what tests do run, but in a line of its own', () => {
    const inside = (kind: BreakKind) => (b: CodeBreak) => (b.kind === kind ? open : unrun);
    expect(tried('function a() {\n  go(b ?? c);\n}', inside('function'))).toEqual([
      ['a() does nothing', 'go(b ?? c) left out'],
    ]);
    expect(tried('go(b ?? c);', inside('line'))).toEqual([['go(b ?? c) left out']]);
    // None runs either.
    expect(tried('function a() {\n  go(b ?? c);\n}', () => unrun)).toEqual([['a() does nothing']]);
  });

  it('says what was tried in the order of the code', () => {
    const text = 'const all = (one > two) && three;';
    expect(tried(text, left('&& three', 'one > two'))).toEqual([
      ['one > two with >= for >', '&& three left out'],
    ]);
  });

  it('takes those six lines apart together, and those seven apart not', () => {
    const apart = (count: number) => `const a = one;${'\n'.repeat(count)}const b = two;`;
    const values = left('a', 'b');
    expect(check([{ text: apart(6) }], values).places.map((p) => [p.from, p.to])).toEqual([[1, 7]]);
    expect(check([{ text: apart(7) }], values).places.map((p) => [p.from, p.to])).toEqual([
      [1, 1],
      [8, 8],
    ]);
  });

  it('counts a line for the smaller of two places that share it', () => {
    // A function ends on the line on which a longer one begins, far down in the file.
    const text = `${'\n'.repeat(40)}function a() {
  go();
} function b() {
  one();
  two();
  three();
}`;
    const { places, lines } = check([{ text }], () => unrun);
    expect(lines.check).toBe(places.reduce((sum, p) => sum + p.lines, 0));
    expect(places.map((p) => [p.name, p.from, p.to, p.lines])).toEqual([
      ['a', 41, 43, 3],
      ['b', 43, 47, 3],
    ]);
  });

  it('is one place for a file with more than three that no test runs', () => {
    const file = (count: number) =>
      Array.from({ length: count }, (_, i) => `function f${i}() {\n  go(${i});\n}`).join('\n');
    const three = check([{ text: file(3) }], () => unrun).places;
    expect(three.map((p) => p.gist)).toEqual(['f0()', 'f1()', 'f2()']);
    const four = check([{ text: file(4) }], () => unrun).places;
    expect(four.map((p) => [p.gist, p.from, p.to])).toEqual([['No test runs this file', 1, 12]]);
    const silent = check([{ text: file(4) }], () => unrun, { silent: true }).places;
    expect(silent.map((p) => p.gist)).toEqual(['No passing test runs this file']);
    // By its changed lines: in whichever order they come, and no other.
    const of = (text: string, lines = allLines(text), path = 'src/a.ts') =>
      check([{ path, text, lines }], () => unrun).places[0];
    const text = `// One.\n${file(5)}\n// Two.`;
    const lines = [2, 3, 5, 6, 8, 9, 11, 12, 14, 15];
    const [some, turned] = [of(text, lines), of(text, lines.toReversed())];
    expect(some).toMatchObject({ from: 2, to: 15, around: [2, 15] });
    expect(turned).toEqual(some);
    expect(of(text.replace('Two', 'Three'), lines)?.hash).toBe(some?.hash);
    expect(of(text.replace('go(1)', 'go(9)'), lines)?.hash).not.toBe(some?.hash);
    expect(of(text, lines, 'src/b.ts')?.id).not.toBe(some?.id);
  });
});

describe('what a place says and shows (V120)', () => {
  const placeOf = (text: string, ...code: string[]) => {
    const { places } = check([{ text }], left(...code));
    expect(places).toHaveLength(1);
    return places[0];
  };

  it('has the gist of what was tried, without the sign before it', () => {
    const gist = (text: string, code: string) => placeOf(text, code)?.gist;
    expect(gist('if (!open) go();', '!open')).toBe('open');
    expect(gist('const a = (b || c) && d;', '(b || c) &&')).toBe('b || c');
    expect(gist('const a = b ?? c;', '?? c')).toBe('c');
    expect(gist('function a() {\n  return b;\n}', 'return b')).toBe('b');
    expect(gist('await go();', 'await go()')).toBe('go()');
    expect(gist('const a = b || !c;', '|| !c')).toBe('c');
    expect(gist('go(a, b);', 'go(a, b)')).toBe('go(a, b)');
  });

  it('marks its code on every line that has some', () => {
    const text = `const a = 1;
  run(one,

    two);`;
    expect(placeOf(text, 'run(one, two)')?.marks).toEqual([
      { line: 2, from: 2, to: 10 },
      { line: 4, from: 4, to: 9 },
    ]);
  });

  it('is another once a line that it shows is another', () => {
    const text = ['function a(x) {', ...steps(5), '}', 'const other = 1;'].join('\n');
    const hash = (from = text) => placeOf(from, 'step3(x)')?.hash;
    expect(hash(text.replace('a(x) {', 'a(x, y) {'))).not.toBe(hash());
    expect(hash(text.replace('other = 1', 'other = 2'))).toBe(hash());
  });

  it('shows a function of 21 lines whole, and of a longer one the lines beside', () => {
    const long = (count: number) => ['function a(x) {', ...steps(count), '}'].join('\n');
    expect(placeOf(long(19), 'step9(x)')?.around).toEqual([1, 21]);
    expect(placeOf(long(20), 'step9(x)')?.around).toEqual([9, 11]);
    expect(placeOf(long(20), 'step1(x)')?.around).toEqual([2, 3]);
    expect(placeOf(long(20), 'step20(x)')?.around).toEqual([20, 21]);
  });

  it('shows whole a function that has a name, or that something with a name holds', () => {
    const body = `${steps(5).join('\n')}\n`;
    for (const [head, tail] of [
      ['class A {\n  constructor(x) {\n', '}\n}'],
      ['class A {\n  run(x) {\n', '}\n}'],
      ['class A {\n  run = (x) => {\n', '};\n}'],
      ['const box = {\n  run: (x) => {\n', '},\n};'],
      ['const box =\n  (x) => {\n', '};'],
    ] as const)
      expect(placeOf(head + body + tail, 'step3(x)')?.around, head).toEqual([2, 8]);
    expect(placeOf(`const kept = (x) => {\n${body}};`, 'step3(x)')?.around).toEqual([1, 7]);
    // Another one inside it, before the place or after it, is not the one.
    const f = '  const f = () => {\n    go();\n  };\n';
    for (const text of [f + body, body + f])
      expect(placeOf(`function a(x) {\n${text}}`, 'step3(x)')?.around).toEqual([1, 10]);
    // Nobody notices when it does nothing: it alone.
    const three = ['a', 'b', 'c'].map((name) => `function ${name}() {\n  go${name}();\n}`);
    expect(placeOf(three.join('\n'), 'b()')?.around).toEqual([4, 6]);
    // Of one that is given to a call, the lines beside.
    expect(placeOf(`run(\n  (x) => {\n${body}});`, 'step3(x)')?.around).toEqual([4, 6]);
    // What has a name and is no function.
    const list = `const box = [\n  one,\n  two,\n];\nconst next = 1;`;
    expect(placeOf(list, 'one')?.around).toEqual([1, 5]);
    // Two functions of one name, close to each other: neither is the whole of it.
    const two = `const a = [\n  { run() { one(); } },\n  { run() { two(); } },\n];\nconst b = 1;`;
    expect(placeOf(two, 'one()', 'two()')).toMatchObject({ from: 2, to: 3, around: [1, 5] });
  });

  it('shows the statements of the block, or the case, that holds all of it', () => {
    const within = (...lines: string[]) =>
      ['function a(x) {', ...steps(20), ...lines, '}'].join('\n');
    const block = within('  if (x) {', ...steps(4, 31), '  }', '  last(x);');
    expect(placeOf(block, 'step32(x)')?.around).toEqual([23, 25]);
    expect(placeOf(block, 'step34(x)')?.around).toEqual([25, 26]);
    // It goes on after the block: the block, and what stands beside it.
    expect(placeOf(block, 'step34(x)', 'last(x)')?.around).toEqual([21, 28]);
    const cases = within('  switch (x) {', '  case 1:', ...steps(3, 31), '  default:', '  }');
    expect(placeOf(cases, 'step32(x)')?.around).toEqual([24, 26]);
  });

  it('shows a statement before of four lines and one after of six, no longer ones', () => {
    const tall = (name: string, height: number) =>
      height === 1 ? [`${name}();`] : [`${name}(`, ...steps(height - 2).map(() => '  1,'), ');'];
    const around = (before: number, after: number) => {
      const text = [...tall('before', before), 'const it = one;', ...tall('after', after)].join(
        '\n',
      );
      return placeOf(text, 'it')?.around;
    };
    expect(around(4, 6)).toEqual([1, 11]);
    expect(around(5, 6)).toEqual([6, 12]);
    expect(around(4, 7)).toEqual([1, 5]);
  });

  it('cuts a statement of more than 27 lines, seven round the place', () => {
    const table = (count: number) =>
      ['const box = {', ...steps(count).map((_, i) => `  a${i + 1}: b${i + 1},`), '};'].join('\n');
    expect(placeOf(table(25), 'a12')?.around).toEqual([1, 27]);
    expect(placeOf(table(26), 'a12')?.around).toEqual([6, 20]);
    expect(placeOf(table(26), 'a2')?.around).toEqual([1, 10]);
    expect(placeOf(table(26), 'a25')?.around).toEqual([19, 28]);
  });
});

describe('the order of the places (V120)', () => {
  it('puts what does something first, then what decides, then what holds a value', () => {
    const kinds: Record<BreakKind, string> = {
      value: 'const a = b;',
      field: 'run({ a: b });',
      fallback: 'const a = b ?? c;',
      item: 'const a = [b];',
      condition: 'if (a) go();',
      half: 'const a = b && c;',
      limit: 'const a = b > c;',
      sum: 'const a = b - c;',
      pattern: 'const a = /b/;',
      function: 'function a() {\n  go();\n}',
      line: 'go();',
    };
    // Their names say the opposite, but for those that are equal.
    const files = Object.entries(kinds).map(([kind, text], i) => ({
      path: `src/${String.fromCharCode(97 + i)}-${kind}.ts`,
      text,
    }));
    const { places } = check(files.toReversed(), (b) =>
      b.path.includes(`-${b.kind}.`) ? open : undefined,
    );
    expect(places.map((p) => p.path.replace(/^src\/.-|\.ts$/g, ''))).toEqual([
      ...['function', 'line'],
      ...['condition', 'half', 'limit', 'sum', 'pattern'],
      ...['value', 'field', 'fallback', 'item'],
    ]);
    expect(new Set(places.map((p) => p.id)).size).toBe(11);
  });

  it('has a file by its best place, then by how many it has, then by its name', () => {
    const values = (count: number) =>
      Array.from({ length: count }, (_, i) => `const a${i} = one;`).join('\n'.repeat(8));
    const order = (...files: [path: string, text: string][]) =>
      check(
        files.map(([path, text]) => ({ path, text })),
        (b) => (path(b) || b.kind === 'function' ? unrun : open),
      ).places.map((p) => p.path);
    const path = (b: CodeBreak) => b.path.includes('unrun');
    expect(order(['b.ts', values(1)], ['a.ts', values(1)])).toEqual(['a.ts', 'b.ts']);
    expect(order(['a.ts', values(1)], ['b.ts', values(2)])).toEqual(['b.ts', 'b.ts', 'a.ts']);
    expect(order(['a.ts', values(3)], ['b.ts', 'go();'])).toEqual(['b.ts', 'a.ts', 'a.ts', 'a.ts']);
    // A file that no test runs is read first.
    const files = [
      { path: 'a.ts', text: 'if (a) go();' },
      { path: 'unrun.ts', text: values(4) },
    ];
    const whole = check(files, (b) =>
      path(b) ? unrun : b.kind === 'condition' ? open : undefined,
    );
    expect(whole.places.map((p) => p.path)).toEqual(['unrun.ts', 'a.ts']);
    const both = [
      { path: 'c-unrun.ts', text: values(4) },
      { path: 'b-unrun.ts', text: values(4) },
    ];
    expect(check(both, () => unrun).places.map((p) => p.path)).toEqual([
      'b-unrun.ts',
      'c-unrun.ts',
    ]);
    // Over 15 places the fullest file is.
    expect(order(['a.ts', values(14)], ['b.ts', 'go();'])[0]).toBe('b.ts');
    expect(order(['a.ts', values(15)], ['b.ts', 'go();'])[0]).toBe('a.ts');
  });
});
