import { describe, expect, it } from 'vitest';
import { needsChange } from '../src/to-check-old.js';

describe('needsChange: why a new test’s file does not load on the old code (V120)', () => {
  const file = (error: string) => ({
    ...{ project: '', path: 'a.test.ts', ms: 1, took: 1 },
    ...{ tests: [], error },
  });
  it('is for want of the change’s own code', () => {
    expect(needsChange(file('Failed to resolve import "./cart" from "test/cart.test.ts"'))).toBe(
      true,
    );
    expect(needsChange(file("Cannot find module '../src/cart'"))).toBe(true);
    expect(needsChange(file('total is not a function'))).toBe(true);
  });
  it('says nothing where a package is missing, or one of the project’s own is not built', () => {
    for (const error of [
      "Cannot find package 'left-pad' imported from /copy/test/cart.test.ts",
      'Failed to resolve import "left-pad" from "test/cart.test.ts"',
      'Failed to resolve entry for package "@shop/core". The package may have incorrect main/module/exports specified in its package.json.',
    ])
      expect(needsChange(file(error))).toBe(false);
  });
});
