import type { Page } from '@playwright/test';

// A floating window on Linux is transparent, and what stands in each of its corners is cut round
// (V119, shell/frame.css): no rule cuts the window as a whole, which cost the processor as much again
// as drawing it. So a page that puts something new in a corner has to round it, and these pixels say
// whether it does.

/** The window's corners `page` leaves square, or empty, each with what is drawn in it. */
export async function squareCorners(page: Page): Promise<string[]> {
  await page.evaluate(() => {
    Object.assign(document.documentElement.dataset, { frame: 'own', window: 'normal' });
  });
  const png = (await page.screenshot({ omitBackground: true })).toString('base64');
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const { width, height } = image;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const paint = canvas.getContext('2d', { willReadFrequently: true })!;
    paint.drawImage(image, 0, 0);
    const corners = {
      'top left': [0, 0],
      'top right': [1, 0],
      'bottom left': [0, 1],
      'bottom right': [1, 1],
    };
    return Object.entries(corners).flatMap(([name, [right, under]]) => {
      /** How solid the pixel is that lies `by` from the corner, both ways. */
      const solid = (by: number) => {
        const [x, y] = [right ? width - 1 - by : by, under ? height - 1 - by : by];
        return paint.getImageData(x, y, 1, 1).data[3]!;
      };
      // Its curve has a radius of 12 px: at 1 px nothing is drawn, at 12 all of it.
      if (solid(1) < 40 && solid(12) > 250) return [];
      const [x, y] = [right ? innerWidth - 2 : 1, under ? innerHeight - 2 : 1];
      const there = document.elementsFromPoint(x, y).map((el) => `.${[...el.classList].join('.')}`);
      return [
        `${name}: ${solid(1)} at 1 px, ${solid(12)} at 12, in ${there.slice(0, 3).join(' < ')}`,
      ];
    });
  }, png);
}
