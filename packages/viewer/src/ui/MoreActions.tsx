import { useEffect, useRef, useState } from 'react';
import { MoreIcon } from './icons.js';
import { tip } from './tip.js';
import { glassRim } from './glass-rim.js';

/** An entry of the "⋯" menu. */
export interface MenuAction {
  label: string;
  title?: string;
  disabled?: boolean;
  /** The key that does the same, at the line's end (V119): menus and tooltips name keys. */
  keys?: string;
  /** It takes something away: red words, as the system's menus have them (V119). */
  danger?: boolean;
  onSelect: () => void;
}

/**
 * "⋯": a page's less frequent actions, in a menu under the button (a workspace's, a merge's); a
 * `null` between two is a line that parts them.
 */
export function MoreActions({ actions }: { actions: readonly (MenuAction | null)[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  if (actions.length === 0) return null;
  return (
    <div className="more-actions" ref={box}>
      <button
        type="button"
        className="icon-button"
        aria-label="More actions"
        {...tip('More actions')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div ref={glassRim} className="more-menu over" role="menu" aria-label="More actions">
          {actions.map((action, at) =>
            action === null ? (
              <hr key={`line ${at}`} />
            ) : (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                className={action.danger ? 'danger' : undefined}
                disabled={action.disabled}
                aria-keyshortcuts={action.keys}
                {...tip(action.title, { side: 'right' })}
                onClick={() => {
                  setOpen(false);
                  action.onSelect();
                }}
              >
                {action.label}
                {action.keys && (
                  <span className="menu-key" aria-hidden="true">
                    {action.keys}
                  </span>
                )}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
