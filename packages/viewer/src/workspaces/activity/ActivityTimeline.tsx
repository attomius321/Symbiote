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
import { LiveStrip } from './LiveStrip.js';
import { RawStream } from './RawStream.js';
import { ExportMenu } from './ExportMenu.js';
import { spineRows } from './spine.js';
import { SpineList } from './SpineList.js';

/** How near the end counts as at it: the view follows new rows only from there. */
const END_PX = 24;

export type Mode = 'timeline' | 'raw';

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

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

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
  shows,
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
  /**
   * What it shows, where the page's own ⋯ menu picks it and exports it (V119): no bar here, and what
   * goes on now is the toolbar's to say.
   */
  shows?: Mode;
}) {
  const [picked, setMode] = useState<Mode>('timeline');
  const mode = shows ?? picked;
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
    // Clear of the toolbar it scrolls under (`scroll-padding-top`), with some air over its by-line.
    const bar = parseFloat(getComputedStyle(shown).scrollPaddingTop) || 0;
    const top = row.getBoundingClientRect().top - shown.getBoundingClientRect().top;
    shown.scrollTop += top - bar - 20;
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
  const lines = mode === 'raw' ? raw() : [];
  const fresh = useCallback((key: string) => first.current !== null && !first.current.has(key), []);

  return (
    <>
      {shows === undefined && (
        <div className="activity-bar">
          <span className="activity-counts">
            {mode === 'raw'
              ? plural(lines.length, 'line recorded', 'lines recorded')
              : `${plural(messages, 'message', 'messages')}, ${plural(phases, 'phase', 'phases')}, ${plural(callCount, 'call', 'calls')}`}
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
                  {choice === 'timeline' ? 'Timeline' : 'Raw Events'}
                </button>
              ))}
            </span>
          </span>
        </div>
      )}
      {shows === undefined && live && <LiveStrip live={live} />}
      {mode === 'raw' ? (
        <div className="activity-scroll" ref={setBox} onScroll={onScroll}>
          <RawStream lines={lines} worktree={worktree} />
        </div>
      ) : (
        <SpineList
          spine={spine}
          groups={groups}
          calls={calls}
          open={open}
          onToggle={onToggle}
          lexer={lexer}
          worktree={worktree}
          fresh={fresh}
          label={label}
          cut={cut}
          after={after}
          boxRef={setBox}
          onScroll={onScroll}
        />
      )}
    </>
  );
}
