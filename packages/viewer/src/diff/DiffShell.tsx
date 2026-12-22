import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { hrefOf, type Route } from '../shell/pages.js';
import { ShellContext, type Notice, type Shell } from '../shell/shell-context.js';
import { WindowFrame } from '../shell/WindowFrame.js';
import { useTellApp, useWaiting } from '../shell/useWaiting.js';
import { waitingCount } from '../shell/waiting.js';
import { keyIsTaken } from '../ui/keys.js';

/**
 * A diff's page under `symbiote view` (V29a): the window's frame around the diff, its sidebar hidden
 * unless the person shows it (decision 182). A diff is its own document (`/diff/<pair>/`), so a page
 * or a workspace picked here loads the shell.
 */
export function DiffShell({ repo, children }: { repo?: string | undefined; children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const unsay = useCallback(() => setNotice(null), []);
  const navigate = useCallback((route: Route) => window.location.assign(hrefOf(route)), []);
  // Start a workspace is the shell's page (V30a): a diff is its own document, so it loads it.
  const startWorkspace = useCallback(
    (sha?: string) => navigate({ page: 'start', ...(sha ? { at: sha } : {}) }),
    [navigate],
  );

  // n starts a workspace; the frame has the sidebar's keys, the diff's own are the rest.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'n' || keyIsTaken(event)) return;
      event.preventDefault();
      startWorkspace();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startWorkspace]);

  const shell = useMemo<Shell>(
    () => ({
      route: null,
      navigate,
      notify: setNotice,
      startWorkspace,
      // Nothing on a diff's page is left unsaved: its review state saves as it goes.
      setLeaveGuard: () => {},
      setFocused: () => {},
    }),
    [navigate, startWorkspace],
  );
  return (
    <ShellContext.Provider value={shell}>
      <WindowFrame
        repo={repo}
        keptAs="symbiote.viewer.sidenav.diff"
        startsHidden
        notice={notice}
        onUnsay={unsay}
        className="diff-shell"
      >
        <div className="shell-main">{children}</div>
        <TellApp />
      </WindowFrame>
    </ShellContext.Provider>
  );
}

/**
 * Tells the app what waits (N2) from a diff's page too: its window's icon keeps its dot here. Its
 * own component: a new read of the workspaces renders it alone.
 */
function TellApp() {
  const what = useWaiting();
  useTellApp(what ? waitingCount(what) : null);
  return null;
}
