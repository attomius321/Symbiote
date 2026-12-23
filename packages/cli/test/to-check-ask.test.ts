import type { CheckPlace } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROMPTS } from '../src/prompt-text.js';
import { askedList, askedTests, askText } from '../src/to-check-ask.js';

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
