// What an open event of the Activity's phases shows (V73): labelled facts, a copy button for a
// command, its times; shared by a call's row (`GroupRow.tsx`) and a task's end (`TaskRow.tsx`).
import { useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon } from '../../ui/icons.js';
import { tip } from '../../ui/tip.js';

export const timeOf = (at: string, seconds = false) =>
  new Date(at).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
  });

/** A copy button for a command's whole text: a check for a moment once copied. */
export function CopyButton({ text, what }: { text: string; what: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="icon-button activity-copy"
      aria-label={`Copy ${what}`}
      {...tip(copied ? 'Copied' : `Copy ${what}`)}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}

/** One thing recorded of an event, labelled. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
