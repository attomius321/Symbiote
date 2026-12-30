import type { Page } from '@playwright/test';

/** How far the lightest and the darkest pixel of a picture are apart, of 255. */
export const tones = (page: Page, picture: Buffer): Promise<number> =>
  page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const ink = canvas.getContext('2d')!;
    ink.drawImage(image, 0, 0);
    const { data: px } = ink.getImageData(0, 0, image.width, image.height);
    let [low, high] = [255, 0];
    for (let i = 0; i < px.length; i += 4) {
      const tone = 0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!;
      [low, high] = [Math.min(low, tone), Math.max(high, tone)];
    }
    return high - low;
  }, picture.toString('base64'));
