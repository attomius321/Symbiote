// ⌘K's rows (V119, decision 1265): what the words typed find — workspaces and merges, issues, pages,
// commands, settings, finished workspaces — and, before any are typed, what waits for the person, so
// that ⌘K and Return is the next thing to answer. Pure: tested in `test/find-rows.test.ts`.
import type {
  BranchMerge,
  FinishedWorkspace,
  IssueSummary,
  McpAsk,
  MergeEntry,
  WorkspaceFindings,
  WorkspaceSummary,
} from '@symbiote/core';
import { findingsOf } from '../overview/normal-overview.js';
import { settingsNav, APPEARANCE } from '../settings/settings.js';
import { ACCENTS, BACKGROUNDS, type Appearance } from '../shell/appearance.js';
import { askedBy, asksBy, shownAsk, waitsForPerson } from '../shell/asks.js';
import { hrefOf, type Route } from '../shell/pages.js';
import { THEMES, type Theme } from '../shell/theme.js';
import { nucleusWaiting, scribeWaiting } from '../shell/waiting.js';
import type { MenuAction } from '../ui/menu-lines.js';
import { listTime } from '../ui/when-words.js';
import { mergingAlone } from '../workspaces/merges.js';
import { mergeRowWords, rowState, rowWords, type RowTone } from '../workspaces/row-words.js';
import type { WorkspacesState } from '../workspaces/useWorkspaces.js';
import {
  allRows,
  hiveGroups,
  hiveRowState,
  hiveRowWords,
  workspaceGroups,
  type WorkspaceRow,
} from '../workspaces/workspace-groups.js';
import { workspaceName } from '../workspaces/workspaces.js';

/** A look that ⌘K lets the person try: the arrows show each, Return keeps it. */
export type Inside = 'background' | 'theme' | 'accent';

/** What stands before a row's name: a state's sign, a page's icon, a command's. */
export type FindSign =
  | RowTone
  | 'stopped'
  | 'paused'
  | Exclude<Route['page'], 'workspace' | 'merge' | 'setup'>
  | Inside
  | 'setting'
  | 'search'
  | 'picture'
  /** A page's own command, from its ⋯ menu; `on` while it is on. */
  | 'command'
  | 'on';

/** What Return does. */
export type FindAct =
  /** An address of Symbiote's. */
  | { go: string }
  /** A workspace that waits: opened with its terminal ready for the answer. */
  | { respond: string }
  /** What an agent asks, in the toolbar's middle. */
  | { ask: true }
  | { inside: Inside }
  | { keep: Partial<Appearance> }
  | { theme: Theme }
  | { run: MenuAction };

export interface FindRow {
  id: string;
  title: string;
  /** What else finds it: its branch, its number, what a page has on it. */
  also?: string;
  /** At its end: its state, "#48", where it is. */
  hint?: string;
  /** The key that does the same. */
  keys?: string;
  sign: FindSign;
  act: FindAct;
}

export interface FindSection {
  title: string;
  rows: FindRow[];
}

/** What ⌘K looks in: what the page has read, and what it reads as it opens. */
export interface FindRead extends Pick<
  WorkspacesState,
  'list' | 'reviews' | 'merges' | 'nucleus' | 'scribe'
> {
  asks: readonly McpAsk[];
  issues: readonly IssueSummary[];
  /** The forge the issues are on; absent where there is none, or it cannot be read. */
  forge?: string;
  finished: readonly FinishedWorkspace[];
  findings: WorkspaceFindings['graphs'];
  /** Whether a workspace merges, as last read (its row in the sidebar says the same). */
  check: (workspace: WorkspaceSummary) => BranchMerge | null;
  hive: boolean;
  nucleusName: string;
  /** What is on screen: it comes last of what waits. */
  shown: Route | null;
  /** The window's: the sidebar, the inspector. */
  window: readonly MenuAction[];
  /** The page's own, from its ⋯ menu. */
  commands: readonly MenuAction[];
  now: number;
}

/** How many finished workspaces a list shows; History has the rest. */
export const FINISHED_SHOWN = 6;

/** A name's words, or the typed ones: letters and numbers, lower case. */
const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

/** Each word typed starts a word of the row's name, or of what else finds it. */
function matches(row: FindRow, typed: readonly string[]): boolean {
  const words = wordsOf(`${row.title} ${row.also ?? ''}`);
  return typed.every((word) => words.some((own) => own.startsWith(word)));
}

/** The words typed are its whole name, its whole branch or its number. */
const isNamed = (row: FindRow, typed: string): boolean =>
  [row.title, row.also ?? ''].some((name) => wordsOf(name).join(' ') === typed);

const HIVE_SIGNS = {
  run: 'run',
  you: 'you',
  fail: 'stopped',
  info: 'paused',
  idle: 'idle',
  ok: 'ok',
} as const;

function workspaceRow(row: WorkspaceRow, read: FindRead): FindRow {
  const { workspace, next } = row;
  const base = {
    id: `workspace:${workspace.branch}`,
    title: workspaceName(workspace),
    also: workspace.branch,
  };
  const go = { go: hrefOf({ page: 'workspace', branch: workspace.branch }) };
  if (read.hive) {
    return {
      ...base,
      hint: hiveRowState(workspace, read.now).state,
      sign: HIVE_SIGNS[hiveRowWords(workspace, read.now).tone],
      act: go,
    };
  }
  const findings = findingsOf(workspace.tip, read.findings);
  const words = rowWords(row, read.now, {
    merge: read.check(workspace),
    ...(findings ? { findings } : {}),
  });
  return {
    ...base,
    hint: rowState(words),
    sign: words.tone,
    act: next.group === 'waiting' ? { respond: workspace.branch } : go,
  };
}

function mergeRow(entry: MergeEntry, { list, now }: FindRead): FindRow {
  const title = list?.workspaces.find((w) => w.branch === entry.branch)?.title;
  const words = mergeRowWords(entry, title, now);
  return {
    id: `merge:${entry.branch}`,
    title: words.title,
    also: entry.branch,
    hint: rowState(words),
    sign: words.tone,
    act: { go: hrefOf({ page: 'merge', branch: entry.branch }) },
  };
}

/** The workspaces but those a merge stands for, as the sidebar lists them. */
function workspaceRows(read: FindRead): FindRow[] {
  const alone = mergingAlone(read.merges?.merges ?? []);
  const groups = workspaceGroups(read.list?.workspaces ?? [], read.reviews, {
    hiveMode: read.hive,
  });
  return allRows(groups)
    .filter((row) => !alone.has(row.workspace.branch))
    .map((row) => workspaceRow(row, read));
}

/** The merges in the queue, but those landed: their workspaces say it. */
const mergeRows = (read: FindRead): FindRow[] =>
  (read.merges?.merges ?? [])
    .filter((entry) => entry.state !== 'landed')
    .map((entry) => mergeRow(entry, read));

/** What waits for the person, the one on screen last; in Hive mode what stopped, by its own name. */
function waitingSections(read: FindRead): FindSection[] {
  const { asks, nucleus, scribe, hive, nucleusName, shown } = read;
  const rows: FindRow[] = [];
  const waiting = asks.filter(waitsForPerson);
  const ask = shownAsk(waiting);
  if (ask) {
    const more = waiting.length - 1;
    rows.push({
      id: 'ask',
      title: ask.words,
      hint: `${askedBy(ask, nucleusName)} asks${more > 0 ? `, ${more} more after it` : ''}`,
      sign: 'you',
      act: { ask: true },
    });
  }
  const agents = [
    ['nucleus', nucleusName, nucleusWaiting(nucleus, []) && !asksBy(asks, 'nucleus')],
    ['skills', 'Scribe', scribeWaiting(scribe)],
  ] as const;
  for (const [page, title, waits] of agents)
    if (waits)
      rows.push({
        id: `waits:${page}`,
        title,
        hint: 'Waits for you',
        sign: 'you',
        act: { go: hrefOf({ page }) },
      });

  const workspaces = read.list?.workspaces ?? [];
  const stopped = hive
    ? hiveGroups(workspaces, read.reviews, read.now).stopped.map((row) => workspaceRow(row, read))
    : [];
  const stops = new Set(stopped.map((row) => row.id));
  rows.push(
    ...workspaceRows(read).filter((row) =>
      hive ? row.sign === 'you' && !stops.has(row.id) : 'respond' in row.act,
    ),
    ...(read.merges?.merges ?? [])
      .filter((entry) => entry.state === 'needs-you')
      .map((entry) => mergeRow(entry, read)),
  );
  const here =
    shown?.page === 'workspace' || shown?.page === 'merge' ? `${shown.page}:${shown.branch}` : '';
  const last = (all: FindRow[]) => [
    ...all.filter((row) => row.id !== here),
    ...all.filter((row) => row.id === here),
  ];
  return [
    { title: 'Waiting for you', rows: last(rows) },
    { title: 'Stopped', rows: last(stopped) },
  ];
}

const page = (
  name: Extract<FindSign, Route['page']>,
  title: string,
  keys: string,
  also: string,
): FindRow => ({
  id: `page:${name}`,
  title,
  keys,
  also,
  sign: name,
  act: { go: hrefOf({ page: name }) },
});

/** The pages, in the sidebar's order, and what is on each. */
const pageRows = (nucleus: string): FindRow[] => [
  page('overview', 'Overview', 't', 'home today inbox waiting'),
  page('live', 'Live', 'l', 'hand-offs agents now'),
  page('nucleus', nucleus, 'a', 'orchestrator ask research chat'),
  page('git', 'Git', 'g', 'commits branches changes remotes stashes tags'),
  page('skills', 'Skills', 'i', 'scribe'),
  page('monitor', 'Monitor', 'm', 'code size files lines'),
  page('issues', 'Issues', 'u', 'github gitlab bugs'),
  page('workspace-history', 'History', 'h', 'finished workspaces'),
  page('settings', 'Settings', 's', 'preferences options'),
];

const command = (action: MenuAction): FindRow => ({
  id: `command:${action.label}`,
  title: action.findAs ?? action.label,
  ...(action.checked ? { hint: 'On' } : {}),
  ...(action.keys ? { keys: action.keys } : {}),
  sign: action.checked ? 'on' : 'command',
  act: { run: action },
});

const inside = (name: Inside, title: string, also: string): FindRow => ({
  id: `inside:${name}`,
  title,
  also,
  sign: name,
  act: { inside: name },
});

function commandRows({ window, commands, hive }: FindRead): FindRow[] {
  const now = (actions: readonly MenuAction[]) =>
    actions.filter((action) => !action.disabled).map(command);
  // The sidebar's before the inspector's, as they stand and as their keys do: "[" and "]".
  const sides = [...window].sort((a, b) => ((a.keys ?? '') < (b.keys ?? '') ? -1 : 1));
  return [
    {
      id: 'command:start',
      title: hive ? 'New Goal' : 'New Workspace',
      also: `start create agent branch${hive ? ' workspace' : ''}`,
      keys: 'n',
      sign: 'start',
      act: { go: hrefOf({ page: 'start' }) },
    },
    inside('background', 'Background…', 'picture wallpaper glass look'),
    inside('theme', 'Theme…', 'dark light auto look'),
    inside('accent', 'Accent Colour…', 'color look'),
    ...now(sides),
    ...now(commands),
  ];
}

const settingRows = (): FindRow[] =>
  settingsNav(null).flatMap((section) =>
    section.entries.map((entry) => ({
      id: `setting:${entry.key}`,
      title: entry.name,
      also: (entry.terms ?? []).join(' '),
      hint: section.name,
      sign: 'setting' as const,
      act: { go: `${hrefOf({ page: 'settings' })}?prompt=${encodeURIComponent(entry.key)}` },
    })),
  );

const issueRows = (issues: readonly IssueSummary[]): FindRow[] =>
  issues.map((issue) => ({
    id: `issue:${issue.number}`,
    title: issue.title,
    also: String(issue.number),
    hint: `#${issue.number}`,
    sign: 'issues',
    act: { go: hrefOf({ page: 'issues', number: issue.number }) },
  }));

const finishedRows = ({ finished, now }: FindRead): FindRow[] =>
  [...finished]
    .sort((a, b) => Date.parse(b.finished) - Date.parse(a.finished))
    .map((workspace) => ({
      id: `finished:${workspace.branch}`,
      title: workspaceName(workspace),
      also: workspace.branch,
      hint: listTime(workspace.finished, now),
      sign: 'workspace-history',
      act: { go: hrefOf({ page: 'workspace-history', branch: workspace.branch }) },
    }));

/** The rows of a group that the words find, the one they name whole before the rest. */
function foundIn(rows: readonly FindRow[], typed: readonly string[]): FindRow[] {
  const found = rows.filter((row) => matches(row, typed));
  const whole = typed.join(' ');
  return [
    ...found.filter((row) => isNamed(row, whole)),
    ...found.filter((row) => !isNamed(row, whole)),
  ];
}

/**
 * The list for what is typed. Its groups keep one order, but for a whole name typed: its group is
 * first ("git" is the page before it is in a workspace's title). Last, the forge's search for the
 * words: only the newest open issues are read here.
 */
export function findRows(typed: string, read: FindRead): FindSection[] {
  const words = wordsOf(typed);
  if (words.length === 0) {
    return [...waitingSections(read), { title: 'Commands', rows: commandRows(read) }].filter(
      (section) => section.rows.length > 0,
    );
  }
  const finished = foundIn(finishedRows(read), words);
  const more = finished.length - FINISHED_SHOWN;
  const sections = [
    { title: 'Workspaces', rows: foundIn([...mergeRows(read), ...workspaceRows(read)], words) },
    { title: 'Issues', rows: foundIn(issueRows(read.issues), words) },
    { title: 'Pages', rows: foundIn(pageRows(read.nucleusName), words) },
    { title: 'Commands', rows: foundIn(commandRows(read), words) },
    { title: 'Settings', rows: foundIn(settingRows(), words) },
    {
      title: 'Finished',
      rows: [
        ...finished.slice(0, FINISHED_SHOWN),
        ...(more > 0
          ? [
              {
                id: 'finished',
                title: `${more} more in History`,
                sign: 'workspace-history' as const,
                act: { go: hrefOf({ page: 'workspace-history' }) },
              },
            ]
          : []),
      ],
    },
  ].filter((section) => section.rows.length > 0);
  const whole = words.join(' ');
  const named = (section: FindSection) => section.rows.some((row) => isNamed(row, whole));
  const query = typed.trim();
  return [
    ...sections.filter(named),
    ...sections.filter((section) => !named(section)),
    ...(read.forge && query.length > 1
      ? [
          {
            title: 'Search',
            rows: [
              {
                id: 'search',
                title: `Issues for “${query}”`,
                hint: read.forge,
                sign: 'search' as const,
                act: { go: hrefOf({ page: 'issues', search: query }) },
              },
            ],
          },
        ]
      : []),
  ];
}

/** The look as it is kept, which a look tried goes back to. */
export type FindLook = Pick<Appearance, 'background' | 'own' | 'accent'> & { theme: Theme };

/** The choices of a look, the kept one said. */
export function insideRows(name: Inside, typed: string, look: FindLook): FindRow[] {
  const choice = (id: string, title: string, sign: FindSign, act: FindAct): FindRow => ({
    id: `${name}:${id}`,
    title,
    ...(look[name] === id ? { hint: 'Now' } : {}),
    sign,
    act,
  });
  const rows: FindRow[] =
    name === 'theme'
      ? THEMES.map(({ theme, label }) => choice(theme, label, 'theme', { theme }))
      : name === 'accent'
        ? ACCENTS.map(({ id, name: title }) =>
            choice(id, title, 'accent', { keep: { accent: id } }),
          )
        : [
            ...BACKGROUNDS,
            ...(look.own ? [{ id: 'own', name: 'Your Picture' }] : []),
            { id: 'none', name: 'None' },
          ].map(({ id, name: title }) =>
            choice(id, title, 'picture', { keep: { background: id } }),
          );
  if (name === 'background')
    rows.push({
      id: 'choose',
      title: 'Choose a Picture…',
      sign: 'setting',
      act: { go: `${hrefOf({ page: 'settings' })}?prompt=${APPEARANCE}` },
    });
  const words = wordsOf(typed);
  return words.length === 0 ? rows : foundIn(rows, words);
}
