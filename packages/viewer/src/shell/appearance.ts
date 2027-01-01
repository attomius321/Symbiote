// The background behind the glass, the glass, the accent and the window's buttons (V119, decisions
// 1256, 1259–1262): this machine's, kept by the server in Symbiote's settings folder, so every
// `symbiote view`, each on a port of its own, and the projects window show the same. `public/look.js`
// puts them on the page before the first paint; this module reads, shows and keeps a change, and
// follows one made in another window.
import { useSyncExternalStore } from 'react';
import { getJson, postJson } from '../ui/http.js';
import type { TextSize } from './text-size.js';
import type { Theme } from './theme.js';

/** What this machine shows (`GET /api/appearance`; the server's `packages/nexus/src/appearance.ts`). */
export interface Appearance {
  /** A picture of Symbiote's, by its name; the person's `own`; or `none`, the solid look. */
  background: string;
  /** Which of the person's own pictures it is: counts up, so a browser never shows an old one. */
  own?: number;
  /** The glass, 0 (clear) to 100 (tinted). */
  glass: number;
  accent: Accent;
  /** Where the window's buttons stand, where Symbiote draws them (Linux). */
  buttons: 'left' | 'right';
}

export type Accent = 'blue' | 'purple' | 'pink' | 'red' | 'orange' | 'green' | 'graphite';

export const ACCENTS: readonly { id: Accent; name: string }[] = [
  { id: 'blue', name: 'Blue' },
  { id: 'purple', name: 'Purple' },
  { id: 'pink', name: 'Pink' },
  { id: 'red', name: 'Red' },
  { id: 'orange', name: 'Orange' },
  { id: 'green', name: 'Green' },
  { id: 'graphite', name: 'Graphite' },
];

/** Symbiote's pictures (`public/backgrounds/`, drawn by scripts/viewer/backgrounds.py). */
export const BACKGROUNDS: readonly { id: string; name: string }[] = [
  { id: 'hills', name: 'Hills' },
  { id: 'sea', name: 'Sea' },
  { id: 'forest', name: 'Forest' },
  { id: 'dunes', name: 'Dunes' },
  { id: 'canyon', name: 'Canyon' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'graphite', name: 'Graphite' },
];

/** `public/look.js`'s: what draws the look, before any other script and after it. */
export interface Look {
  /** The pictures' folder, as the page is served. */
  readonly folder: string;
  readonly appearance: Appearance;
  show(appearance: Appearance): void;
  readonly theme: Theme;
  showTheme(theme: Theme): void;
  showTextSize(size: TextSize): void;
}

declare global {
  interface Window {
    symbioteLook?: Look;
  }
}

const DEFAULTS: Appearance = { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' };

/** Where a tab's next page finds what was picked a moment ago (`public/look.js` reads the same key). */
export const PICKED_KEY = 'symbiote-look-picked';
/** How long it finds a pick there: a page asked for right after it has come by then. */
const PICKED_MS = 10_000;

const listeners = new Set<() => void>();
/** What is kept, while another look is only tried (`tryAppearance`). */
let kept: Appearance | null = null;

const current = (): Appearance => window.symbioteLook?.appearance ?? DEFAULTS;

function show(appearance: Appearance): void {
  window.symbioteLook?.show(appearance);
  for (const listener of listeners) listener();
}

/** Shows a look without keeping it (⌘K's Background, as the arrows pass); null shows what is kept. */
export function tryAppearance(change: Partial<Appearance> | null): void {
  if (change) {
    kept ??= current();
    show({ ...kept, ...change });
  } else if (kept) {
    show(kept);
    kept = null;
  }
}

/** A change made here: the look before it, and until when the tab's next page may lack it. */
interface Picked {
  until: number;
  from: Appearance;
  to: Partial<Appearance>;
}

/** The changes made here a moment ago, oldest first. */
let picked: Picked[] = [];

/**
 * Leaves `picks` for the tab's next page. One opened right after a pick can reach the server before
 * the pick does, and comes written with the look before it: `public/look.js` makes the pick again.
 */
function leavePicked(picks: Picked[]): void {
  picked = picks.filter(({ until }) => until > Date.now());
  try {
    window.sessionStorage.setItem(PICKED_KEY, JSON.stringify(picked));
  } catch {
    // Storage blocked: the next page shows what the server wrote into it.
  }
}

/**
 * Shows a change now and keeps it for every window on this machine; refused, the look before it
 * comes back, and the refusal is thrown.
 */
export async function setAppearance(change: Partial<Appearance>): Promise<void> {
  const before = kept ?? current();
  kept = null;
  show({ ...before, ...change });
  const pick = { until: Date.now() + PICKED_MS, from: before, to: change };
  leavePicked([...picked, pick]);
  try {
    await postJson('/api/appearance', change);
  } catch (error) {
    // A page that is left hears its requests fail, though the server has them. It never gets to its
    // next task, so it takes nothing back.
    await new Promise((resolve) => setTimeout(resolve));
    leavePicked(picked.filter((one) => one !== pick));
    show(before);
    throw error;
  }
}

/** The person's own picture, made ready (`own-background.ts`), kept and shown. */
export async function setOwnBackground(picture: {
  dark: string;
  light: string;
  tile: string;
}): Promise<void> {
  show(await postJson<Appearance>('/api/appearance/picture', picture));
}

/** Reads the look again, as another window may have changed it, and shows it. */
async function follow(): Promise<void> {
  const next = await getJson<Appearance>('/api/appearance').catch(() => null);
  if (!next || kept || JSON.stringify(next) === JSON.stringify(current())) return;
  show(next);
}

/** Follows a change made in another window: read again as this one gets the focus. */
export function followAppearance(): () => void {
  const onFocus = () => void follow();
  window.addEventListener('focus', onFocus);
  return () => window.removeEventListener('focus', onFocus);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // In the projects window's frame: changed there, or in another of its frames.
  window.addEventListener('symbiote-look', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('symbiote-look', listener);
  };
}

/** The look shown, updated when it changes. */
export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, current);
}

/** A picture's small copy, for its tile. */
export function tileOf(background: string, theme: 'dark' | 'light', own = 0): string {
  const folder = window.symbioteLook?.folder ?? './backgrounds/';
  return background === 'own'
    ? `${folder}own-tile.webp?v=${own}`
    : `${folder}${background}-${theme}-tile.webp`;
}
