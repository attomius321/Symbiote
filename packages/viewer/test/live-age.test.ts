// V112c (decision 1165): a wire's age by the page's own clock. Bright for 30 s after its `at`,
// faded until 60 s, then gone; a relation that holds is bright at any age. The part is read on a
// trigger, so a message may stay in it past its minute: the page ages it, not the server.
import type { LiveWire } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  ageWords,
  livePhase,
  liveWiresAt,
  nextChangeIn,
  nextPhaseIn,
} from '../src/live/live-age.js';

const AT = '2026-11-15T15:17:00.000Z';
const T = Date.parse(AT);
const wire = (id: string, at = AT, over: Partial<LiveWire> = {}): LiveWire => ({
  id,
  kind: 'message',
  group: { branch: 'fix/13' },
  from: 'hive',
  to: 'write',
  tone: 'run',
  icon: 'send',
  words: "Sent the review's defects",
  at,
  ...over,
});

describe('a wire’s phase', () => {
  it('is bright for 30 s, faded until 60 s, then gone', () => {
    const w = wire('a');
    expect(livePhase(w, T)).toBe('bright');
    expect(livePhase(w, T + 29_999)).toBe('bright');
    expect(livePhase(w, T + 30_000)).toBe('faded');
    expect(livePhase(w, T + 59_999)).toBe('faded');
    expect(livePhase(w, T + 60_000)).toBe('gone');
  });

  it('keeps a relation that holds bright at any age', () => {
    const queued = wire('q', AT, { kind: 'queued', holds: true });
    expect(livePhase(queued, T + 10 * 60_000)).toBe('bright');
    expect(livePhase(queued, T + 3 * 3_600_000)).toBe('bright');
  });

  it('draws a wire said a little in the future bright: the browser’s clock is behind', () => {
    expect(livePhase(wire('a'), T - 2_000)).toBe('bright');
  });

  it('draws nothing for a wire with no time it can read', () => {
    expect(livePhase(wire('a', 'later'), T)).toBe('gone');
    expect(livePhase(wire('a', 'later', { holds: true }), T)).toBe('bright');
  });
});

describe('the wires drawn', () => {
  it('leaves out those gone, in their order', () => {
    const wires = [
      wire('old', '2026-11-15T15:15:59.000Z'),
      wire('held', '2026-11-15T15:10:00.000Z', { holds: true }),
      wire('faded', '2026-11-15T15:16:20.000Z'),
      wire('new', '2026-11-15T15:16:58.000Z'),
    ];
    expect(liveWiresAt(wires, T).map((w) => w.id)).toEqual(['held', 'faded', 'new']);
  });
});

describe('the next change of phase', () => {
  it('is the soonest boundary of any wire that does not hold', () => {
    const wires = [
      wire('a', '2026-11-15T15:16:58.000Z'), // bright: faded in 28 s
      wire('b', '2026-11-15T15:16:20.000Z'), // faded: gone in 20 s
      wire('held', '2026-11-15T15:00:00.000Z', { holds: true }),
    ];
    expect(nextPhaseIn(wires, T)).toBe(20_000);
    expect(nextPhaseIn(wires, T + 20_000)).toBe(8_000);
  });

  it('is none with only holds, or nothing', () => {
    expect(nextPhaseIn([wire('h', AT, { holds: true })], T)).toBeNull();
    expect(nextPhaseIn([], T)).toBeNull();
  });

  it('is never zero: a wire on its boundary changes at the next', () => {
    expect(nextPhaseIn([wire('a')], T + 30_000)).toBe(30_000);
  });
});

describe('the next change of the canvas (V112e, decision 1181)', () => {
  it('is a landed group’s leaving when no wire changes before it', () => {
    // Its wires said at 15:17:00 change at 15:17:30; it leaves at 15:17:20.
    expect(nextChangeIn([wire('a')], ['2026-11-15T15:17:20.000Z'], T + 5_000)).toBe(15_000);
    // A landed group with no wire of its own leaves at its time all the same.
    expect(nextChangeIn([], ['2026-11-15T15:17:20.000Z'], T)).toBe(20_000);
  });

  it('is a wire’s phase when it comes first; none with neither', () => {
    expect(nextChangeIn([wire('a')], ['2026-11-15T15:17:45.000Z'], T + 5_000)).toBe(25_000);
    expect(nextChangeIn([], [], T)).toBeNull();
  });

  it('leaves a leaving already past out', () => {
    expect(nextChangeIn([], ['2026-11-15T15:16:50.000Z'], T)).toBeNull();
  });
});

describe('how long ago, in words', () => {
  it('says seconds under a minute, then a clock', () => {
    expect(ageWords(AT, T)).toBe('0 s');
    expect(ageWords(AT, T + 9_400)).toBe('9 s');
    expect(ageWords(AT, T + 59_999)).toBe('59 s');
    expect(ageWords(AT, T + 75_000)).toBe('1:15');
    expect(ageWords(AT, T + 3_723_000)).toBe('1:02:03');
  });

  it('says 0 s for a time in the future', () => {
    expect(ageWords(AT, T - 5_000)).toBe('0 s');
  });
});
