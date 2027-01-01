// A page for `public/look.js` to run in, as a browser runs it before the first paint: what it reads
// (storage, the system's settings, the app's window) given, what it marks on <html> kept.
import { readFileSync } from 'node:fs';
import type { Look } from '../src/shell/appearance.js';

const script = readFileSync(new URL('../public/look.js', import.meta.url), 'utf8');

export interface PageGiven {
  /** The browser's storage; an error: it is blocked. */
  stored?: Record<string, string> | Error;
  /** This tab's storage, as the page before this one left it; an error: it is blocked. */
  session?: Record<string, string> | Error;
  /** `<html data-appearance>`, as the server wrote it. */
  appearance?: string;
  /** The preload's `window.symbioteApp`. */
  app?: { platform: string; frame?: string; maximized?: boolean };
  /** Its `window.symbioteStart`, on the app's start page: no server wrote the look into it. */
  start?: PageGiven['app'] & { appearance?: object; pictures?: string };
  /** The system's scheme, and its Reduce transparency. */
  light?: boolean;
  solid?: boolean;
  /** `navigator.platform`. */
  platform?: string;
  /** The script's own address. */
  src?: string;
  /** `window.name`, as what framed the page named its frame; `framed`: it is in a frame. */
  name?: string;
  framed?: boolean;
}

export interface Page {
  /** `<html data-…>`, a mark without a value as ''. */
  marks: Record<string, string>;
  /** `<html style>`: the custom properties set. */
  style: Record<string, string>;
  look: Look;
  /** The pictures asked for. */
  images: string[];
  /** The system's settings changed while the page is open. */
  system(change: { light?: boolean; solid?: boolean }): void;
  /** `window.name` now: the next page of the same frame has it. */
  name(): string;
  /** What the page said to the window it is framed in. */
  said: unknown[];
  /** A message to the page: from the window it is framed in, or another. */
  message(data: unknown, from?: 'parent' | 'other'): void;
  /** How often the page's code was told that its look is another. */
  told(): number;
}

export function runLook(given: PageGiven = {}): Page {
  const marks: Record<string, string> = {};
  const style: Record<string, string> = {};
  const images: string[] = [];
  if (given.appearance !== undefined) marks.appearance = given.appearance;
  const attribute = (name: string) => name.replace(/^data-/, '');
  const root = {
    dataset: marks,
    style: {
      setProperty: (name: string, value: string) => {
        style[name] = value;
      },
      removeProperty: (name: string) => {
        delete style[name];
      },
    },
    hasAttribute: (name: string) => attribute(name) in marks,
    toggleAttribute: (name: string, on: boolean) => {
      if (on) marks[attribute(name)] ??= '';
      else delete marks[attribute(name)];
    },
  };
  const query = (matches: boolean) => {
    const listeners: (() => void)[] = [];
    return {
      matches,
      listeners,
      addEventListener: (_: string, l: () => void) => listeners.push(l),
    };
  };
  const light = query(given.light ?? false);
  const solid = query(given.solid ?? false);
  const said: unknown[] = [];
  const onMessage: ((event: { source: unknown; data: unknown }) => void)[] = [];
  let told = 0;
  const parent = { postMessage: (data: unknown) => said.push(structuredClone(data)) };
  const window: {
    symbioteApp?: PageGiven['app'];
    symbioteStart?: PageGiven['start'];
    symbioteLook?: Look;
    name: string;
    parent?: unknown;
    addEventListener: (type: string, l: (typeof onMessage)[number]) => void;
    dispatchEvent: (event: { type: string }) => void;
  } = {
    ...(given.app ? { symbioteApp: given.app } : {}),
    ...(given.start ? { symbioteStart: given.start } : {}),
    name: given.name ?? '',
    addEventListener: (type, l) => {
      if (type === 'message') onMessage.push(l);
    },
    dispatchEvent: ({ type }) => {
      if (type === 'symbiote-look') told += 1;
    },
  };
  // A page in no frame is its own parent.
  window.parent = given.framed ? parent : window;
  const scope = {
    document: {
      documentElement: root,
      currentScript: { src: given.src ?? 'http://127.0.0.1:4100/look.js' },
    },
    window,
    navigator: { platform: given.platform ?? 'Linux x86_64' },
    matchMedia: (text: string) => (text.includes('transparency') ? solid : light),
    localStorage: {
      getItem: (key: string) => {
        if (given.stored instanceof Error) throw given.stored;
        return given.stored?.[key] ?? null;
      },
    },
    sessionStorage: {
      getItem: (key: string) => {
        if (given.session instanceof Error) throw given.session;
        return given.session?.[key] ?? null;
      },
    },
    Image: class {
      set src(url: string) {
        images.push(url);
      }
    },
  };
  // The page's own script, run as a browser runs it, with these in its scope.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function(...Object.keys(scope), script) as (...args: unknown[]) => void;
  run(...Object.values(scope));
  if (!window.symbioteLook) throw new Error('look.js set no symbioteLook');
  return {
    marks,
    style,
    look: window.symbioteLook,
    images,
    system: (change) => {
      for (const [mql, matches] of [
        [light, change.light],
        [solid, change.solid],
      ] as const) {
        if (matches === undefined) continue;
        mql.matches = matches;
        for (const listener of mql.listeners) listener();
      }
    },
    name: () => window.name,
    said,
    message: (data, from = 'parent') => {
      const source = from === 'parent' ? window.parent : {};
      for (const listener of onMessage) listener({ source, data });
    },
    told: () => told,
  };
}
