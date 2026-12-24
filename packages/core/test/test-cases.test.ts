import { describe, expect, it } from 'vitest';
import { compareTests, ownTestLines, testCases, type TestSource } from '../src/index.js';

const file = (text: string, path = 'test/a.test.ts') => ({ path, text });
/** One file before and after. */
const compare = (base: string, head: string) => compareTests([file(base)], [file(head)]);
const names = (tests: readonly { name: string }[]) => tests.map((t) => t.name);
/** The differences as one line each: `[-old-]{+new+}`. */
const said = (rows: ReturnType<typeof compare>['expectations']) =>
  rows.map((r) =>
    r.parts
      .map((p) => ({ same: p.text, old: `[-${p.text}-]`, new: `{+${p.text}+}` })[p.kind])
      .join(''),
  );

describe('testCases (V120)', () => {
  it('reads each test with the blocks round it, its lines, and whether it runs', () => {
    const tests = testCases(
      'test/a.test.ts',
      `describe('a list', () => {
  it('is empty', () => {
    expect(list()).toEqual([]);
  });
  describe('sorted', () => {
    it.each([1, 2])('by %s', (n) => {
      expect(n).toBe(n);
    });
    it.skip('later', () => {});
    it.todo('never');
  });
});
test.describe('a page', () => {
  test('opens', async ({ page }) => {
    await expect(page).toHaveTitle('Symbiote');
  });
  test('is slow', async () => {
    test.fixme();
  });
  test('needs Linux', async () => {
    test.skip(process.platform !== 'linux');
  });
});
describe.skip('off', () => {
  it(\`says \${word}\`, () => {});
});`,
    );
    expect(tests.map((t) => [t.name, t.line, t.end, t.off])).toEqual([
      ['a list › is empty', 2, 4, undefined],
      ['a list › sorted › by %s', 6, 8, undefined],
      ['a list › sorted › later', 9, 9, 'always'],
      ['a list › sorted › never', 10, 10, 'always'],
      ['a page › opens', 14, 16, undefined],
      ['a page › is slow', 17, 19, 'always'],
      ['a page › needs Linux', 20, 22, 'sometimes'],
      ['off › says ${word}', 25, 25, 'always'],
    ]);
  });

  it('knows a test by what it calls, and the ways to switch one off', () => {
    const tests = testCases(
      'test/a.test.ts',
      `suite(add, function () {
  it('adds', function () { expect(add(1, 2)).toBe(3); });
  it(\`has a title
      of two lines\`, () => expect(1).toBe(1));
  it('has none');
  it(name, () => {});
  /a/.test('no test');
  run('no test', () => {});
});
it.fails('fails', () => {});
it.skipIf(isCI)('here', () => {});
it.runIf(isCI)('there', () => {});
it('stops', (context) => { context.skip('No network.'); });
it('stops there', ({ task }, info) => { info.skip(isCI); });
it('reads on', () => { reader.skip(); expect(reader.at).toBe(1); });
describe('in one browser', () => {
  test.skip(({ browserName }) => browserName !== 'chromium');
  test('opens', () => {});
});
describe.only('the one', () => { it('runs', () => {}); });
describe.skip('not now', () => { it.skipIf(isCI)('here', () => {}); });`,
    );
    expect(tests.map((t) => [t.name, t.off])).toEqual([
      ['add › adds', undefined],
      ['add › has a title of two lines', undefined],
      ['fails', 'always'],
      ['here', 'sometimes'],
      ['there', 'sometimes'],
      ['stops', 'always'],
      ['stops there', 'sometimes'],
      ['reads on', undefined],
      ['in one browser › opens', 'sometimes'],
      ['the one › runs', undefined],
      ['not now › here', 'always'],
    ]);
  });
});

describe('ownTestLines (V120)', () => {
  it('finds the tests that stand in a file of the code', () => {
    const text = `export const add = (a: number, b: number) => a + b;
if (import.meta.env.DEV) console.log(add(1, 2));

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;
  it('adds', () => { expect(add(1, 2)).toBe(3); });
}
if (import.meta.vitest !== undefined)
  import.meta.vitest.it('is there', () => {});
export const last = 1;
`;
    expect([...ownTestLines('src/add.ts', text)]).toEqual([4, 5, 6, 7, 8, 9]);
    expect(testCases('src/add.ts', text).map((t) => t.name)).toEqual(['adds']);
  });

  it('finds none in other code, nor in words about them', () => {
    const text = `// See import.meta.vitest.
if (import.meta.hot) import.meta.hot.accept();
`;
    expect(ownTestLines('src/a.ts', text).size).toBe(0);
  });
});

describe('compareTests (V120, decision 1307)', () => {
  it('finds new and removed tests, and none in one that moved or has another title', () => {
    const base = `it('stays', () => { expect(a()).toBe(1); });
it('goes', () => { expect(b()).toBe(2); expect(b2()).toBe(3); });
it('has a name', () => { expect(c()).toBe(3); });
it('moves', () => { expect(d()).toBe(4); });`;
    const head = `it('stays', () => { expect(a()).toBe(1); });
it('has another name', () => { expect(c()).toBe(3); });
it('comes', () => { render(page, { theme: 'dark' }); });`;
    const found = compareTests(
      [file(base)],
      [file(head), file(`it('moves', () => { expect(d()).toBe(4); });`, 'test/b.test.ts')],
    );
    expect(names(found.fresh)).toEqual(['comes']);
    expect(found.fresh).toMatchObject([{ path: 'test/a.test.ts', line: 3, end: 3 }]);
    expect(found.removed).toEqual([{ name: 'goes', path: 'test/a.test.ts', line: 2 }]);
    expect(found.expectations).toEqual([]);
  });

  it('finds a test again by its name first, in its own file before another', () => {
    const works = (value: number) => `it('works', () => { expect(a).toBe(${value}); });`;
    const [a, b] = ['test/a.test.ts', 'test/b.test.ts'];
    // The first file's is gone; the other's is as it was.
    const gone = compareTests([file(works(1), a), file(works(2), b)], [file(works(2), b)]);
    expect([gone.removed.map((t) => t.path), gone.expectations]).toEqual([[a], []]);
    // It moved, and expects something else there.
    const moved = compareTests([file(works(1), a)], [file(works(2), b)]);
    expect(said(moved.expectations)).toEqual(['a toBe [-1-]{+2+}']);
    // It moved, under another name.
    const code = '() => { expect(sum(1, 2)).toBe(3); }';
    const named = compareTests(
      [file(`it('adds', ${code});`, a)],
      [file(`it('sums', ${code});`, b)],
    );
    expect([named.fresh, named.removed]).toEqual([[], []]);
    // The file was renamed: its tests are looked for in the old one.
    const renamed: TestSource = {
      path: b,
      from: a,
      text: `it('sums up', ${code.replace('3', '4')});`,
    };
    const under = compareTests([file(`it('adds', ${code});`, a)], [renamed]);
    expect(said(under.expectations)).toEqual(['sum(1, 2) toBe [-3-]{+4+}']);
    // Another file's test that is only like it is not the same.
    const like = compareTests(
      [file(`it('adds', ${code});`, a)],
      [{ ...renamed, from: 'test/c.ts' }],
    );
    expect([names(like.fresh), names(like.removed)]).toEqual([['sums up'], ['adds']]);
  });

  it('takes no two tests for the same that share little, or have no code', () => {
    const calls = (count: number) => `() => { ${'go();'.repeat(count)} }`;
    const found = compare(`it('one', ${calls(1)});`, `it('two', ${calls(6)});`);
    expect([names(found.fresh), names(found.removed)]).toEqual([['two'], ['one']]);
    const planned = compare(`it.todo('one');`, `it.todo('two');`);
    expect([names(planned.fresh), names(planned.removed)]).toEqual([['two'], ['one']]);
  });

  it('takes a test with another title and nearly the same code for the same test', () => {
    const found = compare(
      `it('saves one', () => { const s = store(); s.save(1); expect(s.all()).toEqual([1]); });`,
      `it('saves one twice', () => { const s = store(); s.save(1); s.save(1); expect(s.all()).toEqual([1, 1]); });`,
    );
    expect([found.fresh, found.removed]).toEqual([[], []]);
    expect(said(found.expectations)).toEqual(['[1{+, 1+}]']);
  });

  it('finds tests switched off: skipped, or left out by another one’s only', () => {
    const base = `it('a', () => { expect(1).toBe(1); });\nit('b', () => {});\nit.skip('c', () => {});`;
    const head = `it.skip('a', () => { expect(1).toBe(1); });\nit.only('b', () => {});\nit.skip('c', () => {});`;
    expect(names(compare(base, head).off)).toEqual(['a', 'b']);
    const now = (was: string, is: string) =>
      names(compare(`${was}('a', () => {});`, `${is}('a', () => {});`).off);
    expect(now('it', 'it.fails')).toEqual(['a']);
    // Not everywhere is news too, and where it was off before nothing is.
    expect(now('it', 'it.skipIf(isCI)')).toEqual(['a']);
    expect(now('it.skipIf(isCI)', 'it.skip')).toEqual(['a']);
    expect(now('it.skip', 'it.skipIf(isCI)')).toEqual([]);
    expect(now('it.only', 'it.only')).toEqual([]);
    expect(now('it.skip', 'it')).toEqual([]);
  });

  it('says what an older test expects now, in the words that differ', () => {
    const base = `it('says it', () => {
  // As it was.
  expect(words(1)).toBe('Started again after 1 check');
  expect(list).toEqual([
    'a',
    'b',
  ]);
});`;
    const head = `it('says it', () => {
  expect(words(1)).toBe('Went on after 1 check');
  expect(list).toEqual(['a', 'b']);
});`;
    const [row, ...rest] = compare(base, head).expectations;
    expect(rest).toEqual([]);
    expect(said(row ? [row] : [])).toEqual([`'[-Started again-]{+Went on+} after 1 check'`]);
    expect(row?.tests).toEqual([{ name: 'says it', path: 'test/a.test.ts', line: 1 }]);
  });

  it('puts the same difference of many tests in one row, the one with most tests first', () => {
    const tests = (word: string, other: string) =>
      `it('one', () => { expect(a).toBe('${other}'); });
it('two', () => { expect(b).toHaveText('In ${word} mode, now'); });
it('three', () => { expect(c).toEqual({ line: 'Ask', mode: '${word}' }); });`;
    const { expectations } = compare(tests('Ask', 'x1'), tests('Auto', 'y2'));
    expect(expectations.map((e) => [names(e.tests), said([e])[0]])).toEqual([
      [['two', 'three'], `'In [-Ask-]{+Auto+} mode, now'`],
      [['one'], `a toBe '[-x1-]{+y2+}'`],
    ]);
    // In the shortest of them.
    const short = compare(
      tests('Ask', 'x').replace('In Ask mode', 'Ask'),
      tests('Auto', 'x').replace('In Auto mode', 'Auto'),
    );
    expect(said(short.expectations)).toEqual([`'[-Ask-]{+Auto+}, now'`]);
    const turned = (word: string) => tests(word, 'x').replace(/^.*\n(.*)\n(.*)$/, '$2\n$1');
    expect(said(compare(turned('Ask'), turned('Auto')).expectations)).toEqual([
      `'In [-Ask-]{+Auto+} mode, now'`,
    ]);
  });

  it('keeps two differences apart that are not the same', () => {
    const two = (one: string, other: string) =>
      `it('one', () => { expect(a).toBe(${one}); });\nit('two', () => { expect(b).toBe(${other}); });`;
    const rows = (base: string, head: string) =>
      compare(base, head).expectations.map((e) => [names(e.tests)[0], said([e])[0]]);
    expect(rows(two(`'Done'`, `'Sure'`), two(`'Done!'`, `'Sure?'`))).toEqual([
      ['one', `a toBe 'Done{+!+}'`],
      ['two', `b toBe 'Sure{+?+}'`],
    ]);
    expect(rows(two(`'Save'`, `'save'`), two(`'save'`, `'Save'`))).toEqual([
      ['one', `a toBe '[-Save-]{+save+}'`],
      ['two', `b toBe '[-save-]{+Save+}'`],
    ]);
    // A word more in a list is one difference, whichever side its comma is on.
    expect(rows(two('[1]', '[2]'), two('[0, 1]', '[2, 0]'))).toEqual([['one', '[{+0,+} 1]']]);
  });

  it('sees a matcher turned round, with or without a value', () => {
    const base = `it('a', () => { expect(box).toBeVisible(); expect(n).toBe(3); expect(gone).toBeNull(); });`;
    const head = `it('a', () => { expect(box).toBeHidden(); expect(n).not.toBe(3); expect(gone).toBeNull(); });`;
    expect(said(compare(base, head).expectations)).toEqual([
      'box [-toBeVisible-]{+toBeHidden+}',
      'n {+not+} toBe 3',
    ]);
    const looser = compare(
      `it('a', () => { expect(n).toBe(3); expect(on).to.be.true; assert.equal(m, 4); });`,
      `it('a', () => { expect(n).toBeDefined(); expect(on).to.be.false; assert.equal(m, 5); });`,
    );
    expect(said(looser.expectations)).toEqual([
      'n [-toBe 3-]{+toBeDefined+}',
      'on to be [-true-]{+false+}',
      'm equal [-4-]{+5+}',
    ]);
  });

  it('reads what a test expects, not what else it calls nor how long it waits', () => {
    const base = `it('a', () => {
  click(page).at(1);
  expect.soft(one).toEqual({});
  expect(two).toBe(OLD);
  expect(three).toBe(3, 'why');
  expect(four).toBe(4, { timeout: 1 });
  expect(five).toSatisfy((x) => { expect(x).toBe(5); });
  assert(six);
});`;
    const head = `it('a', () => {
  click(page).at(2);
  expect.soft(one).toEqual({ a: 1 });
  expect(two).toBe(NEW);
  expect(three).toBe(3, 'how');
  expect(four).toBe(4, LONG);
  expect(five).toSatisfy((x) => { expect(x).toBe(6); });
  assert(seven);
});`;
    expect(said(compare(base, head).expectations)).toEqual([
      '{ {+a: 1+} }',
      'two toBe [-OLD-]{+NEW+}',
      `3, '[-why-]{+how+}'`,
      '… => { expect(x).toBe([-5-]{+6+}); }',
      'assert [-six-]{+seven+}',
    ]);
  });

  it('reads the checks a project makes itself, and those of types', () => {
    const one = (code: string) => `it('a', () => { ${code} });`;
    const row = (was: string, is: string) => said(compare(one(was), one(is)).expectations);
    expect(row('expectRows(page, 3)', 'expectRows(page, 2)')).toEqual([
      'page expectRows [-3-]{+2+}',
    ]);
    expect(row('assertOpen(door)', 'open(door)')).toEqual(['[-door assertOpen-]']);
    expect(row('assert(n === 3)', 'assert(n === 4)')).toEqual(['assert n === [-3-]{+4+}']);
    expect(row('assertion(3); expected(1)', 'assertion(4); expected(2)')).toEqual([]);
    const types = (type: string) => `expectTypeOf(n).toEqualTypeOf<${type}>()`;
    expect(row(types('number'), types('string'))).toEqual(['n toEqualTypeOf [-number-]{+string+}']);
  });

  it('says what an older test asks now, where it still expects the same', () => {
    const args = 'expect(args.slice(5)).toEqual({ writable: true, session: one, thread: two });';
    const one = (code: string) => `it('a', () => { ${code} });`;
    expect(said(compare(one(args), one(args.replace('5', '6'))).expectations)).toEqual([
      'args.slice([-5-]{+6+}) toEqual { writable: true, session: …',
    ]);
    // Of another thing, with what is asked of it said another way.
    expect(
      said(
        compare(
          one(`expect(a).toEqual([1, 2, 3, 4])`),
          one(`expect(b).toStrictEqual([1, 2, 3, 4])`),
        ).expectations,
      ),
    ).toEqual(['[-toEqual-]{+toStrictEqual+} [1, 2, 3, 4]']);
    // It is not the news that 5 is expected no more.
    const both = compare(
      `${one(args)}\nit('b', () => { expect(n).toBe(5); });`,
      `${one(args.replace('5', '6'))}\nit('b', () => { expect(n).toBe(6); });`,
    );
    expect(said(both.expectations)).toEqual([
      'args.slice([-5-]{+6+}) toEqual { writable: true, session: …',
      'n toBe [-5-]{+6+}',
    ]);
    // Found another way in a page, it is the same.
    for (const [was, is] of [
      [`expect(row).toHaveText('Save')`, `expect(line).toHaveText('Save')`],
      [
        `expect(await row.locator('b').count()).toBe(1)`,
        `expect(await row.locator('i').count()).toBe(1)`,
      ],
      [
        `expect(screen.getByText('A').id).toBe('a')`,
        `expect(screen.getByTestId('a').id).toBe('a')`,
      ],
    ] as const)
      expect(compare(one(was), one(is)).expectations).toEqual([]);
  });

  it('pairs what is expected of the same first, each once', () => {
    const one = (...codes: string[]) => `it('a', () => { ${codes.join('; ')} });`;
    const rows = (base: string, head: string) =>
      compare(base, head).expectations.map((e) => `${e.gone ? 'gone ' : ''}${said([e])[0]}`);
    expect(
      rows(
        one('expect(a).toBe(1)', 'expect(b).toBe(2)'),
        one('expect(b).toBe(1)', 'expect(a).toBe(2)'),
      ),
    ).toEqual(['a toBe [-1-]{+2+}', 'b toBe [-2-]{+1+}']);
    // Of one said twice before and once now, one is gone.
    expect(rows(one('expect(a).toBe(1)', 'expect(a).toBe(1)'), one('expect(a).toBe(1)'))).toEqual([
      'gone [-a toBe 1-]',
    ]);
    expect(
      rows(
        one('expect(a).toBeVisible()', 'expect(b).toBeVisible()'),
        one('expect(a).toBeVisible()'),
      ),
    ).toEqual(['gone [-b toBeVisible-]']);
    // Of several, the likest.
    const long = (...words: string[]) => `'${words.join(' ')}'`;
    expect(
      rows(
        one(`expect(a).toBe(${long('one', 'two', 'three', 'four', 'five')})`),
        one(
          `expect(b).toBe(${long('one', 'two', 'three', 'x', 'y')})`,
          `expect(c).toBe(${long('one', 'two', 'three', 'four', 'x')})`,
        ),
      ),
    ).toEqual([`'one two three four [-five-]{+x+}'`]);
    // One that is like none is gone.
    expect(rows(one('expect(a).toBe(1)'), one('expect(b).toBe(2)'))).toEqual(['gone [-a toBe 1-]']);
  });

  it('says what differs in the cases of a table, and no word of more cases', () => {
    const each = (cases: string, on = 'it') =>
      `${on}.each(${cases})('adds %i', (a, b) => { expect(add(a)).toBe(b); });`;
    expect(said(compare(each('[[1, 2], [2, 3]]'), each('[[1, 2], [2, 4]]')).expectations)).toEqual([
      '… [1, 2], [2, [-3-]{+4+}]]',
    ]);
    expect(
      compare(each('[[1, 2], [2, 3]]'), each('[[1, 2], [2, 3], [3, 4]]')).expectations,
    ).toEqual([]);
    expect(said(compare(each('[[1, 2], [2, 3]]'), each('[[1, 2]]')).expectations)).toEqual([
      '[[1, 2][-, [2, 3]-]]',
    ]);
    const words = (value: number) =>
      `test.each\`a | b\n  \${1} | \${${value}}\`('adds', ({ a, b }) => { expect(add(a)).toBe(b); });`;
    expect(said(compare(words(2), words(3)).expectations)).toEqual(['… | b ${1} | ${[-2-]{+3+}}`']);
    // A block's is every test's in it.
    const block = (value: number) =>
      `describe.each([[1, ${value}]])('of %i', (a, b) => {
  it('adds', () => { expect(add(a)).toBe(b); });
  it('takes', () => { expect(take(b)).toBe(a); });
});`;
    const [row, ...rest] = compare(block(2), block(3)).expectations;
    expect([names(row?.tests ?? []), rest]).toEqual([['of %i › adds', 'of %i › takes'], []]);
    // A loop round tests has one too.
    const loop = (value: number, head = 'for (const [a, b] of [[1, 2], [2, VALUE]])') =>
      `${head.replace('VALUE', `${value}`)} { it('adds', () => { expect(add(a)).toBe(b); }); }`;
    expect(said(compare(loop(3), loop(4)).expectations)).toEqual(['… [1, 2], [2, [-3-]{+4+}]]']);
    const each2 = (value: number) =>
      `[[1, 2], [2, ${value}]].forEach(([a, b]) => { it('adds', () => { expect(add(a)).toBe(b); }); });`;
    expect(said(compare(each2(3), each2(4)).expectations)).toEqual(['… [1, 2], [2, [-3-]{+4+}]]']);
    // What a condition says is no case.
    expect(
      compare(`it.skipIf(isCI)('a', () => {});`, `it.skipIf(isMac)('a', () => {});`).expectations,
    ).toEqual([]);
  });

  it('names older tests that do something else now and expect the same', () => {
    const test = (code: string) => `it('a', () => { ${code} expect(cart.size).toBe(1); });`;
    const steps = (was: string, is: string) => names(compare(test(was), test(is)).steps);
    expect(steps('cart.add(tea);', 'cart.add(tea); cart.pay();')).toEqual(['a']);
    // Laid out another way, or with another comment, it is as it was.
    expect(steps('cart.add(tea);', '// Tea.\n  cart.add(\n    tea,\n  );')).toEqual([]);
    const other = test('cart.add(tea);').replace('toBe(1)', 'toBe(2)');
    // It says what it expects now, or that it is off.
    expect(names(compare(test('cart.pay();'), other).steps)).toEqual([]);
    const off = compare(test('cart.pay();'), test('').replace('it(', 'it.skip('));
    expect([names(off.steps), names(off.off)]).toEqual([[], ['a']]);
  });

  it('names what older tests share that is another one now', () => {
    const file = (code: string) => `import { it, vi } from 'vitest';
${code}
it('a', () => { expect(total(PRICES)).toBe(3); });`;
    const helpers = (was: string, is: string) =>
      compare(file(was), file(is)).helpers.map((h) => [
        h.name,
        h.line,
        ...(h.gone ? ['gone'] : []),
      ]);
    expect(helpers('const PRICES = [1, 2];', 'const PRICES = [3];')).toEqual([['PRICES', 2]]);
    expect(helpers('const PRICES = [1, 2];', 'const PRICES = [\n  1,\n  2,\n];')).toEqual([]);
    expect(helpers('function cart() {}', 'function cart() { return 1; }')).toEqual([['cart', 2]]);
    expect(helpers('class Page { open() {} }', 'class Page { open(a) {} }')).toEqual([['Page', 2]]);
    expect(helpers('export default { a: 1 };', 'export default { a: 2 };')).toEqual([
      ['default', 2],
    ]);
    expect(helpers("process.env.TZ = 'UTC';", "process.env.TZ = 'CET';")).toEqual([
      ['process.env.TZ', 2],
    ]);
    // A new hook or mock acts on the tests that were there, a new helper on none of them.
    expect(helpers('', "vi.mock('../src/pay', () => ({ pay: () => true }));")).toEqual([
      ['vi.mock ../src/pay', 2],
    ]);
    expect(helpers('', 'const NEW = 1;\nfunction made() {}\nclass Made {}')).toEqual([]);
    expect(helpers('beforeEach(() => { reset(); });', '')).toEqual([['beforeEach', 2, 'gone']]);
    expect(helpers('made(1).run(2);', 'made(2).run(2);')).toEqual([['made', 2]]);
    expect(helpers('const OLD = 1;', '')).toEqual([]);
    // An import is none, nor a type.
    expect(helpers("import a from 'a';\ntype A = 1;", "import a from 'b';\ntype A = 2;")).toEqual(
      [],
    );
    // A new test file has no older tests; one that went takes its hooks with it.
    const hook = [{ path: 'test/b.test.ts', text: 'beforeEach(() => {});' }];
    expect([compareTests([], hook).helpers, compareTests(hook, []).helpers]).toEqual([[], []]);
  });

  it('tells what tests share apart by its block, and finds it again in another file', () => {
    const blocks = (first: string, second: string) =>
      `describe('one', () => { const app = ${first}; it('a', () => {}); });
describe('two', () => { const app = ${second}; it('b', () => {}); });`;
    const moved = compare(blocks('make(1)', 'make(2)'), `${blocks('make(3)', 'make(2)')}`);
    expect(names(moved.helpers)).toEqual(['one › app']);
    // Two of one name: the one that is as it was is the same.
    const hooks = (...codes: string[]) =>
      codes.map((c) => `beforeEach(() => { ${c} });`).join('\n');
    const both = compare(hooks('a();', 'b();'), hooks('b();', 'c();'));
    expect(both.helpers).toEqual([{ name: 'beforeEach', path: 'test/a.test.ts', line: 2 }]);
    const [a, b] = ['test/a.ts', 'test/b.ts'];
    const code = (n: number) => `export function open(page) { page.goto('/'); page.wait(${n}); }`;
    const away = compareTests([file(code(1), a)], [file(code(2), b)]);
    expect(away.helpers).toEqual([{ name: 'open', path: b, line: 1 }]);
    const another = compareTests([file(code(1), a)], [file('export function open() {}', b)]);
    expect(another.helpers).toEqual([]);
  });

  it('looks into what makes tests: no helper, but for what stands in it', () => {
    const made = (value: number, wait: number) => `function runs(name) {
  const wait = ${wait};
  describe(name, () => {
    beforeEach(() => { sleep(wait); });
    it('adds', () => { expect(add(1)).toBe(${value}); });
  });
}
runs('fast');`;
    const { expectations, helpers } = compare(made(2, 1), made(3, 9));
    expect(expectations.map((e) => [names(e.tests), said([e])])).toEqual([
      [['name › adds'], ['add(1) toBe [-2-]{+3+}']],
    ]);
    expect(helpers.map((h) => h.name)).toEqual(['wait']);
    const looped = (value: number) => `for (const mode of MODES) {
  const size = ${value};
  it('adds', () => {});
}`;
    expect(compare(looped(1), looped(2)).helpers.map((h) => h.name)).toEqual(['size']);
  });

  it('says what a shared check expects now, and nothing of the code beside its own tests', () => {
    const helper = (value: number) =>
      `export async function openCart(page) { await expect(page.rows).toHaveLength(${value}); }`;
    const { expectations, helpers } = compareTests(
      [file(helper(1), 'e2e/cart.ts')],
      [file(helper(2), 'e2e/cart.ts')],
    );
    expect(said(expectations)).toEqual(['page.rows toHaveLength [-1-]{+2+}']);
    expect(expectations[0]?.tests).toEqual([{ name: 'openCart', path: 'e2e/cart.ts', line: 1 }]);
    expect(helpers).toEqual([]);
    const own = (code: number, shared: number) => `export const add = ${code};
if (import.meta.vitest) {
  const { it } = import.meta.vitest;
  const list = [${shared}];
  it('adds', () => {});
}`;
    const found = compareTests([file(own(1, 1), 'src/a.ts')], [file(own(2, 2), 'src/a.ts')]);
    expect(found.helpers).toEqual([{ name: 'list', path: 'src/a.ts', line: 4 }]);
  });

  it('says what differs in a snapshot, and no word of new ones or of those that went', () => {
    const snap = (value: string, more = '') => ({
      path: 'src/__snapshots__/a.test.ts.snap',
      text: `// Vitest Snapshot v1\n\nexports[\`a list > says \\\`it\\\` 1\`] = \`
{
  "id": 1,
  "name": "${value}",
}
\`;\n${more}`,
    });
    const other = '\nexports[`b 1`] = `"b"`;\n';
    const { expectations, fresh, removed } = compareTests([snap('old', other)], [snap('new')]);
    expect([fresh, removed]).toEqual([[], []]);
    expect(said(expectations)).toEqual(['… ": 1, "name": "[-old-]{+new+}", }']);
    expect(expectations[0]?.tests).toEqual([
      { name: 'a list › says \\`it\\` 1', path: 'src/__snapshots__/a.test.ts.snap', line: 6 },
    ]);
    expect(compareTests([snap('old')], [snap('old', other)]).expectations).toEqual([]);
    // One that a test names is a file of its own.
    const page = (words: string) => ({ path: 'e2e/a.spec.ts-snapshots/page.txt', text: words });
    const found = compareTests([page('One.\nTwo.\n')], [page('One.\nThree.\n')]).expectations;
    expect(said(found)).toEqual(['One. [-Two-]{+Three+}.']);
    expect(found[0]?.tests).toEqual([
      { name: 'page.txt', path: 'e2e/a.spec.ts-snapshots/page.txt', line: 2 },
    ]);
  });

  it('reads code as the compiler does: a template, a pattern, a page, words in any language', () => {
    const one = (value: string) => `it('a', () => { expect(x).toBe(${value}); });`;
    const row = (was: string, is: string) => said(compare(one(was), one(is)).expectations)[0];
    // Neither `//` nor `/*` begins a comment in them.
    expect(row('`${host({ a: 1 })}//one/two/three`', '`${host({ a: 1 })}//one/two/four`')).toBe(
      '… })}//one/two/[-three-]{+four+}`',
    );
    expect(row('/a\\/*one/', '/a\\/*two/')).toBe('/a\\/*[-one-]{+two+}/');
    const page = (word: string) => file(one(`<b>It's one // ${word}</b>`), 'test/a.test.tsx');
    expect(said(compareTests([page('day')], [page('week')]).expectations)).toEqual([
      "<b>It's one // [-day-]{+week+}</b>",
    ]);
    expect(row("'für Grüße'", "'für Gruß'")).toBe("x toBe 'für [-Grüße-]{+Gruß+}'");
    expect(row("'\u{1F600} a'", "'\u{1F601} a'")).toBe("x toBe '[-\u{1F600}-]{+\u{1F601}+} a'");
    // A comma in a text is a sign of it, a list's last one is none.
    expect(row("'a, )'", "'a )'")).toBe("'a[-,-] )'");
    expect(row('[1, 2]', '[\n  1, // One.\n  2,\n]')).toBeUndefined();
    expect(row('/** One. */ [f(\n  1,\n)]', '[f(2)]')).toBe('[f([-1-]{+2+})]');
    expect(row('a === b', 'a !== b')).toBe('x toBe a [-===-]{+!==+} b');
    expect(row('1.5', '2.5')).toBe('x toBe [-1.5-]{+2.5+}');
  });

  it('says nothing of a value found another way, and says what is expected no more', () => {
    const base = `it('a', () => {
  expect(page.getByText('Save')).toHaveText('Save');
  expect(steps()).toEqual(['one', 'two', 'three']);
  await expect(page.locator('.old')).toHaveCount(2, SLOW);
});`;
    const head = `it('a', () => {
  expect(page.getByRole('button')).toHaveText('Save');
  await expect(page.locator('.old')).toHaveCount(2, { timeout: 9_000 });
});`;
    const { expectations } = compare(base, head);
    expect(expectations).toEqual([
      {
        gone: true,
        parts: [{ kind: 'old', text: "steps() toEqual ['one', 'two', 'three']" }],
        tests: [{ name: 'a', path: 'test/a.test.ts', line: 1 }],
      },
    ]);
  });

  it('cuts a long value to the words round the difference', () => {
    const list = (word: string) =>
      `[${Array.from({ length: 40 }, (_, i) => (i === 20 ? `'${word}'` : `'w${i}'`)).join(', ')}]`;
    const [row] = compare(
      `it('a', () => { expect(x).toEqual(${list('old')}); });`,
      `it('a', () => { expect(x).toEqual(${list('new')}); });`,
    ).expectations;
    expect(row?.parts.map((p) => p.kind)).toEqual(['same', 'old', 'new', 'same']);
    const [before, , , after] = row?.parts ?? [];
    expect(before?.text).toMatch(/^… .*'$/);
    expect(after?.text).toMatch(/^'.* …$/);
    expect(row?.parts.map((p) => p.text).join('').length).toBeLessThan(80);
  });

  it('says a long value that is another in few words, and a word in a very long one', () => {
    const list = (word: string, count: number) =>
      `[${Array.from({ length: count }, (_, i) => `${word}${i}`).join(', ')}]`;
    const [row] = compare(
      `it('a', () => { expect(x).toEqual(${list('a', 60)}); });`,
      `it('a', () => { expect(x).toEqual(${list('b', 60)}); });`,
    ).expectations;
    // Not each of the 60 by itself.
    expect(row?.parts.map((p) => p.text)).toEqual([
      '[',
      'a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, … a50, a51, a52, a53, a54, a55, a56, a57, a58, a59',
      'b0, b1, b2, b3, b4, b5, b6, b7, b8, b9, … b50, b51, b52, b53, b54, b55, b56, b57, b58, b59',
      ']',
    ]);
    const two = compare(
      `it('a', () => { expect(x).toEqual([a, 'one', b, 'two', c]); });`,
      `it('a', () => { expect(x).toEqual([d, 'one', e, 'two', c]); });`,
    );
    expect(said(two.expectations)).toEqual([`[[-a-]{+d+}, 'one', [-b-]{+e+}, 'two', c]`]);
    // Each side as it is laid out.
    const three = compare(
      `it('a', () => { expect(x).toEqual({ a: 1,b: 2,c: 3 }); });`,
      `it('a', () => { expect(x).toEqual({ a: 4, b: 5, c: 6 }); });`,
    );
    expect(said(three.expectations)).toEqual(['{ a: [-1,b: 2,c: 3-]{+4, b: 5, c: 6+} }']);
    const long = (word: string) => list('w', 2000).replace('w1000,', `${word},`);
    const very = compare(
      `it('a', () => { expect(x).toEqual(${long('old')}); });`,
      `it('a', () => { expect(y).toEqual(${long('new')}); });`,
    );
    expect(said(very.expectations)).toEqual([
      '… w996, w997, w998, w999, [-old-]{+new+}, w1001, w1002, w1003, w1004, …',
    ]);
  });
});
