// The toolbar's middle (V119, decision 1263): one line that says what waits or what goes on, and,
// under it, the words in full with what can be done.
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { clockClass } from './clock-words.js';
import { glassRim } from './glass-rim.js';
import { useDismiss } from './useDismiss.js';
import { tip } from './tip.js';

/**
 * The pop-over's ref: it unfolds from its line's middle, which is beside its own where the toolbar's
 * ends moved it over (Capsule.css); and its rim.
 */
function opens(pop: HTMLDivElement | null): (() => void) | undefined {
  const line = pop?.parentElement?.getBoundingClientRect();
  const bar = pop?.offsetParent?.getBoundingClientRect();
  if (pop && line && bar) {
    pop.style.transformOrigin = `${line.left + line.width / 2 - bar.left - pop.offsetLeft}px 0`;
  }
  return glassRim(pop);
}

export function Capsule({
  sign,
  word,
  detail,
  at,
  progress,
  label,
  buttons,
  className,
  open: opened,
  onOpen,
  children,
}: {
  /** The state's sign (`ui/icons.tsx`). */
  sign: ReactNode;
  /** The state in a word or two: "Asks permission". */
  word: ReactNode;
  /** What about, muted, cut at its end. */
  detail?: ReactNode;
  /** At its end: a clock, how long is left. */
  at?: ReactNode;
  /** 0–1, as a thin line along its foot. */
  progress?: number | undefined;
  /** What the pop-over is, for a screen reader. */
  label: string;
  /** What answers it in one click, at its end; the pop-over has them while it is open. */
  buttons?: ReactNode;
  className?: string;
  /** Held open or closed by its owner; its own otherwise. */
  open?: boolean;
  onOpen?: (open: boolean) => void;
  /** The pop-over's: its words, then its buttons (`.capsule-buttons`). Without, nothing opens. */
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(false);
  const open = (opened ?? own) && children !== undefined;
  const set = useCallback(
    (next: boolean) => {
      setOwn(next);
      onOpen?.(next);
    },
    [onOpen],
  );
  const close = useCallback(() => set(false), [set]);
  useDismiss(box, open, close);
  return (
    <div className={className ? `capsule-box ${className}` : 'capsule-box'} ref={box}>
      <div className={buttons && !open ? 'capsule with-buttons' : 'capsule'}>
        <button
          type="button"
          className="capsule-says"
          {...(children === undefined
            ? { disabled: true }
            : { 'aria-haspopup': 'dialog' as const, 'aria-expanded': open })}
          {...tip(open ? undefined : 'What is going on', { side: 'bottom' })}
          onClick={() => set(!open)}
        >
          {sign}
          <b>{word}</b>
          {detail !== undefined && <span className="capsule-detail">{detail}</span>}
          {at !== undefined && <span className={clockClass('capsule-at', at)}>{at}</span>}
        </button>
        {!open && buttons}
        {progress !== undefined && (
          <span
            className="capsule-line"
            aria-hidden="true"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        )}
      </div>
      {open && (
        <div className="over capsule-pop" role="dialog" aria-label={label} ref={opens}>
          {children}
        </div>
      )}
    </div>
  );
}
