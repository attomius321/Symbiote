// A small change and its check's answer (V120), for the specs of To Check: two files, a place each and
// one more, what an older test expects now, two new tests, and facts of every kind.
import type { CheckPlace, ToCheckAnswer, ToCheckResult } from '@symbiote/core';

export const CART = `import { add } from './math.js';

export interface Line {
  price: number;
  count: number;
}

/** What a cart costs, its discount taken off. */
export function total(lines: readonly Line[], coupon?: string): number {
  let sum = 0;
  for (const line of lines) sum = add(sum, line.price * line.count);
  if (coupon === 'TENOFF' && sum > 100) return sum - 10;
  return sum;
}
`;

export const LABEL = `import type { Line } from './cart.js';

export function label(lines: readonly Line[]): string {
  const count = lines.length;
  return count === 1 ? '1 item' : count + ' items';
}
`;

export const CART_TEST = `import { describe, expect, it } from 'vitest';
import { total } from '../src/cart.js';

describe('total', () => {
  it('adds up its lines', () => {
    expect(total([{ price: 40, count: 2 }])).toBe(80);
  });

  it('takes ten off with the coupon', () => {
    expect(total([{ price: 60, count: 2 }], 'TENOFF')).toBe(110);
  });
});
`;

export const FILES = {
  'src/cart.ts': CART,
  'src/label.ts': LABEL,
  'test/cart.test.ts': CART_TEST,
};

/** The columns of a text on a line of a file. */
function mark(file: string, line: number, text: string) {
  const from = (file.split('\n')[line - 1] ?? '').indexOf(text);
  return { line, from, to: from + text.length };
}

export const place = (id: string, more: Partial<CheckPlace> = {}): CheckPlace => ({
  id,
  path: 'src/cart.ts',
  name: 'total',
  from: 12,
  to: 12,
  around: [8, 14],
  lines: 1,
  gist: 'sum > 100',
  tries: [
    { code: 'sum > 100', said: 'with >= for >', tests: 2 },
    { code: '&& sum > 100', said: 'left out', tests: 2 },
  ],
  marks: [mark(CART, 12, 'sum > 100')],
  hash: `hash of ${id}`,
  ...more,
});

export const PLACES: CheckPlace[] = [
  place('discount'),
  place('sum', {
    from: 11,
    to: 11,
    gist: 'line.price * line.count',
    tries: [{ code: 'line.price * line.count', said: 'with / for *', tests: 1 }],
    marks: [mark(CART, 11, 'line.price * line.count')],
  }),
  place('one', {
    path: 'src/label.ts',
    name: 'label',
    from: 5,
    to: 5,
    around: [3, 6],
    gist: 'count === 1',
    tries: [{ code: 'count === 1', said: 'turned round', tests: 0 }],
    marks: [mark(LABEL, 5, 'count === 1')],
    silent: true,
  }),
];

export const done =
  (more: Partial<ToCheckResult> = {}) =>
  (base: string, head: string): ToCheckAnswer => ({
    state: 'done',
    result: {
      base,
      head,
      at: '2026-12-23T12:00:00.000Z',
      ms: 200_000,
      lines: { check: 3, held: 14, quiet: 21 },
      places: PLACES,
      expected: 'older-1',
      expectations: [
        {
          parts: [
            { kind: 'same', text: 'total([{ price: 40, count: 2 }]) is ' },
            { kind: 'old', text: '70' },
            { kind: 'new', text: '80' },
          ],
          tests: [{ name: 'total › adds up its lines', path: 'test/cart.test.ts', line: 5 }],
        },
      ],
      tests: [
        {
          name: 'total › takes ten off with the coupon',
          path: 'test/cart.test.ts',
          line: 9,
          failsOnOld: true,
        },
        {
          name: 'total › adds up its lines',
          path: 'test/cart.test.ts',
          line: 5,
          failsOnOld: false,
        },
      ],
      facts: {
        unit: { tests: 1204, failed: [] },
        browser: {
          tests: 86,
          failed: [{ name: 'Cart › opens', path: 'e2e/cart.spec.ts', line: 12 }],
        },
        types: { command: 'pnpm typecheck', ok: true },
        removed: [],
        off: [],
        only: [],
        settings: [{ path: 'vitest.config.ts' }],
        steps: [{ name: 'total › is free for none', path: 'test/cart.test.ts', line: 1 }],
        helpers: [{ name: 'total › beforeEach', path: 'test/cart.test.ts', line: 3, gone: true }],
        data: ['test/cart.json'],
        copies: [],
        unused: [{ path: 'src/label.ts', line: 3, code: 'label' }],
        cycles: [],
        packages: [],
        reaches: [],
        silenced: [],
        unread: [{ path: 'src/cart.css', lines: 12 }],
      },
      ...more,
    },
  });
