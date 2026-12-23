// The picture behind the glass (V119, decisions 1259, 1260), made ready once: small, soft, and its
// light kept in a band, so every word on the glass stays readable over any picture a person picks.
// Pure (pixels in, pixels out), for the page and the unit tests; scripts/viewer/backgrounds.py does
// the same to the pictures Symbiote ships.

export type PictureTheme = 'dark' | 'light';

/**
 * The band, as the grey at its end: in the dark theme no part of a picture is lighter than this under
 * the glass, in the light theme none darker. `glass.css`'s least tint is worked out from it
 * (test/tokens.test.ts holds every word at 4.5:1 there).
 */
export const BAND = { dark: 170, light: 110 } as const;

/** The clearest pane of each theme, the sidebar at `--g` 0 (glass.css): what a picture is judged through. */
const PANE = {
  dark: { colour: [20, 24, 31], alpha: 0.675 },
  light: { colour: [247, 249, 251], alpha: 0.575 },
} as const;

/** The soft copy's width: 5 to 8 KB as WebP, drawn over any window. */
export const SOFT_WIDTH = 480;

/** sRGB's 0–255 as light, 0–1. */
const LIGHT = Float64Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const lightOf = (v: number) => LIGHT[Math.max(0, Math.min(255, Math.round(v)))]!;

/** The luminance of a colour as it is seen through the clearest pane. */
function seen(theme: PictureTheme, r: number, g: number, b: number): number {
  const { colour, alpha } = PANE[theme];
  return (
    0.2126 * lightOf(colour[0] * alpha + r * (1 - alpha)) +
    0.7152 * lightOf(colour[1] * alpha + g * (1 - alpha)) +
    0.0722 * lightOf(colour[2] * alpha + b * (1 - alpha))
  );
}

/** Whether a colour may stand behind the glass of `theme`; `margin` keeps it that many greys inside. */
export function inBand(theme: PictureTheme, r: number, g: number, b: number, margin = 0): boolean {
  const end = theme === 'dark' ? BAND.dark - margin : BAND.light + margin;
  const limit = seen(theme, end, end, end);
  return theme === 'dark' ? seen(theme, r, g, b) <= limit : seen(theme, r, g, b) >= limit;
}

/** `v` moved a share `k` of the way to black (dark) or white (light). */
const pulled = (theme: PictureTheme, v: number, k: number) =>
  theme === 'dark' ? v * (1 - k) : v + (255 - v) * k;

/** The least pull that brings a colour into the band. */
function pullOf(theme: PictureTheme, r: number, g: number, b: number, margin: number): number {
  if (inBand(theme, r, g, b, margin)) return 0;
  let [low, high] = [0, 1];
  for (let i = 0; i < 9; i++) {
    const k = (low + high) / 2;
    const ok = inBand(theme, pulled(theme, r, k), pulled(theme, g, k), pulled(theme, b, k), margin);
    if (ok) high = k;
    else low = k;
  }
  return high;
}

/** A colour brought into the band of `theme`, its hue kept. */
export function intoBand(
  theme: PictureTheme,
  [r, g, b]: readonly [number, number, number],
  margin = 0,
): [number, number, number] {
  const k = pullOf(theme, r, g, b, margin);
  return [pulled(theme, r, k), pulled(theme, g, k), pulled(theme, b, k)];
}

/** One box blur of `radius` along rows of `length` pixels, `count` rows, edges held; three make a Gaussian. */
function boxBlur(
  from: Float32Array,
  to: Float32Array,
  length: number,
  count: number,
  step: number,
  jump: number,
  radius: number,
) {
  const size = radius * 2 + 1;
  for (let row = 0; row < count; row++) {
    for (let channel = 0; channel < 3; channel++) {
      const start = row * jump + channel;
      const at = (i: number) => from[start + Math.max(0, Math.min(length - 1, i)) * step]!;
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        to[start + i * step] = sum / size;
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
  }
}

/** The blur of the drawn picture (30 px at 2560) at the soft copy's size. */
const RADIUS = 5;
const PASSES = 3;
/** Glass takes colour away: the soft copy has a little more than the picture. */
const SATURATION = 1.35;
/** What WebP may move a flat colour by. */
const MARGIN = 5;

/**
 * The soft copy for `theme` of a picture already drawn at the soft copy's size: `pixels` is RGBA, row
 * by row, as a canvas gives it. Blurred, a little richer, then darkened (dark) or lightened (light) as
 * a whole until all but 2 % of it is in the band, and those by themselves.
 */
export function softPicture(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  theme: PictureTheme,
): Uint8ClampedArray {
  const a = new Float32Array(width * height * 3);
  const b = new Float32Array(a.length);
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
    // A see-through picture lies on the theme's ground.
    const alpha = pixels[i + 3]! / 255;
    const under = (theme === 'dark' ? 28 : 255) * (1 - alpha);
    a[j] = pixels[i]! * alpha + under;
    a[j + 1] = pixels[i + 1]! * alpha + under;
    a[j + 2] = pixels[i + 2]! * alpha + under;
  }
  for (let pass = 0; pass < PASSES; pass++) {
    boxBlur(a, b, width, height, 3, width * 3, RADIUS);
    boxBlur(b, a, height, width, width * 3, 3, RADIUS);
  }
  const pulls = new Float32Array(width * height);
  for (let j = 0, n = 0; j < a.length; j += 3, n++) {
    const grey = 0.299 * a[j]! + 0.587 * a[j + 1]! + 0.114 * a[j + 2]!;
    for (let k = 0; k < 3; k++) {
      a[j + k] = Math.max(0, Math.min(255, grey + (a[j + k]! - grey) * SATURATION));
    }
    pulls[n] = pullOf(theme, a[j]!, a[j + 1]!, a[j + 2]!, MARGIN);
  }
  const whole = Float32Array.from(pulls).sort()[Math.floor(pulls.length * 0.98)] ?? 0;
  const out = new Uint8ClampedArray(pixels.length);
  for (let i = 0, j = 0, n = 0; i < out.length; i += 4, j += 3, n++) {
    const k = Math.max(whole, pulls[n]!);
    out[i] = pulled(theme, a[j]!, k);
    out[i + 1] = pulled(theme, a[j + 1]!, k);
    out[i + 2] = pulled(theme, a[j + 2]!, k);
    out[i + 3] = 255;
  }
  return out;
}

/** The part of a picture of `width` × `height` that fills a box of `wide` × `high`, centred. */
export function coverOf(width: number, height: number, wide: number, high: number) {
  const scale = Math.min(width / wide, height / high);
  const [w, h] = [wide * scale, high * scale];
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}
