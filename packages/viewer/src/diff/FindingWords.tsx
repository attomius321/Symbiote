// A finding's sentence as every part of a review shows it (V119, decision 1257), the names it is about
// set as code; its sign is `graph/SeveritySign.tsx`'s.
import type { Finding } from '@symbiote/core';
import { findingParts } from './review-list.js';

/** `message`: the finding's own, unless said of the symbol it stands beside (`aboutIt`). */
export function FindingWords({ finding, message }: { finding: Finding; message?: string }) {
  return findingParts(finding, message).map((part, i) =>
    part.code ? <code key={i}>{part.text}</code> : part.text,
  );
}
