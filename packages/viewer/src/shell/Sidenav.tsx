import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  DoneIcon,
  GitIcon,
  HistoryIcon,
  IssuesIcon,
  MonitorIcon,
  NucleusIcon,
  OrbitIcon,
  OverviewIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SidenavIcon,
  SkillsIcon,
  SpinIcon,
  WaitingIcon,
} from '../ui/icons.js';
import { Help } from '../ui/Help.js';
import { MAC } from '../ui/keys.js';
import {
  GIT_PAGE,
  ISSUES_PAGE,
  LIVE_PAGE,
  MONITOR_PAGE,
  NUCLEUS_PAGE,
  OVERVIEW_PAGE,
  SETTINGS_PAGE,
  SKILLS_PAGE,
  START_PAGE,
  WORKSPACE_HISTORY_PAGE,
  type Route,
} from './pages.js';
import { Resizer } from '../ui/Resizer.js';
import { nextNucleusMark, type NucleusMark } from '../nucleus/page-agent.js';
import { nucleusWaiting, scribeWaiting } from './waiting.js';
import { useAsks } from './useAsks.js';
import { useNucleusName } from './names.js';
import { useShell } from './shell-context.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { respondTo } from '../workspaces/respond.js';
import { useHive } from './hive.js';
import { HiveSidenavGroups } from './HiveSidenav.js';
import { RefreshButton, useRefresh } from './RefreshButton.js';
import { liveListed } from '../live/live-groups.js';
import { useStarts } from '../workspaces/starting.js';
import { useCardMoves } from '../workspaces/useCardMoves.js';
import { doneGroups } from '../workspaces/row-words.js';
import { findingsOf } from '../overview/normal-overview.js';
import { useFindings } from '../workspaces/useFindings.js';
import { workspaceGroups, type WorkspaceRow } from '../workspaces/workspace-groups.js';
import { mergingAlone } from '../workspaces/merges.js';
import { SidenavGroup } from './SidenavGroup.js';
import { DoneRowItem, MergeRowItem, StartingRow, WorkspaceRowItem } from './SidenavRow.js';
import { UsageFoot } from './UsageFoot.js';
import { WindowButtons } from './WindowButtons.js';
import { loadWidths, saveWidth } from '../ui/widths.js';
import { tip } from '../ui/tip.js';
import { timeOfDay } from '../ui/clock-words.js';

/**
 * Normal mode's groups after the merges (V93, `nkit.js`): what waits for the person first, then
 * what is theirs to review, what does not run, what works; Done today and Earlier fold after them.
 */
const GROUPS = [
  ['waiting', 'Waiting for you'],
  ['review', 'To review'],
  ['stopped', 'Not running'],
  ['working', 'Working'],
] as const;

/** Where this browser keeps whether Done today and Earlier are open (V91's Done, V93). */
const FOLD_KEYS = { today: 'symbiote.viewer.done', earlier: 'symbiote.viewer.done-earlier' };

/** A finished workspace's row, and when it landed where that is known. */
type FinishedRow = WorkspaceRow & { at?: string };

/** The rows' titles, buttons (a merge's, a link), in order. */
const CARD = '.workspace-about';

/**
 * What `w` focuses and the arrows move between: the rows' titles but those of rows being cleaned up
 * or removed (V57), which take no focus.
 */
export const CARD_NAMES = `${CARD}:not(:disabled, [aria-disabled='true'])`;

/** A page agent's mark, kept as it works, and until the person sees what it answered (V35). */
function usePageAgentMark(
  state: Parameters<typeof nextNucleusMark>[1],
  shown: boolean,
): NucleusMark {
  const [mark, setMark] = useState<NucleusMark>(null);
  useEffect(() => {
    setMark((was) => nextNucleusMark(was, state, shown));
  }, [state, shown]);
  return mark;
}

/** A page's row: its icon and name; its agent's mark: "Waits", at work, or answered. */
function PageLink({
  href,
  icon,
  name,
  about,
  keys,
  current,
  waits,
  mark,
}: {
  href: string;
  icon: ReactNode;
  name: string;
  /** Its tip's second line: what the page is, or what its agent does. */
  about: string;
  keys: string;
  current: boolean;
  /** Its agent waits for the person: who, as the row's name says it. */
  waits?: string | undefined;
  mark?: NucleusMark;
}) {
  return (
    <a
      href={href}
      aria-label={waits ? `${name}, ${waits}` : name}
      {...tip(`${name}\n${about}`, { keys, side: 'right' })}
      aria-current={current ? 'page' : undefined}
      data-state={waits ? 'waiting' : (mark ?? undefined)}
    >
      {icon}
      <span className="sidenav-label">{name}</span>
      {waits ? (
        <>
          <span className="sidenav-waits">Waits</span>
          <WaitingIcon />
        </>
      ) : mark === 'working' ? (
        <SpinIcon />
      ) : mark === 'answered' ? (
        <DoneIcon />
      ) : null}
    </a>
  );
}

/**
 * The window's sidebar (V29a; V119, decision 1254): full height, the window's buttons and the
 * project's name at its top; the pages; the workspaces by what each needs from the person, and the
 * merges in Symbiote's queue; the subscriptions' use and Settings at its foot. A row opens its
 * workspace (or merge) in the main area. It hides whole: the toolbar has the button that shows it.
 */
export function Sidenav({
  repo,
  onHide,
  onFind,
  flashed,
}: {
  repo?: string | undefined;
  onHide: () => void;
  /** Opens ⌘K's panel. */
  onFind: () => void;
  /** A workspace just started: its row in view, flashed. */
  flashed: string | null;
}) {
  const shell = useShell();
  const { list, reviews, merges, nucleus, scribe, failing, readAt } = useWorkspaces();
  const refresh = useRefresh();
  // Workspaces being made (V48), until the list has them.
  const starts = useStarts().filter(
    (start) => !list?.workspaces.some((workspace) => workspace.branch === start.branch),
  );
  // Hive mode (HV4, decision 774): only Hive and Done; nothing waits for the person.
  const hiveMode = useHive();
  const groups = useMemo(
    () => workspaceGroups(list?.workspaces ?? [], reviews, { hiveMode }),
    [list, reviews, hiveMode],
  );
  // The findings of the changes analyzed in this run (V93, decision 892), by each tip.
  const graphs = useFindings();
  // Done today and Earlier (decision 877): a landed merge says when.
  const done = useMemo(
    () => doneGroups(groups.done, merges?.merges ?? [], Date.now()),
    [groups.done, merges],
  );
  const finished: { key: 'today' | 'earlier'; title: string; rows: FinishedRow[] }[] = [
    { key: 'today', title: 'Done today', rows: done.today },
    { key: 'earlier', title: 'Earlier', rows: done.earlier },
  ];
  const route = shell?.route;
  const on = (page: Route['page']) => route?.page === page;
  const queued = merges?.merges ?? [];
  // The branches merging now: their workspaces' rows are the merges' (V93), until one fails.
  const merging = useMemo(() => mergingAlone(queued), [queued]);
  const empty =
    list !== null && list.workspaces.length === 0 && queued.length === 0 && starts.length === 0;
  // Nucleus by its name: Alpha Ceph while Hive mode is on (decision 682). Its mark (V35): working
  // while it answers, answered when it did while you were elsewhere; waiting (MC1) on an ask of its
  // own on the page or a dialog in its terminal. Scribe's, on Skills (V41), as Nucleus's (V59).
  const nucleusName = useNucleusName();
  const nucleusMark = usePageAgentMark(nucleus?.conversation?.state, on('nucleus'));
  const nucleusWaits = nucleusWaiting(nucleus, useAsks());
  const scribeMark = usePageAgentMark(scribe?.conversation?.state, on('skills'));
  const scribeWaits = scribeWaiting(scribe);

  // A card whose workspace moves to another group (its agent moved on) is drawn anew there, and
  // the focus would fall to the page: it follows the card. Only the card the focus was on, and
  // only when nothing else took the focus (a blur, the person's own move, forgets it).
  const cardList = useRef<HTMLDivElement>(null);
  useCardMoves(cardList);
  const focused = useRef<HTMLElement | null>(null);
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    focused.current = event.target.matches(CARD) ? event.target : null;
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target === focused.current) focused.current = null;
  };
  useLayoutEffect(() => {
    const card = focused.current;
    if (!card || card.isConnected || document.activeElement !== document.body) return;
    const branch = card.closest<HTMLElement>('[data-branch]')?.dataset.branch;
    const again = branch
      ? cardList.current?.querySelector<HTMLElement>(
          `.workspace-row[data-branch="${CSS.escape(branch)}"] ${CARD}`,
        )
      : null;
    focused.current = again ?? null;
    again?.focus();
  });

  // What every group's rows share: the workspace shown, and what a click does.
  const picked = route?.page === 'workspace' ? route.branch : null;
  const pick = (branch: string) => shell?.navigate({ page: 'workspace', branch });
  const respond = (branch: string) => respondTo(branch, (route) => shell?.navigate(route));

  /** The arrows move between the cards; Enter opens one (it is a button). */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const cards = [...event.currentTarget.querySelectorAll<HTMLElement>(CARD_NAMES)];
    const at = cards.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    cards[
      Math.max(0, Math.min(cards.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))
    ]?.focus();
  };
  const starting = starts.map((start) => <StartingRow key={start.branch} start={start} />);

  return (
    <aside className="sidenav" aria-label="Pages and workspaces">
      <div className="sidenav-top">
        <WindowButtons side="left" />
        <a
          className="sidenav-brand"
          href={GIT_PAGE}
          aria-label={repo ? `Symbiote, ${repo}` : 'Symbiote'}
          {...tip(repo ? `Symbiote, ${repo}` : undefined, { side: 'bottom' })}
        >
          {/* The project's name alone (V88); Symbiote's only where there is no project. */}
          <span className="sidenav-label">{repo ?? 'Symbiote'}</span>
          {/* Hive's word (V92, decision 869): lit by the arrival's last step. */}
          {hiveMode && <span className="hive-word">Hive</span>}
        </a>
        <button
          type="button"
          className="icon-button"
          aria-label="Find"
          {...tip('Find\nA workspace, an issue, a page or a command', {
            keys: MAC ? '⌘+K' : 'Ctrl+K',
            side: 'bottom',
          })}
          onClick={onFind}
        >
          <SearchIcon />
        </button>
        <button
          type="button"
          className="icon-button sidenav-hide"
          aria-label="Hide the sidebar"
          {...tip('Hide the sidebar', { keys: '[', side: 'bottom' })}
          onClick={onHide}
        >
          <SidenavIcon />
        </button>
      </div>
      <nav className="sidenav-pages" aria-label="Pages">
        {/* The Overview (V91, decision 848): first, the page `/` opens. */}
        <PageLink
          href={OVERVIEW_PAGE}
          icon={<OverviewIcon />}
          name="Overview"
          about={
            hiveMode
              ? 'Hive’s work: in flight, stopped, landed today, its limits'
              : 'What waits for you, the agents at work, the merges and the day'
          }
          keys="t"
          current={on('overview')}
        />
        {/* Live (V112e; V117c, decision 1246): second in both modes. In Hive mode, or while a Hive
            workspace is open (1178), `l` opens Hive's Live; otherwise normal mode's. */}
        <PageLink
          href={LIVE_PAGE}
          icon={<OrbitIcon />}
          name="Live"
          about={
            liveListed(hiveMode, list?.workspaces ?? [])
              ? 'Hive’s working groups: who talks to whom now'
              : 'Your workspaces: who acts now, and the hand-offs'
          }
          keys="l"
          current={on('live')}
        />
        <PageLink
          href={NUCLEUS_PAGE}
          icon={<NucleusIcon />}
          name={nucleusName}
          about={
            nucleusWaits
              ? 'Waits for you'
              : nucleusMark === 'working'
                ? 'Working'
                : nucleusMark === 'answered'
                  ? 'Answered while you were away'
                  : 'Your orchestrator: ask, research the web, carry a workspace'
          }
          keys="a"
          current={on('nucleus')}
          waits={nucleusWaits ? 'waits for you' : undefined}
          mark={nucleusMark}
        />
        <PageLink
          href={GIT_PAGE}
          icon={<GitIcon />}
          name="Git"
          about="Every branch’s commits, your changes and the remotes"
          keys="g"
          current={on('git')}
        />
        <PageLink
          href={SKILLS_PAGE}
          icon={<SkillsIcon />}
          name="Skills"
          about={
            scribeWaits
              ? 'Scribe waits for you'
              : scribeMark === 'working'
                ? 'Scribe is writing'
                : scribeMark === 'answered'
                  ? 'Scribe answered while you were away'
                  : 'What agents load to work in this repository'
          }
          keys="i"
          current={on('skills')}
          waits={scribeWaits ? 'Scribe waits for you' : undefined}
          mark={scribeMark}
        />
        <PageLink
          href={MONITOR_PAGE}
          icon={<MonitorIcon />}
          name="Monitor"
          about="Where this checkout’s code is"
          keys="m"
          current={on('monitor')}
        />
        <PageLink
          href={ISSUES_PAGE}
          icon={<IssuesIcon />}
          name="Issues"
          about="The issues of origin’s GitHub or GitLab"
          keys="u"
          current={on('issues')}
        />
        <PageLink
          href={WORKSPACE_HISTORY_PAGE}
          icon={<HistoryIcon />}
          name="History"
          about="The workspaces you cleaned up: what their agents did"
          keys="h"
          current={on('workspace-history')}
        />
      </nav>
      <section className="sidenav-workspaces" aria-label="Workspaces">
        <h2 className="sidenav-heading">
          <span className="sidenav-label">Workspaces</span>
          <RefreshButton state={refresh.state} onClick={refresh.run} />
          {/* A page since V30a: on a diff, its own document, the link loads it. */}
          <a
            className="icon-button"
            href={START_PAGE}
            aria-label="New Workspace"
            {...tip('New Workspace\nA branch, its worktree and an agent', { keys: 'n' })}
            aria-current={on('start') ? 'page' : undefined}
          >
            <PlusIcon />
          </a>
        </h2>
        {/* Why they are kept where they are (Symbiote's cache), or a folder left from before (V25). */}
        {list?.note && <p className="sidenav-note">{list.note}</p>}
        {/* Before the first read: rows' outlines, shown after 150 ms so a fast read draws none. */}
        {!list && (
          <div className="workspace-skeleton" aria-busy="true" aria-label="Listing workspaces">
            {[0, 1, 2].map((n) => (
              <div key={n} className="skeleton-row">
                <span />
                <span />
              </div>
            ))}
          </div>
        )}
        {/* What was read stays; that it is not new is said (V48). */}
        {failing && (
          <p className="sidenav-note stale" role="status">
            {readAt ? `Not updated since ${timeOfDay(readAt)}` : 'Not read'}: Symbiote does not
            answer. Trying again.
          </p>
        )}
        {/* The sidebar's Refresh unanswered (V115): until the next one is. */}
        {refresh.state === 'failed' && !failing && (
          <p className="sidenav-note stale" role="status">
            Symbiote did not answer the refresh.
          </p>
        )}
        {refresh.state === 'done' && (
          <span className="unseen" role="status">
            Workspaces read just now
          </span>
        )}
        {/* In Hive mode, In flight says it (V92): "Nothing yet: start a goal". */}
        {empty && !hiveMode && (
          <p className="sidenav-note">
            No open workspaces.
            <Help label="About workspaces">
              Start one (<kbd>n</kbd>): describe the work, and Symbiote makes its branch and
              worktree and starts an agent there. Or start one from a commit in Git.
            </Help>
          </p>
        )}
        <div
          className="sidenav-list"
          ref={cardList}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
        >
          {hiveMode ? (
            // Not before the first read: "Nothing yet" is said once it is known.
            (list ?? starting.length > 0) && (
              <HiveSidenavGroups
                workspaces={list?.workspaces ?? []}
                reviews={reviews}
                picked={picked}
                onPick={pick}
                starting={starting}
              />
            )
          ) : (
            <>
              {queued.length > 0 && (
                <SidenavGroup group="merging" title="Merging" count={queued.length}>
                  {() =>
                    queued.map((entry) => (
                      <MergeRowItem
                        key={entry.id}
                        entry={entry}
                        title={list?.workspaces.find((w) => w.branch === entry.branch)?.title}
                        picked={route?.page === 'merge' && route.branch === entry.branch}
                        onPick={() => shell?.navigate({ page: 'merge', branch: entry.branch })}
                      />
                    ))
                  }
                </SidenavGroup>
              )}
              {GROUPS.map(([key, title]) => {
                // A workspace being made is at work.
                const making = key === 'working' ? starting : [];
                // A workspace with a merge in the queue shows in Merging alone (V93, the proofs);
                // failed, its card is back for its agent's fix (fix/failed-merge-hides-workspace).
                const rows = groups[key].filter((row) => !merging.has(row.workspace.branch));
                const count = rows.length + making.length;
                return count === 0 ? null : (
                  <SidenavGroup key={key} group={key} title={title} count={count}>
                    {() => (
                      <>
                        {rows.map((row) => (
                          <WorkspaceRowItem
                            key={row.workspace.branch}
                            row={row}
                            picked={picked === row.workspace.branch}
                            flashed={row.workspace.branch === flashed}
                            findings={findingsOf(row.workspace.tip, graphs)}
                            onPick={() => pick(row.workspace.branch)}
                            onRespond={() => respond(row.workspace.branch)}
                          />
                        ))}
                        {making}
                      </>
                    )}
                  </SidenavGroup>
                );
              })}
              {finished.map(({ key, title, rows }) =>
                rows.length === 0 ? null : (
                  <SidenavGroup
                    key={key}
                    group={key === 'today' ? 'done' : 'earlier'}
                    title={title}
                    count={rows.length}
                    fold={FOLD_KEYS[key]}
                  >
                    {(open) =>
                      rows
                        .filter((row) => open || row.workspace.branch === picked)
                        .map((row) => (
                          <DoneRowItem
                            key={row.workspace.branch}
                            workspace={row.workspace}
                            at={row.at}
                            picked={picked === row.workspace.branch}
                            onPick={() => pick(row.workspace.branch)}
                          />
                        ))
                    }
                  </SidenavGroup>
                ),
              )}
            </>
          )}
        </div>
      </section>
      {/* The use of the plan and Settings: not pages one works in. No landmark of its own: the
          Settings page has the navigation named "Settings". */}
      <footer className="sidenav-foot">
        <UsageFoot />
        <a
          className="icon-button"
          href={SETTINGS_PAGE}
          aria-label="Settings"
          {...tip('Settings\nThe look, the agents and every agent’s prompts', { keys: 's' })}
          aria-current={on('settings') ? 'page' : undefined}
        >
          <SettingsIcon />
        </a>
      </footer>
    </aside>
  );
}

/** The sidebar's handle lies over its right border in the shell's grid, not between the two. */
const findSidenav = (handle: HTMLElement) => ({
  panel: handle.parentElement?.querySelector(':scope > .sidenav') ?? null,
  rest: handle.parentElement?.querySelector(':scope > .shell-main') ?? null,
});

/**
 * The sidebar's width as the person drags it (V34): 180–480 px, the main area keeping 480. Gives
 * the shell's style (`--sidenav-open`), whether a drag is on, and the handle, drawn only while the
 * sidebar stands beside the page.
 */
export function useSidenavWidth(hidden: boolean): {
  style: CSSProperties | undefined;
  resizing: boolean;
  handle: ReactNode;
} {
  const [width, setWidth] = useState(() => loadWidths().sidenav);
  const [resizing, setResizing] = useState(false);
  const onResize = useCallback((next: number | null) => {
    setWidth(next ?? undefined);
    saveWidth('sidenav', next);
  }, []);
  return {
    style: width ? ({ '--sidenav-open': `${width}px` } as CSSProperties) : undefined,
    resizing,
    handle: hidden ? null : (
      <Resizer
        label="Resize sidebar"
        side="before"
        variable="--sidenav-open"
        min={180}
        max={480}
        room={480}
        find={findSidenav}
        onResize={onResize}
        onDrag={setResizing}
      />
    ),
  };
}
