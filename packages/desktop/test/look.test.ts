import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCENTS, appearanceIn, BACKGROUNDS } from '../../nexus/src/appearance.js';
import { readLook } from '../src/look.js';

// How Symbiote looks on this machine, for the app's start page (V119, decision 1261). The record is
// `packages/nexus/src/appearance.ts`'s, which this package cannot import (the nexus starts the app):
// the two read the same out of the same file.
const pictures = fileURLToPath(new URL('../../viewer/public/backgrounds/', import.meta.url));

describe("the machine's look, read by the app", () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'symbiote-look-'));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const keep = (text: string) => writeFileSync(join(folder, 'appearance.json'), text);
  const same = async () => {
    const look = readLook(folder, pictures);
    expect(look).toEqual(await appearanceIn(folder).read());
    return look;
  };

  it('is the first look before anything was chosen, and where the file is broken', async () => {
    expect(await same()).toEqual({
      background: 'hills',
      glass: 30,
      accent: 'blue',
      buttons: 'left',
    });
    for (const text of ['', '{broken', '[]', 'null', '"sea"', '{"background":7,"glass":"clear"}']) {
      keep(text);
      expect(await same(), text).toMatchObject({ background: 'hills', glass: 30 });
    }
  });

  it('is what was chosen: every background and accent, the glass, the side of the buttons', async () => {
    for (const background of [...BACKGROUNDS, 'none']) {
      keep(JSON.stringify({ background, glass: 80, accent: 'pink', buttons: 'right' }));
      expect(await same()).toEqual({ background, glass: 80, accent: 'pink', buttons: 'right' });
    }
    for (const accent of ACCENTS) {
      keep(JSON.stringify({ accent, glass: 0 }));
      expect(await same()).toMatchObject({ accent, glass: 0, background: 'hills' });
    }
  });

  it('is never a value Symbiote does not have, nor a path', async () => {
    for (const wrong of [
      { background: 'beach' },
      { background: '../../secret' },
      { glass: 101 },
      { glass: 0.5 },
      { buttons: 'top' },
      { accent: 7 },
    ]) {
      keep(JSON.stringify(wrong));
      expect(await same(), JSON.stringify(wrong)).toMatchObject({
        background: 'hills',
        glass: 30,
        accent: 'blue',
        buttons: 'left',
      });
    }
  });

  it("is the person's own picture only while its copies are there", async () => {
    keep(JSON.stringify({ background: 'own', own: 2 }));
    expect(await same()).toMatchObject({ background: 'hills' });
    mkdirSync(join(folder, 'backgrounds'));
    for (const name of ['dark', 'light', 'tile']) {
      writeFileSync(join(folder, 'backgrounds', `own-${name}.webp`), 'RIFF');
    }
    expect(await same()).toMatchObject({ background: 'own', own: 2 });
  });
});
