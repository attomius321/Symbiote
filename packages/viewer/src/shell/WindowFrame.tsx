import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SidenavIcon } from '../ui/icons.js';
import { keyIsTaken } from '../ui/keys.js';
import { readStored, writeStored } from '../ui/stored.js';
import { tip } from '../ui/tip.js';
import { ToolbarFrameContext, type ToolbarFrame } from '../ui/toolbar-frame.js';
import { useMedia } from '../ui/useMedia.js';
import { followAppearance } from './appearance.js';
import { AskCapsule, useAskState } from './AskCapsule.js';
import { Notices } from './Notices.js';
import type { Notice } from './shell-context.js';
import { CARD_NAMES, Sidenav, useSidenavWidth } from './Sidenav.js';
import { useWindowFrame, WindowButtons } from './WindowButtons.js';

/** Under this width the sidebar opens over the page. */
const NARROW = '(max-width: 899px)';

/**
 * The window (V119, decision 1254): the sidebar, full height, and beside it the page, whose toolbar
 * carries the window's own parts too (`ToolbarFrame`): with the sidebar hidden, its buttons and the
 * button that shows it; in its middle an agent's ask. Over them, what Symbiote says after an act.
 *
 * `[` hides the sidebar and shows it, `w` goes to its first workspace, open over the page where it is
 * hidden.
 */
export function WindowFrame({
  repo,
  keptAs,
  startsHidden = false,
  focused = false,
  onUnfocus,
  flashed = null,
  notice,
  onUnsay,
  className,
  children,
}: {
  repo?: string | undefined;
  /** Where this browser keeps whether the person hid the sidebar. */
  keptAs: string;
  /** Hidden until the person shows it: a review's page keeps its width (decision 182). */
  startsHidden?: boolean;
  /** A workspace's Focus (V89, decision 830): hidden while it is on, the person's choice kept. */
  focused?: boolean;
  onUnfocus?: () => void;
  /** A workspace just started: its row flashed. */
  flashed?: string | null;
  notice: Notice | null;
  onUnsay: () => void;
  className?: string;
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(() => {
    const kept = readStored(keptAs);
    // `rail` until V119: the strip of icons it folded to.
    return kept === null ? startsHidden : kept !== 'open';
  });
  const narrow = useMedia(NARROW);
  // Beside the page, or away: then it opens over the page.
  const away = hidden || focused || narrow;
  const [over, setOver] = useState(false);
  const open = over && away;
  const width = useSidenavWidth(away);
  const asked = useAskState();
  useWindowFrame();
  // The look as another window of this machine changed it (decision 1259).
  useEffect(followAppearance, []);

  const show = useCallback(() => {
    if (narrow) return setOver(true);
    setOver(false);
    setHidden(false);
    writeStored(keptAs, 'open');
    onUnfocus?.();
  }, [narrow, keptAs, onUnfocus]);
  const hide = useCallback(() => {
    // Open over the page, it only closes.
    if (away) return setOver(false);
    setHidden(true);
    writeStored(keptAs, 'hidden');
  }, [away, keptAs]);

  // Attached before the first paint, as the pages' keys are: a key pressed as soon as the page
  // shows is not lost.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) return setOver(false);
      if (keyIsTaken(event)) return;
      if (event.key === '[') {
        if (away && !open) show();
        else hide();
      } else if (event.key === 'w') {
        const card = document.querySelector<HTMLElement>(`.sidenav ${CARD_NAMES}`);
        if (!card) return;
        if (away) setOver(true);
        requestAnimationFrame(() => card.focus());
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [away, open, show, hide]);

  // A page picked in it is what the person wanted: the sidebar over the page gives way to it.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const side = frame.current?.querySelector('.sidenav');
    const onClick = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('a[href], .workspace-row'))
        setOver(false);
    };
    side?.addEventListener('click', onClick);
    return () => side?.removeEventListener('click', onClick);
  }, [open]);

  const toolbar: ToolbarFrame = {
    ...(away
      ? {
          lead: (
            <>
              <WindowButtons side="left" />
              <button
                type="button"
                className="icon-button plain sidenav-show"
                aria-label="Show the sidebar"
                {...tip('Show the sidebar', { keys: '[', side: 'bottom' })}
                onClick={show}
              >
                <SidenavIcon />
              </button>
            </>
          ),
        }
      : {}),
    ...(asked.ask ? { middle: <AskCapsule state={asked} /> } : {}),
    trail: <WindowButtons side="right" />,
  };
  return (
    <div
      ref={frame}
      className={[
        'shell',
        className,
        away && 'folded',
        open && 'drawer-open',
        width.resizing && 'resizing',
      ]
        .filter(Boolean)
        .join(' ')}
      style={width.style}
    >
      <Sidenav repo={repo} onHide={hide} flashed={flashed} />
      {width.handle}
      {open && <div className="shell-scrim" aria-hidden="true" onClick={hide} />}
      <ToolbarFrameContext.Provider value={toolbar}>{children}</ToolbarFrameContext.Provider>
      <Notices notice={notice} onClose={onUnsay} />
    </div>
  );
}
