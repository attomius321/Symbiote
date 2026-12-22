// A picture of the person's own behind the glass (V119, decisions 1260, 1261), made ready in the page:
// one soft copy for each theme (`background-picture.ts`) and a small one for its tile, as WebP. Only
// these go to the server; the picture itself never leaves the page.
import {
  coverOf,
  softPicture,
  SOFT_WIDTH,
  type PictureTheme,
} from '../shell/background-picture.js';
import { fileBase64 } from '../ui/http.js';

/** 16:9, as Symbiote's own pictures (scripts/viewer/backgrounds.py). */
const SOFT = { width: SOFT_WIDTH, height: (SOFT_WIDTH * 9) / 16 };
const TILE = { width: 320, height: 180 };

/** The copies `POST /api/appearance/picture` takes, base64 each. */
export type OwnCopies = Record<PictureTheme | 'tile', string>;

/** The first picture among the files chosen, dropped or pasted; null when none is one. */
export function pictureIn(files: Iterable<File> | null | undefined): File | null {
  return [...(files ?? [])].find((file) => file.type.startsWith('image/')) ?? null;
}

/** The copies of `file`; rejects with words for the person. */
export async function ownCopies(file: File): Promise<OwnCopies> {
  const image = await read(file);
  const { canvas, context } = drawn(image, SOFT);
  const { data } = context.getImageData(0, 0, SOFT.width, SOFT.height);
  const soft = (theme: PictureTheme) => {
    const pixels = new ImageData(SOFT.width, SOFT.height);
    pixels.data.set(softPicture(data, SOFT.width, SOFT.height, theme));
    context.putImageData(pixels, 0, 0);
    return webp(canvas);
  };
  // One after the other: both are drawn on the one canvas.
  const dark = await soft('dark');
  const light = await soft('light');
  return { dark, light, tile: await webp(drawn(image, TILE).canvas) };
}

/** By an <img>, which reads what the browser shows: PNG, JPEG, WebP, AVIF, GIF, SVG. */
async function read(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new Error(`${file.name || 'The picture'} could not be read as a picture`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The part of `image` that fills `size`, on a canvas of its own. */
function drawn(image: HTMLImageElement, size: { width: number; height: number }) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, size);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  const { x, y, width, height } = coverOf(
    image.naturalWidth || size.width,
    image.naturalHeight || size.height,
    size.width,
    size.height,
  );
  context.drawImage(image, x, y, width, height, 0, 0, size.width, size.height);
  return { canvas, context };
}

async function webp(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
  // Safari has no WebP to write, and answers with a PNG.
  if (blob?.type !== 'image/webp') {
    throw new Error('This browser cannot make the picture ready: do it in Symbiote’s window');
  }
  return fileBase64(new File([blob], 'copy.webp'));
}
