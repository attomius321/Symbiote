import type { ReactNode } from 'react';
import { FilterIcon, SearchIcon } from './icons.js';
import { Loading } from './Loading.js';

/**
 * Nothing to show in a pane (V119, decision 1255): why, in a heading and a sentence, and what to do
 * about it. In the middle of the pane, as a Mac's.
 */
export function Nothing({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: ReactNode;
  /** A sentence under it; a paragraph each. */
  children?: ReactNode;
  /** The one thing to do from here. */
  action?: ReactNode;
}) {
  return (
    <div className="nothing">
      {icon}
      <h2>{title}</h2>
      {children}
      {action}
    </div>
  );
}

/**
 * What could not be read (V119): what it is ("The skills cannot be read"), why in the server's
 * words, and Try Again where the page can read it again. The same on every page.
 */
export function Unread({
  icon,
  title,
  why,
  onAgain,
}: {
  icon?: ReactNode;
  title: string;
  why: ReactNode;
  onAgain?: () => void;
}) {
  return (
    <div className="nothing" role="alert">
      {icon}
      <h2>{title}</h2>
      <p>{why}</p>
      {onAgain && (
        <button type="button" className="button secondary" onClick={onAgain}>
          Try Again
        </button>
      )}
    </div>
  );
}

/** What a pane shows while its content is read: the wheel and its words, in the middle. */
export function Reading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className ? `nothing reading ${className}` : 'nothing reading'}>
      <Loading>{children}</Loading>
    </div>
  );
}

/** A field that finds or narrows, its icon in it (`ui/lists.css`). The field is the caller's. */
export function FindField({ filter = false, children }: { filter?: boolean; children: ReactNode }) {
  return (
    <span className="find-field">
      {filter ? <FilterIcon /> : <SearchIcon />}
      {children}
    </span>
  );
}
