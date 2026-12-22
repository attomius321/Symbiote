import { useEffect, useState } from 'react';
import { CloseIcon, DoneIcon, FailedIcon, WarningIcon } from '../ui/icons.js';
import { glassRim } from '../ui/glass-rim.js';
import { KeyNotice } from '../ui/KeyNotice.js';
import { sentence } from '../workspaces/workspace-steps.js';
import type { Notice } from './shell-context.js';

/** How long a notice shows, unless the pointer or the focus is on it. */
const SHOWN_MS = 6_000;

/**
 * What Symbiote says after an action (V119, decision 1264; the status bar's line until then): a start,
 * a checkout, an agent that moved on. A notification at the top right, gone after 6 seconds or at a
 * press on it; one that says what failed, what to look at or what to copy stays until it is closed.
 * Over it, for as long as it is open: that this page has no key.
 */
export function Notices({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  return (
    <div className="notices">
      <KeyNotice />
      {notice && (
        <NoticeCard
          key={`${notice.text}\n${notice.copy ?? ''}`}
          notice={notice}
          onClose={onClose}
        />
      )}
    </div>
  );
}

function NoticeCard({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const [held, setHeld] = useState(false);
  const stays = !!notice.error || !!notice.warning || notice.copy !== undefined;
  useEffect(() => {
    if (stays || held) return;
    const timer = setTimeout(onClose, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [stays, held, onClose]);
  const Sign = notice.error ? FailedIcon : notice.warning ? WarningIcon : DoneIcon;
  return (
    <div
      className="over notice"
      ref={glassRim}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onClick={(event) => {
        if (!stays && !(event.target as Element).closest('a, button')) onClose();
      }}
    >
      <Sign />
      <p className="notice-text" role={notice.error ? 'alert' : 'status'}>
        {notice.text}
        {notice.warning && <span className="warning">{sentence(notice.warning)}</span>}
        {notice.href && (
          <>
            {' '}
            {/* In the shell: the shell opens it in place (V48). */}
            <a className="link" href={notice.href}>
              Open
            </a>
          </>
        )}
        {notice.copy !== undefined && (
          <>
            {' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                navigator.clipboard
                  .writeText(notice.copy ?? '')
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false));
              }}
            >
              {copied === null ? 'Copy the prompt' : copied ? 'Copied' : 'Could not copy'}
            </button>
          </>
        )}
      </p>
      <button
        type="button"
        className="icon-button notice-close"
        aria-label="Close the notice"
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
