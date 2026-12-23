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

/** The title bar's height: the viewer's toolbar is it (V119, decision 1254). */
export const TITLE_BAR = 52;

/** The look the page will paint: its theme, and whether it is glass over a picture. */
export interface PageLook {
  light: boolean;
  glass: boolean;
}

/**
 * The window before its page paints, in the viewer's colours (V119): its `--page`; its `--toolbar`
 * and `--text`, for the system's buttons that lie over the toolbar on Windows, until the page says
 * what its look makes of it (`paintTitleBar`). In glass, each tint over the middle tone of the
 * picture, at the glass one first has.
 */
const COLORS = {
  solid: {
    dark: { page: '#1c1c1e', toolbar: '#242427', text: '#ececee' },
    light: { page: '#ffffff', toolbar: '#f8f8fa', text: '#1d1d1f' },
  },
  glass: {
    dark: { page: '#13161a', toolbar: '#1c2028', text: '#f4f5f8' },
    light: { page: '#fcfcfd', toolbar: '#f3f6f9', text: '#15171a' },
  },
};

/** Where macOS draws its buttons: in the middle of the toolbar's height, as in Apple's windows. */
const TRAFFIC_LIGHTS = { x: 20, y: 20 };

type FrameOptions = Pick<
  BrowserWindowConstructorOptions,
  'titleBarStyle' | 'transparent' | 'backgroundColor' | 'titleBarOverlay' | 'trafficLightPosition'
>;

/** The window's frame on `platform`, in the look the page will paint. */
export function frameOptions(platform: string, { light, glass }: PageLook): FrameOptions {
  if (frameOf(platform) === 'own') {
    // Clear around the page's rounded root, which carries the background.
    return { titleBarStyle: 'hidden', transparent: true, backgroundColor: '#00000000' };
  }
  const { page, toolbar, text } = COLORS[glass ? 'glass' : 'solid'][light ? 'light' : 'dark'];
  if (platform === 'darwin') {
    return { titleBarStyle: 'hidden', backgroundColor: page, trafficLightPosition: TRAFFIC_LIGHTS };
  }
  return {
    titleBarStyle: 'hidden',
    backgroundColor: page,
    titleBarOverlay: { color: toolbar, symbolColor: text, height: TITLE_BAR },
  };
}
