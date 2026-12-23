import { useState, type ReactNode } from 'react';
import { ChevronIcon } from '../ui/icons.js';
import { readStored, writeStored } from '../ui/stored.js';

/**
 * A group of the sidebar's workspaces (V93, decision 877): its name and how many, then its rows. One
 * that folds (Done today, Earlier) has a button for its heading, folded until the person opens it
 * (decision 859), as this browser keeps it.
 */
export function SidenavGroup({
  group,
  title,
  count,
  fold,
  children,
}: {
  group: string;
  title: string;
  count: number;
  /** Its key in this browser, when its rows fold under its heading. */
  fold?: string | undefined;
  /** Its rows: all of them, or, folded (`open` false), the one shown in the main area. */
  children: (open: boolean) => ReactNode;
}) {
  const [shut, setShut] = useState(() => !!fold && readStored(fold) !== 'open');
  const toggle = () =>
    setShut((now) => {
      if (fold) writeStored(fold, now ? 'open' : 'folded');
      return !now;
    });
  const words = (
    <>
      <span className="sidenav-label">{title}</span>
      {fold && <ChevronIcon open={!shut} />}
      <span className="group-count">{count}</span>
    </>
  );
  return (
    <section className={`workspace-group group-${group}`} aria-label={title}>
      <h3>
        {fold ? (
          <button type="button" className="group-fold" aria-expanded={!shut} onClick={toggle}>
            {words}
          </button>
        ) : (
          words
        )}
      </h3>
      <ul className="workspace-list">{children(!shut)}</ul>
    </section>
  );
}
