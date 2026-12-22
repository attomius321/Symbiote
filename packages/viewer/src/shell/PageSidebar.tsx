import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The sidebar's place, for a page whose own list stands there (V119, decision 1254). */
export interface SidebarPlace {
  /** Where the page draws its list; null until the frame has it. */
  slot: HTMLElement | null;
  /** Takes the place; returns what gives it back. */
  take: () => () => void;
}

export const SidebarPlaceContext = createContext<SidebarPlace | null>(null);

/**
 * A page's own list in the sidebar's place (V119, decision 1254): Settings' sections, a review's
 * files. The pages and the workspaces come back when the page goes; its toolbar has Back. The frame
 * draws the top (the window's buttons, the button that hides it) and the place itself.
 */
export function PageSidebar({
  label,
  head,
  foot,
  children,
}: {
  /** What the list is, for screen readers: "Settings", "Files". */
  label: string;
  /** Over the list, where it stays while the rows scroll: a field that finds in them. */
  head?: ReactNode;
  /** Under the list, on the sidebar's foot. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const place = useContext(SidebarPlaceContext);
  const take = place?.take;
  useLayoutEffect(() => take?.(), [take]);
  if (!place?.slot) return null;
  return createPortal(
    <>
      {head !== undefined && <div className="page-sidebar-head">{head}</div>}
      <nav className="page-sidebar-list" aria-label={label}>
        {children}
      </nav>
      {foot !== undefined && <footer className="sidenav-foot">{foot}</footer>}
    </>,
    place.slot,
  );
}
