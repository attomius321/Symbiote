// History (V77; V119): the finished workspaces — cleaned up, their records kept — by the day they
// finished, and the one picked beside them, read only (decisions 561–563). Under Issues in the
// sidebar (`h`), at `/workspace-history`; the picked one in `?branch=`, its view after it (`&brief`).
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import type { FinishedWorkspace, WorkKind, WorkspaceHistory as History } from '@symbiote/core';
import { mergedRows, type MergedRow } from '../overview/normal-overview.js';
import { useDay } from '../overview/useDay.js';
import { useShell } from '../shell/shell-context.js';
import { getJson } from '../ui/http.js';
import { HistoryIcon } from '../ui/icons.js';
import { FindField, Nothing, Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { Resizer } from '../ui/Resizer.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { ONE_PANE, useMedia } from '../ui/useMedia.js';
import { loadWidths, saveWidth } from '../ui/widths.js';
import type { Mode } from './activity/ActivityTimeline.js';
import { useNow } from './clock.js';
import { FinishedPane } from './FinishedPane.js';
import {
  byDay,
  costWords,
  historyLine,
  historyView,
  kindsOf,
  matching,
  mergedAs,
  mergedWeek,
  outcomeWord,
  withHistoryView,
  type HistoryView,
} from './history.js';
import { useWorkspaces } from './useWorkspaces.js';
import { AGENT_NAMES, briefTip, workspaceName } from './workspaces.js';

/** The rows' buttons, which the arrows move between. */
const ROWS = '.history-row';

const NO_MERGES: readonly MergedRow[] = [];

/**
 * The finished workspaces, read when the page opens and again when a workspace leaves the list
 * (cleaned up: it comes here); what was read stays while the next is read.
 */
function useHistory(live: string | null): {
  read: History | null;
  error: string | null;
  again: () => void;
} {
  const [state, setState] = useState<{ read: History | null; error: string | null }>({
    read: null,
    error: null,
  });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let gone = false;
    getJson<History>('/api/workspaces/history').then(
      (read) => !gone && setState({ read, error: null }),
      (e: unknown) => !gone && setState((before) => ({ ...before, error: (e as Error).message })),
    );
    return () => {
      gone = true;
    };
  }, [live, round]);
  return { ...state, again: useCallback(() => setRound((n) => n + 1), []) };
}

/** History's page: its toolbar, the list, the picked workspace. */
export function WorkspaceHistory({ branch }: { branch: string | undefined }) {
  const shell = useShell();
  const onePane = useMedia(ONE_PANE);
  const workspaces = useWorkspaces();
  const { list, merges, reviews } = workspaces;
  const { read, error, again } = useHistory(
    list ? list.workspaces.map((w) => w.branch).join('\n') : null,
  );
  const { day, today } = useDay(workspaces);
  const now = useNow();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<WorkKind | null>(null);
  const [view, setView] = useState<HistoryView>(() => historyView(window.location.search));
  const [mode, setMode] = useState<Mode>('timeline');
  const [width, setWidth] = useState(() => loadWidths().history);
  const all = useMemo(() => read?.workspaces ?? [], [read]);
  const rows = useMemo(() => matching(all, query, kind), [all, query, kind]);
  const days = useMemo(() => byDay(rows, new Date(now)), [rows, now]);
  const kinds = useMemo(() => kindsOf(all), [all]);
  // What was merged this week, and when (decision 1267): the Overview's own read of the days.
  const merged = useMemo(
    () =>
      day ? mergedRows(day, merges?.merges ?? [], list?.workspaces ?? [], reviews) : NO_MERGES,
    [day, merges, list, reviews],
  );
  const week = useMemo(
    () => (day ? mergedWeek(merged, day.started, today) : null),
    [merged, day, today],
  );
  // The one the address names; none named, the newest, the address left as it is. One pane at a
  // time, the list until one is named.
  const shown = branch ? all.find((w) => w.branch === branch) : onePane ? undefined : all[0];

  // The view follows the pick in the address (a reload, a link, Back to here keep it).
  useEffect(() => {
    if (!branch) return;
    const here = `${window.location.pathname}${window.location.search}`;
    const next = withHistoryView(here, view);
    if (next !== here) window.history.replaceState(null, '', next);
  }, [branch, view]);

  const pick = (next: string) =>
    shell?.navigate({ page: 'workspace-history', branch: next }, { replace: !onePane });
  // A view picked on the newest, shown with none named: the address names it, so it is kept.
  const onView = (next: HistoryView) => {
    setView(next);
    if (!branch && shown) pick(shown.branch);
  };

  /** The arrows move the pick from row to row, as Git's cursor moves; the focus goes with it. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(ROWS)];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    const next =
      buttons[Math.max(0, Math.min(buttons.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))];
    next?.focus();
    if (!onePane && next?.dataset.branch) pick(next.dataset.branch);
  };

  // The picked row in sight in its list (an address, Back).
  const listRef = useRef<HTMLElement>(null);
  const shownBranch = shown?.branch;
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`${ROWS}[aria-current='true']`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [shownBranch, read]);

  const resize = useCallback((next: number | null) => {
    setWidth(next ?? undefined);
    saveWidth('history', next);
  }, []);

  // A line from the start, so the title stands where it stays.
  const line = read ? historyLine(all.length, week) : error ? undefined : '\u00a0';
  const head = (
    <PageHead
      className="history-toolbar"
      title="History"
      line={line && <span {...tip(read ? line : undefined, { side: 'bottom' })}>{line}</span>}
      back={
        onePane && branch
          ? {
              label: 'All finished workspaces',
              onBack: () => shell?.navigate({ page: 'workspace-history' }),
            }
          : undefined
      }
      actions={
        all.length > 0 && (
          <>
            {kinds.length > 1 && (
              <select
                aria-label="Kind of work"
                value={kind ?? ''}
                onChange={(event) => setKind((event.target.value || null) as WorkKind | null)}
              >
                <option value="">All Kinds</option>
                {kinds.map((each) => (
                  <option key={each} value={each}>
                    {each[0]!.toUpperCase() + each.slice(1)}
                  </option>
                ))}
              </select>
            )}
            <FindField>
              <input
                type="search"
                className="search-input"
                aria-label="Search finished workspaces"
                placeholder="Search"
                value={query}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || query === '') return;
                  event.preventDefault();
                  setQuery('');
                }}
              />
            </FindField>
          </>
        )
      }
    />
  );

  if (!read || all.length === 0) {
    return (
      <div className="page history">
        {head}
        <div className="panes">
          <section className="pane history-none" aria-label="Finished workspaces">
            {read ? (
              <Nothing icon={<HistoryIcon />} title="No finished workspaces yet">
                <p>
                  A workspace comes here when you clean it up, with its brief, its thread and what
                  its agent did.
                </p>
              </Nothing>
            ) : error ? (
              <div className="history-failed" role="alert">
                <Nothing
                  icon={<HistoryIcon />}
                  title="The finished workspaces were not read"
                  action={
                    <button type="button" className="button secondary" onClick={again}>
                      Retry
                    </button>
                  }
                >
                  <p>{error}</p>
                </Nothing>
              </div>
            ) : (
              <Reading>Reading the finished workspaces…</Reading>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="page history">
      {head}
      <div
        className={onePane ? 'panes one-pane' : 'panes'}
        style={width ? ({ '--list-width': `${width}px` } as CSSProperties) : undefined}
      >
        <nav
          ref={listRef}
          className="pane list-pane history-list"
          aria-label="Finished workspaces"
          hidden={onePane && branch !== undefined}
          onKeyDown={onKeyDown}
        >
          {rows.length === 0 ? (
            <Nothing title="Nothing found">
              <p>
                No finished workspace matches{query.trim() ? ` “${query.trim()}”` : ''}
                {kind ? ` among the ${kind === 'fix' ? 'fixes' : `${kind}s`}` : ''}.
              </p>
            </Nothing>
          ) : (
            <div className="list-rows">
              {days.map((group) => (
                <section key={group.key} aria-label={group.label}>
                  <h2 className="list-group">{group.label}</h2>
                  <ul>
                    {group.rows.map((row) => (
                      <li key={row.branch}>
                        <HistoryRow
                          row={row}
                          merge={mergedAs(row, merged)}
                          current={row.branch === shown?.branch}
                          onPick={() => pick(row.branch)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {error && (
            <p className="history-note error" role="alert">
              Not read again: {error}
            </p>
          )}
        </nav>
        <Resizer
          label="Resize the list of finished workspaces"
          side="before"
          variable="--list-width"
          min={260}
          room={420}
          onResize={resize}
          onDrag={(on) => document.documentElement.classList.toggle('resizing-panes', on)}
        />
        {shown ? (
          <FinishedPane
            key={shown.branch}
            entry={shown}
            merge={mergedAs(shown, merged)}
            now={now}
            view={view}
            onView={onView}
            mode={mode}
            onMode={setMode}
          />
        ) : (
          <section className="pane history-none" aria-label="Workspace" hidden={!branch}>
            <Nothing icon={<HistoryIcon />} title={`No finished workspace ${branch}`}>
              <p>It is not cleaned up yet, or was started elsewhere.</p>
            </Nothing>
          </section>
        )}
      </div>
    </div>
  );
}

/** A row of the list: its name, its branch, what became of it; for a Hive workspace what it cost. */
function HistoryRow({
  row,
  merge,
  current,
  onPick,
}: {
  row: FinishedWorkspace;
  merge: MergedRow | undefined;
  current: boolean;
  onPick: () => void;
}) {
  const cost = row.hive ? costWords(row.hive, row.agent && AGENT_NAMES[row.agent.kind]) : null;
  return (
    <button
      type="button"
      className="list-row tall history-row"
      data-branch={row.branch}
      aria-current={current ? 'true' : undefined}
      {...tip(briefTip(row.brief), { side: 'right' })}
      onClick={onPick}
    >
      <span className="list-line">
        <span className="list-name">{workspaceName(row)}</span>
      </span>
      <span className="list-more">
        <span className="history-row-branch">{row.branch}</span>
      </span>
      <span className="list-more">
        <StatusLabel tone={row.outcome === 'merged' ? 'ok' : 'idle'} className="history-outcome">
          {outcomeWord(row, merge)}
        </StatusLabel>
        {/* A Hive workspace's cost (V113): its split in the tooltip. */}
        {cost && (
          <span className="history-cost" {...tip(cost.tip, { side: 'right' })}>
            {cost.total}
          </span>
        )}
      </span>
    </button>
  );
}
