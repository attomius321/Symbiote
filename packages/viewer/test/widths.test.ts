import { describe, expect, it } from 'vitest';
import { readWidths, withWidth } from '../src/ui/widths.js';

describe('readWidths', () => {
  it('reads every panel the reviewer gave a width', () => {
    expect(readWidths('{"panel":670,"sidenav":320,"changes":300,"monitor":360}')).toEqual({
      panel: 670,
      sidenav: 320,
      changes: 300,
      monitor: 360,
    });
  });

  it('reads the lists that got a width of their own (V119)', () => {
    const stored = { issues: 480, history: 340, skills: 300, skill: 320, details: 360 };
    expect(readWidths(JSON.stringify(stored))).toEqual(stored);
  });

  it('leaves out a panel that is gone: a review’s list has the sidebar’s width (V119)', () => {
    expect(readWidths('{"sidebar":400,"panel":670}')).toEqual({ panel: 670 });
  });

  it('leaves out what is not a width', () => {
    expect(readWidths('{"sidenav":-4,"changes":"wide","panel":null,"other":300}')).toEqual({});
    expect(readWidths('{"sidenav":1e999}')).toEqual({});
  });

  it('reads nothing from nothing, or from what is not an object', () => {
    expect(readWidths(null)).toEqual({});
    expect(readWidths('not json')).toEqual({});
    expect(readWidths('[300]')).toEqual({});
    expect(readWidths('300')).toEqual({});
  });
});

describe('withWidth', () => {
  it("changes one panel's width and keeps the others", () => {
    expect(withWidth({ monitor: 400, panel: 670 }, 'sidenav', 320)).toEqual({
      monitor: 400,
      panel: 670,
      sidenav: 320,
    });
  });

  it('forgets a width restored to the default', () => {
    expect(withWidth({ monitor: 400, changes: 300 }, 'changes', null)).toEqual({ monitor: 400 });
  });
});
