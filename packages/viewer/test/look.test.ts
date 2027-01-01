import { readdirSync } from 'node:fs';
import { ACCENTS as KEPT_ACCENTS, BACKGROUNDS as KEPT } from '../../nexus/src/appearance.js';
import { describe, expect, it } from 'vitest';
import { ACCENTS, BACKGROUNDS, PICKED_KEY } from '../src/shell/appearance.js';
import { runLook, type PageGiven } from './look-page.js';

const HILLS = { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' } as const;
const served = (look: object) => JSON.stringify({ ...HILLS, ...look });

describe('the look before the first paint (V119, decisions 1253, 1259)', () => {
  it('is glass over the hills, a blue accent, where no server said otherwise', () => {
    const { marks, style, images } = runLook();
    expect(marks.glass).toBe('');
    expect(marks).toMatchObject({ accent: 'blue', buttons: 'left', platform: 'linux' });
    expect(style).toEqual({
      '--g': '0.3',
      '--wall': 'url("http://127.0.0.1:4100/backgrounds/hills-dark.webp")',
    });
    // Asked for at once: no page is drawn before it comes.
    expect(images.at(-1)).toBe('http://127.0.0.1:4100/backgrounds/hills-dark.webp');
    expect(runLook({ appearance: '{broken' }).marks.accent).toBe('blue');
  });

  it("is what the server wrote into the page: the background in the theme's own copy", () => {
    const page = runLook({
      appearance: served({ background: 'sea', glass: 80, accent: 'purple', buttons: 'right' }),
      stored: { 'symbiote.viewer.theme': 'light' },
      // A diff's page: its own folder.
      src: 'http://127.0.0.1:4100/diff/a..b/look.js',
    });
    expect(page.marks).toMatchObject({ accent: 'purple', buttons: 'right', theme: 'light' });
    expect(page.style).toEqual({
      '--g': '0.8',
      '--wall': 'url("http://127.0.0.1:4100/diff/a..b/backgrounds/sea-light.webp")',
    });
    page.look.showTheme('dark');
    expect(page.style['--wall']).toContain('/sea-dark.webp');
  });

  it("shows the person's own picture by its count, so a new one is never an old one's", () => {
    const { style } = runLook({ appearance: served({ background: 'own', own: 4 }) });
    expect(style['--wall']).toContain('/backgrounds/own-dark.webp?v=4");'.slice(0, -1));
  });

  // The server may have written this page before it had a pick made on the page before.
  it('is what was picked in this tab a moment ago, from the first picture on', () => {
    const appearance = served({ accent: 'purple' });
    const picked = (until: number) => ({
      [PICKED_KEY]: JSON.stringify([{ until, from: HILLS, to: { background: 'dunes' } }]),
    });
    const page = runLook({ appearance, session: picked(Date.now() + 1000) });
    expect(page.look.appearance).toEqual({ ...HILLS, accent: 'purple', background: 'dunes' });
    expect(new Set(page.images)).toEqual(
      new Set(['http://127.0.0.1:4100/backgrounds/dunes-dark.webp']),
    );
    // Picked a while ago: what the server wrote is right, even the background from before.
    const late = runLook({ appearance, session: picked(Date.now() - 1) });
    expect(late.look.appearance.background).toBe('hills');
    for (const session of [{ [PICKED_KEY]: '{broken' }, new Error('SecurityError')]) {
      expect(runLook({ appearance, session }).look.appearance.background).toBe('hills');
    }
  });

  it('is solid without a background, and where the system asks for less transparency', () => {
    const none = runLook({ appearance: served({ background: 'none' }) });
    expect(none.marks.glass).toBeUndefined();
    expect(none.style['--wall']).toBeUndefined();
    const page = runLook({ solid: true });
    expect(page.marks.glass).toBeUndefined();
    page.system({ solid: false });
    expect(page.marks.glass).toBe('');
    expect(page.style['--wall']).toContain('hills-dark');
    page.system({ solid: true });
    expect(page.marks.glass).toBeUndefined();
    expect(page.style['--wall']).toBeUndefined();
  });

  it('changes on the page at once', () => {
    const { look, marks, style } = runLook();
    look.show({ ...HILLS, background: 'canyon', glass: 0, accent: 'green' });
    expect(marks.accent).toBe('green');
    expect(style['--g']).toBe('0');
    expect(style['--wall']).toContain('canyon-dark');
    expect(look.appearance.background).toBe('canyon');
  });

  it("marks Symbiote's window and its frame (N1c, N1d), and the system the page is on", () => {
    expect(runLook().marks.app).toBeUndefined();
    const app = runLook({ app: { platform: 'linux', frame: 'own', maximized: true } }).marks;
    expect(app).toMatchObject({ app: 'linux', frame: 'own', window: 'maximized' });
    expect(runLook({ app: { platform: 'linux', frame: 'own' } }).marks.window).toBe('normal');
    expect(runLook({ app: { platform: 'darwin' } }).marks.frame).toBeUndefined();
    expect(runLook({ platform: 'MacIntel' }).marks.platform).toBe('mac');
    expect(runLook({ platform: 'Win32' }).marks.platform).toBe('windows');
    expect(runLook({ app: { platform: 'darwin' }, platform: 'x' }).marks.platform).toBe('mac');
  });

  // The app's start page is a file: no server writes the look into it, its preload hands it over.
  it("is the machine's on the app's start page too, the person's own picture from their settings", () => {
    const start = (look: object) =>
      runLook({
        start: {
          platform: 'linux',
          frame: 'own',
          maximized: true,
          appearance: { ...HILLS, ...look },
          pictures: 'file:///settings/backgrounds/',
        },
        src: 'file:///symbiote/packages/viewer/public/look.js',
      });
    const sea = start({ background: 'sea', glass: 50, accent: 'green', buttons: 'right' });
    expect(sea.marks).toMatchObject({ accent: 'green', buttons: 'right', glass: '' });
    expect(sea.marks).toMatchObject({ app: 'linux', frame: 'own', window: 'maximized' });
    expect(sea.style).toEqual({
      '--g': '0.5',
      '--wall': 'url("file:///symbiote/packages/viewer/public/backgrounds/sea-dark.webp")',
    });
    expect(start({ background: 'own', own: 3 }).images.at(-1)).toBe(
      'file:///settings/backgrounds/own-dark.webp?v=3',
    );
    expect(start({ background: 'none' }).marks.glass).toBeUndefined();
  });
});

// The projects window (packages/nexus) shows each Symbiote in a frame of its own: one window to the
// person, so one look. It names its frames; the name is there before the page's first paint.
describe("in the projects window's frame (V119, decision 1259)", () => {
  const NAME = 'symbiote-projects ';
  const framed = (look: object, given: PageGiven = {}) =>
    runLook({ ...given, framed: true, name: NAME + JSON.stringify(look) });

  it("is marked, in the window's theme and text size, whatever this address kept", () => {
    const page = framed(
      { theme: 'light', textSize: 'large' },
      { stored: { 'symbiote.viewer.theme': 'dark', 'symbiote.viewer.text-size': 'compact' } },
    );
    expect(page.marks).toMatchObject({ framed: '', theme: 'light', textSize: 'large' });
    expect(page.style['--wall']).toContain('hills-light');
    expect(framed({ theme: 'system' }, { light: true }).look.theme).toBe('system');
    // Nothing to say yet: the window has this look.
    expect(page.said).toEqual([]);
  });

  it('is not in a frame of another page, nor in a window that has the name', () => {
    expect(runLook({ framed: true }).marks.framed).toBeUndefined();
    expect(runLook({ framed: true, name: 'preview' }).marks.framed).toBeUndefined();
    const alone = runLook({ name: `${NAME}{"theme":"light"}` });
    expect(alone.marks).toMatchObject({ theme: 'dark' });
    expect(alone.marks.framed).toBeUndefined();
    alone.look.showTheme('light');
    expect(alone.said).toEqual([]);
    // A name cut short is still the window's: the defaults.
    expect(runLook({ framed: true, name: `${NAME}{"the` }).marks).toMatchObject({
      framed: '',
      theme: 'dark',
    });
  });

  it('says a change made here to the window, and its next page starts with it', () => {
    const page = framed({ theme: 'dark' });
    page.look.showTheme('light');
    expect(page.said).toEqual([{ symbiote: 'look', theme: 'light', appearance: HILLS }]);
    page.look.showTextSize('large');
    page.look.show({ ...HILLS, background: 'sea' });
    expect(page.said.at(-1)).toEqual({
      symbiote: 'look',
      theme: 'light',
      textSize: 'large',
      appearance: { ...HILLS, background: 'sea' },
    });
    const next = runLook({ framed: true, name: page.name() });
    expect(next.marks).toMatchObject({ theme: 'light', textSize: 'large' });
  });

  it("follows the window's, without saying it back", () => {
    const page = framed({ theme: 'dark', textSize: 'large' });
    page.message({ symbiote: 'look', theme: 'light', appearance: { ...HILLS, accent: 'green' } });
    expect(page.marks).toMatchObject({ theme: 'light', accent: 'green' });
    expect(page.marks.textSize).toBeUndefined();
    expect(page.look.appearance.accent).toBe('green');
    expect(page.said).toEqual([]);
    // The page's own code hears of it: Settings shows the choice.
    expect(page.told()).toBe(1);
    expect(runLook({ framed: true, name: page.name() }).marks.theme).toBe('light');
  });

  it('follows nobody else', () => {
    const light = { symbiote: 'look', theme: 'light', appearance: HILLS };
    const page = framed({ theme: 'dark' });
    page.message(light, 'other');
    page.message({ type: 'webpackOk' });
    page.message(null);
    expect(page.marks.theme).toBe('dark');
    const alone = runLook();
    alone.message(light, 'other');
    expect(alone.marks.theme).toBe('dark');
  });
});

describe("the page's choices and the server's", () => {
  it('are the same: every background and accent offered can be kept', () => {
    expect(BACKGROUNDS.map((b) => b.id)).toEqual([...KEPT]);
    expect(ACCENTS.map((a) => a.id)).toEqual([...KEPT_ACCENTS]);
  });

  it('each background has its soft copy and its tile, for both themes', () => {
    const files = readdirSync(new URL('../public/backgrounds/', import.meta.url)).sort();
    expect(files).toEqual(
      KEPT.flatMap((name) =>
        ['dark', 'light'].flatMap((theme) => [
          `${name}-${theme}-tile.webp`,
          `${name}-${theme}.webp`,
        ]),
      ).sort(),
    );
  });
});
