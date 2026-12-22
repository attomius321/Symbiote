// A finding's sentence as every part of a review shows it (V119, decision 1257), the names it is about
// set as code; its sign is `graph/SeveritySign.tsx`'s.
import type { Finding } from '@symbiote/core';
import { Fragment } from 'react';
import { findingParts } from './review-list.js';

/** `message`: the finding's own, unless said of the symbol it stands beside (`aboutIt`). */
export function FindingWords({ finding, message }: { finding: Finding; message?: string }) {
  return findingParts(finding, message).map((part, i) =>
    part.code ? (
      <code key={i}>
        <Name text={part.text} />
      </code>
    ) : (
      part.text
    ),
  );
}

/** A name too long for its line ends it after a dot, not in the middle of a word. */
function Name({ text }: { text: string }) {
  return text.split(/(?<=\.)/).map((piece, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {piece}
    </Fragment>
  ));
}
