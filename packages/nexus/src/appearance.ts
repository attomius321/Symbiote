// How Symbiote looks on this machine (V119, decisions 1256, 1259–1262): the background behind the
// glass, the glass, the accent and the side the window's buttons stand on. Kept in Symbiote's
// settings folder, `appearance.json`, read again at each page: every `symbiote view`, each on a port
// of its own (so with a storage of its own), the projects window and the app's start page show the
// same. The copies of the person's own picture lie beside it, `backgrounds/`; the picture itself is
// never kept. Node's modules only, as registry.ts: the CLI imports it.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Symbiote's own pictures, drawn by `scripts/viewer/backgrounds.py`; the first is the default. */
export const BACKGROUNDS = [
  'hills',
  'sea',
  'forest',
  'dunes',
  'canyon',
  'aurora',
  'graphite',
] as const;

export const ACCENTS = ['blue', 'purple', 'pink', 'red', 'orange', 'green', 'graphite'] as const;

export interface Appearance {
  /** A picture of Symbiote's, by its name; the person's `own`; or `none`, the solid look. */
  background: (typeof BACKGROUNDS)[number] | 'own' | 'none';
  /** Which of the person's own pictures is kept: counts up, so a browser never shows an old one. */
  own?: number;
  /** The glass, 0 (clear) to 100 (tinted). */
  glass: number;
  accent: (typeof ACCENTS)[number];
  /** Where the window's buttons stand, where Symbiote draws them (Linux). */
  buttons: 'left' | 'right';
}

export const DEFAULT_APPEARANCE: Appearance = {
  background: 'hills',
  glass: 30,
  accent: 'blue',
  buttons: 'left',
};

/** What a page may change; `own` counts itself. */
export type AppearanceChange = Partial<Omit<Appearance, 'own'>>;

/** The copies a page makes of the person's picture (`own-background.ts`), WebP each. */
export interface OwnPicture {
  /** The soft copy behind the dark glass, and the light. */
  dark: Buffer;
  light: Buffer;
  /** The picture itself, small, for its tile in Settings. */
  tile: Buffer;
}

export interface AppearanceService {
  read(): Promise<Appearance>;
  /** The look after the change; rejects with words for the person. */
  set(change: AppearanceChange): Promise<Appearance>;
  /** Keeps the person's own picture in place of the one before, and shows it. */
  setPicture(picture: OwnPicture): Promise<Appearance>;
  /** An own picture's copy by its file's name; null for any other name, and before there is one. */
  picture(name: string): Promise<Buffer | null>;
}

const FILE = 'appearance.json';
const PICTURES = 'backgrounds';
const OWN_FILES = ['own-dark.webp', 'own-light.webp', 'own-tile.webp'];

const oneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  (values as readonly unknown[]).includes(value);
const isBackground = (value: unknown): value is Appearance['background'] =>
  value === 'own' || value === 'none' || oneOf(BACKGROUNDS, value);
const isGlass = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 100;
const isSide = (value: unknown): value is Appearance['buttons'] =>
  value === 'left' || value === 'right';

/** `text`'s fields; null when it is not a JSON object. */
function fieldsOf(text: string): Record<string, unknown> | null {
  const value: unknown = JSON.parse(text);
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** The look kept in Symbiote's settings folder, `folder`. */
export function appearanceIn(folder: string): AppearanceService {
  const file = join(folder, FILE);
  const pictures = join(folder, PICTURES);

  async function kept(): Promise<Record<string, unknown>> {
    try {
      return fieldsOf(await readFile(file, 'utf8')) ?? {};
    } catch {
      return {}; // None yet, or broken: the defaults.
    }
  }

  /** What `fields` say, each one Symbiote does not know its default. */
  function lookOf(fields: Record<string, unknown>): Appearance {
    const { background, own, glass, accent, buttons } = fields;
    const has =
      Number.isInteger(own) && OWN_FILES.every((name) => existsSync(join(pictures, name)));
    const shown = isBackground(background) && (background !== 'own' || has);
    return {
      background: shown ? background : DEFAULT_APPEARANCE.background,
      ...(has ? { own: own as number } : {}),
      glass: isGlass(glass) ? glass : DEFAULT_APPEARANCE.glass,
      accent: oneOf(ACCENTS, accent) ? accent : DEFAULT_APPEARANCE.accent,
      buttons: isSide(buttons) ? buttons : DEFAULT_APPEARANCE.buttons,
    };
  }

  async function keep(change: Record<string, unknown>): Promise<Appearance> {
    const fields = { ...(await kept()), ...change };
    await writeWhole(file, `${JSON.stringify(fields, null, 2)}\n`);
    return lookOf(fields);
  }

  // One write at a time, each from the file as it is then: changes asked for at once are all kept.
  let queue: Promise<unknown> = Promise.resolve();
  function queued(write: () => Promise<Appearance>): Promise<Appearance> {
    const answer = queue.then(write);
    queue = answer.catch(() => undefined);
    return answer;
  }

  return {
    // After the changes asked for before it: the page loaded right after a pick shows the pick.
    read: async () => {
      await queue;
      return lookOf(await kept());
    },
    set: (change) =>
      queued(async () => {
        if (change.background === 'own' && lookOf(await kept()).own === undefined) {
          throw new Error('No picture of your own yet: choose one first');
        }
        return keep(change);
      }),
    setPicture: (picture) =>
      queued(async () => {
        const { own } = await kept();
        for (const [name, bytes] of Object.entries(picture) as [string, Buffer][]) {
          await writeWhole(join(pictures, `own-${name}.webp`), bytes);
        }
        return keep({ background: 'own', own: Number.isInteger(own) ? (own as number) + 1 : 1 });
      }),
    picture: async (name) => {
      if (!OWN_FILES.includes(name)) return null;
      return readFile(join(pictures, name)).catch(() => null);
    },
  };
}

/** `data` in `path`, its folder made, through a file beside it: a reader never sees half of it. */
async function writeWhole(path: string, data: string | Buffer): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    await writeFile(temp, data);
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

/** `POST /api/appearance`'s body: the fields to change; throws with what is wrong with it. */
export function parseAppearanceChange(text: string): AppearanceChange {
  const { background, glass, accent, buttons } = fieldsOf(text) ?? {};
  const given = { background, glass, accent, buttons };
  if (Object.values(given).every((value) => value === undefined)) {
    throw new Error('one or more of background, glass, accent or buttons');
  }
  if (background !== undefined && !isBackground(background)) {
    throw new Error(`background: ${BACKGROUNDS.join(', ')}, own or none`);
  }
  if (glass !== undefined && !isGlass(glass)) {
    throw new Error('glass: a whole number from 0 to 100');
  }
  if (accent !== undefined && !oneOf(ACCENTS, accent)) {
    throw new Error(`accent: ${ACCENTS.join(', ')}`);
  }
  if (buttons !== undefined && !isSide(buttons)) throw new Error('buttons: left or right');
  return {
    ...(background === undefined ? {} : { background }),
    ...(glass === undefined ? {} : { glass }),
    ...(accent === undefined ? {} : { accent }),
    ...(buttons === undefined ? {} : { buttons }),
  };
}

/** Most one copy of the person's picture may weigh: a soft one is some 5 KB. */
const MAX_COPY_BYTES = 2 ** 20;
/** Most `POST /api/appearance/picture`'s body may weigh: three copies as base64. */
export const MAX_PICTURE_BODY = 3 * Math.ceil(MAX_COPY_BYTES / 3) * 4 + 1024;

/** `POST /api/appearance/picture`'s body: the three copies as base64; throws as the change's does. */
export function parseOwnPicture(text: string): OwnPicture {
  const fields = fieldsOf(text);
  const copy = (name: keyof OwnPicture): Buffer => {
    const value = fields?.[name];
    if (typeof value !== 'string') throw new Error(`dark, light, tile: ${name} is missing`);
    const bytes = Buffer.from(value, 'base64');
    if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') {
      throw new Error(`${name}: a WebP picture, as base64`);
    }
    if (bytes.length > MAX_COPY_BYTES) throw new Error(`${name}: at most 1 MB`);
    return bytes;
  };
  return { dark: copy('dark'), light: copy('light'), tile: copy('tile') };
}

/** `page` with the look written into it, for `look.js`: right at the first paint. */
export function withAppearance(page: string, appearance: Appearance): string {
  const value = JSON.stringify(appearance).replaceAll('"', '&quot;');
  return page.replace(/<html\b/, `<html data-appearance="${value}"`);
}
