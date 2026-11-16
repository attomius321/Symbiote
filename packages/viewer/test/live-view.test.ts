// V112c: Live's first view (decision 1168) fits both rows and the spine, at most 100 %, never
// under a 13 px caption drawn at 12 px; and the layout's `kept` across a reload (1169), in the
// tab's session, the routes only at the scale they were laid out at.
import { afterEach, describe, expect, it } from 'vitest';
import { LEAST_FIT, liveFrame, liveView, readKept, writeKept } from '../src/live/live-view.js';

describe('the first view', () => {
  it('2560 × 1360: both rows and the spine at 100 %, centred', () => {
    const frame = liveFrame(1828);
    expect(frame.height).toBe(972);
    const view = liveView(frame, 1828, 1214);
    expect(view.zoom).toBe(1);
    expect(view.y).toBe((1214 - 972) / 2 - frame.y);
    // The frame's middle at the canvas's.
    expect(view.x + (frame.x + frame.width / 2) * view.zoom).toBe(1828 / 2);
  });

  it('1440 × 900: the rows and the spine are 784 px high in 754: fitted at 0.96', () => {
    const frame = liveFrame(1156);
    expect(frame.height).toBe(784);
    const view = liveView(frame, 1156, 754);
    expect(view.zoom).toBeCloseTo(754 / 784, 3);
    // Top and bottom touch the canvas's edges.
    expect(view.y + frame.y * view.zoom).toBeCloseTo(0, 1);
  });

  it('never shrinks a caption under 12 px: a shorter canvas starts at the top', () => {
    const frame = liveFrame(1156);
    const view = liveView(frame, 1156, 600);
    expect(view.zoom).toBeCloseTo(LEAST_FIT, 3);
    expect(view.y).toBeCloseTo(-frame.y * view.zoom, 1);
  });
});

describe('kept across a reload', () => {
  const stored = new Map<string, string>();
  const g = globalThis as { window?: unknown };
  afterEach(() => {
    stored.clear();
    delete g.window;
  });
  const storage = () => {
    g.window = {
      sessionStorage: {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => void stored.set(k, v),
      },
    };
  };
  const kept = {
    slots: { 'fix/13': 1, '#14': 2 },
    routes: { 'fix/13 write hive': { lanes: [0] } },
  };

  it('gives back what was kept at the same scale, the slots alone at another', () => {
    storage();
    writeKept('small', kept);
    expect(readKept('small')).toEqual(kept);
    expect(readKept('large')).toEqual({ slots: kept.slots, routes: {} });
  });

  it('gives nothing where storage is blocked or holds nothing readable', () => {
    expect(readKept('small')).toBeUndefined();
    writeKept('small', kept);
    storage();
    stored.set('symbiote-live-kept', 'not json');
    expect(readKept('small')).toBeUndefined();
    g.window = {
      sessionStorage: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      },
    };
    expect(readKept('small')).toBeUndefined();
    expect(() => writeKept('small', kept)).not.toThrow();
  });
});
