/** Symbiote's desktop app (N1), as its preload tells Symbiote's pages; absent in a browser. */
export interface DesktopApp {
  /** The system: the window's buttons are at the left on macOS, at the right elsewhere. */
  platform: string;
  /** The title bar's colours, for the system's buttons over it (Windows). */
  titleBar(colors: { color: string; symbol: string }): void;
  /** Who draws the window's frame and buttons (N1d): `own` (the page) on Linux. */
  frame?: 'own' | 'system';
  /** Whether the window filled the screen when the page loaded. */
  maximized?: boolean;
  /** Asks the window, where the page draws its buttons (a function of the preload's, unbound). */
  window?: (action: 'minimize' | 'maximize' | 'restore' | 'close') => void;
  /** Called as the window fills the screen or leaves it; returns how to stop. */
  onWindowState?: (listener: (state: { maximized: boolean }) => void) => () => void;
  /** How many things wait for the person (N2): the dot on the window's icon. Absent before N2. */
  waiting?: (count: number) => void;
}

declare global {
  interface Window {
    symbioteApp?: DesktopApp;
  }
}

/** The app this page is shown in, if any: the toolbar is the window's title bar there (N1c, V119). */
export const desktop: DesktopApp | undefined = window.symbioteApp;

/** `layers` painted one over the other, as one opaque colour: "#24272d". */
function painted(layers: readonly string[]): string {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const probe = document.createElement('i');
  document.body.append(probe);
  for (const layer of layers) {
    probe.style.backgroundColor = layer;
    if (!canvas) break;
    canvas.fillStyle = getComputedStyle(probe).backgroundColor;
    canvas.fillRect(0, 0, 1, 1);
  }
  probe.remove();
  const [r = 0, g = 0, b = 0] = canvas?.getImageData(0, 0, 1, 1).data ?? [];
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

/** Gives the system's own buttons, over the toolbar, its colours as the look has them now. */
export function paintTitleBar(): void {
  // Where the page draws the window's buttons (N1d), there is no overlay to paint.
  if (!desktop || desktop.frame === 'own') return;
  desktop.titleBar({
    // In glass the toolbar's tint lies on the picture: on its middle tone here.
    color: painted(['var(--wall-tone, var(--toolbar))', 'var(--toolbar)']),
    symbol: painted(['var(--text)']),
  });
}
