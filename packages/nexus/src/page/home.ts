// The Projects page (NX5; V119): what went wrong, the table, and the picked project in the inspector.
import { typedPath } from './complete.js';
import { detailView } from './detail-view.js';
import { el, failedSign } from './dom.js';
import { listView } from './list-view.js';
import { cardKind, keptPick, type Pick } from './pick.js';
import type { PageState } from './state.js';
import { refusedFor, view } from './home-view.js';
import type { Listings } from './listings.js';

/** The page over the state: `draw` draws the table and the inspector again. */
export function homePage(
  state: PageState,
  {
    list,
    card,
    reads,
    pickOf,
  }: {
    list: ReturnType<typeof listView>;
    card: ReturnType<typeof detailView>;
    reads: Listings;
    pickOf: (at: number) => Pick | null;
  },
) {
  const { readOpened, checkoutsOf, entriesOf } = reads;
  const problem = el('p', { class: 'nexus-problem', role: 'alert', hidden: true });
  const home = el(
    'section',
    { class: 'nexus-home', id: 'nexus-home', role: 'tabpanel', 'aria-label': 'Projects' },
    problem,
    el('div', { class: 'panes nexus-panes' }, list.element, card.element),
  );

  /** What the line over the table last said: a live region is written once. */
  let said: string | null = null;

  function draw(): void {
    const now = new Date();
    const words = state.failure ?? state.problem;
    if (words !== said) {
      said = words;
      problem.hidden = words === null;
      problem.replaceChildren(...(words === null ? [] : [failedSign(), el('span', {}, words)]));
    }

    readOpened();
    const v = view(state, reads);
    state.lastView = v;
    // The pick (decision 913): kept by its path and place; at first the repository a typed folder
    // is in, else the first row.
    const preferred = v.preferred ? v.rows.findIndex((row) => row.path === v.preferred) : -1;
    state.pick =
      state.pick === null && preferred >= 0 ? pickOf(preferred) : keptPick(v.rows, state.pick);
    const row = state.pick === null ? null : (v.rows[state.pick.at] ?? null);
    const homePath = state.known?.home ?? '';
    const path = typedPath(state.query, homePath) !== null;
    list.draw({
      groups: v.groups,
      pick: state.pick?.at ?? null,
      words: path ? '' : state.query.trim(),
      path,
      home: homePath,
      ghost: v.ghost,
      message: v.message,
      welcome: v.welcome,
      scan: state.known?.scan ?? null,
      scanning: state.scanning,
      now,
      starting: state.starting,
      shown: state.selected === null,
    });
    const starting = row !== null && state.starting.has(row.path);
    const failed = row === null ? null : (state.failures.get(row.path) ?? null);
    const repository = row !== null && row.repository;
    const parent = row ? row.path.slice(0, row.path.lastIndexOf('/')) || '/' : '';
    card.draw({
      reading: v.message !== null && 'reading' in v.message,
      kind: cardKind(row, { starting, failed }),
      row,
      home: homePath,
      now,
      checkouts: repository && row ? checkoutsOf(row.path) : null,
      listing: row === null || row.missing ? null : entriesOf(repository ? parent : row.path),
      failed,
      starting,
      refused: row === null || row.repository ? null : refusedFor(state, row.path),
      copied: row !== null && state.copied === row.path,
    });
  }

  return { element: home, draw };
}
