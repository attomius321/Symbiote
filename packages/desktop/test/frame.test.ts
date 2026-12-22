import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { frameOf, frameOptions, TITLE_BAR } from '../src/frame.js';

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
      expect(frameOptions('linux', light)).toEqual({
        titleBarStyle: 'hidden',
        transparent: true,
        backgroundColor: '#00000000',
      });
    }
  });

  it("on Windows: the system's buttons over the toolbar, in its colours", () => {
    expect(frameOptions('win32', false)).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#1c1c1e',
      titleBarOverlay: { color: '#242427', symbolColor: '#ececee', height: 52 },
    });
    expect(frameOptions('win32', true)).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#ffffff',
      titleBarOverlay: { color: '#f8f8fa', symbolColor: '#1d1d1f', height: 52 },
    });
  });

  it("on macOS: its own buttons at the left of the toolbar, on the page's background", () => {
    expect(frameOptions('darwin', false)).toEqual({
      titleBarStyle: 'hidden',
      backgroundColor: '#1c1c1e',
      trafficLightPosition: { x: 20, y: 20 },
    });
  });

  // V119 (decision 1254): the toolbar is the title bar. The window opens in the viewer's own solid
  // colours, so nothing changes colour as its page comes.
  it("has the height and the colours of the viewer's toolbar and page", () => {
    const css = readFileSync(new URL('../../viewer/src/ui/base.css', import.meta.url), 'utf8');
    const [dark = '', light = ''] = [
      /:root\[data-theme='dark'\],[^{]*\{([^}]*)\}/,
      /:root\[data-theme='light'\] \{([^}]*)\}/,
    ].map((rule) => rule.exec(css)?.[1]);
    const token = (rules: string, name: string) =>
      new RegExp(` ${name}: ([^;]+);`).exec(rules)?.[1];
    expect(token(css, '--height-toolbar')).toBe(`${TITLE_BAR.height}px`);
    for (const [rules, isLight] of [
      [dark, false],
      [light, true],
    ] as const) {
      const { backgroundColor, titleBarOverlay } = frameOptions('win32', isLight);
      expect(backgroundColor).toBe(token(rules, '--page'));
      expect(titleBarOverlay).toMatchObject({
        color: token(rules, '--toolbar'),
        symbolColor: token(rules, '--text'),
      });
    }
  });
});
