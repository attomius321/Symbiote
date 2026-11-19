// The sidenav's Refresh (V115): the workspaces, reviews, merges, Nucleus and Scribe read again,
// now, from what is on disk. The stream pushes what Symbiote is told of; a worktree removed in a
// terminal, or an agent's state no hook announced, waits for its safety read, a minute later.
import { useEffect, useRef, useState } from 'react';
import { AlertIcon, DoneIcon, RefreshIcon, SpinIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { refreshWorkspaces } from '../workspaces/useWorkspaces.js';

/** Where a refresh is: none, under way, just done (for `DONE_MS`), or unanswered. */
export type RefreshState = 'idle' | 'reading' | 'done' | 'failed';

/** How long "done" shows before the button is as it was. */
const DONE_MS = 1_500;

/** A refresh's state and the click that starts one; one at a time. */
export function useRefresh(): { state: RefreshState; run: () => void } {
  const [state, setState] = useState<RefreshState>('idle');
  const reading = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const run = () => {
    if (reading.current) return;
    reading.current = true;
    clearTimeout(timer.current);
    setState('reading');
    void refreshWorkspaces().then((answered) => {
      reading.current = false;
      if (!alive.current) return;
      setState(answered ? 'done' : 'failed');
      if (answered) timer.current = setTimeout(() => setState('idle'), DONE_MS);
    });
  };
  return { state, run };
}

const WORDS: Record<RefreshState, string> = {
  idle: 'Refresh the workspaces\nRead them again from disk: their records, worktrees, commits and agents',
  reading: 'Reading the workspaces',
  done: 'Read just now',
  failed: 'Symbiote did not answer: click to try again',
};

/** The button, beside Start a workspace in the sidenav's Workspaces heading. */
export function RefreshButton({ state, onClick }: { state: RefreshState; onClick: () => void }) {
  return (
    <button
      type="button"
      className="icon-button sidenav-refresh"
      aria-label="Refresh the workspaces"
      aria-busy={state === 'reading'}
      data-state={state}
      onClick={onClick}
      {...tip(WORDS[state])}
    >
      {state === 'reading' ? (
        <SpinIcon />
      ) : state === 'done' ? (
        <DoneIcon />
      ) : state === 'failed' ? (
        <AlertIcon />
      ) : (
        <RefreshIcon />
      )}
    </button>
  );
}
