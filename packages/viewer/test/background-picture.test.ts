import { describe, expect, it } from 'vitest';
import {
  BAND,
  coverOf,
  inBand,
  intoBand,
  softPicture,
  type PictureTheme,
} from '../src/shell/background-picture.js';

const THEMES: PictureTheme[] = ['dark', 'light'];

/** A picture of `width` × `height` whose pixel at (x, y) is `colour(x, y)`. */
function picture(width: number, height: number, colour: (x: number, y: number) => number[]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = colour(x, y);
      pixels.set([r!, g!, b!, a], (y * width + x) * 4);
    }
  }
  return pixels;
}

const pixel = (pixels: Uint8ClampedArray, width: number, x: number, y: number) =>
  [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 3)] as [number, number, number];

/** Every pixel of `pixels` outside the band of `theme`. */
const outside = (pixels: Uint8ClampedArray, theme: PictureTheme) => {
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!inBand(theme, pixels[i]!, pixels[i + 1]!, pixels[i + 2]!)) count++;
  }
  return count;
};

describe('a background’s band (V119, decision 1260)', () => {
  it('ends at a grey: lighter is out in dark, darker is out in light', () => {
    expect(inBand('dark', BAND.dark, BAND.dark, BAND.dark)).toBe(true);
    expect(inBand('dark', 255, 255, 255)).toBe(false);
    expect(inBand('dark', 0, 0, 0)).toBe(true);
    expect(inBand('light', BAND.light, BAND.light, BAND.light)).toBe(true);
    expect(inBand('light', 0, 0, 0)).toBe(false);
    expect(inBand('light', 255, 255, 255)).toBe(true);
  });

  it('leaves a colour that is in it as it is, and brings any other in, its hue kept', () => {
    expect(intoBand('dark', [40, 60, 90])).toEqual([40, 60, 90]);
    expect(intoBand('light', [200, 220, 230])).toEqual([200, 220, 230]);
    for (const theme of THEMES) {
      for (const c of [
        [255, 255, 255],
        [0, 0, 0],
        [255, 0, 0],
        [0, 0, 255],
        [255, 255, 0],
      ] as [number, number, number][]) {
        const [r, g, b] = intoBand(theme, c);
        expect(inBand(theme, r, g, b)).toBe(true);
        // The strongest channel stays the strongest.
        expect(Math.max(r, g, b)).toBe([r, g, b][c.indexOf(Math.max(...c))]);
      }
    }
  });
});

describe('a picture made soft (V119)', () => {
  const [W, H] = [96, 60];

  it('keeps every part of any picture in the band, in both themes', () => {
    const pictures = {
      white: () => [255, 255, 255],
      black: () => [0, 0, 0],
      'black and white stripes': (x: number) =>
        Math.floor(x / 24) % 2 ? [255, 255, 255] : [0, 0, 0],
      'loud colours': (x: number, y: number) => [x > W / 2 ? 255 : 0, y > H / 2 ? 255 : 0, 255 - x],
    };
    for (const theme of THEMES) {
      for (const [name, colour] of Object.entries(pictures)) {
        const soft = softPicture(picture(W, H, colour), W, H, theme);
        expect(`${name} in ${theme}: ${outside(soft, theme)} out`).toBe(
          `${name} in ${theme}: 0 out`,
        );
      }
    }
  });

  it('leaves a calm picture its light: only softer', () => {
    const soft = softPicture(
      picture(W, H, () => [60, 60, 60]),
      W,
      H,
      'dark',
    );
    expect(pixel(soft, W, 10, 10)).toEqual([60, 60, 60]);
  });

  it('has no edges left: a hard one spreads over some 30 px', () => {
    const soft = softPicture(
      picture(W, H, (x) => (x < W / 2 ? [20, 20, 20] : [120, 120, 120])),
      W,
      H,
      'dark',
    );
    const row = Array.from({ length: W }, (_, x) => pixel(soft, W, x, H / 2)[0]);
    const steps = row.slice(1).map((v, i) => v - row[i]!);
    expect(Math.max(...steps)).toBeLessThan(9);
    expect(steps.every((s) => s >= 0)).toBe(true);
    expect([row[2], row[W - 3]]).toEqual([20, 120]);
  });

  it('keeps what lies in a bright picture: snow under a sky stays lighter than the sky', () => {
    const soft = softPicture(
      picture(W, H, (_, y) => (y < H / 2 ? [150, 190, 235] : [250, 250, 252])),
      W,
      H,
      'dark',
    );
    const [sky, snow] = [pixel(soft, W, 40, 5), pixel(soft, W, 40, H - 6)];
    expect(snow[0] - sky[0]).toBeGreaterThan(40);
    expect(sky[2]).toBeGreaterThan(sky[0]);
  });

  it('lays a see-through picture on the theme’s ground', () => {
    const clear = picture(W, H, () => [255, 0, 0, 0]);
    expect(pixel(softPicture(clear, W, H, 'dark'), W, 4, 4)).toEqual([28, 28, 28]);
    expect(pixel(softPicture(clear, W, H, 'light'), W, 4, 4)).toEqual([255, 255, 255]);
  });

  it('is quick at the size it is made: under a second for both themes', () => {
    const big = picture(480, 270, (x, y) => [x % 256, y % 256, (x + y) % 256]);
    const start = performance.now();
    for (const theme of THEMES) softPicture(big, 480, 270, theme);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('the part of a picture that fills the window', () => {
  it('is its middle, whatever its shape', () => {
    expect(coverOf(3600, 900, 480, 270)).toEqual({ x: 1000, y: 0, width: 1600, height: 900 });
    expect(coverOf(480, 540, 480, 270)).toEqual({ x: 0, y: 135, width: 480, height: 270 });
    expect(coverOf(480, 270, 480, 270)).toEqual({ x: 0, y: 0, width: 480, height: 270 });
  });
});
