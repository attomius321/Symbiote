import { describe, expect, it } from 'vitest';
import { findingMessage } from '../src/diff/finding-message.js';

// How a page says a finding (V119): core's sentence, which `symbiote diff` and a posted review print
// too, without its counts of one and its middots.
describe('findingMessage', () => {
  it('names the only symbol that still uses what is gone, uncounted', () => {
    expect(findingMessage('applyPercent was removed but is still used by 1 symbol: render')).toBe(
      'applyPercent was removed but is still used by render',
    );
    expect(findingMessage('.badge-new was removed but is still used by 1 symbol: Row')).toBe(
      '.badge-new was removed but is still used by Row',
    );
    expect(
      findingMessage('prev was renamed to next, but 1 symbol still uses the old name: Cart.add'),
    ).toBe('prev was renamed to next, but Cart.add still uses the old name');
    expect(
      findingMessage('total was moved to src/b.ts, but 1 symbol still uses the old place: render'),
    ).toBe('total was moved to src/b.ts, but render still uses the old place');
  });

  it('counts them when there are more', () => {
    const more = 'applyPercent was removed but is still used by 3 symbols: a, b, c';
    expect(findingMessage(more)).toBe(more);
  });

  it('parts what core parts with a middot by a semicolon', () => {
    expect(
      findingMessage(
        'total changed its signature; 1 of 2 users not updated: add · 3 test users, 1 not updated',
      ),
    ).toBe(
      'total changed its signature; 1 of 2 users not updated: add; 3 test users, 1 not updated',
    );
    expect(
      findingMessage(
        'total changed its signature compatibly; existing users keep working (2 users, 1 untouched · 1 test user)',
      ),
    ).toBe(
      'total changed its signature compatibly; existing users keep working (2 users, 1 untouched; 1 test user)',
    );
  });
});
