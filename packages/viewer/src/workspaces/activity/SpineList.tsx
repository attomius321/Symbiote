// The Thread's rows (V111; shared with the Run tab's running review since V114): a day's row where
// the day changes, every message open, the work between two folded to a line that opens to its
// phases, the marks that stand. Its list, its scroll and what is open are its owner's.
import type { ReactNode, UIEvent } from 'react';
import type { Lexer } from '../../ui/markdown.js';
import type { ToolCall } from './events.js';
import type { ActivityGroup } from './group-parts.js';
import { GroupRow } from './GroupRow.js';
import type { SpineRow } from './spine.js';
import { FoldRow, isLoneNotice, LoneNoticeRow, MessageRow } from './SpineRows.js';
import { CallsContext } from './TaskRow.js';

const dayOf = (at: string) => new Date(at).toDateString();
const dayText = (at: string) =>
  new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** A line of the list: a day's row, a row of the spine, or a phase of an open fold. */
type Line =
  | { key: string; day: string }
  | { key: string; row: SpineRow }
  | { key: string; group: ActivityGroup };

const startOf = (row: SpineRow) => (row.kind === 'work' ? row.start : row.group.start);

export function SpineList({
  spine,
  groups,
  calls,
  open,
  onToggle,
  lexer,
  worktree,
  fresh,
  label,
  cut = false,
  after,
  boxRef,
  onScroll,
  className = 'activity',
}: {
  spine: readonly SpineRow[];
  /** Every group: the days they span. */
  groups: readonly ActivityGroup[];
  calls: ReadonlyMap<string, ToolCall>;
  open: ReadonlySet<string>;
  onToggle: (key: string) => void;
  lexer: Lexer | null;
  worktree: string;
  /** Whether a row came with a later read: it fades in. */
  fresh: (key: string) => boolean;
  /** The list's name. */
  label: string;
  /** Older calls were left out. */
  cut?: boolean;
  after?: ReactNode;
  boxRef?: (element: HTMLElement | null) => void;
  onScroll?: (event: UIEvent<HTMLElement>) => void;
  className?: string;
}) {
  const days = new Set(groups.flatMap((g) => (g.start ? [dayOf(g.start)] : [])));
  const rows: Line[] = [];
  let day: string | null = null;
  for (const row of spine) {
    const start = startOf(row);
    if (days.size > 1 && start && dayOf(start) !== day) {
      day = dayOf(start);
      rows.push({ key: `day:${day}`, day: dayText(start) });
    }
    rows.push({ key: row.key, row });
    if (row.kind === 'work' && open.has(row.key)) {
      for (const group of row.groups) rows.push({ key: group.key, group });
    }
  }

  return (
    <CallsContext.Provider value={calls}>
      <ol ref={boxRef} className={className} aria-label={label} onScroll={onScroll}>
        {cut && (
          <li className="activity-note-row hint">
            Older calls are not shown: Symbiote reads the newest megabyte of them.
          </li>
        )}
        {rows.map((line) => {
          if ('day' in line) {
            return (
              <li key={line.key} className="activity-day">
                <span className="activity-when" />
                <span className="activity-rail" aria-hidden="true" />
                <span className="activity-day-text">{line.day}</span>
              </li>
            );
          }
          if ('group' in line) {
            return (
              <GroupRow
                key={line.key}
                group={line.group}
                open={open.has(line.key)}
                onToggle={onToggle}
                worktree={worktree}
                lexer={lexer}
                fresh={fresh(line.key)}
                inFold
              />
            );
          }
          const { row } = line;
          if (row.kind === 'message') {
            return (
              <MessageRow
                key={row.key}
                group={row.group}
                plan={row.plan}
                open={open.has(row.key)}
                onToggle={onToggle}
                lexer={lexer}
                fresh={fresh(row.key)}
              />
            );
          }
          if (row.kind === 'work') {
            return (
              <FoldRow
                key={row.key}
                row={row}
                open={open.has(row.key)}
                onToggle={onToggle}
                fresh={fresh(row.key)}
              />
            );
          }
          if (isLoneNotice(row.group)) return <LoneNoticeRow key={row.key} group={row.group} />;
          return (
            <GroupRow
              key={row.key}
              group={row.group}
              open={open.has(row.key)}
              onToggle={onToggle}
              worktree={worktree}
              lexer={lexer}
              fresh={fresh(row.key)}
            />
          );
        })}
        {after}
      </ol>
    </CallsContext.Provider>
  );
}
