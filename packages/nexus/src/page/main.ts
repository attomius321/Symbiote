// The projects window's page (NX1b; V119): one toolbar with the tabs, Projects, then one per running
// Symbiote, the field that finds a project and Open…; under it the open tab: the table of projects
// with the picked one's inspector, or a Symbiote in a frame (decisions 521–523, 539). A frame opened
// once stays loaded, hidden while another tab is shown. Drawn in the viewer's own stylesheet and its
// classes; this page's own layout is `page/nexus.css`.
// Since NX5 Projects is a table of every repository the nexus knows, one field to find one by any
// part of its path or to type a path (decisions 908–916). Since NX6 home is a tree in it (926), and
// opening a folder that is no repository asks, then makes it one with `git init` (927, 928).
// Since V119 the window and the Symbiotes framed in it are one: one look, one picture behind both.
import type { Appearance } from '../appearance.js';
import { detailView } from './detail-view.js';
import { el, reading } from './dom.js';
import { folderFromHash, foldersHash } from './folders-tab.js';
import { listView } from './list-view.js';
import { frameName, keepStored, pageLook, sharedLook, type Framed } from './look.js';
import { browserReach, reached } from './reach.js';
import { closeTab, hashOf, selectedFrom, titleOf } from './tabs.js';
import { pageState } from './state.js';
import { followFocus, paintTitleBar, windowButtons } from './window-buttons.js';
import { listingReads } from './listings.js';
import { folderName } from './home-view.js';
import { stripView } from './strip-view.js';
import { stoppedView } from './stopped-view.js';
import { homePage } from './home.js';
import { frameAddress, nexusActions } from './actions.js';
import { fieldKeys } from './field.js';
import { nexusReads } from './reads.js';

const state = pageState();

// The page's parts, each over the state; their callbacks reach the parts made after them when
// called, never while the page is made.
const listings = listingReads(state, render);
const list = listView({
  input: (value) => setQuery(value, { fromField: true }),
  key: (event) => onKey(event),
  pick: (at) => {
    const row = state.lastView.rows[at];
    if (row) state.pick = pickOf(at);
    render();
  },
  act: (at) => {
    const row = state.lastView.rows[at];
    if (row) act(row);
  },
  toggle: (at) => {
    const row = state.lastView.rows[at];
    if (row) toggleFolder(row);
  },
  rescan: () => void rescan(),
});
const card = detailView({
  show: (row) => act(row),
  open: (row) => void openSymbiote(row),
  stop: (row, from) => {
    if (row.tab) void stopSymbiote(row.tab, from);
  },
  pin: (row, pinned) => void setPin(row, pinned),
  copy: (row) => copyPath(row),
  type: (text) => typeInField(text),
  goIn: (row) => goIn(row),
});
const { pickOf, toggleFolder, goIn, setQuery, typeInField, onKey } = fieldKeys(state, {
  list,
  render,
  select,
  act: (row) => act(row),
});
const { startAgain, stopSymbiote, openSymbiote, act, setPin, rescan, copyPath } = nexusActions(
  state,
  {
    render,
    select,
    setQuery,
    refresh: () => refresh(),
    readKnown: () => readKnown(),
  },
);
const { readKnown, refresh, read } = nexusReads(state, { render, select, setQuery, list });
const strip = stripView(state, { select, closeStopped });
const stopped = stoppedView(state, { startAgain, closeStopped });
const home = homePage(state, { list, card, reads: listings, pickOf });
/** Under a frame whose page is on its way, which is unseen until it is there. */
const opening = el('section', { class: 'nexus-opening pane', hidden: true });
const framesBox = el('div', { class: 'nexus-frames' });

const open = el(
  'button',
  { type: 'button', class: 'button secondary', title: 'Type the path of a folder to open' },
  'Open…',
);
open.addEventListener('click', () => typeInField('~/'));
const bar = el('header', { class: 'page-head nexus-bar' }, strip.element, list.find, open);
const placeWindowButtons = windowButtons(bar);

document
  .getElementById('root')
  ?.append(
    el(
      'div',
      { class: 'nexus' },
      bar,
      el('main', { class: 'nexus-main' }, home.element, stopped.element, opening, framesBox),
    ),
  );

// ---- one look for the window and its frames (V119, decision 1259) -------------------------------

const framed = (frame: HTMLIFrameElement): Framed[] =>
  frame.contentWindow && frame.dataset.url
    ? [{ window: frame.contentWindow, origin: new URL(frame.dataset.url).origin }]
    : [];

const look = sharedLook({
  page: pageLook,
  frames: () => [...state.frames.values()].flatMap(framed),
  keep: keepStored,
  changed: lookChanged,
});

/** The window's own parts that follow the look. */
function lookChanged(): void {
  placeWindowButtons(pageLook.now().appearance.buttons);
  paintTitleBar();
}

window.addEventListener('message', ({ data, origin, source }) =>
  look.said({ data, origin, source }),
);

// Another window of this machine may have changed the background, the glass, the accent.
window.addEventListener('focus', () => {
  void fetch('/api/appearance', { cache: 'no-store' })
    .then(async (res) => (res.ok ? look.follow((await res.json()) as Appearance) : undefined))
    .catch(() => undefined);
});

window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', paintTitleBar);

// ---- the open tab --------------------------------------------------------------------------------

/** Shows the open tab: its frame (made once, kept), Projects, or a stopped one's panel. */
function show(): void {
  const tab = state.tabs.find((t) => t.root === state.selected);
  // Frames of Symbiotes that stopped, or whose tab closed, are unloaded; a restarted one's moves.
  for (const [root, frame] of state.frames) {
    const its = state.tabs.find((t) => t.root === root);
    if (!its?.url || !state.opened.has(root)) {
      frame.remove();
      state.frames.delete(root);
      state.loading.delete(root);
    } else if (frame.dataset.url !== its.url) {
      frame.dataset.url = its.url;
      void address(root, frame, its.url);
    }
  }
  if (tab?.url) {
    state.opened.add(tab.root);
    if (!state.frames.has(tab.root)) {
      const frame = el('iframe', {
        class: 'nexus-frame',
        title: tab.name,
        // The framed page learns by it, before its first paint, that this window is around it.
        name: frameName(pageLook.now()),
        'data-url': tab.url,
        // Copy SHA, an image pasted into a terminal: the clipboard, as in a tab of its own.
        allow: 'clipboard-read; clipboard-write',
      });
      state.frames.set(tab.root, frame);
      framesBox.append(frame);
      void address(tab.root, frame, tab.url);
    }
  }
  for (const [root, frame] of state.frames) {
    frame.hidden = root !== state.selected;
    frame.toggleAttribute('data-loading', state.loading.has(root));
  }
  drawOpening(tab?.url && state.loading.has(tab.root) ? tab.name : null);
  home.element.hidden = tab !== undefined;
  stopped.element.hidden = !(tab && tab.url === null);
  // Over the page, so away with it: an empty box would take every click.
  framesBox.hidden = !tab?.url;
  if (tab && tab.url === null) stopped.draw(tab);
  else stopped.clear();
  document.title = titleOf(tab);
}

let openingName: string | null = null;

/** What stands under a frame until its page is there: which Symbiote is opening; null, nothing. */
function drawOpening(name: string | null): void {
  if (name === openingName) return;
  openingName = name;
  opening.hidden = name === null;
  opening.replaceChildren(...(name === null ? [] : [reading(`Opening ${name}…`)]));
}

/**
 * Gives a frame its Symbiote's address once this browser reaches it (decision 625): a browser on
 * Windows reaches a new port of WSL's late, and a frame refused once stays refused. A frame
 * unloaded or moved meanwhile is left as it is. Unseen until its page is there: a frame without one
 * is white, in the dark too.
 */
async function address(root: string, frame: HTMLIFrameElement, url: string): Promise<void> {
  state.loading.add(root);
  await reached(url, browserReach);
  if (!frame.isConnected || frame.dataset.url !== url) return;
  // With its open token (SC1): the framed page trades it for its page key, and writes.
  const opened = await frameAddress(url);
  if (!frame.isConnected || frame.dataset.url !== url) return;
  frame.addEventListener(
    'load',
    () => {
      if (frame.dataset.url !== url) return;
      for (const page of framed(frame)) look.tell(page);
      state.loading.delete(root);
      show();
    },
    { once: true },
  );
  frame.src = opened;
}

function render(): void {
  strip.draw();
  home.draw();
  show();
}

// ---- what the person does ----------------------------------------------------------------------

function select(root: string | null, { focusFrame = false } = {}): void {
  state.selected = root;
  // The open tab in the address, with no entry of the nexus's own in the history (decision 521);
  // Projects' with the folder the person went to, if any.
  const hash =
    root === null ? (state.browsed === null ? '' : foldersHash(state.browsed)) : hashOf(root);
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}${hash}`,
  );
  render();
  if (focusFrame && root !== null) state.frames.get(root)?.focus();
}

function closeStopped(root: string): void {
  state.opened.delete(root);
  state.tabs = closeTab(state.tabs, root);
  if (state.selected === root) select(null);
  else render();
}

window.addEventListener('hashchange', () => {
  const next = selectedFrom(window.location.hash);
  const path = folderFromHash(window.location.hash);
  if (next === null && path !== null && path !== state.browsed && state.known) {
    setQuery(folderName(path, state.known.home));
  }
  select(next);
});

// `/` on Projects and Ctrl K anywhere on this page put the focus in the field (decision 910). Keys
// typed in a Symbiote's frame go to its viewer: the frame is another origin.
document.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement | null;
  const typing = !!target?.closest('input, textarea, select, [contenteditable]');
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (state.selected !== null) select(null);
    list.field.focus();
    list.field.select();
  } else if (
    event.key === '/' &&
    !typing &&
    state.selected === null &&
    !event.ctrlKey &&
    !event.metaKey
  ) {
    event.preventDefault();
    list.field.focus();
  }
});

followFocus();
lookChanged();
render();

void readKnown();

void read();
