import { describe, expect, it } from 'vitest';
import { compareTests, ownTestLines, testCases } from '../src/index.js';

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
      ['a list › is empty', 2, 4, false],
      ['a list › sorted › by %s', 6, 8, false],
      ['a list › sorted › later', 9, 9, true],
      ['a list › sorted › never', 10, 10, true],
      ['a page › opens', 14, 16, false],
      ['a page › is slow', 17, 19, true],
      ['a page › needs Linux', 20, 22, false],
      ['off › says ${word}', 25, 25, true],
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
    expect(found.removed).toEqual([{ name: 'goes', path: 'test/a.test.ts', line: 2 }]);
    expect(found.expectations).toEqual([]);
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
      [['one'], `'[-x1-]{+y2+}'`],
    ]);
  });

  it('sees a matcher turned round, with or without a value', () => {
    const base = `it('a', () => { expect(box).toBeVisible(); expect(n).toBe(3); expect(gone).toBeNull(); });`;
    const head = `it('a', () => { expect(box).toBeHidden(); expect(n).not.toBe(3); expect(gone).toBeNull(); });`;
    expect(said(compare(base, head).expectations)).toEqual([
      'box [-toBeVisible-]{+toBeHidden+}',
      '{+not+} toBe 3',
    ]);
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
        parts: [{ kind: 'old', text: "toEqual ['one', 'two', 'three']" }],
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
});
