import { describe, expect, it } from 'vitest';
import type { WorkspaceFindings } from '@symbiote/core';
import { findingLines } from '../src/overview/finding-words.js';

// What the Overview says of a change's findings under its workspace (V119, decision 1268): each of the
// first errors in core's words, as a page says them, its warnings summed by their rule.
type Found = WorkspaceFindings['graphs'][number];
const found = (over: Partial<Found>): Found => ({
  base: 'a',
  head: 'b',
  errors: 0,
  warnings: 0,
  ...over,
});
const removed = {
  severity: 'error' as const,
  message: 'applyPercent was removed but is still used by 1 symbol: receiptLines',
  names: ['applyPercent', 'receiptLines'],
};

describe('findingLines (V119)', () => {
  it('names an error and sums the warnings by rule', () => {
    expect(
      findingLines(
        found({
          errors: 1,
          warnings: 4,
          first: [removed],
          rules: { 'orphan-added': 3, 'signature-changed': 1 },
        }),
      ),
    ).toEqual([
      {
        tone: 'error',
        words: 'applyPercent was removed but is still used by receiptLines',
        names: removed.names,
      },
      { tone: 'warning', words: '4 warnings: 3 unused additions, 1 changed signature', names: [] },
    ]);
  });

  it('counts the errors after those it names', () => {
    expect(findingLines(found({ errors: 5, first: [removed, removed] })).at(-1)).toEqual({
      tone: 'error',
      words: '3 more errors',
      names: [],
    });
    expect(findingLines(found({ errors: 3, first: [removed, removed] })).at(-1)?.words).toBe(
      '1 more error',
    );
  });

  it('says a warning that is the only one in its own words', () => {
    const warning = { severity: 'warning' as const, message: 'a is new', names: ['a'] };
    expect(
      findingLines(found({ warnings: 1, first: [warning], rules: { 'orphan-added': 1 } })),
    ).toEqual([{ tone: 'warning', words: 'a is new', names: ['a'] }]);
  });

  it('says the errors alone once the change was checked (V120)', () => {
    const both = found({ errors: 1, first: [removed], warnings: 4 });
    expect(findingLines(both).map((line) => line.tone)).toEqual(['error', 'warning']);
    expect(findingLines(both, true).map((line) => line.tone)).toEqual(['error']);
    expect(findingLines(found({ warnings: 4 }), true)).toEqual([]);
  });

  it('counts alone what an older symbiote view counted alone, and says nothing of none', () => {
    expect(findingLines(found({ errors: 2, warnings: 1 }))).toEqual([
      { tone: 'error', words: '2 errors', names: [] },
      { tone: 'warning', words: '1 warning', names: [] },
    ]);
    expect(findingLines(found({}))).toEqual([]);
    expect(findingLines(undefined)).toEqual([]);
  });
});
