import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** How Symbiote looks on this machine, as a page's `data-appearance` has it. */
export interface Look {
  /** A picture of Symbiote's by its name, the person's `own`, or `none`: the solid look. */
  background: string;
  /** Which of the person's own pictures is kept. */
  own?: number;
  /** The glass, 0 (clear) to 100 (tinted). */
  glass: number;
  /** An accent's name; one the stylesheet does not have is blue. */
  accent: string;
  /** Where the window's buttons stand, where Symbiote draws them. */
  buttons: 'left' | 'right';
}

/** The person's own pictures lie here, in Symbiote's settings folder. */
export const ownPictures = (settings: string) => join(settings, 'backgrounds');

const isWord = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z]+$/.test(value);

/**
 * The machine's look for the app's start page (V119, decision 1261), out of `appearance.json` in
 * Symbiote's settings folder; `pictures`: the folder of Symbiote's own. What `packages/nexus/src/
 * appearance.ts` reads for the served pages: a copy, since the nexus starts this app and cannot be
 * imported here (`test/look.test.ts` reads the same files with both).
 */
export function readLook(settings: string, pictures: string): Look {
  let kept: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(readFileSync(join(settings, 'appearance.json'), 'utf8'));
    if (typeof value === 'object' && value !== null) kept = value as Record<string, unknown>;
  } catch {
    // None yet, or broken: the first look.
  }
  const { background, own, glass, accent, buttons } = kept;
  const has =
    Number.isInteger(own) &&
    ['dark', 'light', 'tile'].every((copy) =>
      existsSync(join(ownPictures(settings), `own-${copy}.webp`)),
    );
  const shown =
    isWord(background) &&
    (background === 'none' ||
      (background === 'own' ? has : existsSync(join(pictures, `${background}-dark.webp`))));
  const isGlass = Number.isInteger(glass) && Number(glass) >= 0 && Number(glass) <= 100;
  return {
    background: shown ? background : 'hills',
    ...(has ? { own: Number(own) } : {}),
    glass: isGlass ? Number(glass) : 30,
    accent: isWord(accent) ? accent : 'blue',
    buttons: buttons === 'right' ? 'right' : 'left',
  };
}
