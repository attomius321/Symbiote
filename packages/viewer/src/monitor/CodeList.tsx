import { useEffect, useRef, type KeyboardEvent } from 'react';
import { tip } from '../ui/tip.js';
import {
  childRows,
  count,
  folderWithin,
  largestFiles,
  percent,
  type CodeNode,
  type ListRow,
} from './codemap.js';

/** What the list ranks: the files under the folder in view, or what is right inside it. */
export type Ranked = 'files' | 'children';

const RANKED: readonly { value: Ranked; label: string }[] = [
  { value: 'files', label: 'Largest files' },
  { value: 'children', label: 'In this folder' },
];

/**
 * The folder's numbers, ranked (RM1, decision 324): the largest files under it, or its own children;
 * each with its lines and its share, and a line where half of the code is reached. The treemap's exact
 * counterpart, and its way in by keyboard. A table of the inspector's (V119), which what it ranks heads.
 */
export function CodeList({
  node,
  ranked,
  onRank,
  hovered,
  selected,
  onHover,
  onPick,
}: {
  node: CodeNode;
  ranked: Ranked;
  onRank: (ranked: Ranked) => void;
  hovered: string | null;
  selected: string | null;
  onHover: (node: CodeNode | null) => void;
  onPick: (node: CodeNode) => void;
}) {
  const rows: ListRow[] = ranked === 'children' ? childRows(node) : largestFiles(node);
  const list = useRef<HTMLOListElement>(null);
  // A file picked on the map shows in the list, where it is one of the listed.
  useEffect(() => {
    if (selected) list.current?.querySelector('.picked')?.scrollIntoView({ block: 'nearest' });
  }, [selected, ranked]);

  /** The arrows move between the rows; Enter or Space picks one (they are buttons). */
  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('.monitor-row')];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    const next = Math.max(
      0,
      Math.min(buttons.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)),
    );
    buttons[next]?.focus();
  };

  return (
    <section className="monitor-list" aria-label="Ranked">
      <div className="table-head monitor-columns">
        <span>
          <span className="pop-up">
            {RANKED.find(({ value }) => value === ranked)?.label}
            <select
              aria-label="What to rank"
              value={ranked}
              onChange={(event) => onRank(event.target.value as Ranked)}
            >
              {RANKED.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </span>
        </span>
        <span>Lines</span>
        <span>Share</span>
      </div>
      <ol
        ref={list}
        className="monitor-rows"
        onKeyDown={onKeyDown}
        onMouseLeave={() => onHover(null)}
      >
        {rows.map((row) => {
          const { node: child } = row;
          const beside = child.children
            ? `${count(child.files)} ${child.files === 1 ? 'file' : 'files'}`
            : folderWithin(child.path, node.path);
          const picked = child.path === selected;
          return (
            <li key={child.path}>
              <button
                type="button"
                className={[
                  'monitor-row monitor-columns',
                  child.path === hovered ? 'hovered' : '',
                  picked ? 'picked' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={picked ? 'true' : undefined}
                onMouseEnter={() => onHover(child)}
                onFocus={() => onHover(child)}
                onClick={() => onPick(child)}
              >
                <span className="monitor-row-names" {...tip(`${child.name} ${beside}`.trim())}>
                  <span className="monitor-row-name">{child.name}</span>
                  {beside && <span className="monitor-row-beside">{beside}</span>}
                </span>
                <span>{count(child.lines)}</span>
                <span className="monitor-row-share">{percent(row.share)}</span>
              </button>
              {row.half && <p className="monitor-half">Half of the lines are above</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
