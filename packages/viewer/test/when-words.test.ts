// When something was, in words (V119): a list's end, inside a sentence, with its time of day.
import { describe, expect, it } from 'vitest';
import { dayHeading, longDate, listTime, whenAt, whenWords } from '../src/ui/when-words.js';

const at = (local: string) => new Date(local).toISOString();
const NOW = new Date('2026-12-16T15:00:00').getTime();

describe('when-words (V119)', () => {
  it("ends a list's line: the time today, yesterday, a day of this week, then a date", () => {
    expect(listTime(at('2026-12-16T10:12:00'), NOW)).toBe('10:12');
    expect(listTime(at('2026-12-16T00:00:00'), NOW)).toBe('00:00');
    expect(listTime(at('2026-12-15T23:59:00'), NOW)).toBe('Yesterday');
    expect(listTime(at('2026-12-11T08:00:00'), NOW)).toBe('Friday');
    expect(listTime(at('2026-12-10T08:00:00'), NOW)).toBe('Thursday');
    // A week ago has today's name: its date says which.
    expect(listTime(at('2026-12-09T08:00:00'), NOW)).toBe('9 Dec');
    expect(listTime(at('2025-12-31T08:00:00'), NOW)).toBe('31 Dec 2025');
  });

  it('stands inside a sentence', () => {
    expect(whenWords(at('2026-12-16T10:12:00'), NOW)).toBe('today at 10:12');
    expect(whenWords(at('2026-12-15T10:12:00'), NOW)).toBe('yesterday');
    expect(whenWords(at('2026-12-11T10:12:00'), NOW)).toBe('on Friday');
    expect(whenWords(at('2026-11-02T10:12:00'), NOW)).toBe('on 2 Nov');
  });

  it('gives the time of day whatever the day', () => {
    expect(whenAt(at('2026-12-16T13:14:00'), NOW)).toBe('at 13:14');
    expect(whenAt(at('2026-12-15T09:05:00'), NOW)).toBe('yesterday at 09:05');
    expect(whenAt(at('2026-12-11T16:40:00'), NOW)).toBe('on Friday at 16:40');
    expect(whenAt(at('2025-12-31T16:40:00'), NOW)).toBe('on 31 Dec 2025 at 16:40');
  });

  it('heads the rows of a day', () => {
    expect(dayHeading(at('2026-12-16T00:00:00'), NOW)).toBe('Today');
    expect(dayHeading(at('2026-12-15T23:59:00'), NOW)).toBe('Yesterday');
    expect(dayHeading(at('2026-12-11T08:00:00'), NOW)).toBe('Friday 11 December');
    expect(dayHeading(at('2025-12-31T08:00:00'), NOW)).toBe('Wednesday 31 December 2025');
  });

  it("writes a date out for a tooltip, the day first in every browser's language", () => {
    expect(longDate(at('2026-10-25T17:02:00'))).toBe('Sun, 25 Oct 2026, 17:02');
    expect(longDate('never')).toBe('Invalid Date');
  });
});
