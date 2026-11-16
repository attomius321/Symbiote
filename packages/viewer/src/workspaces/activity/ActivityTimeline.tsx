// The Thread's timeline (V73; one tab with the conversation since V111, decisions 1131–1137; shared
// with Nucleus's Activity since NU2): the bar (messages, phases and calls, or lines recorded;
// Export, V84; Timeline or Raw events), the live strip, the spine — every message open, the work
// between two folded to a line that opens to its phases — with a day's row where the day changes,
// or the raw stream. Rows keep their keys, so an open one stays open; those a read adds fade in;
// the view follows the end while it is there, or opens at a plan that waits.
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type UIEvent,
} from 'react';
import { useMarkdown } from '../../ui/markdown.js';
import type { ActivityEvent, RawLine } from './events.js';
import type { ActivityGroup } from './group-parts.js';
import type { LiveActivity } from './live.js';
import { GroupRow } from './GroupRow.js';
import { LiveStrip } from './LiveStrip.js';
import { RawStream } from './RawStream.js';
import { ExportMenu } from './ExportMenu.js';
import { spineRows, type SpineRow } from './spine.js';
import { FoldRow, isLoneNotice, LoneNoticeRow, MessageRow } from './SpineRows.js';
import { CallsContext } from './TaskRow.js';

/** How near the end counts as at it: the view follows new rows only from there. */
const END_PX = 24;

type Mode = 'timeline' | 'raw';

/** The groups the bar counts as phases: work, not the milestones between. */
const PHASES = new Set<ActivityGroup['kind']>([
  'explore',
  'implement',
  'docs',
  'test',
  'visual',
  'debug',
  'git',
  'web',
  'symbiote',
  'other',
]);

const dayOf = (at: string) => new Date(at).toDateString();
const dayText = (at: string) =>
  new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A line of the list: a day's row, a row of the spine, or a phase of an open fold. */
type Line =
  | { key: string; day: string }
  | { key: string; row: SpineRow }
  | { key: string; group: ActivityGroup };

const startOf = (row: SpineRow) => (row.kind === 'work' ? row.start : row.group.start);

export function ActivityTimeline({
  events,
  groups,
  live,
  raw,
  worktree,
  ready,
  cut,
  after,
  exportFrom,
  plan = false,
  label = 'Thread',
}: {
  /** The list's name: the tab's. */
  label?: string;
  events: readonly ActivityEvent[];
  groups: readonly ActivityGroup[];
  live: LiveActivity | null;
  /** The raw stream's lines, read when it is shown. */
  raw: () => RawLine[];
  /** Where paths are written short from. */
  worktree: string;
  /** Read once: the rows drawn then come in still, those after fade in. */
  ready: boolean;
  /** Older lines were left out: Symbiote reads the newest megabyte. */
  cut?: boolean;
  /** A note after the rows. */
  after?: ReactNode;
  /** Where this activity is exported (V84), without its format; no Export without it. */
  exportFrom?: string;
  /** The newest report is a plan that waits for the person's OK (decision 1137). */
  plan?: boolean;
}) {
  const [mode, setMode] = useState<Mode>('timeline');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const onToggle = useCallback(
    (key: string) =>
      setOpen((before) => {
        const next = new Set(before);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    [],
  );
  const lexer = useMarkdown();
  const spine = useMemo(() => spineRows(groups, plan), [groups, plan]);
  const calls = useMemo(
    () => new Map(events.flatMap((e) => (e.kind === 'call' ? [[e.call.id, e.call] as const] : []))),
    [events],
  );
  // The timeline's list or the raw stream's box, whichever is shown: it scrolls.
  const box = useRef<HTMLElement | null>(null);
  const setBox = useCallback((element: HTMLElement | null) => {
    box.current = element;
  }, []);
  const atEnd = useRef(true);
  // The rows drawn at first come in still; rows added after, by a read, fade in.
  const first = useRef<Set<string> | null>(null);
  if (first.current === null && ready) {
    first.current = new Set([...spine.map((r) => r.key), ...groups.map((g) => g.key)]);
  }
  useLayoutEffect(() => {
    const shown = box.current;
    if (shown && atEnd.current) shown.scrollTop = shown.scrollHeight;
    // A message, and a phase an open fold gains, both draw a row.
  }, [spine.length, groups.length, lexer, mode]);
  // A plan that waits is read from its head (decision 1137): the tab opens there, once.
  const planKey = spine.find((r) => r.kind === 'message' && r.plan)?.key;
  const placed = useRef<string | null>(null);
  useLayoutEffect(() => {
    const shown = box.current;
    if (!planKey && placed.current !== null) {
      // The plan answered: the view follows the end again, where the reply is.
      placed.current = null;
      atEnd.current = true;
      if (shown) shown.scrollTop = shown.scrollHeight;
      return;
    }
    if (!shown || mode !== 'timeline' || !planKey || placed.current === `${planKey}:${!!lexer}`) {
      return;
    }
    const row = shown.querySelector<HTMLElement>(`[data-key="${CSS.escape(planKey)}"]`);
    if (!row) return;
    shown.scrollTop += row.getBoundingClientRect().top - shown.getBoundingClientRect().top - 8;
    placed.current = `${planKey}:${!!lexer}`;
    atEnd.current = false;
  }, [planKey, lexer, mode]);
  const onScroll = (event: UIEvent<HTMLElement>) => {
    const shown = event.currentTarget;
    atEnd.current = shown.scrollHeight - shown.scrollTop - shown.clientHeight < END_PX;
  };

  const callCount = events.filter((e) => e.kind === 'call').length;
  const phases = groups.filter((g) => PHASES.has(g.kind)).length;
  const messages = spine.filter((r) => r.kind === 'message').length;
  const days = new Set(groups.flatMap((g) => (g.start ? [dayOf(g.start)] : [])));
  const lines = mode === 'raw' ? raw() : [];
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
  const fresh = (key: string) => first.current !== null && !first.current.has(key);

  return (
    <>
      <div className="activity-bar">
        <span className="activity-counts">
          {mode === 'raw'
            ? plural(lines.length, 'line recorded', 'lines recorded')
            : `${plural(messages, 'message', 'messages')} · ${plural(phases, 'phase', 'phases')} · ${plural(callCount, 'call', 'calls')}`}
        </span>
        <span className="activity-bar-end">
          {exportFrom && <ExportMenu from={exportFrom} />}
          <span className="scopes" role="group" aria-label="Show">
            {(['timeline', 'raw'] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                className={mode === choice ? 'scope active' : 'scope'}
                aria-pressed={mode === choice}
                onClick={() => {
                  atEnd.current = true;
                  setMode(choice);
                }}
              >
                {choice === 'timeline' ? 'Timeline' : 'Raw events'}
              </button>
            ))}
          </span>
        </span>
      </div>
      {live && <LiveStrip live={live} />}
      {mode === 'raw' ? (
        <div className="activity-scroll" ref={setBox} onScroll={onScroll}>
          <RawStream lines={lines} worktree={worktree} />
        </div>
      ) : (
        <CallsContext.Provider value={calls}>
          <ol ref={setBox} className="activity" aria-label={label} onScroll={onScroll}>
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
      )}
    </>
  );
}
