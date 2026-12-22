// The look before the first paint (V119, decisions 1253, 1259): the theme, the text size, the system,
// the window's frame, the background and the accent, marked on <html> for the stylesheet. A plain
// script, first in the head of every page of Symbiote's (the viewer's, the projects window's, the
// app's start page); their code changes the look through it afterwards (`symbioteLook`). Before V119
// each page had its own copy inline (V29b, V87c, N1c, N1d).
//
// The background, the glass and the accent are this machine's (`appearance.json`, Symbiote's settings
// folder): the server writes them into the page, `<html data-appearance>`, before it is sent.
(() => {
  const root = document.documentElement;
  /** Where the pictures are: beside this script, whatever path the page is served from. */
  const folder = new URL('backgrounds/', document.currentScript.src).href;
  const app = window.symbioteApp;
  const light = matchMedia('(prefers-color-scheme: light)');
  const solid = matchMedia('(prefers-reduced-transparency: reduce)');
  const stored = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // Storage blocked: the defaults.
    }
  };

  /** What this machine shows, as the server wrote it; the defaults where nothing did. */
  let shown = { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' };
  try {
    shown = { ...shown, ...JSON.parse(root.dataset.appearance || '{}') };
  } catch {
    // Not JSON: the defaults.
  }
  /** What the person chose: dark, light or the system's (decision 179). */
  let choice = 'dark';

  const wall = () => {
    const theme = root.dataset.theme;
    const { background, own } = shown;
    if (!root.hasAttribute('data-glass')) return root.style.removeProperty('--wall');
    const name =
      background === 'own' ? `own-${theme}.webp?v=${own}` : `${background}-${theme}.webp`;
    root.style.setProperty('--wall', `url("${folder}${name}")`);
    // Asked for now: the page that shows it is not drawn yet.
    new Image().src = folder + name;
  };

  const look = {
    folder,
    get appearance() {
      return shown;
    },
    /** Shows `appearance` now. */
    show(appearance) {
      shown = appearance;
      root.toggleAttribute('data-glass', shown.background !== 'none' && !solid.matches);
      root.style.setProperty('--g', String(shown.glass / 100));
      root.dataset.accent = shown.accent;
      root.dataset.buttons = shown.buttons;
      wall();
    },
    get theme() {
      return choice;
    },
    /** Shows a theme now; `system` follows the system's scheme from here on. */
    showTheme(theme) {
      choice = theme === 'light' || theme === 'system' ? theme : 'dark';
      root.dataset.theme = choice === 'system' ? (light.matches ? 'light' : 'dark') : choice;
      wall();
    },
  };
  window.symbioteLook = look;

  const agent = navigator.userAgentData?.platform ?? navigator.platform ?? '';
  root.dataset.platform =
    app?.platform === 'darwin' || /^mac/i.test(agent)
      ? 'mac'
      : app?.platform === 'win32' || /^win/i.test(agent)
        ? 'windows'
        : 'linux';
  // In Symbiote's window (N1c) its buttons stand in the page's corner; on Linux the page draws its
  // frame too (N1d): rounded corners, square while the window fills the screen.
  if (app) root.dataset.app = app.platform;
  if (app?.frame === 'own') {
    root.dataset.frame = 'own';
    root.dataset.window = app.maximized ? 'maximized' : 'normal';
  }

  // The text size (V87c): a step smaller or larger than the default, as Appearance kept it.
  const size = stored('symbiote.viewer.text-size');
  if (size === 'compact' || size === 'large') root.dataset.textSize = size;

  look.showTheme(stored('symbiote.viewer.theme'));
  look.show(shown);
  light.addEventListener('change', () => look.showTheme(choice));
  solid.addEventListener('change', () => look.show(shown));
})();
