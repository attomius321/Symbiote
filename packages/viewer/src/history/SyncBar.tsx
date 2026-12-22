// Git's remotes on the toolbar (V66e): Fetch, Pull (fast-forward only, merging or rebasing) and Push,
// each an icon; the line under the page's title says how many commits wait to be pulled and pushed.
import { useCallback, useRef, useState, type ReactNode } from 'react';
import type { PullMode, SyncState } from '@symbiote/core';
import { syncWords } from './details.js';
import { DownloadIcon, FetchIcon, PushIcon, SpinIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { glassRim } from '../ui/glass-rim.js';
import { useDismiss } from '../ui/useDismiss.js';

export type SyncRun = 'fetch' | 'pull' | 'push';

const MODES: { mode: PullMode; label: string; about: string }[] = [
  {
    mode: 'ff-only',
    label: 'Fast-Forward Only',
    about: 'Moves the branch to its upstream; refused when they diverged',
  },
  {
    mode: 'merge',
    label: 'Merge',
    about: "Merges the upstream's commits in: a merge commit if needed",
  },
  { mode: 'rebase', label: 'Rebase', about: "Replays the branch's own commits on its upstream" },
];

/** A run's button: its icon, or the wheel while it runs, its name then saying so. */
function RunButton({
  name,
  busyName,
  running,
  icon,
  about,
  ...button
}: {
  name: string;
  busyName: string;
  running: boolean;
  icon: ReactNode;
  about: string;
  disabled: boolean;
  onClick: () => void;
  'aria-haspopup'?: 'menu';
  'aria-expanded'?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={running ? busyName : name}
      aria-busy={running || undefined}
      {...tip(`${name}\n${about}`, { side: 'bottom' })}
      {...button}
    >
      {running ? <SpinIcon /> : icon}
    </button>
  );
}

export function SyncBar({
  sync,
  running,
  onRun,
}: {
  /** The branch against its upstream; null until it is read. */
  sync: SyncState | null;
  /** The run in progress, if any: the others wait. */
  running: SyncRun | null;
  onRun: (run: SyncRun, mode?: PullMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const words = sync ? syncWords(sync) : 'Its upstream is not read yet';
  const detached = sync?.branch === null;
  const noRemote = sync !== null && sync.remotes.length === 0;
  const busy = running !== null;
  return (
    <span className="git-sync" role="group" aria-label="Remotes">
      <RunButton
        name="Fetch"
        busyName="Fetching…"
        running={running === 'fetch'}
        icon={<FetchIcon />}
        about={
          noRemote
            ? 'No remote to fetch from'
            : 'What is new on every remote; branches deleted there go from the list'
        }
        disabled={busy || noRemote}
        onClick={() => onRun('fetch')}
      />
      <span className="git-pull" ref={box}>
        <RunButton
          name="Pull"
          busyName="Pulling…"
          running={running === 'pull'}
          icon={<DownloadIcon />}
          about={words}
          disabled={busy || detached || !sync?.upstream}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        />
        {open && (
          <span
            ref={glassRim}
            className="more-menu git-pull-menu over"
            role="menu"
            aria-label="Pull"
          >
            {MODES.map(({ mode, label, about }) => (
              <button
                key={mode}
                type="button"
                role="menuitem"
                {...tip(about, { side: 'right' })}
                onClick={() => {
                  setOpen(false);
                  onRun('pull', mode);
                }}
              >
                {label}
              </button>
            ))}
          </span>
        )}
      </span>
      <RunButton
        name="Push"
        busyName="Pushing…"
        running={running === 'push'}
        icon={<PushIcon />}
        about={words}
        disabled={busy || detached || noRemote}
        onClick={() => onRun('push')}
      />
    </span>
  );
}
