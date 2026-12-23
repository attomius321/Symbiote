// The clock of a Live page (V112c, decision 1165; both modes' since V119): it moves on when what the
// page draws changes, when a wire's phase does and when a landed group leaves (1181), never on a
// timer of its own between those.
import { useEffect, useState } from 'react';
import { nextChangeIn } from './live-age.js';
import type { LiveWireIn } from './live-spec.js';

/** Now, as of the last change: of `changed`, of a wire's phase, or of a landed group's leaving. */
export function usePhaseNow(
  changed: unknown,
  wires: readonly LiveWireIn[],
  leaves: readonly string[],
): number {
  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState(changed);
  if (seen !== changed) {
    setSeen(changed);
    setNow(Date.now());
  }
  useEffect(() => {
    const next = nextChangeIn(wires, leaves, now);
    if (next === null) return;
    const timer = setTimeout(() => setNow(Date.now()), next + 20);
    return () => clearTimeout(timer);
  }, [wires, leaves, now]);
  return now;
}
