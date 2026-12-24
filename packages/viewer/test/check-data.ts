// A change's check, as `symbiote to-check` keeps it, for the tests of To Check (V120).
import type { CheckPlace, ToCheckResult } from '@symbiote/core';

export const HEAD = '2'.repeat(40);

/** A place: one line of `total` in the cart, two tests ran on it. */
export const place = (id: string, more: Partial<CheckPlace> = {}): CheckPlace => ({
  id,
  path: 'src/cart.ts',
  name: 'total',
  from: 4,
  to: 4,
  around: [1, 6],
  lines: 1,
  gist: 'sum > 100',
  tries: [{ code: 'sum > 100', said: 'with >= for >', tests: 2 }],
  marks: [{ line: 4, from: 6, to: 15 }],
  hash: `hash of ${id}`,
  ...more,
});

/** A check with nothing left, but for what is given. */
export function checked({
  facts,
  ...more
}: Partial<Omit<ToCheckResult, 'facts'>> & {
  facts?: Partial<ToCheckResult['facts']>;
} = {}): ToCheckResult {
  const places = more.places ?? [];
  return {
    base: '1'.repeat(40),
    head: HEAD,
    at: '2026-12-23T10:00:00.000Z',
    ms: 90_000,
    lines: { check: places.reduce((n, p) => n + p.lines, 0), held: 16, quiet: 40 },
    places,
    expectations: [],
    expected: 'none',
    tests: [],
    ...more,
    facts: {
      unit: { tests: 3871, failed: [] },
      browser: { tests: 505, failed: [] },
      types: { command: 'pnpm typecheck', ok: true },
      removed: [],
      off: [],
      only: [],
      settings: [],
      steps: [],
      helpers: [],
      data: [],
      copies: [],
      unused: [],
      cycles: [],
      packages: [],
      reaches: [],
      silenced: [],
      unread: [],
      ...facts,
    },
  };
}
