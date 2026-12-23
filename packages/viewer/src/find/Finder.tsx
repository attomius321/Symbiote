// ⌘K's panel (V119, decision 1265): one field that finds a workspace, an issue, a page or a command, as
// the Mac's Spotlight does. Empty, it starts with what waits for the person, so ⌘K and Return is the
// next thing to answer. Its Background, Theme and Accent Colour show each choice as the arrows pass it
// (decision 1261): Return keeps it, Escape puts the old one back.
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import type { FinishedWorkspace, IssueListAnswer } from '@symbiote/core';
import { FORGE_NAMES, listAddress } from '../issues/issues.js';
import { setAppearance, tileOf, tryAppearance, useAppearance } from '../shell/appearance.js';
import { useHive } from '../shell/hive.js';
import { useNucleusName } from '../shell/names.js';
import { useShell } from '../shell/shell-context.js';
import { setTheme, tryTheme, useTheme } from '../shell/theme.js';
import { useAsks } from '../shell/useAsks.js';
import { offered } from '../ui/commands.js';
import { glassRim } from '../ui/glass-rim.js';
import {
  AppearanceIcon,
  CheckIcon,
  ColourIcon,
  DoneIcon,
  FailedIcon,
  GitIcon,
  HistoryIcon,
  IdleIcon,
  ImageIcon,
  IssuesIcon,
  MonitorIcon,
  MoreIcon,
  NucleusIcon,
  OrbitIcon,
  OverviewIcon,
  PausedIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SkillsIcon,
  SpinIcon,
  StoppedIcon,
  WaitingIcon,
  WarningIcon,
} from '../ui/icons.js';
import { MAC } from '../ui/keys.js';
import type { MenuAction } from '../ui/menu-lines.js';
import { respondTo } from '../workspaces/respond.js';
import { useFindings } from '../workspaces/useFindings.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { lastMergeCheck } from '../workspaces/WorkspaceFacts.js';
import {
  findRows,
  insideRows,
  type FindLook,
  type FindRow,
  type FindSection,
  type FindSign,
  type Inside,
} from './find-rows.js';
import { asksToFind } from './useFinder.js';
import { useKept } from './useKept.js';

const SIGNS: Record<Exclude<FindSign, 'picture'>, () => ReactNode> = {
  run: SpinIcon,
  you: WaitingIcon,
  fail: FailedIcon,
  gone: WarningIcon,
  idle: IdleIcon,
  ok: DoneIcon,
  stopped: StoppedIcon,
  paused: PausedIcon,
  overview: OverviewIcon,
  live: OrbitIcon,
  nucleus: NucleusIcon,
  git: GitIcon,
  skills: SkillsIcon,
  monitor: MonitorIcon,
  issues: IssuesIcon,
  'workspace-history': HistoryIcon,
  settings: SettingsIcon,
  start: PlusIcon,
  background: ImageIcon,
  theme: AppearanceIcon,
  accent: ColourIcon,
  setting: SettingsIcon,
  search: SearchIcon,
  command: MoreIcon,
  on: CheckIcon,
};

/** What the field says while a look is picked, and the list's one group. */
const INSIDE: Record<Inside, { title: string; field: string }> = {
  background: { title: 'Background', field: 'Pick a background' },
  theme: { title: 'Theme', field: 'Pick a theme' },
  accent: { title: 'Accent colour', field: 'Pick an accent colour' },
};

/** Does what a menu's line does: its act, or the file it downloads. */
function doIt(action: MenuAction): void {
  if (action.download === undefined) return action.onSelect?.();
  const link = Object.assign(document.createElement('a'), { href: action.download, download: '' });
  link.click();
}

/** The look as it is tried now; null: as it is kept. */
function show(row: FindRow | undefined): void {
  const { act } = row ?? {};
  tryAppearance(act && 'keep' in act ? act.keep : null);
  tryTheme(act && 'theme' in act ? act.theme : null);
}

export function Finder({
  onAsk,
  onClose,
}: {
  /** Opens what an agent asks, in the toolbar's middle. */
  onAsk: () => void;
  onClose: () => void;
}) {
  const shell = useShell();
  const workspaces = useWorkspaces();
  const asks = useAsks();
  const findings = useFindings();
  const hive = useHive();
  const nucleusName = useNucleusName();
  const theme = useTheme();
  const { background, own, accent } = useAppearance();
  const [typed, setTyped] = useState('');
  const [inside, setInside] = useState<{ name: Inside; look: FindLook } | null>(null);
  // The row picked, by its id: what is read meanwhile does not move the pick; null is the first.
  const [pick, setPick] = useState<string | null>(null);
  const issues = useKept<IssueListAnswer>(listAddress('open', ''), typed.trim() !== '');
  const finished = useKept<{ workspaces: FinishedWorkspace[] }>('/api/workspaces/history');
  // What the window and the page offer, as the panel opened over them.
  const [actions] = useState(() => ({ window: offered('window'), commands: offered('page') }));

  const sections = useMemo<FindSection[]>(() => {
    if (inside) {
      const rows = insideRows(inside.name, typed, inside.look);
      return rows.length > 0 ? [{ title: INSIDE[inside.name].title, rows }] : [];
    }
    const forge = issues?.problem ? undefined : issues?.forge;
    return findRows(typed, {
      ...workspaces,
      asks,
      issues: issues?.issues ?? [],
      ...(forge ? { forge: FORGE_NAMES[forge.kind] } : {}),
      finished: finished?.workspaces ?? [],
      findings,
      check: lastMergeCheck,
      hive,
      nucleusName,
      shown: shell?.route ?? null,
      ...actions,
      now: Date.now(),
    });
  }, [
    typed,
    inside,
    workspaces,
    asks,
    issues,
    finished,
    findings,
    hive,
    nucleusName,
    shell,
    actions,
  ]);
  const rows = useMemo(() => sections.flatMap((section) => section.rows), [sections]);
  const at = Math.max(
    0,
    rows.findIndex((row) => row.id === pick),
  );
  const picked = rows[at];

  const panel = useRef<HTMLDivElement>(null);
  const [before] = useState(() => document.activeElement);
  /** Closes, with the keys where they were: what comes next may take them from there. */
  const leave = useCallback(() => {
    show(undefined);
    if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    onClose();
  }, [before, onClose]);

  // The look the arrows pass; gone from the panel, the one that is kept.
  const trying = inside ? picked : undefined;
  useLayoutEffect(() => show(trying), [trying]);
  useEffect(() => () => show(undefined), []);

  // The key again closes it, and a press elsewhere, which still does what it does there.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!asksToFind(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) leave();
    };
    const away = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', away);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', away);
    };
  }, [leave, onClose]);

  // The picked row in view: the first with its group's title over it.
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (at === 0) list.current?.scrollTo({ top: 0 });
    else
      list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [at, sections]);

  const type = (words: string) => {
    setTyped(words);
    setPick(null);
  };
  const enter = (name: Inside) => {
    const look: FindLook = { background, accent, theme, ...(own ? { own } : {}) };
    setInside({ name, look });
    setTyped('');
    setPick(`${name}:${look[name]}`);
  };
  /** Back to the commands, the look's own picked. */
  const back = () => {
    if (!inside) return;
    setPick(`inside:${inside.name}`);
    setTyped('');
    setInside(null);
  };

  const run = ({ act }: FindRow) => {
    if ('inside' in act) return enter(act.inside);
    if ('keep' in act) {
      const refused = (error: unknown) =>
        shell?.notify({ text: `It could not be kept: ${(error as Error).message}`, error: true });
      setAppearance(act.keep).catch(refused);
    }
    if ('theme' in act) setTheme(act.theme);
    leave();
    if ('run' in act) doIt(act.run);
    else if ('ask' in act) onAsk();
    else if ('respond' in act) respondTo(act.respond, (route) => shell?.navigate(route));
    else if ('go' in act) {
      if (shell?.open) shell.open(act.go);
      else window.location.assign(act.go);
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined) {
      const next = rows[(at + step + rows.length) % rows.length];
      if (next) setPick(next.id);
    } else if (event.key === 'Enter') {
      if (picked) run(picked);
    } else if (event.key === 'Escape') {
      if (inside) back();
      else leave();
      // The page's own Escape waits for the next.
      event.stopPropagation();
    } else if (event.key === 'Backspace' && typed === '' && inside) back();
    // The field keeps the keys: nothing else in the panel takes them.
    else if (event.key !== 'Tab') return;
    event.preventDefault();
  };

  // By place, not by name: an id has no space in it.
  const ids = useId();
  const idOf = (row: FindRow) => `${ids}-${rows.indexOf(row)}`;
  return (
    <div
      ref={(element) => {
        panel.current = element;
        return glassRim(element);
      }}
      className="finder over"
      role="dialog"
      aria-modal="true"
      aria-label="Find"
    >
      <label className="finder-field">
        <SearchIcon />
        <input
          type="text"
          role="combobox"
          aria-label="Find"
          aria-expanded="true"
          aria-controls={`${ids}-list`}
          aria-activedescendant={picked ? idOf(picked) : undefined}
          placeholder={
            inside ? INSIDE[inside.name].field : 'Find a workspace, issue, page or command'
          }
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={typed}
          onChange={(event) => type(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </label>
      <div className="finder-list" ref={list} id={`${ids}-list`} role="listbox" aria-label="Found">
        {sections.map(({ title, rows: own }, i) => (
          <div key={title} role="group" aria-labelledby={`${ids}-group-${i}`}>
            <h3 id={`${ids}-group-${i}`}>{title}</h3>
            {own.map((row) => (
              <div
                key={row.id}
                id={idOf(row)}
                className="finder-row"
                role="option"
                aria-selected={row === picked}
                // The field keeps the keys.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => run(row)}
              >
                <span className="finder-sign" aria-hidden="true">
                  <Sign row={row} own={inside?.look.own} />
                </span>
                <span className="finder-name">{row.title}</span>
                <Hint row={row} trying={trying === row} />
              </div>
            ))}
          </div>
        ))}
        {rows.length === 0 && <p className="finder-none">Nothing by that name</p>}
      </div>
    </div>
  );
}

/** At a row's end: its state, or its key; of a look that is only tried, how it is kept. */
function Hint({ row, trying }: { row: FindRow; trying: boolean }) {
  const looks = 'keep' in row.act || 'theme' in row.act;
  const says =
    row.hint ?? row.keys ?? (trying && looks ? `${MAC ? 'Return' : 'Enter'} keeps it` : undefined);
  return says === undefined ? null : <span className="finder-hint">{says}</span>;
}

/** What stands before a row's name; a background's own picture, an accent's own colour. */
function Sign({ row, own }: { row: FindRow; own?: number | undefined }) {
  const { sign, act } = row;
  if ('keep' in act) {
    const { background, accent } = act.keep;
    if (accent) return <span className={`accent-choice ${accent}`} />;
    if (background === undefined || background === 'none')
      return <span className="finder-picture none" />;
    const pictures = {
      '--dark': `url("${tileOf(background, 'dark', own)}")`,
      '--light': `url("${tileOf(background, 'light', own)}")`,
    } as CSSProperties;
    return <span className="finder-picture" style={pictures} />;
  }
  const Icon =
    'run' in act && act.run.icon ? act.run.icon : SIGNS[sign === 'picture' ? 'background' : sign];
  return <Icon />;
}
