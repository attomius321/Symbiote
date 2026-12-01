import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { SummaryData } from './flow.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';

/**
 * A group card's words (V118, decision 1248): a verb in its direction. "12 callers" or "12 places
 * use it" for what calls or uses the change; "It calls 92" or "It calls or uses 92" for what it
 * calls or uses.
 */
export function summaryWords({
  side,
  count,
  calls,
}: Pick<SummaryData, 'side' | 'count' | 'calls'>): string {
  if (side === 'users')
    return calls
      ? plural(count, 'caller')
      : `${count} ${count === 1 ? 'place uses' : 'places use'} it`;
  return calls ? `It calls ${count}` : `It calls or uses ${count}`;
}

/** Many unchanged neighbours of one changed symbol, as one node; a click shows or hides them. */
export function SummaryNode({ data }: NodeProps<Node<SummaryData, 'summary'>>) {
  const { count, files, projects, expanded } = data;
  const what = summaryWords(data);
  const where = plural(files, 'file') + (projects ? ` · ${plural(projects, 'project')}` : '');
  return (
    <div
      className={`summary-node${expanded ? ' expanded' : ''}`}
      {...tip(`${expanded ? 'Hide' : 'Show'} them: ${what}, in ${where}`)}
    >
      <Handle type="target" position={Position.Left} />
      <div className="summary-count">{what}</div>
      <div className="summary-where">
        <span className="summary-in">{where}</span>
        <span className="summary-action">{expanded ? 'Hide' : `Show all ${count}`}</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
