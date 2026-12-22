import { useEffect, useRef, useState } from 'react';
import { CheckIcon, MoreIcon } from './icons.js';
import { glassRim } from './glass-rim.js';
import { menuLines, type MenuAction } from './menu-lines.js';
import { tip } from './tip.js';

export type { MenuAction };

/**
 * "⋯": what a page does more rarely, in a menu under the button (a workspace's, a merge's). A null
 * between two actions is a line between two groups.
 */
export function MoreActions({
  actions,
  label = 'More actions',
}: {
  actions: readonly (MenuAction | null)[];
  label?: string;
}) {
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
  const lines = menuLines(actions);
  if (lines.length === 0) return null;
  const checks = lines.some((line) => line?.checked !== undefined);
  return (
    <div className="more-actions" ref={box}>
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        {...tip(label, { side: 'bottom' })}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div
          ref={glassRim}
          className={checks ? 'more-menu over checks' : 'more-menu over'}
          role="menu"
          aria-label={label}
        >
          {lines.map((action, i) => {
            if (action === null) return <hr key={i} />;
            const shared = {
              role: action.checked === undefined ? 'menuitem' : 'menuitemcheckbox',
              ...(action.checked === undefined ? {} : { 'aria-checked': action.checked }),
              ...(action.danger ? { className: 'danger' } : {}),
              ...tip(action.title, { side: 'right' }),
            };
            const words = (
              <>
                {action.checked && <CheckIcon />}
                <span className="more-menu-words">{action.label}</span>
                {action.keys && <span className="more-menu-keys">{action.keys}</span>}
              </>
            );
            return action.download !== undefined ? (
              <a
                key={action.label}
                {...shared}
                href={action.download}
                download
                onClick={() => setOpen(false)}
              >
                {words}
              </a>
            ) : (
              <button
                key={action.label}
                type="button"
                {...shared}
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.onSelect?.();
                }}
              >
                {words}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
