import { describe, expect, it } from 'vitest';
import { breakFile, checkPlaces, type BreakEnd, type CodeBreak } from '../src/index.js';

/** A file broken on `lines`, and how each break ended: `end` for it, held for the rest. */
function check(
  text: string,
  end: (b: CodeBreak) => BreakEnd | null,
  {
    path = 'src/a.ts',
    lines,
    partly,
    silent,
    absent,
  }: {
    path?: string;
    lines?: number[];
    partly?: true;
    silent?: true;
    absent?: string[];
  } = {},
) {
  const changed = new Set(lines ?? text.split('\n').map((_, i) => i + 1));
  const { breaks } = breakFile(path, text, changed);
  const ends = new Map(breaks.map((b) => [b.id, end(b) ?? { state: 'held' as const, tests: 1 }]));
  return checkPlaces([{ path, text, lines: changed, breaks }], ends, {
    ...(partly ? { partly } : {}),
    ...(silent ? { silent } : {}),
    ...(absent ? { absent: new Map([[path, absent]]) } : {}),
  });
}
const open = (tests = 3): BreakEnd => ({ state: 'open', tests });
const unrun: BreakEnd = { state: 'unrun', tests: 0 };
const refused: BreakEnd = { state: 'held', tests: 0, refused: true };

const SAVE = `export function save(items: string[], max: number) {
  if (items.length === 0) return;
  if (items.length <= max && ready) {
    write(items);
  }
  done();
}`;

describe('checkPlaces (V120, decisions 1295 and 1304)', () => {
  it('says once that an item of a list goes unnoticed, not of each field in it', () => {
    const text = `export const STEPS = [
  { id: one(), name: first },
  { id: two(), name: second },
];`;
    const { places, lines } = check(text, (b) => (b.code.includes('second') ? open() : null), {
      lines: [3],
    });
    expect(places.map((p) => p.tries.map((t) => `${t.code} ${t.said}`))).toEqual([
      ['{ id: two(), name: second } left out'],
    ]);
    expect(lines).toEqual({ check: 1, held: 0, quiet: 0 });
    const all = check(text, () => open(), { lines: [3] });
    expect(all.places.flatMap((p) => p.tries.map((t) => t.code))).toEqual([
      '{ id: two(), name: second }',
    ]);
  });

  it('has a place for what no test noticed, with its words, its marks and the function round it', () => {
    const { places, lines } = check(SAVE, (b) =>
      b.code === 'items.length <= max &&' ? open() : null,
    );
    expect(places).toEqual([
      {
        id: expect.any(String) as string,
        path: 'src/a.ts',
        name: 'save',
        from: 3,
        to: 3,
        around: [1, 7],
        lines: 1,
        gist: 'items.length <= max',
        tries: [{ code: 'items.length <= max &&', said: 'left out', tests: 3 }],
        marks: [{ line: 3, from: 6, to: 25 }],
        hash: expect.any(String) as string,
      },
    ]);
    // The function's first line and the two `}` have nothing of their own to break.
    expect(lines).toEqual({ check: 1, held: 3, quiet: 3 });
  });

  it('says nothing of a break inside a bigger one that went unnoticed too', () => {
    const { places } = check(SAVE, (b) => (b.kind === 'function' ? open(9) : open(2)));
    expect(places).toHaveLength(1);
    // All of the function is to read; its first line is marked.
    expect(places[0]).toMatchObject({
      name: 'save',
      from: 1,
      to: 7,
      around: [1, 7],
      lines: 5,
      gist: 'save()',
      tries: [{ code: 'save()', said: 'does nothing', tests: 9 }],
      marks: [{ line: 1, from: 0, to: 52 }],
      function: true,
    });
  });

  it('counts all the code of a function no test runs, what the compiler refuses in it too', () => {
    const inIt = (b: CodeBreak) => (b.kind === 'line' ? refused : unrun);
    const { places, lines } = check(SAVE, inIt);
    // Its two `}` alone have nothing to break.
    expect(lines).toEqual({ check: 5, held: 0, quiet: 2 });
    expect(places.map((p) => p.lines)).toEqual([5]);
    // Where a test notices the function, what the compiler refuses is held.
    const noticed = check(SAVE, (b) => (b.kind === 'line' ? refused : null));
    expect(noticed.lines).toEqual({ check: 0, held: 4, quiet: 3 });
  });

  it('leaves out what a test holds in a function that could do nothing', () => {
    const { places, lines } = check(SAVE, (b) =>
      b.kind === 'function' ? open(9) : b.code === 'write(items)' ? refused : null,
    );
    expect(lines).toEqual({ check: 2, held: 3, quiet: 2 });
    expect(places.map((p) => p.lines)).toEqual([2]);
  });

  it('counts no words, tags or brackets as held by what is round them', () => {
    const text = `export function Panel({ items }: Props) {
  // A comment.
  return (
    <section>
      <h2>Some words</h2>
      {items.map((i) => (
        <li key={i.id}>{i.name}</li>
      ))}
      <Save
        onSave={save}
      />
    </section>
  );
}`;
    const { lines } = check(text, () => null, { path: 'src/a.tsx' });
    // `return (`, the list, and what the button does.
    expect(lines).toEqual({ check: 0, held: 3, quiet: 11 });
    // In a longer value what is no page counts: a path given, not the bracket after it.
    const call = 'const all = read(\n  at.path,\n);\nconst one = () => two();';
    expect(check(call, (b) => (b.code === 'at.path' ? open() : null)).lines).toEqual({
      check: 1,
      held: 2,
      quiet: 1,
    });
  });

  it('has each line to check in one place', () => {
    const steps = Array.from({ length: 30 }, (_, i) => `  step${i}(x);`);
    const long = ['function long(x: number) {', ...steps, '}'].join('\n');
    const { places, lines } = check(long, (b) =>
      b.kind === 'function' ? open(9) : b.code === 'step20(x)' ? unrun : open(),
    );
    expect(lines).toEqual({ check: 31, held: 0, quiet: 1 });
    expect(places.map((p) => [p.gist, p.from, p.to, p.lines])).toEqual([
      ['long()', 1, 32, 30],
      ['step20(x)', 22, 22, 1],
    ]);
    // However long, a function nobody notices is shown whole.
    expect(places[0]?.around).toEqual([1, 32]);
  });

  it('keeps the smaller one that no test runs in a bigger one whose tests ran', () => {
    const { places } = check(SAVE, (b) =>
      b.code === '&& ready' ? unrun : b.kind === 'function' ? open(9) : null,
    );
    expect(places.flatMap((p) => p.tries.map((t) => [t.code, t.tests]))).toEqual([
      ['save()', 9],
      ['&& ready', 0],
    ]);
  });

  it('makes breaks of one function within six lines one place, and further ones two', () => {
    const far = `function run() {
  first();
  second();
  // 4
  // 5
  // 6
  // 7
  // 8
  // 9
  // 10
  third();
}`;
    const { places } = check(far, (b) => (b.kind === 'line' ? open() : null));
    expect(places.map((p) => [p.from, p.to, p.gist])).toEqual([
      [2, 3, 'first(), second()'],
      [11, 11, 'third()'],
    ]);
  });

  it('says of each place how many changed lines it stands for, those within it that did not change left out', () => {
    const { places, lines } = check(SAVE, (b) => (b.kind === 'line' ? open() : null), {
      lines: [4, 6],
    });
    expect(places.map((p) => [p.from, p.to, p.lines])).toEqual([[4, 6, 2]]);
    expect(lines.check).toBe(2);
  });

  it('says where only the unit tests had their say', () => {
    const left = (b: CodeBreak) => (b.code === 'items.length <= max &&' ? open() : null);
    expect(check(SAVE, left, { partly: true }).places.map((p) => p.unit)).toEqual([true]);
    expect(check(SAVE, left).places[0]).not.toHaveProperty('unit');
  });

  it('says where tests had no say, and which of them use its file', () => {
    const left = (b: CodeBreak) => (b.code === 'items.length <= max &&' ? open() : null);
    const absent = ['test/db.test.ts'];
    const [heard] = check(SAVE, left).places;
    expect(heard).not.toHaveProperty('silent');
    expect(heard).not.toHaveProperty('absent');
    const [some] = check(SAVE, left, { silent: true }).places;
    expect(some).toMatchObject({ silent: true });
    expect(some).not.toHaveProperty('absent');
    expect(check(SAVE, left, { absent }).places).toMatchObject([{ silent: true, absent }]);
    const script = Array.from({ length: 6 }, (_, i) => `function f${i}() {\n  go(${i});\n}`);
    const [file] = check(script.join('\n'), () => unrun, { absent, partly: true }).places;
    expect(file).toMatchObject({ gist: 'No passing unit test runs this file', file: true, absent });
  });

  it('is one place for a file that no test runs, when it would be many', () => {
    const script = Array.from({ length: 6 }, (_, i) => `function f${i}() {\n  go(${i});\n}`).join(
      '\n',
    );
    const { places, lines } = check(script, () => unrun, { path: 'scripts/go.ts' });
    expect(places).toEqual([
      {
        id: expect.any(String) as string,
        path: 'scripts/go.ts',
        from: 1,
        to: 18,
        around: [1, 18],
        lines: 12,
        gist: 'No test runs this file',
        tries: [],
        marks: [],
        hash: expect.any(String) as string,
        file: true,
      },
    ]);
    expect(lines).toEqual({ check: 12, held: 0, quiet: 6 });
    // The browser tests could not say whether they do.
    const partly = check(script, () => unrun, { path: 'scripts/go.ts', partly: true });
    expect(partly.places.map((p) => [p.gist, p.unit])).toEqual([
      ['No unit test runs this file', true],
    ]);
    // One test that runs a part of it, and it is no whole file any more.
    const some = check(script, (b) => (b.name === 'f0' ? open() : unrun), {
      path: 'scripts/go.ts',
    });
    expect(some.places.map((p) => p.name)).toEqual(['f0', 'f1', 'f2', 'f3', 'f4', 'f5']);
  });

  it('shows the statements round a place in a long function, not the whole of it', () => {
    const long = `function long(x: number) {
${Array.from({ length: 30 }, (_, i) => `  step${i}(x);`).join('\n')}
  if (x > 3) {
    other(x);
  }
  last(x);
}`;
    const { places } = check(long, (b) => (b.code === 'step20(x)' ? open() : null));
    expect(places[0]).toMatchObject({ from: 22, to: 22, around: [21, 23] });
  });

  it('knows a place again when lines moved, and that the code round it changed', () => {
    const pick = (b: CodeBreak) => (b.code === '&& ready' ? open() : null);
    const [before] = check(SAVE, pick).places;
    const [moved] = check(`// A line more.\n${SAVE}`, pick).places;
    expect([moved?.id, moved?.hash]).toEqual([before?.id, before?.hash]);
    const [round] = check(SAVE.replace('done();', 'done(items);'), pick).places;
    expect(round?.id).toBe(before?.id);
    expect(round?.hash).not.toBe(before?.hash);
  });

  it('puts first the file whose place does something, and in it what does over what holds a value', () => {
    const values = `export function value() {\n  return one ?? two;\n}`;
    const acts = `export function act() {\n  const a = read();\n\n\n\n\n\n\n\n  go();\n}`;
    const files = [
      { path: 'src/a.ts', text: values },
      { path: 'src/b.ts', text: acts },
    ];
    let first = 1;
    const broken = files.map(({ path, text }) => {
      const lines = new Set(text.split('\n').map((_, i) => i + 1));
      const { breaks } = breakFile(path, text, lines, { first });
      first += breaks.length;
      return { path, text, lines, breaks };
    });
    const ends = new Map(
      broken.flatMap((f) =>
        f.breaks.map((b) => [
          b.id,
          b.kind === 'function' ? { state: 'held' as const, tests: 1 } : open(),
        ]),
      ),
    );
    const { places } = checkPlaces(broken, ends);
    expect(places.map((p) => p.gist)).toEqual(['go()', 'a', 'one ?? two']);
  });
});
