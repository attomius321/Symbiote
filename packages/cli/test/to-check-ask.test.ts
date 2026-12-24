import type { CheckPlace } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROMPTS } from '../src/prompt-text.js';
import {
  askedBefore,
  askedList,
  askedPlaces,
  askedTests,
  askText,
  reasonsIn,
} from '../src/to-check-ask.js';

const place = (more: Partial<CheckPlace>): CheckPlace => ({
  id: 'p1',
  path: 'src/cart.ts',
  name: 'total',
  from: 4,
  to: 6,
  around: [1, 9],
  lines: 2,
  gist: 'sum > 100, count(sum)',
  tries: [
    { code: 'sum > 100', said: 'with >= for >', tests: 2 },
    { code: 'count(sum)', said: 'left out', tests: 1 },
  ],
  marks: [],
  hash: 'h',
  ...more,
});

describe('a test asked for (V120, decisions 1304 and 1309)', () => {
  it('says of each place where it is and what was broken there', () => {
    expect(askedTests([place({}), place({ id: 'p2', from: 9, tries: [], file: true })])).toEqual([
      {
        id: 'p1',
        path: 'src/cart.ts',
        line: 4,
        name: 'total',
        breaks: ['`sum > 100` with >= for >', '`count(sum)` left out'],
      },
      { id: 'p2', path: 'src/cart.ts', line: 9, name: 'total', breaks: [] },
    ]);
  });

  it('leaves out what no test ran on where another break of the place had tests', () => {
    const [asked] = askedTests([
      place({
        tries: [
          { code: 'a', said: 'left out', tests: 0 },
          { code: 'b', said: 'left out', tests: 3 },
        ],
      }),
    ]);
    expect(asked?.breaks).toEqual(['`a` left out', '`b` left out']);
    // None of them ran: there is one thing to say, and it is not what was broken.
    expect(
      askedTests([place({ tries: [{ code: 'a', said: 'left out', tests: 0 }] })])[0]?.breaks,
    ).toEqual([]);
  });

  it('lists them file by file, a line each', () => {
    const tests = askedTests([
      place({}),
      place({ id: 'p2', path: 'src/tax.ts', from: 1, tries: [], name: undefined }),
      place({
        id: 'p3',
        from: 20,
        name: 'label',
        tries: [{ code: 'x', said: 'left out', tests: 1 }],
      }),
    ]);
    expect(askedList(tests)).toBe(`src/cart.ts
- line 4, total: \`sum > 100\` with >= for >, and \`count(sum)\` left out
- line 20, label: \`x\` left out

src/tax.ts
- line 1: no test runs it`);
    // Of a line that some test runs, what none does.
    const part = askedTests([place({ tries: [{ code: '?? 0', said: 'left out', tests: 0 }] })]);
    expect(part).toMatchObject([{ breaks: [], code: ['?? 0'] }]);
    expect(askedList(part)).toBe('src/cart.ts\n- line 4, total: no test runs `?? 0`');
    // Browser tests that had no say may well run it.
    const partly = askedTests([place({ tries: [], unit: true })]);
    expect(partly).toMatchObject([{ breaks: [], unit: true }]);
    expect(askedList(partly)).toBe('src/cart.ts\n- line 4, total: no unit test runs it');
    const absent = ['a', 'b', 'c', 'd', 'e'].map((name) => `test/${name}.test.ts`);
    // Nor what fails with nothing broken, or did not run.
    const silent = askedTests([place({ tries: [], unit: true, silent: true, absent })]);
    expect(silent).toMatchObject([{ breaks: [], unit: true, silent: true, absent }]);
    expect(askedList(silent)).toBe(
      'src/cart.ts\n- line 4, total: no passing unit test runs it; tests that use this file did not pass in Symbiote’s copy (test/a.test.ts, test/b.test.ts, test/c.test.ts, and 2 more)',
    );
  });

  it('asks in the project’s own words, or Symbiote’s, with the places in them', () => {
    const text = askText(askedTests([place({})]), {
      branch: 'feature/cart',
      head: '2222222222222222222222222222222222222222',
      prompt: 'On {branch} at {at}:\n{places}\nThanks.',
    });
    expect(text).toBe(`On feature/cart at 2222222:
src/cart.ts
- line 4, total: \`sum > 100\` with >= for >, and \`count(sum)\` left out
Thanks.`);
    const ours = askText(askedTests([place({})]), {
      branch: 'feature/cart',
      head: '2222222222222222222222222222222222222222',
      prompt: DEFAULT_PROMPTS['check.tests'],
    });
    expect(ours).toContain('- line 4, total:');
    expect(ours).not.toMatch(/\{\w+\}/);
  });
});

describe('a place that was asked about (V120f, decisions 1308 and 1310)', () => {
  const asked = askedPlaces([
    place({}),
    place({ id: 'p2', path: 'src/tax.ts', from: 9, tries: [] }),
  ]);

  it('is found again by its id, and where a test holds a part of it since', () => {
    expect(askedBefore(place({ from: 40 }), asked)).toMatchObject({ id: 'p1', line: 4 });
    const left = place({ id: 'p9', tries: [{ code: 'count(sum)', said: 'left out', tests: 5 }] });
    expect(askedBefore(left, asked)).toMatchObject({ id: 'p1' });
    // Another break in the function, or the same one in another: nobody was asked about it.
    const other = [{ code: 'sum < 0', said: 'left out', tests: 1 }];
    expect(askedBefore(place({ id: 'p9', tries: other }), asked)).toBeUndefined();
    expect(askedBefore(place({ ...left, name: 'refund' }), asked)).toBeUndefined();
    expect(askedBefore(place({ ...left, path: 'src/tax.ts' }), asked)).toBeUndefined();
  });

  it('knows a place that no test ran on by what was broken there, which its message leaves out', () => {
    const [one] = askedPlaces([
      place({ tries: [{ code: 'sum > 100', said: 'with >= for >', tests: 0 }] }),
    ]);
    expect(one).toMatchObject({ breaks: [], tried: ['`sum > 100` with >= for >'] });
    const run = place({
      id: 'p9',
      tries: [{ code: 'sum > 100', said: 'with >= for >', tests: 3 }],
    });
    expect(askedBefore(run, one ? [one] : [])).toMatchObject({ id: 'p1' });
    // A verdict's are kept as they were sent: with none of it, only the id tells.
    expect(
      askedBefore(run, [{ id: 'p1', path: 'src/cart.ts', line: 4, name: 'total', breaks: [] }]),
    ).toBeUndefined();
  });

  it('has its reason in the agent’s last message, on a line that names it', () => {
    const said = (text: string) => Object.fromEntries(reasonsIn(text, asked));
    expect(said('Done.\n\nsrc/cart.ts:4: The limit is the bank’s, not ours.\n')).toEqual({
      p1: 'The limit is the bank’s, not ours.',
    });
    // As agents write it: a list, code, a link, bold, a dash.
    for (const line of [
      '- `src/cart.ts:4`: Only words.',
      '- `src/cart.ts:4: Only words.`',
      '* **src/cart.ts:4** — Only words.',
      '1. [src/cart.ts:4](src/cart.ts#L4): Only words.',
      '`src/cart.ts:4-6`: Only words.',
    ])
      expect(said(`I added two tests.\n${line}\nThat is all.`), line).toEqual({
        p1: 'Only words.',
      });
    expect(said('src/cart.ts:4: Only words.\nsrc/tax.ts:9: Read by nobody yet.')).toEqual({
      p1: 'Only words.',
      p2: 'Read by nobody yet.',
    });
  });

  it('has none where the line is another’s, or says nothing', () => {
    const said = (text: string) => reasonsIn(text, asked).size;
    expect(said('src/cart.ts:5: Only words.')).toBe(0);
    expect(said('src/cart.ts:44: Only words.')).toBe(0);
    expect(said('lib/src/cart.ts:4: Only words.')).toBe(0);
    expect(said('src/cart.ts:4:')).toBe(0);
    expect(said('The test for src/cart.ts:4: it fails when the limit moves.')).toBe(0);
  });
});
