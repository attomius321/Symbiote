import { describe, expect, it, vi } from 'vitest';
import { makeClock } from '../src/workspaces/clock.js';

// The page's one clock for elapsed times (V48): one timer for every reader, none without readers,
// no tick while the page is hidden.
describe('makeClock (V48)', () => {
  const fake = () => {
    let time = 1_000;
    let visible = true;
    const timers = new Map<number, () => void>();
    let next = 1;
    const clock = makeClock(30_000, {
      now: () => time,
      visible: () => visible,
      setTimer: (tick) => {
        timers.set(next, tick);
        return next++;
      },
      clearTimer: (id) => timers.delete(id),
    });
    return {
      clock,
      timers,
      advance: (ms: number) => {
        time += ms;
        for (const tick of timers.values()) tick();
      },
      hide: (hidden: boolean) => (visible = !hidden),
    };
  };

  it('starts one timer for its first reader and stops it with its last', () => {
    const { clock, timers } = fake();
    const a = clock.subscribe(() => {});
    const b = clock.subscribe(() => {});
    expect(timers.size).toBe(1);
    a();
    expect(timers.size).toBe(1);
    b();
    expect(timers.size).toBe(0);
  });

  it('tells every reader the new time at each tick', () => {
    const { clock, advance } = fake();
    const card = vi.fn();
    const header = vi.fn();
    clock.subscribe(card);
    clock.subscribe(header);
    advance(30_000);
    expect([card.mock.calls.length, header.mock.calls.length]).toEqual([1, 1]);
    expect(clock.snapshot()).toBe(31_000);
  });

  it('does not tick while the page is hidden', () => {
    const { clock, advance, hide } = fake();
    const told = vi.fn();
    clock.subscribe(told);
    hide(true);
    advance(30_000);
    expect(told).not.toHaveBeenCalled();
    hide(false);
    advance(30_000);
    expect(told).toHaveBeenCalledOnce();
    expect(clock.snapshot()).toBe(61_000);
  });
});
