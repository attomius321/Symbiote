// A finding's severity as a sign (V119, decision 1257), and a card's findings as one of them.
import type { Severity } from '@symbiote/core';
import { FailedIcon, NoteIcon, WarningIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { findingCount } from './flow.js';

const SIGNS = { error: FailedIcon, warning: WarningIcon, info: NoteIcon } as const;
const TONES = { error: 'bad', warning: 'warn', info: 'info' } as const;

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

/** A card's findings (V90, decision 835): the worst one's sign, and how many when several. */
export function CardFindings({ findings }: { findings: Record<Severity, number> }) {
  const found = findingCount(findings);
  if (!found) return null;
  const Sign = SIGNS[found.severity];
  return (
    <span
      className={`symbol-count count-${found.severity}`}
      role="img"
      aria-label={found.words}
      {...tip(found.words, { tone: TONES[found.severity] })}
    >
      <Sign />
      {found.count > 1 && found.count}
    </span>
  );
}
