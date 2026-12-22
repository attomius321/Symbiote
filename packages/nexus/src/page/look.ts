// One look for the projects window and the Symbiotes framed in it (V119, decision 1259): one picture
// behind both, one theme, one text size. The viewer's `look.js` draws this page's, before its first
// paint, and each framed page's, which knows by its frame's name that it is one. Here a change made
// in one is followed: shown, kept for this address, told to the other frames.
import type { Appearance } from '../appearance.js';

export type Theme = 'dark' | 'light' | 'system';

/** What the window and its frames show. */
export interface Look {
  theme: Theme;
  /** A step from the default, or absent. */
  textSize?: 'compact' | 'large';
  appearance: Appearance;
}

/** What a frame is told through. */
export interface FrameWindow {
  postMessage(data: unknown, origin: string): void;
}

/** A frame's page: its window, and the origin of the address it was given. */
export interface Framed {
  window: FrameWindow;
  origin: string;
}

/** `look.js`'s, as far as this page uses it. */
interface SymbioteLook {
  readonly appearance: Appearance;
  show(appearance: Appearance): void;
  readonly theme: Theme;
  showTheme(theme: Theme): void;
  showTextSize(size: Look['textSize']): void;
}

declare global {
  interface Window {
    symbioteLook?: SymbioteLook;
  }
}

/** Where this browser keeps them: the viewer's own keys (Symbiote's app keeps both). */
const THEME_KEY = 'symbiote.viewer.theme';
const TEXT_SIZE_KEY = 'symbiote.viewer.text-size';

/** A new frame's name: with it `look.js` draws the framed page as this window, from the start. */
export function frameName({ theme, textSize }: Look): string {
  return `symbiote-projects ${JSON.stringify({ theme, ...(textSize ? { textSize } : {}) })}`;
}

/** The look a framed page says (`look.js` posts it), or null for anything else. */
export function lookFrom(data: unknown): Look | null {
  const { symbiote, theme, textSize, appearance } = (data ?? {}) as Record<string, unknown>;
  if (symbiote !== 'look') return null;
  if (theme !== 'dark' && theme !== 'light' && theme !== 'system') return null;
  if (textSize !== undefined && textSize !== 'compact' && textSize !== 'large') return null;
  if (!isAppearance(appearance)) return null;
  return { theme, ...(textSize ? { textSize } : {}), appearance };
}

/** Its values go into the page's marks and a picture's address: names and numbers only. */
function isAppearance(value: unknown): value is Appearance {
  const { background, own, glass, accent, buttons } = (value ?? {}) as Record<string, unknown>;
  const isName = (name: unknown) => typeof name === 'string' && /^[a-z]+$/.test(name);
  return (
    isName(background) &&
    isName(accent) &&
    (own === undefined || Number.isInteger(own)) &&
    Number.isInteger(glass) &&
    (glass as number) >= 0 &&
    (glass as number) <= 100 &&
    (buttons === 'left' || buttons === 'right')
  );
}

const same = (a: Look, b: Look) =>
  a.theme === b.theme &&
  a.textSize === b.textSize &&
  (['background', 'own', 'glass', 'accent', 'buttons'] as const).every(
    (key) => a.appearance[key] === b.appearance[key],
  );

/** This page's look, drawn by `look.js`. */
export const pageLook = {
  now(): Look {
    const look = window.symbioteLook;
    const { textSize } = document.documentElement.dataset;
    return {
      theme: look?.theme ?? 'dark',
      ...(textSize === 'compact' || textSize === 'large' ? { textSize } : {}),
      appearance: look?.appearance ?? {
        background: 'none',
        glass: 30,
        accent: 'blue',
        buttons: 'left',
      },
    };
  },
  show({ theme, textSize, appearance }: Look): void {
    window.symbioteLook?.showTextSize(textSize);
    window.symbioteLook?.showTheme(theme);
    window.symbioteLook?.show(appearance);
  },
};

/** Keeps a choice in this browser, or forgets it; without storage it lasts as long as the page. */
export function keepStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked.
  }
}

/** The look over this page and its frames; `changed` when what this page shows changed. */
export function sharedLook({
  page,
  frames,
  keep,
  changed,
}: {
  page: typeof pageLook;
  frames: () => Iterable<Framed>;
  keep: (key: string, value: string | null) => void;
  changed: () => void;
}) {
  const tell = (frame: Framed) =>
    frame.window.postMessage({ symbiote: 'look', ...page.now() }, frame.origin);

  /** Shows `next` here and in every frame but the one it comes from; nothing when it is shown. */
  function show(next: Look, from?: Framed): void {
    if (same(next, page.now())) return;
    page.show(next);
    for (const frame of frames()) if (frame.window !== from?.window) tell(frame);
    changed();
  }

  return {
    /** Tells a frame that has just loaded: the look may have changed since it was named. */
    tell,
    /** A message to this window: followed when it is a look, from one of its own frames. */
    said({ data, origin, source }: { data: unknown; origin: string; source: unknown }): void {
      const from = [...frames()].find((frame) => frame.window === source);
      const next = from?.origin === origin ? lookFrom(data) : null;
      if (!from || !next) return;
      keep(THEME_KEY, next.theme);
      keep(TEXT_SIZE_KEY, next.textSize ?? null);
      show(next, from);
    },
    /** This machine's appearance as another window may have changed it (`GET /api/appearance`). */
    follow(appearance: Appearance): void {
      show({ ...page.now(), appearance });
    },
  };
}
