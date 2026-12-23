// Symbiote's window around the projects (N1c, N1d; V119, decisions 1254, 1262): there is no title bar,
// the toolbar is it. Its buttons where Symbiote draws the frame (Linux), as the viewer's
// `WindowButtons`; the system's, over the toolbar, in its colours (Windows); whether the window is in
// front.
import { el, windowDot } from './dom.js';

/** What Symbiote's window gives a page served over http (the desktop app's preload, N1). */
export interface DesktopApp {
  platform: string;
  titleBar?: (colors: { color: string; symbol: string }) => void;
  frame?: 'own' | 'system';
  window?: (action: 'minimize' | 'maximize' | 'restore' | 'close') => void;
  onWindowState?: (listener: (state: { maximized: boolean }) => void) => () => void;
}

declare global {
  interface Window {
    symbioteApp?: DesktopApp;
  }
}

const desktop = window.symbioteApp;

/**
 * Stands the window's buttons in the toolbar, at the side Settings has them: a Mac's three at the
 * left; at the right in the order a desktop there has them. Called again when the look changes; the
 * system draws them elsewhere.
 */
export function windowButtons(toolbar: HTMLElement): (side: 'left' | 'right') => void {
  const ask = desktop?.window;
  if (desktop?.frame !== 'own' || !ask) return () => undefined;
  const button = (name: string, label: string, path: string, onClick: () => void) => {
    const node = el(
      'button',
      { type: 'button', class: `window-${name}`, 'aria-label': label },
      windowDot(path),
    );
    node.addEventListener('click', onClick);
    return node;
  };
  const maximized = () => document.documentElement.dataset.window === 'maximized';
  const close = button('close', 'Close', 'm3.6 3.6 4.8 4.8M8.4 3.6 3.6 8.4', () => ask('close'));
  const minimize = button('minimize', 'Minimize', 'M3 6h6', () => ask('minimize'));
  const zoom = button('zoom', 'Maximize', '', () => ask(maximized() ? 'restore' : 'maximize'));
  const drawZoom = () => {
    zoom.setAttribute('aria-label', maximized() ? 'Restore' : 'Maximize');
    zoom.replaceChildren(
      windowDot(maximized() ? 'M3 6h6M6 3v6' : 'M3.6 8.4V4.8M3.6 8.4h3.6M8.4 3.6v3.6M8.4 3.6H4.8'),
    );
  };
  drawZoom();
  desktop.onWindowState?.(drawZoom);
  const group = el('div', { class: 'window-buttons', role: 'group', 'aria-label': 'Window' });
  return (side) => {
    if (side === 'left') {
      group.replaceChildren(close, minimize, zoom);
      toolbar.prepend(group);
    } else {
      group.replaceChildren(minimize, zoom, close);
      toolbar.append(group);
    }
  };
}

/** `layers` painted one over the other, as one opaque colour: "#24272d". */
function painted(layers: readonly string[]): string {
  const canvas = el('canvas').getContext('2d', { willReadFrequently: true });
  const probe = el('i');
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

/** Gives the system's own buttons, over the toolbar, its colours, as the viewer does. */
export function paintTitleBar(): void {
  if (!desktop?.titleBar || desktop.frame === 'own') return;
  desktop.titleBar({
    // In glass the toolbar's tint lies on the picture: on its middle tone here.
    color: painted(['var(--wall-tone, var(--toolbar))', 'var(--toolbar)']),
    symbol: painted(['var(--text)']),
  });
}

/**
 * Marks the page while another window is in front, where it is Symbiote's window. With the focus in
 * a Symbiote's frame no event says so to this page, only to the framed one: asked twice a second
 * then.
 */
export function followFocus(): void {
  if (!desktop) return;
  const root = document.documentElement;
  let asking: ReturnType<typeof setInterval> | undefined;
  const read = () => {
    if (document.hasFocus()) delete root.dataset.windowFocus;
    else root.dataset.windowFocus = 'away';
  };
  const follow = () => {
    read();
    clearInterval(asking);
    asking =
      document.activeElement instanceof HTMLIFrameElement ? setInterval(read, 500) : undefined;
  };
  follow();
  window.addEventListener('focus', follow);
  window.addEventListener('blur', follow);
}
