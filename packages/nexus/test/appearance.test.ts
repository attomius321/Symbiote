import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import {
  ACCENTS,
  appearanceIn,
  BACKGROUNDS,
  DEFAULT_APPEARANCE,
  parseAppearanceChange,
  parseOwnPicture,
  withAppearance,
} from '../src/appearance.js';

const dir = tempDir();
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let count = 0;
/** A settings folder of the test's own, not made yet. */
const folder = () => join(dir, `config-${(count += 1)}`, 'symbiote');

/** Bytes a WebP file starts with, and `text` after them. */
const webp = (text: string) =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from(`WEBPVP8 ${text}`)]);
const picture = (text: string) => ({
  dark: webp(`${text} dark`),
  light: webp(`${text} light`),
  tile: webp(`${text} tile`),
});
const base64 = (parts: Record<string, Buffer>) =>
  JSON.stringify(
    Object.fromEntries(Object.entries(parts).map(([name, b]) => [name, b.toString('base64')])),
  );

describe('how Symbiote looks on this machine (V119, decision 1261)', () => {
  it('is glass over the hills, a blue accent, until the person chooses', async () => {
    expect(DEFAULT_APPEARANCE).toEqual({
      background: 'hills',
      glass: 30,
      accent: 'blue',
      buttons: 'left',
    });
    const kept = folder();
    expect(await appearanceIn(kept).read()).toEqual(DEFAULT_APPEARANCE);
    // A read makes nothing.
    expect(existsSync(kept)).toBe(false);
  });

  it('keeps a change in the settings folder, the rest of it as it was, for every reader', async () => {
    const kept = folder();
    expect(await appearanceIn(kept).set({ background: 'sea' })).toEqual({
      ...DEFAULT_APPEARANCE,
      background: 'sea',
    });
    await appearanceIn(kept).set({ glass: 80, accent: 'purple', buttons: 'right' });
    expect(await appearanceIn(kept).read()).toEqual({
      background: 'sea',
      glass: 80,
      accent: 'purple',
      buttons: 'right',
    });
    // Written whole through a file beside it, none of those left.
    expect(readdirSync(kept)).toEqual(['appearance.json']);
  });

  it('keeps each of the changes asked for at once', async () => {
    const service = appearanceIn(folder());
    await Promise.all([
      service.set({ background: 'dunes' }),
      service.set({ glass: 0 }),
      service.set({ accent: 'green' }),
    ]);
    expect(await service.read()).toEqual({
      ...DEFAULT_APPEARANCE,
      background: 'dunes',
      glass: 0,
      accent: 'green',
    });
  });

  it('is read with the changes asked for before it: a page loaded right after a pick shows it', async () => {
    const service = appearanceIn(folder());
    void service.set({ background: 'sea' });
    void service.set({ background: 'none' });
    expect(await service.read()).toMatchObject({ background: 'none' });
  });

  it('reads what it does not know as the default, field by field, and a broken file as none', async () => {
    const kept = folder();
    mkdirSync(kept, { recursive: true });
    const file = join(kept, 'appearance.json');
    const read = (text: string) => {
      writeFileSync(file, text);
      return appearanceIn(kept).read();
    };
    for (const text of ['{', 'null', '[]', '"hills"', '{}']) {
      expect(await read(text), text).toEqual(DEFAULT_APPEARANCE);
    }
    // A later Symbiote's picture, a hand's typing: the default for that field alone.
    expect(await read('{"background":"../../etc","glass":45,"accent":"teal"}')).toEqual({
      ...DEFAULT_APPEARANCE,
      glass: 45,
    });
    for (const glass of ['-1', '101', '"30"', '30.5', 'null']) {
      expect((await read(`{"glass":${glass}}`)).glass, glass).toBe(30);
    }
  });

  it('keeps a field it does not know', async () => {
    const kept = folder();
    mkdirSync(kept, { recursive: true });
    writeFileSync(join(kept, 'appearance.json'), '{"later":{"a":1},"accent":"red"}');
    await appearanceIn(kept).set({ glass: 10 });
    expect(JSON.parse(readFileSync(join(kept, 'appearance.json'), 'utf8'))).toEqual({
      later: { a: 1 },
      accent: 'red',
      glass: 10,
    });
  });
});

describe("the person's own picture (V119, decision 1260)", () => {
  it('is kept in three soft copies, shown at once, and counted so no browser shows an old one', async () => {
    const kept = folder();
    const service = appearanceIn(kept);
    expect(await service.setPicture(picture('first'))).toEqual({
      ...DEFAULT_APPEARANCE,
      background: 'own',
      own: 1,
    });
    expect(await service.picture('own-dark.webp')).toEqual(webp('first dark'));
    expect(await service.picture('own-light.webp')).toEqual(webp('first light'));
    expect(await service.picture('own-tile.webp')).toEqual(webp('first tile'));
    expect((await service.setPicture(picture('second'))).own).toBe(2);
    expect(await service.picture('own-tile.webp')).toEqual(webp('second tile'));
    // Another background keeps it: its tile is still there to go back to.
    expect(await service.set({ background: 'forest' })).toMatchObject({
      background: 'forest',
      own: 2,
    });
    expect((await service.set({ background: 'own' })).background).toBe('own');
    expect(readdirSync(join(kept, 'backgrounds')).sort()).toEqual([
      'own-dark.webp',
      'own-light.webp',
      'own-tile.webp',
    ]);
  });

  it('serves its three copies and nothing else', async () => {
    const kept = folder();
    const service = appearanceIn(kept);
    expect(await service.picture('own-dark.webp')).toBeNull();
    await service.setPicture(picture('x'));
    writeFileSync(join(kept, 'backgrounds', 'secret.txt'), 'no');
    for (const name of ['secret.txt', '../appearance.json', 'own-dark.png', '', 'own-.webp']) {
      expect(await service.picture(name), name).toBeNull();
    }
  });

  it('is the default again once its files are gone', async () => {
    const kept = folder();
    const service = appearanceIn(kept);
    await service.setPicture(picture('x'));
    rmSync(join(kept, 'backgrounds'), { recursive: true });
    expect(await service.read()).toEqual(DEFAULT_APPEARANCE);
  });

  it('cannot be chosen before there is one', async () => {
    const service = appearanceIn(folder());
    await expect(service.set({ background: 'own' })).rejects.toThrow('No picture of your own yet');
  });
});

describe("a page's change", () => {
  it('is one or more of the fields, each a value Symbiote has', () => {
    for (const background of [...BACKGROUNDS, 'own', 'none']) {
      expect(parseAppearanceChange(JSON.stringify({ background }))).toEqual({ background });
    }
    for (const accent of ACCENTS) {
      expect(parseAppearanceChange(JSON.stringify({ accent }))).toEqual({ accent });
    }
    expect(parseAppearanceChange('{"glass":0,"buttons":"right"}')).toEqual({
      glass: 0,
      buttons: 'right',
    });
  });

  it('is refused with what is wrong with it', () => {
    for (const [text, words] of [
      ['{', 'JSON'],
      ['[]', 'background, glass, accent or buttons'],
      ['{}', 'background, glass, accent or buttons'],
      ['{"background":"../x"}', 'background'],
      ['{"background":7}', 'background'],
      ['{"glass":101}', 'glass: a whole number from 0 to 100'],
      ['{"glass":"30"}', 'glass: a whole number from 0 to 100'],
      ['{"accent":"teal"}', 'accent'],
      ['{"buttons":"top"}', 'buttons: left or right'],
      ['{"own":3}', 'background, glass, accent or buttons'],
    ] as const) {
      expect(() => parseAppearanceChange(text), text).toThrow(words);
    }
  });

  it("is a picture's three copies, each a WebP of at most 1 MB", () => {
    expect(parseOwnPicture(base64(picture('x')))).toEqual(picture('x'));
    const { dark, light } = picture('x');
    expect(() => parseOwnPicture(base64({ dark, light }))).toThrow('tile');
    expect(() => parseOwnPicture(base64({ dark, light, tile: Buffer.from('<svg>') }))).toThrow(
      'tile: a WebP picture',
    );
    const heavy = Buffer.concat([webp(''), Buffer.alloc(2 ** 20)]);
    expect(() => parseOwnPicture(base64({ dark: heavy, light, tile: light }))).toThrow('1 MB');
    expect(() => parseOwnPicture('null')).toThrow('dark, light, tile');
  });
});

describe('withAppearance', () => {
  it('writes the look into the page before it is sent: right at its first paint', () => {
    const page = '<!doctype html>\n<html lang="en">\n  <head></head>\n</html>';
    const sent = withAppearance(page, { ...DEFAULT_APPEARANCE, background: 'own', own: 3 });
    const attribute = /<html data-appearance="([^"]*)" lang="en">/.exec(sent)?.[1];
    expect(JSON.parse((attribute ?? '').replaceAll('&quot;', '"'))).toEqual({
      background: 'own',
      own: 3,
      glass: 30,
      accent: 'blue',
      buttons: 'left',
    });
  });
});
