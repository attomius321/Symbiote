import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { desktop, paintTitleBar } from './desktop.js';
import { useAppearance } from './appearance.js';
import { useTheme } from './theme.js';

/** Whether the window fills the screen, as the app tells it (N1d). */
function useMaximized(): boolean {
  const subscribe = useCallback(
    (changed: () => void) => desktop?.onWindowState?.(changed) ?? (() => undefined),
    [],
  );
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.window === 'maximized',
  );
}

/**
 * The window as the app shows it: the system's own buttons over the toolbar (Windows) in its
 * colours, as they change; whether it is in front (`data-window-focus='away'` while it is not).
 */
export function useWindowFrame(): void {
  useEffect(() => {
    if (!desktop) return;
    const root = document.documentElement;
    const read = () => {
      if (document.hasFocus()) delete root.dataset.windowFocus;
      else root.dataset.windowFocus = 'away';
    };
    read();
    window.addEventListener('focus', read);
    window.addEventListener('blur', read);
    return () => {
      window.removeEventListener('focus', read);
      window.removeEventListener('blur', read);
    };
  }, []);
  const theme = useTheme();
  const { background, glass } = useAppearance();
  useEffect(() => {
    paintTitleBar();
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener('change', paintTitleBar);
    return () => media.removeEventListener('change', paintTitleBar);
  }, [theme, background, glass]);
}

/**
 * The window's buttons where Symbiote draws its frame (N1d, Linux): elsewhere they are the system's.
 * A Mac's three (V119, decision 1262), their signs under the pointer; at the right, in the order a
 * desktop there has them.
 */
export function WindowButtons({ side }: { side: 'left' | 'right' }) {
  const maximized = useMaximized();
  const { buttons } = useAppearance();
  const ask = desktop?.window;
  if (desktop?.frame !== 'own' || !ask || buttons !== side) return null;
  const close = (
    <button
      key="close"
      type="button"
      className="window-close"
      aria-label="Close"
      onClick={() => ask('close')}
    >
      <Dot path="m3.6 3.6 4.8 4.8M8.4 3.6 3.6 8.4" />
    </button>
  );
  const minimize = (
    <button
      key="minimize"
      type="button"
      className="window-minimize"
      aria-label="Minimize"
      onClick={() => ask('minimize')}
    >
      <Dot path="M3 6h6" />
    </button>
  );
  const zoom = (
    <button
      key="zoom"
      type="button"
      className="window-zoom"
      aria-label={maximized ? 'Restore' : 'Maximize'}
      onClick={() => ask(maximized ? 'restore' : 'maximize')}
    >
      <Dot path={maximized ? 'M3 6h6M6 3v6' : 'M3.6 8.4V4.8M3.6 8.4h3.6M8.4 3.6v3.6M8.4 3.6H4.8'} />
    </button>
  );
  return (
    <div className="window-buttons" role="group" aria-label="Window">
      {side === 'left' ? [close, minimize, zoom] : [minimize, zoom, close]}
    </div>
  );
}

function Dot({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <circle cx="6" cy="6" r="6" />
      <path d={path} />
    </svg>
  );
}
