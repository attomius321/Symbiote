// A finding as every part of a review shows it (V119, decision 1257): its severity's sign, and its
// sentence with the names it is about set as code.
import type { Finding, Severity } from '@symbiote/core';
import { FailedIcon, NoteIcon, WarningIcon } from '../ui/icons.js';
import { findingParts } from './review-list.js';

const SIGNS = { error: FailedIcon, warning: WarningIcon, info: NoteIcon } as const;

/** What a severity is called: an info is a note (V100). */
export const SEVERITY_NAMES = { error: 'error', warning: 'warning', info: 'note' } as const;

export function SeveritySign({ severity }: { severity: Severity }) {
  const Sign = SIGNS[severity];
  return (
    <span
      className={`finding-icon severity-${severity}`}
      role="img"
      aria-label={SEVERITY_NAMES[severity]}
    >
      <Sign />
    </span>
  );
}

/** `message`: the finding's own, unless said of the symbol it stands beside (`aboutIt`). */
export function FindingWords({ finding, message }: { finding: Finding; message?: string }) {
  return findingParts(finding, message).map((part, i) =>
    part.code ? <code key={i}>{part.text}</code> : part.text,
  );
}
