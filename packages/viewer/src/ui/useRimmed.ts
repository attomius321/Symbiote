import { useCallback, type RefObject } from 'react';
import { glassRim } from './glass-rim.js';

/** `glassRim` for an element the component holds too: one ref for both. */
export function useRimmed<T extends HTMLElement>(
  ref: RefObject<T | null>,
): (element: T | null) => (() => void) | undefined {
  return useCallback(
    (element: T | null) => {
      ref.current = element;
      if (!element) return undefined;
      const off = glassRim(element);
      return () => {
        ref.current = null;
        off?.();
      };
    },
    [ref],
  );
}
