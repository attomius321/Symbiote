import { inlineParts } from './inline-parts.js';

/** An agent's words, or a finding's, in a line: their code in the code font (`inlineParts`). */
export function InlineWords({ text, names }: { text: string; names?: readonly string[] }) {
  return inlineParts(text, names).map(({ text, code }, i) =>
    code ? <code key={i}>{text}</code> : <span key={i}>{text}</span>,
  );
}
