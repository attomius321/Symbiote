// V112c: Live's first view (decision 1168) fits both rows and the spine, at most 100 %, never
// under a 13 px caption drawn at 12 px; and the layout's `kept` across a reload (1169), in the
// tab's session, the routes only at the scale they were laid out at.
import { afterEach, describe, expect, it } from 'vitest';
import { liveFrame, liveView, readKept, writeKept } from '../src/live/live-view.js';

describe('the first view', () => {
  it('2560 × 1360: both rows and the spine at 100 %, centred', () => {
    const frame = liveFrame(1828);
    expect(frame.height).toBe(972);
    const view = liveView(frame, 1828, 1214);
    expect(view.zoom).toBe(1);
    expect(view.y).toBe((1214 - 972) / 2 - frame.y);
    // The frame's middle at the canvas's.
    expect(view.x + frame.x + frame.width / 2).toBe(1828 / 2);
  });

  it('1440 × 900: the rows and the spine are 784 px high in 754: 100 %, from the top', () => {
    // Fitted (0.96), Chromium set the scaled letters unevenly: the text stays the page's size.
    const frame = liveFrame(1156);
    expect(frame.height).toBe(784);
    const view = liveView(frame, 1156, 754);
    expect(view.zoom).toBe(1);
    // The first row's tabs at the canvas's top; the second row's last 30 px by panning.
    expect(view.y + frame.y).toBe(0);
    expect(frame.height - 754).toBe(30);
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
