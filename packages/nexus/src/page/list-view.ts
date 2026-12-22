// The table of projects (NX5, decisions 908–910, 913; NX6, 926; V119) and the field that finds in it:
// the groups and their rows, then home as a tree, under one head. The field, on the toolbar, is a
// combobox: the focus stays in it while ↑↓ move the pick. What is shown is computed elsewhere
// (`home-view.ts`, `search.ts`, `complete.ts`); this draws it, again only when it changed, and leaves
// the field as the person types it.
import type { ScanSummary } from '../repositories.js';
import {
  chevron,
  el,
  failedSign,
  FOLDER,
  icon,
  loading,
  mark,
  nothing,
  PIN,
  reading,
  REFRESH,
  runningDot,
  SEARCH,
  wheel,
  type Child,
} from './dom.js';
import { marks, shownPath, type Group, type Row } from './search.js';
import type { Message } from './state.js';
import { changesText, checkoutText, momentText, timeText } from './tabs.js';

/** What the table draws. */
export interface ListState {
  groups: readonly Group[];
  /** The picked row's place in the rows (a path may be listed twice: in the tree too). */
  pick: number | null;
  /** The words searched, for the marks and the counts ('' while a path is typed). */
  words: string;
  /** A path is typed: a folder's entries, no home under them. */
  path: boolean;
  home: string;
  /** What Tab would add, drawn after the typed text. */
  ghost: string;
  message: Message | null;
  /** A first run: no Symbiote, no pin, nothing opened before. */
  welcome: boolean;
  /** Home's last scan; null while the first runs. */
  scan: ScanSummary | null;
  /** Home is being scanned again. */
  scanning: boolean;
  now: Date;
  starting: ReadonlySet<string>;
  /** The table is on the page, not a Symbiote. */
  shown: boolean;
}

export interface ListHandlers {
  input: (value: string) => void;
  key: (event: KeyboardEvent) => void;
  /** A row picked: its place in the rows. */
  pick: (at: number) => void;
  act: (at: number) => void;
  /** A tree's folder opened or closed by its chevron. */
  toggle: (at: number) => void;
  rescan: () => void;
}

export interface ListView {
  /** The field, for the toolbar. */
  find: HTMLElement;
  field: HTMLInputElement;
  /** The table's pane. */
  element: HTMLElement;
  draw(state: ListState): void;
  /** Scrolls the picked row into the table's sight. */
  reveal(): void;
}

const COLUMNS = ['', 'Name', 'Folder', 'Branch', 'Changes', 'Opened'];

/** A text with the words' places marked. */
function marked(text: string, words: string): Child[] {
  const out: Child[] = [];
  let at = 0;
  for (const [start, end] of marks(text, words)) {
    if (start > at) out.push(text.slice(at, start));
    out.push(el('mark', {}, text.slice(start, end)));
    at = end;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Before the name: it starts, it is gone, it runs, or it is a plain folder (the tree draws its own). */
function lead(row: Row, starting: boolean): Child {
  if (starting) return wheel();
  if (row.missing) return failedSign();
  if (row.tab) return runningDot();
  return !row.repository && row.depth === undefined ? icon(FOLDER) : null;
}

/** What a repository has checked out; '' when that is unknown, or for a folder. */
function branchOf(row: Row): string {
  if (!row.repository) return '';
  if (row.branch !== undefined) return row.branch;
  return row.detached !== undefined ? checkoutText({ branch: null, head: row.detached }) : '';
}

/**
 * A row's cells, one for each of `COLUMNS`. A tree's row says its folder by its place: its name has
 * that column too.
 */
function cells(
  row: Row,
  {
    words,
    home,
    now,
    starting,
  }: { words: string; home: string; now: Date; starting: ReadonlySet<string> },
  group: Group['key'],
): Child[] {
  const tree = row.depth !== undefined;
  const path = shownPath(row.path, home);
  const cell = (name: string, attrs: Record<string, string>, ...children: Child[]) =>
    el('span', { class: `nexus-${name}`, ...attrs }, ...children);
  return [
    cell('lead', {}, lead(row, starting.has(row.path))),
    cell(
      'name',
      tree ? { title: path } : {},
      ...(tree
        ? [
            row.leaf === true
              ? null
              : el(
                  'span',
                  { class: 'nexus-toggle', 'data-toggle': '', 'aria-hidden': 'true' },
                  chevron(row.open === true),
                ),
            icon(FOLDER),
          ]
        : []),
      el('span', { class: 'nexus-row-name' }, ...marked(row.name, words)),
      // Under Pinned the group says it.
      row.pinned &&
        group !== 'pinned' &&
        el('span', { class: 'nexus-row-pin', title: 'Pinned' }, icon(PIN)),
    ),
    !tree && cell('path', { title: path }, ...marked(path, words)),
    row.missing
      ? cell('branch', { class: 'nexus-branch error' }, 'No longer there')
      : cell('branch', { title: branchOf(row) }, branchOf(row)),
    cell(
      row.tab?.changed === 0 ? 'changes none' : 'changes',
      {},
      row.tab && changesText(row.tab.changed),
    ),
    cell('when', {}, timeText(row.tab?.started ?? row.opened ?? '', now)),
  ];
}

export function listView(handlers: ListHandlers): ListView {
  const field = el('input', {
    class: 'search-input nexus-field',
    type: 'text',
    role: 'combobox',
    'aria-label': 'Find a project by name or path',
    'aria-controls': 'nexus-projects nexus-home-rows',
    'aria-expanded': 'true',
    'aria-autocomplete': 'list',
    placeholder: 'Name or path',
    title: 'Any part of a name or a path. Or a path from ~/ or /, which Tab completes. Key: Ctrl K',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  // What Tab would add, drawn after the text typed: a copy of the text, unseen, then the rest.
  const ghostTyped = el('span', { class: 'nexus-ghost-typed' });
  const ghostRest = el('span', { class: 'nexus-ghost-rest' });
  const ghost = el('span', {}, ghostTyped, ghostRest);
  const find = el(
    'label',
    { class: 'find-field nexus-find' },
    icon(SEARCH),
    field,
    el('span', { class: 'nexus-ghost', 'aria-hidden': 'true' }, ghost),
  );
  const head = el(
    'div',
    { class: 'nexus-head', 'aria-hidden': 'true' },
    ...COLUMNS.map((name) => el('span', {}, name)),
  );
  /** A first run's words, over the head. */
  const first = el('div');
  const rows = el('div', { class: 'nexus-rows' });
  const element = el(
    'div',
    { class: 'pane nexus-table' },
    el('div', { class: 'nexus-scroll' }, first, head, rows),
  );

  field.addEventListener('input', () => handlers.input(field.value));
  field.addEventListener('keydown', (event) => handlers.key(event));
  field.addEventListener(
    'scroll',
    () => (ghost.style.transform = `translateX(${-field.scrollLeft}px)`),
  );
  // A click picks and keeps the focus in the field; a double click acts; a tree's chevron opens
  // or closes its folder.
  const placeOf = (event: Event) => {
    const row = (event.target as Element).closest<HTMLElement>('[role="option"]');
    const at = Number(row?.dataset.at);
    return row && Number.isInteger(at) ? at : null;
  };
  rows.addEventListener('mousedown', (event) => {
    if (placeOf(event) !== null) event.preventDefault();
  });
  rows.addEventListener('click', (event) => {
    const at = placeOf(event);
    if (at === null) return;
    handlers.pick(at);
    if ((event.target as Element).closest('[data-toggle]')) handlers.toggle(at);
  });
  rows.addEventListener('dblclick', (event) => {
    const at = placeOf(event);
    if (at !== null && !(event.target as Element).closest('[data-toggle]')) handlers.act(at);
  });

  let drawn = '';

  /** A group's name; while searching, how many of its rows have the words. */
  function groupHead(g: Pick<Group, 'name' | 'all'>, id: string, shown: number, words: string) {
    return [
      el('span', { class: 'nexus-group-name', id }, g.name),
      words !== '' &&
        el(
          'span',
          { class: 'nexus-group-count' },
          `${shown.toLocaleString('en')} of ${g.all.toLocaleString('en')}`,
        ),
    ];
  }

  /** What the last scan of home read, and the button that reads it again (decision 925). */
  function scanned(state: ListState): Child[] {
    if (state.scan === null) return [loading('Looking in your home folder…')];
    const { repositories, folders, ms, at, short } = state.scan;
    const again = el(
      'button',
      {
        type: 'button',
        class: 'icon-button',
        'aria-label': 'Scan home again',
        title: 'Look in your home folder again',
        disabled: state.scanning,
      },
      state.scanning ? wheel() : icon(REFRESH),
    );
    again.addEventListener('click', handlers.rescan);
    return [
      el(
        'span',
        { class: 'nexus-scan', title: `Read in ${ms} ms` },
        `${repositories.toLocaleString('en')} ${repositories === 1 ? 'repository' : 'repositories'} in ${folders.toLocaleString('en')} ${folders === 1 ? 'folder' : 'folders'}, ${momentText('read', at, state.now)}${short ? ', stopped at a limit' : ''}`,
      ),
      again,
    ];
  }

  function optionOf(row: Row, at: number, state: ListState, group: Group['key']): HTMLElement {
    const picked = at === state.pick;
    return el(
      'div',
      {
        class: `nexus-row${row.repository ? '' : ' folder'}${picked ? ' picked on-accent' : ''}`,
        role: 'option',
        id: `nexus-row-${at}`,
        'aria-selected': picked ? 'true' : 'false',
        'data-path': row.path,
        'data-at': String(at),
        ...(row.depth === undefined
          ? {}
          : {
              'aria-level': String(row.depth + 1),
              ...(row.leaf === true ? {} : { 'aria-expanded': row.open ? 'true' : 'false' }),
              style: `--depth: ${row.depth}`,
            }),
      },
      ...cells(row, state, group),
    );
  }

  /** The first run's words (decision 911): over home's tree, or alone where home shows no folder. */
  function firstRun(overTree: boolean): HTMLElement {
    return el(
      'div',
      { class: overTree ? 'nexus-welcome' : 'nothing' },
      mark(),
      el('h2', {}, 'No project is open yet'),
      el(
        'p',
        {},
        ...(overTree
          ? [
              'Pick a folder of your home and open it. One that is no git repository becomes one with ',
              el('code', {}, 'git init'),
              ', after you say yes. ',
            ]
          : []),
        'Run ',
        el('code', {}, 'symbiote view'),
        ' in a repository, and it shows here by itself.',
      ),
    );
  }

  function drawRows(state: ListState): void {
    const key = JSON.stringify([
      state.groups.map((g) => [g.key, g.name, g.more, g.all, g.rows]),
      state.pick,
      state.words,
      state.path,
      state.welcome,
      state.message,
      state.scan,
      state.scanning,
      [...state.starting],
      state.home,
      state.now.toDateString(),
    ]);
    if (key === drawn) return;
    drawn = key;
    const { message, words } = state;
    let index = 0;
    const optionsOf = (g: Group) => g.rows.map((row) => optionOf(row, index++, state, g.key));
    const more = (g: Group) =>
      g.more > 0 &&
      el(
        'p',
        { class: 'nexus-line' },
        `And ${g.more.toLocaleString('en')} more: type more of the name to find them.`,
      );

    const projects = state.groups.filter((g) => g.key !== 'home');
    const listbox = el('div', {
      id: 'nexus-projects',
      role: 'listbox',
      'aria-label': 'Projects',
    });
    projects.forEach((g, n) => {
      const id = `nexus-group-${n}`;
      listbox.append(
        el(
          'div',
          { class: 'nexus-group', role: 'group', 'aria-labelledby': id },
          el(
            'div',
            { class: 'nexus-group-head' },
            ...groupHead(g, id, g.rows.length + g.more, words),
          ),
          ...optionsOf(g),
        ),
      );
    });

    // Home in a list of its own: its head has a button, which no listbox may hold.
    const home = state.groups.find((g) => g.key === 'home');
    const homeShown = !state.path && (home !== undefined || (words === '' && !message));
    const tree =
      homeShown &&
      el(
        'div',
        { class: 'nexus-group' },
        el(
          'div',
          { class: 'nexus-group-head' },
          ...groupHead(
            home ?? { name: 'Home', all: 0 },
            'nexus-group-home',
            home ? home.rows.length + home.more : 0,
            words,
          ),
          words === '' && el('span', { class: 'nexus-group-end' }, ...scanned(state)),
        ),
        home &&
          el(
            'div',
            { id: 'nexus-home-rows', role: 'listbox', 'aria-labelledby': 'nexus-group-home' },
            ...optionsOf(home),
          ),
        home && more(home),
        !home &&
          state.scan !== null &&
          projects.length > 0 &&
          el('p', { class: 'nexus-line' }, 'No folders to show.'),
      );

    head.hidden = index === 0;
    const { welcome } = state;
    first.replaceChildren(...(welcome && state.groups.length > 0 ? [firstRun(true)] : []));
    rows.replaceChildren(
      ...[
        message && 'line' in message && el('p', { class: 'nexus-line' }, message.line),
        projects.length > 0 && listbox,
        tree,
        message && 'reading' in message && reading(message.reading),
        message &&
          'title' in message &&
          nothing(
            message.icon === 'search' ? SEARCH : FOLDER,
            message.title,
            el('p', {}, message.text),
          ),
        welcome && state.groups.length === 0 && !message && firstRun(false),
      ].filter((child) => child instanceof Node),
    );
    const picked = rows.querySelector<HTMLElement>('[aria-selected="true"]');
    if (picked) field.setAttribute('aria-activedescendant', picked.id);
    else field.removeAttribute('aria-activedescendant');
  }

  return {
    find,
    field,
    element,
    draw(state) {
      const ghosted = state.ghost !== '' && field.value !== '';
      ghostTyped.textContent = ghosted ? field.value : '';
      ghostRest.textContent = ghosted ? state.ghost : '';
      field.setAttribute('aria-expanded', String(state.shown));
      drawRows(state);
    },
    reveal() {
      rows.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    },
  };
}
