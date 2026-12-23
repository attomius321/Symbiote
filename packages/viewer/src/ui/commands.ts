// What the window and the page on screen offer ⌘K (V119, decision 1265): the sidebar's and the
// inspector's buttons, and the page's ⋯ menu, each as its own part of the page offers it.
import { useLayoutEffect, useRef } from 'react';
import type { MenuAction } from './menu-lines.js';

type From = 'window' | 'page';

interface Offer {
  current: readonly (MenuAction | null)[];
}

const offers: Record<From, Set<Offer>> = { window: new Set(), page: new Set() };

/** Offers actions to ⌘K for as long as what does them is on the page. */
export function useCommands(from: From, actions: readonly (MenuAction | null)[]): void {
  const offer = useRef(actions);
  offer.current = actions;
  useLayoutEffect(() => {
    offers[from].add(offer);
    return () => {
      offers[from].delete(offer);
    };
  }, [from]);
}

/** What is offered now. */
export const offered = (from: From): MenuAction[] =>
  [...offers[from]].flatMap((offer) => offer.current).filter((action) => action !== null);
