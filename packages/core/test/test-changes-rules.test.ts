import { describe, expect, it } from 'vitest';
import { compareTests, testCases } from '../src/index.js';

// Each rule of `compareTests` (V120, decision 1336) with a case that only this rule gets right: the
// check itself had named them as code that no test holds.

const file = (text: string, path = 'test/a.test.ts') => ({ path, text });
const compare = (base: string, head: string) => compareTests([file(base)], [file(head)]);
type Changes = ReturnType<typeof compareTests>;
/** The differences as one line each: `[-old-]{+new+}`. */
const said = ({ expectations }: Changes) =>
  expectations.map((r) =>
    r.parts
      .map((p) => ({ same: p.text, old: `[-${p.text}-]`, new: `{+${p.text}+}` })[p.kind])
      .join(''),
  );
const test = (body: string) => `it('a', () => { ${body} });`;
/** What a test says once `was` is `is`. */
const now = (was: string, is: string) => said(compare(test(was), test(is)));
const names = (of: readonly { name: string }[]) => of.map(({ name }) => name);

describe('which of the old stands where now', () => {
  it('has each new expectation stand for one old one alone', () => {
    const changes = compare(
      test('expect(list).toEqual([1, 2]); expect(list).toEqual([1, 3]);'),
      test('expect(list).toEqual([1, 4]);'),
    );
    expect(said(changes)).toEqual(['[1, [-2-]{+4+}]', '[-list toEqual [1, 3]-]']);
    expect(changes.expectations.map((row) => row.gone)).toEqual([undefined, true]);
  });

  it('takes the same matcher before another, and what is nearer to the subject', () => {
    expect(now('expect(x).toBe(1);', 'expect(x).toBeGreaterThan(2); expect(x).toBe(2);')).toEqual([
      'x toBe [-1-]{+2+}',
    ]);
    expect(
      now('expect(cart.total()).toBe(3);', 'expect(shop).toBe(3); expect(cart.sum()).toBe(3);'),
    ).toEqual(['cart.[-total-]{+sum+}() toBe 3']);
  });

  it('takes no two for the same that share words in another order, or have no value', () => {
    expect(
      now(
        `expect(one()).toBe('a b c d e f');`,
        `expect(two()).toBe('f e d c b a'); expect(three()).toBe(1);`,
      ),
    ).toEqual([`[-one() toBe 'a b c d e f'-]`]);
    // Whichever of the two finds it on a page.
    expect(now(`expect(page.locator('b')).toBe('x');`, `expect(title).toBe('x');`)).toEqual([]);
    expect(now(`expect(title).toBe('x');`, `expect(page.locator('b')).toBe('x');`)).toEqual([]);
    expect(now(`expect(title).toBe('x');`, `expect(name).toBe('x');`)).toEqual([
      `[-title-]{+name+} toBe 'x'`,
    ]);
    // Of an element of a page the same value may be found another way; without a value nothing says so.
    expect(
      now('expect(dialog).toBeVisible();', `expect(page.getByText('Saved')).toBeVisible();`),
    ).toEqual(['[-dialog toBeVisible-]']);
  });

  it('knows two helpers of one name by their code, and one that moved by its name', () => {
    const block = (app: string, title: string) =>
      `describe('a', () => { const app = ${app}; it('${title}', () => { expect(app.x).toBe(1); }); });\n`;
    const [one, two] = [block('one(1, 2)', 'x'), block('two(3)', 'y')];
    const second = compare(one + two, two);
    expect(names(second.removed)).toEqual(['a › x']);
    expect(second.helpers).toEqual([]);

    const rows = (name: string, last: number) => `const ${name} = () => [1, 2, 3, 4, 5, ${last}];`;
    const moved = (name: string, last: number) =>
      names(
        compareTests([file(rows('rows', 6))], [file(rows(name, last), 'test/b.test.ts')]).helpers,
      );
    expect(moved('rows', 7)).toEqual(['rows']);
    expect(moved('lines', 6)).toEqual([]);
  });

  it('takes two tests and two hooks of one name for the ones in their own file and block', () => {
    const text = test('expect(x).toBe(1);');
    const [a, b] = ['test/a.test.ts', 'test/b.test.ts'];
    const left = compareTests([file(text, a), file(text, b)], [file(text, b)]);
    expect(left.removed).toEqual([{ name: 'a', path: a, line: 1 }]);
    // One of another name in another file is new, however like it.
    const like = text.replace("it('a'", "it('z'").replace('(1)', '(2)');
    expect(names(compareTests([file(text, a)], [file(like, b)]).removed)).toEqual(['a']);
    expect(names(compareTests([file(text, a)], [file(like, a)]).removed)).toEqual([]);
    const block = (name: string, hook = 'beforeEach(() => reset());') =>
      `describe('${name}', () => { ${hook} it('x', () => {}); });\n`;
    const { helpers } = compare(block('one') + block('two'), block('one', '') + block('two'));
    expect(helpers).toEqual([{ name: 'one › beforeEach', path: a, line: 1, gone: true }]);
  });

  it('compares each snapshot with its own: by its file and its name', () => {
    const snap = (...values: string[]) =>
      values.map((value, i) => `exports[\`draws ${i + 1}\`] = \`${value}\`;\n`).join('\n');
    const at = (path: string, text: string) => file(text, `test/__snapshots__/${path}.snap`);
    const changes = compareTests(
      [at('a', snap('<b>one</b>')), at('b', snap('<b>two</b>'))],
      [at('a', snap('<b>one</b>')), at('b', snap('<b>three</b>'))],
    );
    expect(said(changes)).toEqual(['<b>[-two-]{+three+}</b>']);
    expect(changes.expectations[0]?.tests).toEqual([
      { name: 'draws 1', path: 'test/__snapshots__/b.snap', line: 1 },
    ]);
    // Another file's new one of that name is no change of it.
    const other = [at('a', snap()), at('b', snap('<b>three</b>'))];
    expect(compareTests([at('a', snap('<b>one</b>'))], other).expectations).toEqual([]);
    // The first of three taken out: the others are as they were.
    const three = snap('one', 'two\nlines', 'three\nlines');
    const without = three.slice(three.indexOf('exports[`draws 2'));
    expect(compareTests([at('a', three)], [at('a', without)]).expectations).toEqual([]);
    // It leads to the first line that differs, in the third as in the first.
    const lines = [...three.matchAll(/\n/g)].length;
    const lineOf = (was: string, is: string) =>
      compareTests([at('a', three)], [at('a', three.replace(was, is))]).expectations[0]?.tests[0]
        ?.line;
    expect([lineOf('one', '1'), lineOf('two', '2'), lineOf('three', '3')]).toEqual([1, 3, 6]);
    expect(lineOf('three\nlines', 'three\nrows')).toBe(lines);
  });
});

describe('what differs, in words', () => {
  it('sees a value that begins as the old one did, and ends sooner or later', () => {
    expect(now('expect(x).toBe(1);', 'expect(x).toBe(1 + y);')).toEqual(['x toBe 1 {++ y+}']);
    expect(now('expect(x).toBe(1 + y);', 'expect(x).toBe(1);')).toEqual(['x toBe 1 [-+ y-]']);
  });

  it('finds the longest that is the same, and says the rest where it stands', () => {
    const list = (was: string, is: string) =>
      now(`expect(x).toEqual([${was}]);`, `expect(x).toEqual([${is}]);`);
    expect(list('1, 2, 3, 4, 5', '1, 3, 4, 5, 6')).toEqual(['[1, [-2,-] 3, 4, 5{+, 6+}]']);
    expect(list('1, 2, 3', '2, 3, 1')).toEqual(['[[-1,-]2, 3{+, 1+}]']);
    expect(list('5, 1, 2, 1, 6', '7, 1, 8')).toEqual(['[[-5, 1, 2-]{+7+}, 1, [-6-]{+8+}]']);
    // Another first word: what was, what is, and the rest.
    expect(now('expect(x).toEqual(a(1, 2, 3));', 'expect(x).toEqual(b(1, 2, 3));')).toEqual([
      '[-a-]{+b+}(1, 2, 3)',
    ]);
    // Of what a short one is expected, both where that is another too.
    expect(now('expect(one()).toBe(a.b);', 'expect(two()).toBe(a.c);')).toEqual([
      '[-one-]{+two+}() toBe a.[-b-]{+c+}',
    ]);
    // The white space before it goes with what stays.
    expect(
      now(`expect(x).toBe('one, two and three');`, `expect(x).toBe('one more and three');`),
    ).toEqual([`'one[-, two-]{+ more+} and three'`]);
    // Brackets on lines of their own are no difference, and leave no space.
    expect(list('\n  1,\n  2,\n  3,\n', '\n  1,\n  2,\n  4,\n')).toEqual(['[1, 2, [-3-]{+4+}]']);
  });

  it('says two differences as one where signs alone stand between them', () => {
    expect(
      now(
        'expect(dot).toHaveClass(/tone-working/);',
        `expect(dot).toHaveAttribute('data-tone', 'run');`,
      ),
    ).toEqual([`[-toHaveClass /tone-working/-]{+toHaveAttribute 'data-tone', 'run'+}`]);
    expect(now('expect(at(1, 2, 3)).toBe(a.b);', 'expect(at(1, 2, 3)).toBe(c.d);')).toEqual([
      'at(1, 2, 3) toBe [-a.b-]{+c.d+}',
    ]);
    // Three are one as they are, whatever stands between them.
    expect(now(`expect(x).toBe("a's b.");`, `expect(x).toBe('a’s b.');`)).toEqual([
      `[-"a's b."-]{+'a’s b.'+}`,
    ]);
    // A word between them says where one is.
    expect(now('expect(x).toEqual([1, 2, 3]);', 'expect(x).toEqual([4, 2, 5]);')).toEqual([
      '[[-1-]{+4+}, 2, [-3-]{+5+}]',
    ]);
  });

  it('says of any two lists what stands in each, no word lost', () => {
    let seed = 7;
    const next = (n: number) => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed % n;
    };
    const listOf = () => `[${Array.from({ length: next(8) }, () => next(5)).join(', ')}]`;
    const plain = (text: string) => text.replaceAll(' ', '');
    for (let i = 0; i < 300; i++) {
      const [was, is] = [listOf(), listOf()];
      const [row] = compare(
        test(`expect(x).toEqual(${was});`),
        test(`expect(x).toEqual(${is});`),
      ).expectations;
      if (was === is) {
        expect(row).toBeUndefined();
        continue;
      }
      const sideOf = (kind: 'old' | 'new') =>
        plain(
          (row?.parts ?? [])
            .filter((part) => part.kind === 'same' || part.kind === kind)
            .map((part) => part.text)
            .join(''),
        ).replace(/^xtoEqual/, '');
      expect([sideOf('old'), sideOf('new')], `${was} ${is}`).toEqual([plain(was), plain(is)]);
    }
  });

  it('cuts what is the same, near a difference, and what is another only where it is long', () => {
    const words = (n: number, from = 1) =>
      Array.from({ length: n }, (_, i) => `w${from + i}`).join(' ');
    const text = (was: string, is: string) => {
      const [row = ''] = now(`expect(x).toBe('${was}');`, `expect(x).toBe('${is}');`);
      return row;
    };
    // Another value of 30 words has all of them; one of 60 its ends.
    expect(text(words(30), words(30, 101))).toBe(`'[-${words(30)}-]{+${words(30, 101)}+}'`);
    // Where nothing is the same at its beginning, it has its end too.
    const sum = (n: number, sign: string) =>
      Array.from({ length: n }, (_, i) => `n${i + 1}`).join(sign);
    expect(now(`expect(x).toBe(${sum(30, ' + ')});`, 'expect(x).toBe(none);')).toEqual([
      `[-${sum(10, ' + ')} + … ${sum(30, ' + ').slice(sum(20, ' + ').length + 1)}-]{+none+}`,
    ]);
    expect(text(words(60), words(2, 101))).toBe(
      `'[-${words(20)} … ${words(20, 41)}-]{+${words(2, 101)}+}'`,
    );
    // Nine words of what is the same stand on each side, and between two differences up to 18.
    const round = (before: number, between: number, after: number) => {
      const of = (a: string, b: string) =>
        [words(before), a, words(between, 101), b, words(after, 201)].join(' ');
      return text(of('old', 'older'), of('new', 'newer'));
    };
    // With the quote at each end, eight words are nine.
    expect(round(8, 18, 8)).toBe(
      `'${words(8)} [-old-]{+new+} ${words(18, 101)} [-older-]{+newer+} ${words(8, 201)}'`,
    );
    expect(round(9, 19, 9)).toBe(
      `… ${words(9)} [-old-]{+new+} ${words(9, 101)} … ${words(9, 111)} [-older-]{+newer+} ` +
        `${words(9, 201)} …`,
    );
  });

  it('says a very long list that is another at its ends, and does not take long', () => {
    const list = (from: number) => Array.from({ length: 1000 }, (_, i) => from + i).join(', ');
    const started = performance.now();
    const [row] = now(`expect(x).toEqual([${list(0)}]);`, `expect(x).toEqual([${list(5000)}]);`);
    expect(row).toBe(
      '[[-0, 1, 2, 3, 4, 5, 6, 7, 8, 9, … 990, 991, 992, 993, 994, 995, 996, 997, 998, 999-]' +
        '{+5000, 5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008, 5009, … ' +
        '5990, 5991, 5992, 5993, 5994, 5995, 5996, 5997, 5998, 5999+}]',
    );
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('what counts as an expectation', () => {
  it('is the project’s own check without a word more, and how many a test makes', () => {
    expect(now('open(); expectNoErrors();', 'open();')).toEqual(['[-expectNoErrors-]']);
    expect(now('expect.assertions(3); run();', 'expect.assertions(2); run();')).toEqual([
      'assertions [-3-]{+2+}',
    ]);
    expect(now('expect.hasAssertions(); run();', 'run();')).toEqual(['[-hasAssertions-]']);
    expect(now(`run(); expect.unreachable('ran');`, 'run();')).toEqual([`[-unreachable 'ran'-]`]);
    expect(now('expect.fail();', 'expect.any(Number);')).toEqual(['[-fail-]']);
    expect(now('job.fail(1);', 'job.fail(2);')).toEqual([]);
    // One of several in an object, by its name there.
    expect(now('expectRows.sorted(list, 1);', 'expectRows.sorted(list, 2);')).toEqual([
      'list expectRows sorted [-1-]{+2+}',
    ]);
    // Handed on, it is called elsewhere: its name alone expects nothing.
    const { steps, expectations } = compare(test('all.forEach(expectRow);'), test('all.some(ok);'));
    expect([names(steps), expectations]).toEqual([['a'], []]);
  });

  it('is what `assert` and `assert.equal` say, and what a type is', () => {
    expect(now('assert(total === 3);', 'assert(total === 4);')).toEqual([
      'assert total === [-3-]{+4+}',
    ]);
    expect(now('assert.equal(total, 3);', 'assert.equal(total, 4);')).toEqual([
      'total equal [-3-]{+4+}',
    ]);
    expect(
      now('expectTypeOf(n).toEqualTypeOf<A>();', 'expectTypeOf(n).toEqualTypeOf<B>();'),
    ).toEqual(['n toEqualTypeOf [-A-]{+B+}']);
    expect(
      now('expectTypeOf<Row>().toEqualTypeOf<A>();', 'expectTypeOf<Line>().toEqualTypeOf<A>();'),
    ).toEqual(['[-Row-]{+Line+} toEqualTypeOf A']);
  });

  it('is each value a matcher takes, but for how long it waits', () => {
    expect(
      now(`expect(o).toHaveProperty('n', size);`, `expect(o).toHaveProperty('n', other);`),
    ).toEqual([`'n', [-size-]{+other+}`]);
    expect(now('expect(o).toPass(3, WAIT);', 'expect(o).toPass(3, LONG_WAIT);')).toEqual([]);
  });

  it('is the outer table of a table in a table, as the inner one', () => {
    const tables = (outer: string, inner: string) =>
      `describe.each([${outer}])('%s', (a) => { it.each([${inner}])('%s', (b) => { ok(a, b); }); });`;
    expect(said(compare(tables('1, 2', '3, 4'), tables('1, 5', '3, 4')))).toEqual([
      '[1, [-2-]{+5+}]',
    ]);
    expect(said(compare(tables('1, 2', '3, 4'), tables('1, 2', '3, 5')))).toEqual([
      '[3, [-4-]{+5+}]',
    ]);
    expect(said(compare(`it.each([1])('%s', () => {});`, `it.each([2])('%s', () => {});`))).toEqual(
      ['[[-1-]{+2+}]'],
    );
    expect(
      said(compare(`it.for([1, 2])('%s', () => {});`, `it.for([1, 3])('%s', () => {});`)),
    ).toEqual(['[1, [-2-]{+3+}]']);
  });
});

describe('what switches a test off, and what does not', () => {
  it('is not what it calls besides: a step, a slower clock, a note', () => {
    const offs = (code: string) => testCases('test/a.test.ts', code).map((t) => t.off);
    for (const call of [
      'test.slow();',
      'test.setTimeout(9_000);',
      `test.step('opens', () => {});`,
      `context.annotate('slow');`,
    ])
      expect(offs(`test('a', (context) => { ${call} expect(1).toBe(1); });`), call).toEqual([
        undefined,
      ]);
    expect(offs(`test.fail('a', () => {});`)).toEqual(['always']);
    expect(offs(`test('a', () => { test.fail(); });`)).toEqual(['always']);
  });
});

describe('what tests share', () => {
  it('is found wherever it stands beside them: in a block, under a condition, in a loop', () => {
    const helpers = (round: (hook: string) => string) =>
      names(
        compare(
          `${round('beforeEach(() => reset(1));')}\nit('a', () => {});`,
          `${round('beforeEach(() => reset(2));')}\nit('a', () => {});`,
        ).helpers,
      );
    for (const round of [
      (hook: string) => hook,
      (hook: string) => `{ ${hook} }`,
      (hook: string) => `if (isCI) { ${hook} } else { other(); }`,
      (hook: string) => `for (const name of all) { ${hook} }`,
      (hook: string) => `await ${hook}`,
    ])
      expect(helpers(round), round('')).toEqual(['beforeEach']);
  });
});

describe('what bends an older test from outside its own code', () => {
  const file = (head: string, call = "it('a', () => { expect(total(1)).toBe(3); });") =>
    `import { expect, it } from 'vitest';\n${head}\n${call}`;
  const helpers = (was: string, is: string, moved: Record<string, string> = {}) =>
    compareTests(
      [{ path: 'test/a.test.ts', text: file(was) }],
      [{ path: 'test/a.test.ts', text: file(is) }],
      new Map(Object.entries(moved)),
    ).helpers;

  it('is what it imports, taken from elsewhere or by another name', () => {
    const own = `import { total } from '../src/cart.js';`;
    expect(helpers(own, `import { total } from './fake-cart.js';`)).toEqual([
      { name: 'total', path: 'test/a.test.ts', line: 2 },
    ]);
    const others = [
      `import { fake as total } from '../src/cart.js';`,
      `import total from '../src/cart.js';`,
      `import * as total from '../src/cart.js';`,
      `import { total } from '@shop/cart';`,
      // One that hides it.
      `import { total as real } from '../src/cart.js';\nconst total = () => 3;`,
    ];
    for (const other of others) expect(names(helpers(own, other)), other).toEqual(['total']);
    for (const [was, is] of [
      [`import { total } from '@shop/cart';`, `import { total } from '@fake/cart';`],
      [`import total from '../src/cart.js';`, `import total from '../src/fake.js';`],
      [`import * as total from '../src/cart.js';`, `import * as total from '../src/fake.js';`],
    ] as const)
      expect(names(helpers(was, is)), was).toEqual(['total']);
    // One that acts by itself, new or gone.
    expect(names(helpers(own, `${own}\nimport './fakes.js';`))).toEqual(['import fakes.js']);
    expect(helpers(`${own}\nimport './setup.js';`, own)).toEqual([
      { name: 'import setup.js', path: 'test/a.test.ts', line: 3, gone: true },
    ]);
    expect(names(helpers(`import './setup.js';`, `import './fakes/setup.js';`))).toEqual([
      'import setup.js',
    ]);
  });

  it('is no helper that went into a file of its own, but what is another there', () => {
    const rows = (last: number) => `const rows = () => [1, 2, 3, 4, 5, ${last}];`;
    const parted = (last: number) =>
      compareTests(
        [{ path: 'test/a.test.ts', text: file(rows(6)) }],
        [
          { path: 'test/a.test.ts', text: file(`import { rows } from './rows.js';`) },
          { path: 'test/rows.ts', text: `export ${rows(last)}` },
        ],
      ).helpers;
    expect(parted(6)).toEqual([]);
    expect(parted(7)).toEqual([{ name: 'rows', path: 'test/rows.ts', line: 1 }]);
    // One that stayed is that one, whatever is like it elsewhere.
    const stays = { path: 'test/a.test.ts', text: file(rows(7)) };
    const copy = { path: 'test/0.ts', text: rows(8) };
    const old = { path: 'test/a.test.ts', text: file(rows(6)) };
    expect(compareTests([old], [copy, stays]).helpers).toEqual([
      { name: 'rows', path: 'test/a.test.ts', line: 2 },
    ]);
    // Found nowhere, it comes from elsewhere.
    expect(helpers(rows(6), `import { rows } from '../src/rows.js';`)).toEqual([
      { name: 'rows', path: 'test/a.test.ts', line: 2 },
    ]);
  });

  it('is no import more, no type, and none of the same file written another way', () => {
    const own = `import { total } from '../src/cart.js';`;
    for (const same of [
      `import { total, tax } from '../src/cart.js';`,
      `import { tax } from '../src/tax.js';\n${own}`,
      `import { total } from '../src/cart.ts';`,
      `import { total } from '../src/cart';`,
      `import { total } from '../src/cart/index.js';`,
      `import { total as total } from '../src/cart.js';`,
    ])
      expect(helpers(own, same), same).toEqual([]);
    expect(
      helpers(
        `import type { Cart } from '../src/cart.js';\nimport { type Row } from '../src/a.js';`,
        `import type { Cart } from '../src/types.js';\nimport { type Row } from '../src/b.js';`,
      ),
    ).toEqual([]);
    // The file moved, and is the same one.
    const now = `import { total } from '../src/shop/cart.js';`;
    expect(helpers(own, now, { 'src/shop/cart.ts': 'src/cart.ts' })).toEqual([]);
    expect(names(helpers(own, now))).toEqual(['total']);
    // So did the test.
    const text = file(own);
    const there = text.replace('../src/cart.js', '../../src/cart.js');
    const move = { path: 'test/unit/a.test.ts', text: there, from: 'test/a.test.ts' };
    expect(compareTests([{ path: 'test/a.test.ts', text }], [move]).helpers).toEqual([]);
    // Another file's import of the same name is another one.
    const other = { path: 'test/b.test.ts', text: file(now).replace("it('a'", "it('b'") };
    expect(compareTests([{ path: 'test/a.test.ts', text }], [other]).helpers).toEqual([]);
  });

  it('is an option that switches it off, or its block', () => {
    const offs = (code: string) => testCases('test/a.test.ts', code).map((t) => t.off);
    for (const [option, off] of [
      ['{ skip: true }', 'always'],
      ['{ todo: true }', 'always'],
      ['{ fails: true }', 'always'],
      ['{ skip: isCI }', 'sometimes'],
      ['{ skip }', 'sometimes'],
      ['{ retry: 2, skip: true }', 'always'],
    ] as const) {
      expect(offs(`it('a', ${option}, () => {});`), option).toEqual([off]);
      expect(offs(`it('a', () => {}, ${option});`), option).toEqual([off]);
      expect(offs(`describe('b', ${option}, () => { it('a', () => {}); });`), option).toEqual([
        off,
      ]);
    }
    for (const option of ['{ skip: false }', '{ only: true }', '{ retry: 2 }', '{ ...options }'])
      expect(offs(`it('a', ${option}, () => {});`), option).toEqual([undefined]);
    const changes = compare(
      test('expect(x).toBe(1);'),
      `it('a', { skip: true }, () => { expect(x).toBe(1); });`,
    );
    expect([names(changes.off), changes.steps]).toEqual([['a'], []]);
  });

  it('is another test or a block with `only`, new or not', () => {
    const base = `describe('b', () => { it('a', () => { x(); }); });\nit('c', () => { y(); });`;
    const alone = (head: string, was = base) => compare(was, head).only;
    const here = { path: 'test/a.test.ts' };
    expect(alone(base.replace("it('c'", "it.only('c'"))).toEqual([{ name: 'c', line: 2, ...here }]);
    for (const only of ["describe.only('b', ", "describe('b', { only: true }, "])
      expect(alone(base.replace("describe('b', ", only)), only).toEqual([
        { name: 'b', line: 1, ...here },
      ]);
    expect(alone(`${base}\nit.only('n', () => {});`)).toEqual([{ name: 'n', line: 3, ...here }]);
    expect(names(alone(`${base}\ndescribe.only('n', () => { it('m', () => {}); });`))).toEqual([
      'n',
    ]);
    const had = base.replace("it('c'", "it.only('c'");
    expect(alone(had, had)).toEqual([]);
    expect(alone(base.replace("it('a', ", "it('a', { only: false }, "))).toEqual([]);
    expect(alone(base, had)).toEqual([]);
    // Another file's of that name is its own.
    const [a, b] = ['test/a.test.ts', 'test/b.test.ts'].map((path) => (text: string) => ({
      path,
      text,
    }));
    expect(compareTests([a!(had), b!(base)], [a!(base), b!(had)]).only).toEqual([
      { name: 'c', path: 'test/b.test.ts', line: 2 },
    ]);
    // It had one, and has two.
    expect(names(alone(had.replace("it('a'", "it.only('a'"), had))).toEqual(['b › a']);
    // The one that runs is not off, and nothing else is said of it.
    const { off, steps } = compare(base, had);
    expect([off, steps]).toEqual([[], []]);
  });

  it('is any other option, of it or of its block', () => {
    const body = '() => { expect(x).toBe(1); }';
    const steps = (was: string, is: string) => names(compare(was, is).steps);
    expect(steps(`it('a', ${body});`, `it('a', { retry: 5 }, ${body});`)).toEqual(['a']);
    expect(steps(`it('a', { retry: 1 }, ${body});`, `it('a', { retry: 5 }, ${body});`)).toEqual([
      'a',
    ]);
    // Older ways to write how long it may take say no more than that.
    expect(steps(`it('a', ${body});`, `it('a', ${body}, 9_000);`)).toEqual([]);
    expect(steps(`it('a', ${body});`, `it('a', { timeout: 9_000 }, ${body});`)).toEqual([]);
    expect(steps(`it('a', ${body});`, `it('a', { skip: false }, ${body});`)).toEqual([]);
    const block = (options: string) => `describe('b', ${options}() => { it('a', ${body}); });`;
    expect(compare(block(''), block('{ retry: 5 }, ')).helpers).toEqual([
      { name: 'b › options', path: 'test/a.test.ts', line: 1 },
    ]);
    expect(compare(block('{ retry: 5 }, '), block('')).helpers).toEqual([
      { name: 'b › options', path: 'test/a.test.ts', line: 1, gone: true },
    ]);
    expect(compare(block(''), block('{ timeout: 9_000 }, ')).helpers).toEqual([]);
  });

  it('is what an enum stands for', () => {
    expect(names(helpers('enum Size { small = 1 }', 'enum Size { small = 2 }'))).toEqual(['Size']);
  });

  it('is its file, when that has no test’s name any more', () => {
    const text = test('expect(x).toBe(1);');
    const move = (to: string) =>
      names(
        compareTests(
          [{ path: 'test/a.test.ts', text }],
          [{ path: to, text, from: 'test/a.test.ts' }],
        ).renamed,
      );
    expect(move('test/a.skip.ts')).toEqual(['a']);
    expect(move('test/a.test.off.ts')).toEqual(['a']);
    for (const to of ['test/b.test.ts', 'src/a.spec.tsx', 'test/a.test.mts'])
      expect(move(to), to).toEqual([]);
    // It had none before.
    expect(
      compareTests([{ path: 'test/a.ts', text }], [{ path: 'test/b.ts', text, from: 'test/a.ts' }])
        .renamed,
    ).toEqual([]);
  });
});
