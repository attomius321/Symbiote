import type { BrowserWindowConstructorOptions } from 'electron';

/**
 * Who draws the window's frame and buttons (N1d): Symbiote's pages on Linux, where Electron rounds
 * a frameless window only with client-side decorations and draws no buttons over a transparent
 * one; the system on macOS and Windows, whose frameless windows are rounded already.
 */
export type Frame = 'own' | 'system';

export function frameOf(platform: string): Frame {
  return platform === 'linux' ? 'own' : 'system';
}

/** The window's background before the page paints: the viewer's `--page`, in its theme (V119). */
const BACKGROUND = { dark: '#1c1c1e', light: '#ffffff' };

/**
 * The title bar: the viewer's toolbar, 52 px (V119, decision 1254). On Windows the system's buttons
 * lie over its right end, in its `--toolbar` until the page says what its look makes of it
 * (`paintTitleBar`), `--text` for their symbols.
 */
export const TITLE_BAR = {
  height: 52,
  dark: { color: '#242427', symbolColor: '#ececee' },
  light: { color: '#f8f8fa', symbolColor: '#1d1d1f' },
};

/** Where macOS draws its buttons: in the middle of the toolbar's height, as in Apple's windows. */
const TRAFFIC_LIGHTS = { x: 20, y: 20 };

type FrameOptions = Pick<
  BrowserWindowConstructorOptions,
  'titleBarStyle' | 'transparent' | 'backgroundColor' | 'titleBarOverlay' | 'trafficLightPosition'
>;

/** The window's frame on `platform`, in the theme the page will paint (`light` or dark). */
export function frameOptions(platform: string, light: boolean): FrameOptions {
  if (frameOf(platform) === 'own') {
    // Clear around the page's rounded root, which carries the background.
    return { titleBarStyle: 'hidden', transparent: true, backgroundColor: '#00000000' };
  }
  const backgroundColor = light ? BACKGROUND.light : BACKGROUND.dark;
  if (platform === 'darwin') {
    return { titleBarStyle: 'hidden', backgroundColor, trafficLightPosition: TRAFFIC_LIGHTS };
  }
  return {
    titleBarStyle: 'hidden',
    backgroundColor,
    titleBarOverlay: { ...(light ? TITLE_BAR.light : TITLE_BAR.dark), height: TITLE_BAR.height },
  };
}
