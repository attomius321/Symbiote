import { useCallback, useLayoutEffect, useState } from 'react';
import { isFindKey, MAC } from '../ui/keys.js';

/** ⌘K's panel in the window (V119, decision 1265). */
export interface FinderState {
  open: boolean;
  show: () => void;
  close: () => void;
}

/** Whether a key press is ⌘K's, wherever the keys are. */
export const asksToFind = (event: KeyboardEvent): boolean =>
  isFindKey(event, {
    mac: MAC,
    terminal: event.target instanceof Element && event.target.closest('.xterm') !== null,
  });

/** A menu or a pop-over left open closes, as for a press elsewhere. */
const pressElsewhere = () =>
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

/**
 * Whether ⌘K's panel is open, and the key that opens it: before the page's and the terminal's own,
 * wherever the keys are. While a question waits for its answer it stays closed. Open, the panel has
 * its keys (`Finder`).
 */
export function useFinder(): FinderState {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => {
    pressElsewhere();
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  useLayoutEffect(() => {
    if (open) return;
    const onKey = (event: KeyboardEvent) => {
      if (!asksToFind(event) || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      show();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, show]);
  return { open, show, close };
}
