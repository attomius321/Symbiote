// The look before the first paint (V119, decisions 1253, 1259): the theme, the text size, the system,
// the window's frame, the background and the accent, marked on <html> for the stylesheet. A plain
// script, first in the head of every page of Symbiote's (the viewer's, the projects window's, the
// app's start page); their code changes the look through it afterwards (`symbioteLook`). Before V119
// each page had its own copy inline (V29b, V87c, N1c, N1d).
//
// The background, the glass and the accent are this machine's (`appearance.json`, Symbiote's settings
// folder): the server writes them into the page, `<html data-appearance>`, before it is sent. The
// app's start page is a file no server sends: its preload hands them over (`symbioteStart`).
(() => {
  const root = document.documentElement;
  /** Where the pictures are: beside this script, whatever path the page is served from. */
  const folder = new URL('backgrounds/', document.currentScript.src).href;
  /** Symbiote's window around the page (N1), if any. */
  const app = window.symbioteApp ?? window.symbioteStart;
  const light = matchMedia('(prefers-color-scheme: light)');
  const solid = matchMedia('(prefers-reduced-transparency: reduce)');
  const stored = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // Storage blocked: the defaults.
    }
  };

  // In the projects window's frame a page is one window with it (decision 1259): that window's
  // picture shows through (`data-framed`, ui/glass.css), and what is chosen in one is the other's. It
  // names its frames, with the theme and the text size, which are kept for its address and not for
  // this one; a frame's name stays from page to page.
  const FRAME = 'symbiote-projects ';
  const framed = window.parent !== window && window.name.startsWith(FRAME);
  /** What this browser keeps, or the window around it has: the theme, the text size. */
  const kept = () => {
    if (!framed) {
      return {
        theme: stored('symbiote.viewer.theme'),
        textSize: stored('symbiote.viewer.text-size'),
      };
    }
    try {
      return JSON.parse(window.name.slice(FRAME.length));
    } catch {
      return {};
    }
  };

  /** What this machine shows, as the server wrote it; the defaults where nothing did. */
  let shown = {
    background: 'hills',
    glass: 30,
    accent: 'blue',
    buttons: 'left',
    ...app?.appearance,
  };
  try {
    shown = { ...shown, ...JSON.parse(root.dataset.appearance || '{}') };
  } catch {
    // Not JSON: the defaults.
  }
  // What was picked in this tab a moment ago (`setAppearance`): the server may have written this page
  // before it had the pick. Made again where the page still has what the pick replaced; anything
  // else was chosen since.
  try {
    const picks = JSON.parse(sessionStorage.getItem('symbiote-look-picked') || '[]');
    for (const { until, from, to } of picks) {
      if (Date.now() > until) continue;
      for (const key of Object.keys(to)) if (shown[key] === from[key]) shown[key] = to[key];
    }
  } catch {
    // Storage blocked, or not ours: the server's.
  }
  /** What the person chose: dark, light or the system's (decision 179). */
  let choice = 'dark';

  const wall = () => {
    const theme = root.dataset.theme;
    const { background, own } = shown;
    if (!root.hasAttribute('data-glass')) return root.style.removeProperty('--wall');
    // The person's own is served beside the others; to a file, it is where their settings are.
    const picture =
      background === 'own'
        ? `${app?.pictures ?? folder}own-${theme}.webp?v=${own}`
        : `${folder}${background}-${theme}.webp`;
    root.style.setProperty('--wall', `url("${picture}")`);
    // Asked for now: the page that shows it is not drawn yet.
    new Image().src = picture;
  };
  const drawTheme = () => {
    root.dataset.theme = choice === 'system' ? (light.matches ? 'light' : 'dark') : choice;
    wall();
  };
  const drawAppearance = () => {
    root.toggleAttribute('data-glass', shown.background !== 'none' && !solid.matches);
    root.style.setProperty('--g', String(shown.glass / 100));
    root.dataset.accent = shown.accent;
    root.dataset.buttons = shown.buttons;
    wall();
  };

  /** While the page starts, and while it follows the window it is framed in. */
  let quiet = true;
  /** A framed page's look for its next page and, chosen here, for the window: a look, no more. */
  const changed = () => {
    if (!framed) return;
    const { textSize } = root.dataset;
    window.name = FRAME + JSON.stringify({ theme: choice, textSize });
    if (quiet) return;
    const message = { symbiote: 'look', theme: choice, textSize, appearance: shown };
    window.parent.postMessage(message, '*');
  };

  const look = {
    folder,
    get appearance() {
      return shown;
    },
    /** Shows `appearance` now. */
    show(appearance) {
      shown = appearance;
      drawAppearance();
      changed();
    },
    get theme() {
      return choice;
    },
    /** Shows a theme now; `system` follows the system's scheme from here on. */
    showTheme(theme) {
      choice = theme === 'light' || theme === 'system' ? theme : 'dark';
      drawTheme();
      changed();
    },
    /** Shows a text size now (V87c): a step smaller or larger; the default is no mark. */
    showTextSize(size) {
      if (size === 'compact' || size === 'large') root.dataset.textSize = size;
      else delete root.dataset.textSize;
      changed();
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
  if (framed) root.dataset.framed = '';

  const { theme, textSize } = kept();
  look.showTextSize(textSize);
  look.showTheme(theme);
  look.show(shown);
  quiet = false;
  light.addEventListener('change', drawTheme);
  solid.addEventListener('change', drawAppearance);

  // The window's look, changed there or in another of its frames. The page's own code hears of it
  // (`symbiote-look`): Settings shows the choice, a graph its colours.
  if (!framed) return;
  window.addEventListener('message', ({ source, data }) => {
    if (source !== window.parent || data?.symbiote !== 'look') return;
    quiet = true;
    look.showTextSize(data.textSize);
    look.showTheme(data.theme);
    look.show({ ...shown, ...data.appearance });
    quiet = false;
    window.dispatchEvent(new Event('symbiote-look'));
  });
})();
