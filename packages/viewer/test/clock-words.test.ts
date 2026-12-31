import { describe, expect, it } from 'vitest';
import { clockClass } from '../src/ui/clock-words.js';

// fix/look-pass (decision 1353): a clock's digits have one width, every other number the words' own.
describe('clockClass', () => {
  it('marks a clock and a time of day', () => {
    expect(clockClass('row-when', '0:42')).toBe('row-when clock');
    expect(clockClass('row-when', '1:02:03')).toBe('row-when clock');
    expect(clockClass('row-when', '14:10')).toBe('row-when clock');
  });

  it('leaves every other word and number as it is', () => {
    for (const words of ['now', '3 min ago', '11 Dec', '1 of 3', 11, null, undefined])
      expect(clockClass('row-when', words)).toBe('row-when');
  });
});
