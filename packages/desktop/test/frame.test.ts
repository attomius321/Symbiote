import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { frameOf, frameOptions, TITLE_BAR } from '../src/frame.js';

const SOLID = { light: false, glass: false };

describe('the window frame (N1d)', () => {
  it("is Symbiote's own on Linux, the system's on macOS and Windows", () => {
    expect(frameOf('linux')).toBe('own');
    expect(frameOf('darwin')).toBe('system');
    expect(frameOf('win32')).toBe('system');
  });

  it('on Linux: a transparent window, its corners and buttons drawn by the page', () => {
    // Electron rounds a frameless window there only with client-side decorations, and draws no
    // overlay buttons on a transparent one (the N1d spike).
    for (const light of [false, true]) {
      expect(frameOptions('linux', { light, glass: light })).toEqual({
        titleBarStyle: 'hidden',
        transparent: true,
        backgroundColor: '#00000000',
      });
    }
  });

  it("on Windows: the system's buttons over the toolbar, in its colours", () => {
    expect(frameOptions('win32', SOLID)).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#1c1c1e',
      titleBarOverlay: { color: '#242427', symbolColor: '#ececee', height: 52 },
    });
    expect(frameOptions('win32', { light: true, glass: false })).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#ffffff',
      titleBarOverlay: { color: '#f8f8fa', symbolColor: '#1d1d1f', height: 52 },
    });
  });

  it("on macOS: its own buttons at the left of the toolbar, on the page's background", () => {
    expect(frameOptions('darwin', SOLID)).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#1c1c1e',
      trafficLightPosition: { x: 20, y: 20 },
    });
  });

  // V119 (decision 1254): the toolbar is the title bar. The window opens in the viewer's own colours,
  // so nothing changes colour as its page comes.
  const css = (name: string) =>
    readFileSync(new URL(`../../viewer/src/ui/${name}.css`, import.meta.url), 'utf8');
  const token = (rules: string, name: string) =>
    new RegExp(` ${name}: ([^;]+);`).exec(rules)?.[1] ?? '';

  it("has the height and the colours of the viewer's toolbar and page", () => {
    const base = css('base');
    expect(token(base, '--height-toolbar')).toBe(`${TITLE_BAR}px`);
    for (const [rule, light] of [
      [/:root\[data-theme='dark'\],[^{]*\{([^}]*)\}/, false],
      [/:root\[data-theme='light'\] \{([^}]*)\}/, true],
    ] as const) {
      const rules = rule.exec(base)?.[1] ?? '';
      const { backgroundColor, titleBarOverlay } = frameOptions('win32', { light, glass: false });
      expect(backgroundColor).toBe(token(rules, '--page'));
      expect(titleBarOverlay).toMatchObject({
        color: token(rules, '--toolbar'),
        symbolColor: token(rules, '--text'),
      });
    }
  });

  // In glass a tint lies over the picture: here over its middle tone, at the glass one first has.
  it('and in glass, those of the glass over the middle of the picture', () => {
    const glass = css('glass');
    const channels = (hex: string) =>
      (hex.slice(1).match(/../g) ?? []).map((part) => parseInt(part, 16));
    /** `rgb(r g b / <alpha of --g>)` over the wall's tone. */
    const over = (tint: string, wall: string) => {
      const [, r, g, b, alpha = ''] = /^rgb\((\d+) (\d+) (\d+) \/ (.+)\)$/.exec(tint) ?? [];
      const sum = alpha.replaceAll('var(--g)', '0.3').replaceAll('calc', '');
      // The stylesheet's own arithmetic: numbers, + * ( ) and max().
      expect(sum).toMatch(/^[\d.+* (),max]+$/);
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const a = (new Function('max', `return ${sum}`) as (max: typeof Math.max) => number)(
        Math.max,
      );
      return [r, g, b].map((part, i) => Number(part) * a + (channels(wall)[i] ?? 0) * (1 - a));
    };
    for (const [rule, light] of [
      [/:root\[data-glass\] \{([^}]*)\}/, false],
      [/:root\[data-glass\]\[data-theme='light'\] \{([^}]*)\}/, true],
    ] as const) {
      const rules = rule.exec(glass)?.[1] ?? '';
      const options = frameOptions('win32', { light, glass: true });
      const overlay = options.titleBarOverlay as { color: string; symbolColor: string };
      expect(overlay.symbolColor).toBe(token(rules, '--text'));
      for (const [shown, tint] of [
        [options.backgroundColor ?? '', '--glass-page'],
        [overlay.color, '--glass-bar'],
      ] as const) {
        const wanted = over(token(rules, tint), token(rules, '--wall-tone'));
        for (const [i, channel] of channels(shown).entries()) {
          expect(Math.abs(channel - (wanted[i] ?? 0)), `${tint} ${shown}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
