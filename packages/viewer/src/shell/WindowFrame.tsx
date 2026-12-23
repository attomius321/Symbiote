import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Finder } from '../find/Finder.js';
import { useFinder } from '../find/useFinder.js';
import { useCommands } from '../ui/commands.js';
import { SidenavIcon } from '../ui/icons.js';
import { keyIsTaken } from '../ui/keys.js';
import { readStored, writeStored } from '../ui/stored.js';
import { tip } from '../ui/tip.js';
import { ToolbarFrameContext, type ToolbarFrame } from '../ui/toolbar-frame.js';
import { useMedia } from '../ui/useMedia.js';
import { followAppearance } from './appearance.js';
import { AskCapsule, useAskState } from './AskCapsule.js';
import { Notices } from './Notices.js';
import { SidebarPlaceContext, type SidebarPlace } from './PageSidebar.js';
import type { Notice } from './shell-context.js';
import { CARD_NAMES, Sidenav, useSidenavWidth } from './Sidenav.js';
import { useWindowFrame, WindowButtons } from './WindowButtons.js';

/** Under this width the sidebar opens over the page. */
const NARROW = '(max-width: 899px)';

interface FrameProps {
  /** Where this browser keeps whether the person hid the sidebar. */
  keptAs?: string;
  /** A workspace's Focus (V89, decision 830): hidden while it is on, the person's choice kept. */
  focused?: boolean;
  onUnfocus?: (() => void) | undefined;
  className?: string | undefined;
  children: ReactNode;
}

/**
 * The window (V119, decision 1254): the sidebar, full height, and beside it the page, whose toolbar
 * carries the window's own parts too (`ToolbarFrame`): with the sidebar hidden, its buttons and the
 * button that shows it; in its middle an agent's ask.
 *
 * `[` hides the sidebar and shows it, `w` goes to its first workspace, open over the page where it is
 * hidden. A page may have a list of its own in the sidebar's place (`PageSidebar`).
 */
function Frame({
  nav,
  middle,
  over,
  keptAs,
  focused = false,
  onUnfocus,
  className,
  children,
}: FrameProps & {
  /** The pages and the workspaces; none where a page is shown alone (`symbiote pr`). */
  nav?: (hide: () => void) => ReactNode;
  /** An agent's ask, in the toolbar's middle. */
  middle?: ReactNode;
  /** Over the page: what Symbiote says after an act. */
  over?: ReactNode;
}) {
  // `rail` until V119: the strip of icons the sidebar folded to.
  const [hidden, setHidden] = useState(() =>
    keptAs ? !['open', null].includes(readStored(keptAs)) : false,
  );
  // A page's own list in the sidebar's place: shown when the page opens, hidden for as long as it
  // is there; the workspaces over it while `w` asked for them.
  const [taken, setTaken] = useState(0);
  const [ownHidden, setOwnHidden] = useState(false);
  const [navAsked, setNavAsked] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [top, setTop] = useState<HTMLElement | null>(null);
  const take = useCallback(() => {
    setTaken((n) => n + 1);
    setOwnHidden(false);
    return () => {
      setTaken((n) => n - 1);
      setNavAsked(false);
    };
  }, []);
  const own = taken > 0;
  const showsOwn = own && !(navAsked && nav);

  const narrow = useMedia(NARROW);
  // Beside the page, or away: then it opens over the page.
  const away = narrow || (own ? ownHidden : hidden || focused || !nav);
  const [drawer, setDrawer] = useState(false);
  const open = drawer && away;
  const width = useSidenavWidth(away);
  useWindowFrame();
  // The look as another window of this machine changed it (decision 1259).
  useEffect(followAppearance, []);

  const show = useCallback(() => {
    if (narrow) return setDrawer(true);
    setDrawer(false);
    if (own) return setOwnHidden(false);
    setHidden(false);
    if (keptAs) writeStored(keptAs, 'open');
    onUnfocus?.();
  }, [narrow, own, keptAs, onUnfocus]);
  const showOwn = useCallback(() => {
    setNavAsked(false);
    show();
  }, [show]);
  const place = useMemo<SidebarPlace>(() => ({ slot, take, show: showOwn }), [slot, take, showOwn]);
  const hide = useCallback(() => {
    // Open over the page, it only closes.
    if (away) return setDrawer(false);
    if (own) return setOwnHidden(true);
    setHidden(true);
    if (keptAs) writeStored(keptAs, 'hidden');
  }, [away, own, keptAs]);

  // Attached before the first paint, as the pages' keys are: a key pressed as soon as the page
  // shows is not lost.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawer(false);
        setNavAsked(false);
        return;
      }
      if (keyIsTaken(event)) return;
      if (event.key === '[') {
        if (away && !open) show();
        else hide();
      } else if (event.key === 'w' && nav) {
        setNavAsked(true);
        if (away) setDrawer(true);
        // Drawn with the next frame, where a page's own list stood.
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(`.sidenav ${CARD_NAMES}`)?.focus(),
        );
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [away, open, show, hide, nav]);

  // A page picked in it is what the person wanted: open over the page, it gives way.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const root = frame.current;
    const onClick = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('.sidenav :is(a[href], [data-go])')
      )
        setDrawer(false);
    };
    root?.addEventListener('click', onClick);
    return () => root?.removeEventListener('click', onClick);
  }, [open]);

  const has = own || !!nav;
  const gone = away && !open;
  useCommands(
    'window',
    has
      ? [
          {
            label: gone ? 'Show the Sidebar' : 'Hide the Sidebar',
            keys: '[',
            icon: SidenavIcon,
            onSelect: gone ? show : hide,
          },
        ]
      : [],
  );
  const toolbar: ToolbarFrame = {
    ...(away
      ? {
          lead: (
            <>
              <WindowButtons side="left" />
              {has && (
                <button
                  type="button"
                  className="icon-button plain sidenav-show"
                  aria-label="Show the sidebar"
                  {...tip('Show the sidebar', { keys: '[', side: 'bottom' })}
                  onClick={show}
                >
                  <SidenavIcon />
                </button>
              )}
            </>
          ),
        }
      : {}),
    ...(middle ? { middle } : {}),
    ...(own ? { list: { top, beside: showsOwn && !away } } : {}),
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
      <SidebarPlaceContext.Provider value={place}>
        {!showsOwn && nav?.(hide)}
        {/* Always there: a page draws in it as soon as it takes the place. */}
        <aside className="sidenav page-sidebar" hidden={!showsOwn}>
          <div className="sidenav-top">
            <WindowButtons side="left" />
            {/* The way out of the page, which its toolbar draws here (PageHead.tsx). */}
            <div className="page-sidebar-back" ref={setTop} />
            <button
              type="button"
              className="icon-button sidenav-hide"
              aria-label="Hide the sidebar"
              {...tip('Hide the sidebar', { keys: '[', side: 'bottom' })}
              onClick={hide}
            >
              <SidenavIcon />
            </button>
          </div>
          <div className="page-sidebar-place" ref={setSlot} />
        </aside>
        {width.handle}
        {open && <div className="shell-scrim" aria-hidden="true" onClick={hide} />}
        <ToolbarFrameContext.Provider value={toolbar}>{children}</ToolbarFrameContext.Provider>
      </SidebarPlaceContext.Provider>
      {over}
    </div>
  );
}

/** `symbiote view`'s window: its sidebar, an agent's ask, its notifications, ⌘K. */
export function WindowFrame({
  repo,
  flashed = null,
  notice,
  onUnsay,
  ...frame
}: FrameProps & {
  repo?: string | undefined;
  /** A workspace just started: its row flashed. */
  flashed?: string | null;
  notice: Notice | null;
  onUnsay: () => void;
}) {
  const asked = useAskState();
  const { setOpen: openAsk } = asked;
  const finder = useFinder();
  const { show: find } = finder;
  const nav = useCallback(
    (hide: () => void) => <Sidenav repo={repo} onHide={hide} onFind={find} flashed={flashed} />,
    [repo, find, flashed],
  );
  return (
    <Frame
      {...frame}
      nav={nav}
      middle={asked.ask ? <AskCapsule state={asked} /> : undefined}
      over={
        <>
          <Notices notice={notice} onClose={onUnsay} />
          {finder.open && <Finder onAsk={() => openAsk(true)} onClose={finder.close} />}
        </>
      }
    />
  );
}

/** The window around a page shown alone (`symbiote pr`, a graph from a file): its own list only. */
export function AloneFrame({ children }: { children: ReactNode }) {
  return (
    <Frame className="alone-frame" over={<Notices notice={null} onClose={() => {}} />}>
      {children}
    </Frame>
  );
}
