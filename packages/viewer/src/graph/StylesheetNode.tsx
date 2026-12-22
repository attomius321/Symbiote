import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { ChangeWord } from './ChangeWord.js';
import { CHANGE_WORDS, type ChangeKind, type StylesheetData } from './flow.js';
import { CardFindings } from './SeveritySign.js';
import { ReviewedSign } from './SymbolNode.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';

const KINDS: readonly ChangeKind[] = ['added', 'modified', 'removed', 'moved'];

/** "10 rules: 6 added, 3 edited, 1 removed", or "62 rules added" when they changed one way. */
export function stylesheetWords({ count, noun, kinds }: StylesheetData): string {
  const present = KINDS.filter((kind) => kinds[kind] > 0);
  const what = plural(count, noun);
  if (present.length === 1) return `${what} ${CHANGE_WORDS[present[0] ?? 'modified']}`;
  return `${what}: ${present.map((kind) => `${kinds[kind]} ${CHANGE_WORDS[kind]}`).join(', ')}`;
}

/**
 * A stylesheet's changed rules as one card (V105, decision 979), or a test file's changed symbols
 * and its top level (V118, decision 1250): its file's name and how they changed, then how many; a
 * click shows them in its box, or hides them again. A symbol's card on a second edge, for what it
 * holds.
 */
export function StylesheetNode({ data, selected }: NodeProps<Node<StylesheetData, 'stylesheet'>>) {
  const { name, count, noun, kinds, tone, findings, expanded, reviewed, settled } = data;
  const present = KINDS.filter((kind) => kinds[kind] > 0);
  return (
    <div
      className={`stylesheet-node tone-${tone}${expanded ? ' expanded' : ''}${selected ? ' selected' : ''}${reviewed ? ' reviewed' : ''}${settled ? ' settled' : ''}`}
      {...tip(`${expanded ? 'Hide' : 'Show'} ${stylesheetWords(data)}, in ${data.file}`)}
    >
      <Handle type="target" position={Position.Left} />
      <div className="symbol-head">
        <span className="symbol-name stylesheet-name">{name}</span>
        {reviewed && <ReviewedSign />}
        {!expanded && <CardFindings findings={findings} />}
        {/* Each kind of change in a word, no legend to look it up in (V118, decision 1248). */}
        {present.length === 1 && present[0] ? (
          <ChangeWord kind={present[0]} />
        ) : (
          present.map((kind) => (
            <span key={kind} className={`symbol-mark mark-${kind}`}>
              {kinds[kind]} {CHANGE_WORDS[kind]}
            </span>
          ))
        )}
      </div>
      <div className="card-line">
        <span className="card-what">{plural(count, noun)}</span>
        <span className="card-action">{expanded ? 'Hide' : 'Show'}</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
