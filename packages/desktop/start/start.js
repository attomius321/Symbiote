// The app's start page (N1b; V119): the window as `symbiote view` has it, before one serves in it:
// the repositories opened before in its sidebar, in its middle what is under way or what to do.
// `symbioteStart` is the preload's, for this page only; `look.js` has marked the look by now.
'use strict';

const api = window.symbioteStart;
const params = new URLSearchParams(window.location.search);
/** The repository whose server starts; else the one that did not open, or whose server `ended`. */
const opening = params.get('opening');
const repo = params.get('repo');
const why = params.get('error') ?? params.get('ended');
/** A folder that is no git repository, which `git init` can make one (NU11). */
const plain = params.get('plain');

const root = document.documentElement;
const byId = (id) => document.getElementById(id);
const folderName = (path) => path.split('/').filter(Boolean).pop() ?? path;
/** `path` as a person writes it: the home folder is ~. */
const written = (path) =>
  path === api.home || path.startsWith(`${api.home}/`) ? `~${path.slice(api.home.length)}` : path;
const sentence = (words) => words.charAt(0).toUpperCase() + words.slice(1);

// ---- what is under way, or what to do -----------------------------------------------------------

if (opening) {
  // The project's name where its own page has it, and nothing yet of what comes under it.
  byId('name').textContent = folderName(opening);
  byId('title').textContent = '';
  byId('recent').hidden = true;
  byId('opening-name').textContent = `Opening ${folderName(opening)}…`;
  byId('opening').title = opening;
  byId('opening').hidden = false;
} else if (why) {
  byId('failed-title').textContent = !repo
    ? 'One step is missing'
    : `${folderName(repo)} ${params.has('ended') ? 'stopped' : 'did not open'}`;
  byId('failed-why').textContent = sentence(why);
  byId('failed').hidden = false;
  if (repo) {
    const again = byId('again');
    again.textContent = params.has('ended') ? 'Open Again' : 'Try Again';
    again.hidden = false;
    again.addEventListener('click', () => api.open(repo));
  }
} else if (plain) {
  byId('plain-title').textContent = `${folderName(plain)} is no git repository yet`;
  byId('plain').hidden = false;
  byId('init').addEventListener('click', () => api.open(plain, true));
} else byId('none').hidden = false;

const mac = api.platform === 'darwin';
for (const button of document.querySelectorAll('[data-choose]')) {
  button.title = `Choose its folder (${mac ? '⌘O' : 'Ctrl+O'})`;
  button.addEventListener('click', () => api.choose());
}
window.addEventListener('keydown', (event) => {
  if (opening || !(mac ? event.metaKey : event.ctrlKey) || event.key.toLowerCase() !== 'o') return;
  event.preventDefault();
  api.choose();
});

// ---- the repositories opened before -------------------------------------------------------------

function drawRecent(repos) {
  byId('no-recent').hidden = repos.length > 0;
  byId('recent-list').replaceChildren(
    ...repos.map((path) => {
      const row = byId('recent-row').content.cloneNode(true);
      const [open, remove] = row.querySelectorAll('button');
      row.querySelector('.list-name').textContent = folderName(path);
      row.querySelector('.start-path').textContent = written(path);
      open.title = path;
      open.addEventListener('click', () => api.open(path));
      remove.setAttribute('aria-label', `Remove ${folderName(path)} from the list`);
      remove.addEventListener('click', () => drawRecent(api.forget(path)));
      return row;
    }),
  );
}
drawRecent(api.recent());

// ---- the window (N1c, N1d; decisions 1254, 1262) ------------------------------------------------

/** While one opens, the sidebar as its page will have it: its width (V34), or away. */
let folded = false;
try {
  const { sidenav: width } = JSON.parse(localStorage.getItem('symbiote.viewer.widths') ?? '{}');
  if (width > 0) byId('shell').style.setProperty('--sidenav-open', `${width}px`);
  folded = !!opening && ![null, 'open'].includes(localStorage.getItem('symbiote.viewer.sidenav'));
  byId('shell').classList.toggle('folded', folded);
} catch {
  // Storage blocked, or not what the viewer writes: the sidebar as it first is.
}

if (api.frame === 'own') {
  const group = byId('window-buttons').content.firstElementChild;
  const [close, minimize, zoom] = group.children;
  const maximized = () => root.dataset.window === 'maximized';
  const fills = zoom.querySelector('path').getAttribute('d');
  const drawZoom = () => {
    zoom.setAttribute('aria-label', maximized() ? 'Restore' : 'Maximize');
    zoom.querySelector('path').setAttribute('d', maximized() ? 'M3 6h6M6 3v6' : fills);
  };
  drawZoom();
  api.onWindowState(drawZoom);
  close.addEventListener('click', () => api.window('close'));
  minimize.addEventListener('click', () => api.window('minimize'));
  zoom.addEventListener('click', () => api.window(maximized() ? 'restore' : 'maximize'));
  if (root.dataset.buttons === 'right') {
    // In the order a desktop there has them.
    group.append(close);
    byId('toolbar').append(group);
  } else byId(folded ? 'toolbar' : 'sidebar-top').prepend(group);
}

// Behind another window its buttons are grey.
const showFocus = () => {
  if (document.hasFocus()) delete root.dataset.windowFocus;
  else root.dataset.windowFocus = 'away';
};
showFocus();
window.addEventListener('focus', showFocus);
window.addEventListener('blur', showFocus);
