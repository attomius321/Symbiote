import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { ChangeWord } from './ChangeWord.js';
import { CHANGE_WORDS, kindMark, kindWord, type SymbolData } from './flow.js';
import { CardFindings } from './SeveritySign.js';
import { DoneIcon, WaitingIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';

const SINCE = {
  new: 'New since the earlier version',
  updated: 'Changed again since the earlier version',
} as const;

/** Reviewed: a card's check. */
export const ReviewedSign = () => (
  <span className="check" role="img" aria-label="Reviewed" {...tip('Reviewed')}>
    <DoneIcon />
  </span>
);

/**
 * A changed symbol or a neighbour, as drawn (V119): its name and, at the line's end, how it changed
 * in a word of its colour (V118, decision 1248), then its signature. Unchanged code has no word. Its
 * place and its kind are in its tooltip.
 */
export function SymbolNode({ data, selected }: NodeProps<Node<SymbolData, 'symbol'>>) {
  const { node, tone, label, signature, findings, reviewed, settled } = data;
  const mark = kindMark(tone);
  const since = node.since === 'new' || node.since === 'updated' ? SINCE[node.since] : undefined;
  const how = mark ? `, ${CHANGE_WORDS[mark.kind]}` : tone === 'context' ? ', not changed' : '';
  return (
    <div
      className={`symbol tone-${tone}${selected ? ' selected' : ''}${reviewed ? ' reviewed' : ''}${settled ? ' settled' : ''}`}
      {...tip(`${node.id}\n${kindWord(node)}${how}`, { code: true })}
    >
      <Handle type="target" position={Position.Left} />
      <div className="symbol-head">
        <span className="symbol-name">{label}</span>
        {since && (
          <span className="symbol-since" role="img" aria-label={since} {...tip(since)}>
            <WaitingIcon />
          </span>
        )}
        {reviewed && <ReviewedSign />}
        <CardFindings findings={findings} />
        {mark && <ChangeWord kind={mark.kind} />}
      </div>
      <div className="symbol-signature">{signature}</div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
