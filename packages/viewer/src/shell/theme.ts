// The page's theme (V29b, decision 179): dark unless the person chose light or the system's, in
// Settings, for this browser. `public/look.js` sets it before the first paint, and follows the
// system's scheme; this module reads and changes it afterwards.
import { useSyncExternalStore } from 'react';
import { writeStored } from '../ui/stored.js';

export type Theme = 'dark' | 'light' | 'system';

/** Where the choice is kept (look.js reads the same key). */
export const THEME_KEY = 'symbiote.viewer.theme';

/** The theme for what storage holds: dark unless light or system was chosen. */
export function themeOf(stored: string | null | undefined): Theme {
  return stored === 'light' || stored === 'system' ? stored : 'dark';
}

const current = (): Theme => themeOf(window.symbioteLook?.theme);

const listeners = new Set<() => void>();

/** Shows `theme` now and keeps it for this browser's next pages. */
export function setTheme(theme: Theme): void {
  window.symbioteLook?.showTheme(theme);
  writeStored(THEME_KEY, theme);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Chosen in another tab: followed here.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_KEY) return;
    window.symbioteLook?.showTheme(themeOf(event.newValue));
    listener();
  };
  window.addEventListener('storage', onStorage);
  // In the projects window's frame: chosen there, or in another of its frames.
  window.addEventListener('symbiote-look', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('symbiote-look', listener);
  };
}

/** The theme chosen, updated when the person changes it. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current);
}
