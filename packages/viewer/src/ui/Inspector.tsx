import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useCommands } from './commands.js';
import { ChangesIcon } from './icons.js';
import { keyIsTaken } from './keys.js';
import { Resizer } from './Resizer.js';
import { readStored, writeStored } from './stored.js';
import { tip } from './tip.js';
import { titleCase } from './title-case.js';
import { useMedia } from './useMedia.js';
import { loadWidths, saveWidth, type Panel } from './widths.js';

/** Under this width the inspector has no room beside a page: it waits to be asked for. */
const NO_ROOM = '(max-width: 1279px)';

export interface InspectorState {
  /** Shown now. */
  shown: boolean;
  /** Shown over the page's right side: the window has no room beside it. */
  floats: boolean;
  toggle: () => void;
  close: () => void;
  /**
   * What it shows was just picked on the page: over the page it opens. Beside the page the person's
   * choice holds.
   */
  ask: () => void;
  panel: Panel;
  width: number | undefined;
  resize: (width: number | null) => void;
}

/**
 * A page's inspector (V119, decision 1254): beside the page unless the person hid it, with `]` or
 * the toolbar's last button; in a window under 1,280 px away until asked for, then over the page.
 * Whether it shows and how wide it is are kept in this browser, for each page.
 */
export function useInspector(
  keptAs: string,
  panel: Panel,
  {
    off = false,
    away = false,
  }: {
    /** The page has none now: no key. */
    off?: boolean;
    /** Away until the person shows it: the page reads without it. A page may say so by its window. */
    away?: boolean;
  } = {},
): InspectorState {
  // What the person chose; until they do, what the page says.
  const [chosen, setChosen] = useState(() => {
    const stored = readStored(keptAs);
    return stored === null ? null : stored !== 'hidden';
  });
  const kept = chosen ?? !away;
  const [asked, setAsked] = useState(false);
  const [width, setWidth] = useState(() => loadWidths()[panel]);
  const floats = useMedia(NO_ROOM);
  const shown = floats ? asked : kept;
  const toggle = useCallback(() => {
    if (floats) return setAsked((on) => !on);
    writeStored(keptAs, kept ? 'hidden' : 'shown');
    setChosen(!kept);
  }, [floats, keptAs, kept]);
  const close = useCallback(() => setAsked(false), []);
  const ask = useCallback(() => {
    if (floats) setAsked(true);
  }, [floats]);
  const resize = useCallback(
    (next: number | null) => {
      setWidth(next ?? undefined);
      saveWidth(panel, next);
    },
    [panel],
  );
  // Before the first paint, as the pages' other keys are.
  useLayoutEffect(() => {
    if (off) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ']' || keyIsTaken(event)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [off, toggle]);
  return { shown, floats, toggle, close, ask, panel, width, resize };
}

/** The toolbar's last button (`PageHead`'s `end`): hides the inspector and shows it. */
export function InspectorButton({
  state,
  what = 'the inspector',
  disabled = false,
}: {
  state: InspectorState;
  /** What it holds, where that has a name of its own: "the details". */
  what?: string;
  /** What is picked has nothing to show in it: the button keeps its place, grey. */
  disabled?: boolean;
}) {
  const label = `${state.shown ? 'Hide' : 'Show'} ${what}`;
  useCommands('window', [
    {
      label: titleCase(label),
      keys: ']',
      icon: ChangesIcon,
      disabled,
      onSelect: state.toggle,
    },
  ]);
  return (
    <button
      type="button"
      className="icon-button inspector-toggle"
      aria-label={label}
      aria-pressed={state.shown && !disabled}
      disabled={disabled}
      {...tip(label, { keys: ']', side: 'bottom' })}
      onClick={state.toggle}
    >
      <ChangesIcon />
    </button>
  );
}

/**
 * The inspector itself: the last of a page's `.panes`, its content in `.inspector-section`s. Its left
 * edge resizes it; over the page, Escape and a click beside it close it, but one on what made room for
 * it (`data-makes-room`): that is not under it, and would move from under the pointer.
 */
export function Inspector({
  state,
  label,
  className,
  min = 260,
  max = 640,
  room = 320,
  children,
}: {
  state: InspectorState;
  /** What it is, for screen readers: "Details", "This workspace". */
  label: string;
  className?: string;
  min?: number;
  max?: number;
  /** What the page beside it keeps, however wide the person drags it. */
  room?: number;
  children: ReactNode;
}) {
  const { shown, floats, close } = state;
  const inspector = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!shown || !floats) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onDown = (event: PointerEvent) => {
      const on = event.target instanceof Element ? event.target : null;
      if (on?.closest('.panes > :not(.inspector)') && !on.closest('[data-makes-room]')) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [shown, floats, close]);
  if (!shown) return null;
  const style = state.width
    ? ({ '--inspector-width': `${state.width}px` } as CSSProperties)
    : undefined;
  return (
    <aside
      ref={inspector}
      className={['inspector', floats && 'floats', className].filter(Boolean).join(' ')}
      aria-label={label}
      style={style}
    >
      <Resizer
        label={`Resize ${label.toLowerCase()}`}
        side="after"
        variable="--inspector-width"
        min={min}
        max={max}
        room={room}
        find={(handle) => ({
          panel: handle.parentElement,
          rest: handle.parentElement?.previousElementSibling ?? null,
        })}
        onResize={state.resize}
        onDrag={(on) => document.documentElement.classList.toggle('resizing-panes', on)}
      />
      <div className="inspector-body">{children}</div>
    </aside>
  );
}
