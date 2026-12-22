import { readdirSync } from 'node:fs';
import { ACCENTS as KEPT_ACCENTS, BACKGROUNDS as KEPT } from '../../nexus/src/appearance.js';
import { describe, expect, it } from 'vitest';
import { ACCENTS, BACKGROUNDS } from '../src/shell/appearance.js';
import { runLook } from './look-page.js';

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
