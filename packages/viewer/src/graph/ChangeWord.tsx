import type { GraphNode } from '@symbiote/core';
import { CHANGE_WORDS, kindMark, tone, type ChangeKind } from './flow.js';

/** A kind of change in its colour (V119, decision 1257): "Edited" beside a symbol's name. */
export function ChangeWord({ kind }: { kind: ChangeKind }) {
  const word = CHANGE_WORDS[kind];
  return (
    <span className={`symbol-mark mark-${kind}`}>{word[0]?.toUpperCase() + word.slice(1)}</span>
  );
}

/** A symbol's; nothing for unchanged code. */
export function SymbolWord({ node }: { node: GraphNode }) {
  const mark = kindMark(tone(node));
  return mark && <ChangeWord kind={mark.kind} />;
}
