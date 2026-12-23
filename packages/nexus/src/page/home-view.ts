// What the table of projects shows (NX5, NX6; decisions 908–916, 926): the groups and rows for the
// field's text or a path typed, what it says when there are none, and why a folder cannot be made a
// repository. Pure: the DOM is `list-view.ts`'s.
import type { Folder } from '../folders.js';
import { completed, completion, typedPath } from './complete.js';
import {
  entryRow,
  groupsOf,
  homeRows,
  searched,
  shownPath,
  type Group,
  type Row,
} from './search.js';
import { shownFolders } from './tree.js';
import type { View, PageState } from './state.js';
import type { Listings } from './listings.js';

const groupOf = (key: Group['key'], name: string, rows: Row[]): Group => ({
  key,
  name,
  rows,
  rest: [],
  more: 0,
  all: rows.length,
});

/** A folder as the field has it, with its `/`: `~/projects/`, `/`. */
export const folderName = (path: string, homePath: string) =>
  path === '/' ? '/' : `${shownPath(path, homePath)}/`;

/** What the table shows now, from the state and the folders' listings read. */
export function view(state: PageState, reads: Listings): View {
  const { listingOf, folderListing, listedFolders } = reads;
  const none: View = {
    groups: [],
    rows: [],
    ghost: '',
    message: null,
    welcome: false,
    entries: null,
    preferred: null,
  };
  // The running ones too, before any row: they are the table's first.
  if (!state.known || !state.readOnce)
    return { ...none, message: { reading: 'Reading your projects…' } };
  const homePath = state.known.home;
  const parts = { tabs: state.tabs, pins: state.known.pins, known: state.known.repositories };
  const typed = typedPath(state.query, homePath);
  if (typed) {
    const read = listingOf(typed.folder);
    if (!read)
      return { ...none, message: { reading: `Reading ${shownPath(typed.folder, homePath)}…` } };
    if ('error' in read) {
      const title = 'This folder cannot be shown';
      const text = read.error.replaceAll(homePath, '~');
      return { ...none, message: { icon: 'folder', title, text } };
    }
    // A folder in a repository: the folder holding it, the repository picked (decision 554).
    const inside = read.path !== typed.folder;
    const prefix = inside ? '' : typed.prefix;
    const where = shownPath(read.path, homePath);
    const { hits, others } = completion(read.folders, prefix);
    const rowsOf = (entries: Folder[]) => entries.map((entry) => entryRow(entry, parts));
    const groups: Group[] = [];
    if (hits.length > 0) {
      const name = prefix ? `In ${where}, starting with “${prefix}”` : `In ${where}`;
      groups.push(groupOf('hits', name, rowsOf(hits)));
    }
    if (prefix && others.length > 0)
      groups.push(groupOf('others', `Also in ${where}`, rowsOf(others)));
    const next = inside ? state.query : completed(state.query, read.folders);
    return {
      ...none,
      groups,
      rows: groups.flatMap((g) => g.rows),
      ghost: next.startsWith(state.query) ? next.slice(state.query.length) : '',
      message:
        read.folders.length === 0
          ? {
              icon: 'folder',
              title: `No folders in ${where}`,
              text: 'Backspace goes up to the folder holding it.',
            }
          : hits.length === 0
            ? { line: `Nothing in ${where} starts with “${prefix}”` }
            : null,
      entries: read.folders,
      preferred: read.picked,
    };
  }
  const words = state.query.trim();
  const listed = listedFolders();
  // Home (decision 926): as a tree, or every folder of the scan, flat, to search.
  const homeRowsShown = !state.tree
    ? []
    : words
      ? homeRows(
          state.tree.all.map((path) => ({ path })),
          { ...parts, listed },
        )
      : homeRows(
          shownFolders(state.tree, state.openFolders, (path) => {
            const answer = folderListing(path);
            return answer?.map((folder) => folder.path);
          }),
          { ...parts, listed },
        );
  const all = groupsOf({ ...parts, tree: homeRowsShown, flat: words !== '' });
  const groups = searched(all, words, homePath);
  const rows = groups.flatMap((g) => g.rows);
  const firstRun =
    words === '' &&
    !state.tabs.some((t) => t.url !== null) &&
    state.known.pins.length === 0 &&
    !state.known.repositories.some((k) => k.opened);
  return {
    ...none,
    welcome: firstRun,
    groups,
    rows,
    message:
      rows.length > 0
        ? null
        : words
          ? {
              icon: 'search',
              title: 'Nothing found',
              text: `No project or folder of your home has “${words}” in its path.`,
            }
          : state.known.scan === null
            ? { reading: 'Looking in your home folder…' }
            : null,
  };
}

/**
 * Why a folder cannot be made a repository, as the page can tell (the server checks every guard,
 * decision 928): home, the top, a Windows drive.
 */
export function refusedFor(state: { known: PageState['known'] }, path: string): string | null {
  if (!state.known) return null;
  if (path === '/') return 'The top folder (/) cannot be made a repository.';
  if (path === state.known.home)
    return 'Your home folder cannot be made a repository: pick a folder in it.';
  if (state.known.drives.includes(path)) {
    return `The drive ${path} cannot be made a repository: pick a folder on it.`;
  }
  return null;
}
