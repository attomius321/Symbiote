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
