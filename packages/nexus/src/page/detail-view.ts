// The picked project (NX5, decisions 908, 913, 914, 916; V119), in the inspector: what can be done
// with it, why it did not open or what it waits for, its facts, its other checkouts, what lies beside
// it; a folder's (NX6, decision 929) the folders in it, and Open, which asks, then `git init`s it.
// What it shows is `home.ts`'s to read; this draws it, again only when it changed.
import type { Folder } from '../folders.js';
import type { Found } from '../scan.js';
import { el, failedSign, FOLDER, icon, loading, type Child } from './dom.js';
import { moreActions, type MoreActions } from './more-actions.js';
import type { CardKind } from './pick.js';
import { shownPath, type Row } from './search.js';
import { changesText, checkoutText, momentText, timeText } from './tabs.js';

export interface CardState {
  /** The projects are being read: it says nothing of a pick yet. */
  reading: boolean;
  kind: CardKind;
  row: Row | null;
  home: string;
  now: Date;
  /** The repository's checkouts; undefined while they are read. */
  checkouts: Found[] | null | undefined;
  /** The folder's own entries (a folder's) or those of the folder it is in (a repository's). */
  listing: Folder[] | null | undefined;
  /** Why it did not open. */
  failed: string | null;
  /** Its Symbiote is starting (a folder's too, after `git init`). */
  starting: boolean;
  /** Why the folder cannot be made a repository (home, the top, a drive); null when it can. */
  refused: string | null;
  /** The path just copied. */
  copied: boolean;
}

export interface CardHandlers {
  show: (row: Row) => void;
  open: (row: Row) => void;
  stop: (row: Row, from: HTMLElement) => void;
  pin: (row: Row, pinned: boolean) => void;
  copy: (row: Row) => void;
  /** Types a path into the field: a part of the path, a folder or a repository listed. */
  type: (text: string) => void;
  /** Shows a folder's folders: in home's tree, else typed into the field. */
  goIn: (row: Row) => void;
}

/** A file's or a folder's name and where it is, in a section of the inspector. */
interface Listed {
  name: string;
  path: string;
  repository: boolean;
  /** At its row's end: the branch it has. */
  end?: string;
}

export function detailView(handlers: CardHandlers): {
  element: HTMLElement;
  draw(state: CardState): void;
} {
  const body = el('div', { class: 'inspector-body' });
  const element = el('aside', { class: 'inspector nexus-detail' }, body);
  let drawn = '';
  let more: MoreActions | null = null;
  /** The path shown, and a drawing put off while its menu is open: it would close it. */
  let shown: string | null = null;
  let held: CardState | null = null;

  /** A button; `name`, for a screen reader: whose it is. */
  function button(
    words: Child,
    onClick: (from: HTMLElement) => void,
    {
      kind = '',
      name,
      disabled = false,
    }: { kind?: string; name?: string; disabled?: boolean } = {},
  ) {
    const node = el(
      'button',
      {
        type: 'button',
        class: kind ? `button ${kind}` : 'button',
        ...(name ? { 'aria-label': name } : {}),
        disabled,
      },
      words,
    );
    node.addEventListener('click', () => onClick(node));
    return node;
  }

  const starting = () => button(loading('Starting…'), () => undefined, { disabled: true });

  /** A path from home (or the top), each folder of it a button that lists it in the table. */
  function crumbs(path: string, home: string): HTMLElement {
    const inHome = path === home || path.startsWith(`${home}/`);
    const start = inHome ? home : '/';
    const parts = path.slice(start.length).split('/').filter(Boolean);
    const crumb = (at: string, words: string, name: string, last: boolean): Child => {
      if (last) return words;
      const node = el(
        'button',
        { type: 'button', class: 'nexus-crumb', 'aria-label': name, title: `List ${name}` },
        words,
      );
      const typed = shownPath(at, home);
      node.addEventListener('click', () => handlers.type(typed === '/' ? '/' : `${typed}/`));
      return node;
    };
    const items: Child[] = [
      inHome
        ? crumb(home, '~', 'your home folder', parts.length === 0)
        : crumb('/', '/', 'the top folder', parts.length === 0),
    ];
    let at = inHome ? home : '';
    parts.forEach((name, n) => {
      at = `${at}/${name}`;
      if (inHome || n > 0) items.push('/');
      items.push(crumb(at, name, name, n === parts.length - 1));
    });
    return el('span', { class: 'nexus-crumbs' }, ...items);
  }

  const facts = (pairs: [string, Child][]) =>
    el(
      'dl',
      { class: 'fact-list' },
      ...pairs.flatMap(([name, value]) => [el('dt', {}, name), el('dd', {}, value)]),
    );

  const note = (...words: Child[]) => el('p', { class: 'nexus-note' }, ...words);

  const problem = (words: string) =>
    el('p', { class: 'nexus-note failed', role: 'alert' }, failedSign(), el('span', {}, words));

  /** The first section: the name, what can be done, what to know first, the facts. */
  function about(
    row: Row,
    state: CardState,
    actions: Child[],
    notes: Child[],
    pairs: [string, Child][],
  ): HTMLElement {
    more = moreActions(
      [
        // A pin whose folder is gone has Unpin as its button.
        ...(row.missing
          ? []
          : [
              {
                label: row.pinned ? 'Unpin' : 'Pin',
                onSelect: () => handlers.pin(row, !row.pinned),
              },
            ]),
        { label: 'Copy Path', onSelect: () => handlers.copy(row) },
      ],
      { name: row.name, done: state.copied ? 'Copied' : null, closed },
    );
    return el(
      'section',
      { class: 'inspector-section' },
      el('div', { class: 'nexus-detail-head' }, el('h2', {}, row.name), more.element),
      el('div', { class: 'nexus-detail-actions' }, ...actions),
      ...notes,
      facts([['Folder', crumbs(row.path, state.home)], ...pairs]),
    );
  }

  /** A section of names: each types its path into the field, which lists the folder it is in. */
  function names(
    kind: 'checkouts' | 'beside' | 'in',
    title: string,
    items: readonly Listed[],
    home: string,
    current?: string,
  ) {
    const id = `nexus-names-${kind}`;
    return el(
      'section',
      { class: 'inspector-section', role: 'group', 'aria-labelledby': id },
      el('h3', { class: 'section-head', id }, title),
      ...items.map((item) => {
        const path = shownPath(item.path, home);
        const node = el(
          'button',
          {
            type: 'button',
            class: 'nexus-file',
            title: path,
            ...(item.path === current ? { 'aria-current': 'true' } : {}),
          },
          icon(FOLDER),
          el('span', { class: 'nexus-row-name' }, item.name),
          item.end && el('span', { class: 'nexus-file-end' }, item.end),
        );
        node.addEventListener('click', () => handlers.type(item.repository ? path : `${path}/`));
        return node;
      }),
    );
  }

  function repositoryCard(row: Row, state: CardState): Child[] {
    const { kind, now, home } = state;
    const { tab } = row;
    const actions: Child[] = tab
      ? [
          button('Show', () => handlers.show(row), { name: `Show ${row.name}` }),
          button('Stop', (from) => handlers.stop(row, from), {
            kind: 'secondary',
            name: `Stop ${row.name}`,
          }),
        ]
      : [
          kind === 'starting'
            ? starting()
            : button(kind === 'failed' ? 'Try Again' : 'Open', () => handlers.open(row), {
                name: `${kind === 'failed' ? 'Try Again: ' : 'Open '}${row.name}`,
              }),
        ];
    const pairs: [string, Child][] = tab
      ? [
          ['Branch', checkoutText(tab)],
          ['Changes', changesText(tab.changed)],
          ['Running', momentText('since', tab.started, now)],
          ['Serves at', tab.url.replace(/^http:\/\/|\/$/g, '')],
        ]
      : [
          ['Branch', checkoutText({ branch: row.branch ?? null, head: row.detached ?? null })],
          ...(row.opened ? [['Opened', timeText(row.opened, now)] as [string, Child]] : []),
        ];
    const checkouts = state.checkouts ?? [];
    const parent = row.path.slice(0, row.path.lastIndexOf('/')) || '/';
    const own = new Set([row.path, ...checkouts.map((found) => found.path)]);
    const beside = (state.listing ?? []).filter((entry) => !own.has(entry.path));
    return [
      about(
        row,
        state,
        actions,
        [
          kind === 'starting' && note('Its tab opens as soon as it answers.'),
          kind === 'failed' &&
            state.failed !== null &&
            problem(`${row.name} did not open: ${state.failed}`),
        ],
        pairs,
      ),
      checkouts.length > 1 &&
        names(
          'checkouts',
          'Checkouts of this repository',
          checkouts.map((found) => ({
            name: found.name,
            path: found.path,
            repository: true,
            end: checkoutText({ branch: found.branch ?? null, head: found.detached ?? null }),
          })),
          home,
          row.path,
        ),
      beside.length > 0 && names('beside', `Beside it in ${shownPath(parent, home)}`, beside, home),
    ];
  }

  function folderCard(row: Row, state: CardState): Child[] {
    const where = shownPath(row.path, state.home);
    const actions: Child[] = [
      state.starting
        ? starting()
        : state.refused === null &&
          button(state.failed ? 'Try Again' : 'Open', () => handlers.open(row), {
            name: `${state.failed ? 'Try Again: ' : 'Open '}${row.name}`,
          }),
      button('Go In', () => handlers.goIn(row), {
        kind: 'secondary',
        name: `Go In: ${row.name}`,
      }),
    ];
    const notes: Child[] = state.failed
      ? [problem(`${row.name} did not open: ${state.failed}`)]
      : state.starting
        ? [note('Its tab opens as soon as it answers.')]
        : state.refused !== null
          ? [note(state.refused)]
          : [
              note(
                'No git repository here. Open asks first, then runs ',
                el('code', {}, 'git init'),
                ': it adds a .git folder and nothing else.',
              ),
            ];
    return [
      about(row, state, actions, notes, []),
      state.listing === undefined
        ? el('section', { class: 'inspector-section' }, loading(`Reading ${where}…`, 'p'))
        : state.listing === null
          ? el('section', { class: 'inspector-section' }, note(`${where} could not be read.`))
          : state.listing.length > 0 && names('in', `In ${where}`, state.listing, state.home),
    ];
  }

  const goneCard = (row: Row, state: CardState): Child[] => [
    about(
      row,
      state,
      [
        button('Unpin', () => handlers.pin(row, false), {
          kind: 'secondary',
          name: `Unpin ${row.name}`,
        }),
      ],
      [
        note(
          `${shownPath(row.path, state.home)} is no longer there: moved, renamed or deleted. It stays pinned until you unpin it, in case it comes back.`,
        ),
      ],
      [],
    ),
  ];

  function closed(): void {
    const next = held;
    held = null;
    if (next) draw(next);
  }

  function draw(state: CardState): void {
    const { row } = state;
    if (more?.isOpen() && row?.path === shown) {
      held = state;
      return;
    }
    const key = JSON.stringify([
      state.reading,
      state.kind,
      row,
      state.home,
      state.checkouts,
      state.listing,
      state.failed,
      state.starting,
      state.refused,
      state.copied,
      state.now.toDateString(),
    ]);
    if (key === drawn) return;
    drawn = key;
    // The focus stays on what had it: the button of the same name, or the menu's.
    const active = document.activeElement;
    const focused = element.contains(active) ? active : null;
    const inMenu = more?.element.contains(focused) === true;
    const label = focused?.getAttribute('aria-label') ?? focused?.textContent;
    more = null;
    if (row?.path !== shown) body.scrollTop = 0;
    shown = row?.path ?? null;
    element.setAttribute('aria-label', row ? row.name : 'No project picked');
    const parts: Child[] =
      row === null || state.kind === 'none'
        ? [!state.reading && el('p', { class: 'nexus-none' }, 'No project picked')]
        : state.kind === 'gone'
          ? goneCard(row, state)
          : state.kind === 'folder'
            ? folderCard(row, state)
            : repositoryCard(row, state);
    body.replaceChildren(...parts.filter((part): part is Node | string => !!part));
    const again = [...body.querySelectorAll('button')].find(
      (node) => (node.getAttribute('aria-label') ?? node.textContent) === label,
    );
    if (inMenu) (more as MoreActions | null)?.button.focus();
    else if (focused) again?.focus();
  }

  return { element, draw };
}
