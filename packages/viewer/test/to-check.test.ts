import type { CheckPlace, ReviewFile } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { Draft } from '../src/diff/comments.js';
import type { DiffRow } from '../src/diff/detail.js';
import {
  answersOf,
  absentWords,
  byFile,
  CHECK_END,
  checkItems,
  commentAnchor,
  commentsOn,
  heading,
  itemAt,
  itemPlace,
  linesOf,
  linesToCheck,
  marksOn,
  nextToCheck,
  placeRows,
  rowsRound,
  sentMarks,
  stepItem,
  testsToAsk,
  toggleAnswer,
  waiting,
  withAnswers,
  type CheckAnswer,
} from '../src/diff/to-check.js';
import { checked, HEAD, place } from './check-data.js';

const expects = [
  {
    parts: [
      { kind: 'same' as const, text: 'toBe(' },
      { kind: 'old' as const, text: '1' },
      { kind: 'new' as const, text: '2' },
      { kind: 'same' as const, text: ')' },
    ],
    tests: [{ name: 'adds', path: 'test/cart.test.ts', line: 12 }],
  },
];
const fresh = [{ name: 'counts', path: 'test/cart.test.ts', line: 30, failsOnOld: true }];
const three = checked({
  places: [
    place('a'),
    place('b', { from: 9, to: 12, lines: 3 }),
    place('c', { path: 'src/tax.ts' }),
  ],
  expectations: expects,
  expected: 'hash of older',
  tests: fresh,
});
const draft = (path: string, line: number, more: Partial<Draft> = {}): Draft => ({
  id: `${path}:${line}`,
  anchor: { side: 'head', path, otherPath: path, line },
  body: 'No.',
  print: '',
  start: null,
  ...more,
});
const answers = (all: Record<string, CheckAnswer>) => new Map(Object.entries(all));

describe('what To Check shows (V120, decision 1304)', () => {
  it('is each place, then what older tests expect now, then the new tests', () => {
    expect(checkItems(three).map((item) => item.key)).toEqual([
      'place:a',
      'place:b',
      'place:c',
      'older',
      'new',
    ]);
    // Only the first two kinds wait for an answer: the new tests are there to be read.
    expect(waiting(checkItems(three), new Map())).toHaveLength(4);
    expect(checkItems(checked())).toEqual([]);
  });

  it('opens at the first that waits, else at the end', () => {
    const items = checkItems(three);
    expect(nextToCheck(items, new Map(), null)).toBe('place:a');
    expect(nextToCheck(items, answers({ 'place:a': 'right' }), null)).toBe('place:b');
    const all = answers({
      'place:a': 'right',
      'place:b': 'test',
      'place:c': 'said',
      older: 'right',
    });
    expect(nextToCheck(items, all, null)).toBe(CHECK_END);
    expect(nextToCheck([], new Map(), null)).toBe(CHECK_END);
  });

  it('goes on from an answer to the next that waits, then to the ones before it, then to the end', () => {
    const items = checkItems(three);
    expect(nextToCheck(items, answers({ 'place:b': 'right' }), 'place:b')).toBe('place:c');
    const but = answers({ 'place:b': 'right', 'place:c': 'right', older: 'right' });
    expect(nextToCheck(items, but, 'older')).toBe('place:a');
    but.set('place:a', 'test');
    expect(nextToCheck(items, but, 'place:a')).toBe(CHECK_END);
    // One whose answer was taken back waits again: on it goes all the same.
    expect(nextToCheck(items, new Map(), 'place:a')).toBe('place:b');
  });

  it('steps through all of it, the end behind the last', () => {
    const items = checkItems(three);
    expect(stepItem(items, 'place:a', 1)).toBe('place:b');
    expect(stepItem(items, 'place:a', -1)).toBeNull();
    expect(stepItem(items, 'new', 1)).toBeNull();
    expect(stepItem(items, CHECK_END, -1)).toBe('new');
    expect(stepItem(items, CHECK_END, 1)).toBeNull();
    expect(itemAt(items, 'older')?.kind).toBe('older');
    expect(itemAt(items, CHECK_END)).toBeUndefined();
  });

  it('names a place, its lines and where they are', () => {
    const [a, b] = three.places as [ReturnType<typeof place>, ReturnType<typeof place>];
    expect(itemPlace(a, [a, b])).toEqual({ name: 'total', where: 'cart.ts, line 4' });
    expect(itemPlace(b, [a, b])).toEqual({ name: 'total', where: 'cart.ts, lines 9 to 12' });
    expect([linesOf(a), linesOf(b)]).toEqual(['4', '9–12']);
    // Code outside a function has its file's name, said once.
    expect(itemPlace({ ...b, name: undefined }, [])).toEqual({
      name: 'cart.ts',
      where: 'lines 9 to 12',
    });
    expect(itemPlace(place('d', { file: true, name: undefined, from: 1, to: 40 }), [])).toEqual({
      name: 'cart.ts',
      where: '1 changed line',
    });
  });

  it('says what Symbiote did there, and what came of it', () => {
    const tried = 'Symbiote broke the marked code on purpose. No test failed.';
    expect(heading(place('a'))).toBe(tried);
    const tries = [{ code: 'x', said: 'left out', tests: 0 }];
    expect(heading(place('a', { tries }))).toBe('No test runs the marked code.');
    const all = { from: 3, to: 9, function: true as const };
    expect(heading(place('a', { ...all, tries }))).toBe('No test runs this function.');
    expect(heading(place('a', all))).toBe(tried);
    expect(heading(place('a', { tries: [], file: true }))).toBe('No test runs this file.');
  });

  it('speaks of the unit tests alone where only they had their say', () => {
    const tries = [{ code: 'x', said: 'left out', tests: 0 }];
    const said = (more: Partial<CheckPlace>) => heading(place('a', { ...more, unit: true }));
    expect(said({ tries })).toBe('No unit test runs the marked code.');
    expect(said({ tries: [], file: true })).toBe('No unit test runs this file.');
    expect(said({})).toBe('Symbiote broke the marked code on purpose. No test failed.');
  });

  it('speaks of the passing tests alone where some fail or did not run, and names those', () => {
    const tries = [{ code: 'x', said: 'left out', tests: 0 }];
    const silent = true as const;
    expect(heading(place('a', { tries, silent }))).toBe('No passing test runs the marked code.');
    expect(heading(place('a', { tries: [], file: true, silent, unit: true }))).toBe(
      'No passing unit test runs this file.',
    );
    expect(heading(place('a', { silent }))).toBe(
      'Symbiote broke the marked code on purpose. No test failed.',
    );
    expect(absentWords(place('a', { silent }))).toBeUndefined();
    const named = (...absent: string[]) => absentWords(place('a', { silent, absent }));
    expect(named('test/in/a.test.ts', 'test/b.test.ts')).toBe(
      'Tests that use this file did not pass in Symbiote’s copy: a.test.ts, b.test.ts.',
    );
    const many = ['a', 'b', 'c', 'd', 'e'].map((name) => `test/${name}.test.ts`);
    expect(named(...many)).toBe(
      'Tests that use this file did not pass in Symbiote’s copy: a.test.ts, b.test.ts, c.test.ts, and 2 more.',
    );
    // Two of one name have their folders.
    expect(named('lib/search/db.test.ts', 'lib/saved/db.test.ts', 'lib/saved/a.test.ts')).toBe(
      'Tests that use this file did not pass in Symbiote’s copy: search/db.test.ts, saved/db.test.ts, a.test.ts.',
    );
  });

  it('groups the places by file, in their order', () => {
    expect(byFile(three.places).map((f) => [f.path, f.name, f.places.length])).toEqual([
      ['src/cart.ts', 'cart.ts', 2],
      ['src/tax.ts', 'tax.ts', 1],
    ]);
  });

  it('has the folder of a file that shares its name with another', () => {
    const page = (id: string, path: string) => place(id, { path, name: 'Page' });
    const pages = [page('a', 'app/shop/page.tsx'), page('b', 'app/cart/page.tsx'), place('c')];
    expect(byFile(pages).map((f) => f.name)).toEqual(['shop/page.tsx', 'cart/page.tsx', 'cart.ts']);
    const [first = place('a')] = pages;
    expect(itemPlace(first, pages).where).toBe('shop/page.tsx, line 4');
    expect(itemPlace(first, [first]).where).toBe('page.tsx, line 4');
  });

  it('counts the lines still to check', () => {
    expect(linesToCheck(three, new Map())).toBe(5);
    expect(linesToCheck(three, answers({ 'place:b': 'test' }))).toBe(2);
    const all = answers({ 'place:a': 'right', 'place:b': 'right', 'place:c': 'right' });
    expect(linesToCheck(three, all)).toBe(0);
  });
});

describe('the answers (V120, decision 1305)', () => {
  it('are marks of the review: right while the code round it is the same', () => {
    const marks = toggleAnswer(three, { 'src/cart.ts#total': 'x' }, 'place:a', 'right');
    expect(marks).toEqual({ 'src/cart.ts#total': 'x', 'place:a': 'right:hash of a' });
    expect(answersOf(three, marks, []).get('place:a')).toBe('right');
    // The next round, with other commits: the same code is still right, other code waits again.
    const next = { ...three, head: '3'.repeat(40) };
    expect(answersOf(next, marks, []).get('place:a')).toBe('right');
    const other = { ...next, places: [place('a', { hash: 'other' })] };
    expect(answersOf(other, marks, []).get('place:a')).toBeUndefined();
  });

  it('are taken back by the same answer, and replaced by another', () => {
    const right = toggleAnswer(three, {}, 'place:a', 'right');
    expect(toggleAnswer(three, right, 'place:a', 'right')).toEqual({});
    const test = toggleAnswer(three, right, 'place:a', 'test');
    expect(test).toEqual({ 'place:a': `test:${HEAD}` });
    // What else is marked stays.
    const more = { 'src/cart.ts#total': 'x', 'place:b': 'right:hash of b' };
    expect(toggleAnswer(three, { ...more, ...right }, 'place:a', 'right')).toEqual(more);
  });

  it('hold for this version only where the agent is asked for something', () => {
    const marks = withAnswers(three, {}, ['place:a', 'place:b'], 'test');
    expect([...answersOf(three, marks, [])]).toEqual([
      ['place:a', 'test'],
      ['place:b', 'test'],
    ]);
    expect(answersOf({ ...three, head: '3'.repeat(40) }, marks, []).size).toBe(0);
  });

  it('hold for what older tests expect while they expect the same', () => {
    const marks = toggleAnswer(three, {}, 'older', 'right');
    expect(marks).toEqual({ 'place:older': 'right:hash of older' });
    expect(answersOf({ ...three, head: '3'.repeat(40) }, marks, []).get('older')).toBe('right');
    const more = { ...three, expected: 'other' };
    expect(answersOf(more, marks, []).get('older')).toBeUndefined();
  });

  it('are a comment on a place’s lines, or on a test that expects something else', () => {
    const drafts = [draft('src/cart.ts', 11), draft('test/cart.test.ts', 12)];
    const said = answersOf(three, {}, drafts);
    expect([...said]).toEqual([
      ['place:b', 'said'],
      ['older', 'said'],
    ]);
    // Right, with a remark: it is right.
    const marks = toggleAnswer(three, {}, 'place:b', 'right');
    expect(answersOf(three, marks, drafts).get('place:b')).toBe('right');
    // Another line, the side before, a comment on no line: none of them is on a place.
    const others = [
      draft('src/cart.ts', 40),
      draft('src/cart.ts', 4, {
        anchor: { side: 'base', path: 'src/cart.ts', otherPath: 'src/cart.ts', line: 4 },
      }),
      draft('src/cart.ts', 4, { anchor: null }),
    ];
    expect(answersOf(three, {}, others).size).toBe(0);
    const [a, b, , older, fresh] = checkItems(three);
    expect(commentsOn(a!, three, [draft('src/cart.ts', 4)])).toHaveLength(1);
    expect(commentsOn(older!, three, drafts).map((d) => d.id)).toEqual(['test/cart.test.ts:12']);
    // Its first line and its last are its own; the ones round it, and another file's, are not.
    const lines = (path: string) => [8, 9, 12, 13].map((line) => draft(path, line));
    const on = commentsOn(b!, three, [...lines('src/cart.ts'), ...lines('src/tax.ts')]);
    expect(on.map((d) => d.id)).toEqual(['src/cart.ts:9', 'src/cart.ts:12']);
    const beside = [draft('test/tax.test.ts', 12), draft('test/cart.test.ts', 13)];
    expect(commentsOn(older!, three, beside)).toEqual([]);
    // A new test asks for no answer, whatever is said of it.
    expect(commentsOn(fresh!, three, [draft('test/cart.test.ts', 30)])).toEqual([]);
  });

  it('stay once the review is sent, for this version, and are not sent again', () => {
    const right = toggleAnswer(three, {}, 'place:a', 'right');
    const marks = toggleAnswer(three, right, 'place:c', 'test');
    expect(testsToAsk(three, marks)).toEqual(['c']);
    const drafts = [draft('src/cart.ts', 11), draft('src/cart.ts', 4)];
    const sent = sentMarks(three, marks, { drafts, tests: ['c'] });
    expect(sent).toEqual({
      'place:a': 'right:hash of a',
      'place:b': `said:${HEAD}`,
      'place:c': `asked:${HEAD}`,
    });
    expect([...answersOf(three, sent, [])]).toEqual([
      ['place:a', 'right'],
      ['place:b', 'said'],
      ['place:c', 'test'],
    ]);
    expect(testsToAsk(three, sent)).toEqual([]);
    // Pressed again, it is taken back as any other, and asked for anew.
    const back = toggleAnswer(three, sent, 'place:c', 'test');
    expect(back).not.toHaveProperty('place:c');
    expect(testsToAsk(three, toggleAnswer(three, back, 'place:c', 'test'))).toEqual(['c']);
    // An approval asks nobody for a test: it is still to be asked for.
    const approved = sentMarks(three, marks, { drafts, tests: [] });
    expect(testsToAsk(three, approved)).toEqual(['c']);
    // Nothing was said: the same marks.
    expect(sentMarks(three, right, { drafts: [], tests: [] })).toBe(right);
  });
});

describe('a place’s code (V120)', () => {
  const file = (path: string, more: Partial<ReviewFile> = {}): ReviewFile => ({
    path,
    status: 'modified',
    ...more,
  });

  it('is the changed file’s rows round it, with what was taken out there', () => {
    const rows: DiffRow[] = [
      { type: 'same', text: 'a', base: 1, head: 1 },
      { type: 'del', text: 'b', base: 2 },
      { type: 'add', text: 'B', head: 2 },
      { type: 'same', text: 'c', base: 3, head: 3 },
      { type: 'del', text: 'd', base: 4 },
      { type: 'same', text: 'e', base: 5, head: 4 },
    ];
    expect(rowsRound(rows, [2, 3]).map((r) => r.text)).toEqual(['b', 'B', 'c']);
    expect(rowsRound(rows, [3, 4]).map((r) => r.text)).toEqual(['c', 'd', 'e']);
    expect(rowsRound(rows, [1, 99]).map((r) => r.text)).toEqual(['a', 'b', 'B', 'c', 'd', 'e']);
    expect(rowsRound([], [1, 9])).toEqual([]);
  });

  it('is shown whole, but for what did not change in a long function or a whole file', () => {
    const rows: DiffRow[] = Array.from({ length: 40 }, (_, i) => ({
      type: i === 0 || i === 30 ? 'add' : 'same',
      text: `line ${i + 1}`,
      head: i + 1,
    }));
    const shown = (more: Parameters<typeof place>[1]) =>
      placeRows(place('a', more), rows).map((f) => (f.kind === 'gap' ? 'gap' : f.row.head));
    expect(shown({ around: [1, 27] })).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(shown({ around: [1, 28] })).toEqual([1, 2, 3, 4, 'gap']);
    const folded = [1, 2, 3, 4, 'gap', 28, 29, 30, 31, 32, 33, 34, 'gap'];
    expect(shown({ around: [1, 40], function: true })).toEqual(folded);
    expect(shown({ around: [1, 40], file: true })).toEqual(folded);
    // A short file nobody tests is folded too: only its changes are to read.
    expect(shown({ around: [1, 10], file: true })).toEqual([1, 2, 3, 4, 'gap']);
  });

  it('has the broken code marked, on Files too', () => {
    const marks = marksOn(three.places, 'src/cart.ts');
    expect([...marks.keys()]).toEqual([4]);
    // The same code broken in two ways is one mark; two that touch are one.
    const twice = [
      place('a', {
        marks: [
          { line: 4, from: 10, to: 20 },
          { line: 4, from: 2, to: 5 },
          { line: 4, from: 15, to: 24 },
          { line: 4, from: 24, to: 30 },
          { line: 4, from: 12, to: 14 },
          { line: 4, from: 31, to: 32 },
        ],
      }),
    ];
    expect(marksOn(twice, 'src/cart.ts').get(4)).toEqual([
      [2, 5],
      [10, 30],
      [31, 32],
    ]);
  });

  it('is commented on at its first marked line, in the file as it was named', () => {
    const [first, , , older] = checkItems(three);
    const files = [file('src/cart.ts', { previousPath: 'src/basket.ts', status: 'renamed' })];
    expect(commentAnchor(first!, three, files)).toEqual({
      side: 'head',
      path: 'src/cart.ts',
      otherPath: 'src/basket.ts',
      line: 4,
    });
    expect(commentAnchor(older!, three, files)).toEqual({
      side: 'head',
      path: 'test/cart.test.ts',
      otherPath: 'test/cart.test.ts',
      line: 12,
    });
    // A file that no test runs has nothing marked: its first line.
    const whole = checked({ places: [place('a', { file: true, from: 7, to: 40, marks: [] })] });
    expect(commentAnchor(checkItems(whole)[0]!, whole, [])?.line).toBe(7);
    // A mark is not always on the first of a place's lines.
    const marks = [{ line: 11, from: 0, to: 4 }];
    const inside = checked({ places: [place('a', { from: 9, to: 12, marks })] });
    expect(commentAnchor(checkItems(inside)[0]!, inside, [])?.line).toBe(11);
  });
});
