import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Frame, type Page } from '@playwright/test';
import {
  cacheFolder,
  repository,
  settingsFolder,
  startNexus,
  startView,
  type Served,
} from './nexus.js';
import { overviewOf, pageErrors, tab } from './parts.js';

// The projects window and the Symbiotes framed in it are one window (V119, decision 1259): one
// picture behind both, one theme, one text size, whoever changes it. Real `symbiote view`s and a
// nexus on one settings folder, as on one machine; what shows is read from the screen's pixels.

/** `public/look.js`'s, as a page's own code calls it (Settings, ⌘K). */
type Look = {
  appearance: Record<string, unknown>;
  show(appearance: Record<string, unknown>): void;
  showTheme(theme: string): void;
  showTextSize(size: string): void;
};
type Looks = { symbioteLook: Look };

const PICTURE = { background: 'own', own: 1, glass: 0, accent: 'blue', buttons: 'left' };

/** A picture of two colours, one over the other, each half as high: as a WebP file. */
async function halves(page: Page, over: string, under: string): Promise<Buffer> {
  const url = await page.evaluate(
    ([a, b]) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1440, height: 900 });
      const paint = canvas.getContext('2d')!;
      paint.fillStyle = a!;
      paint.fillRect(0, 0, 1440, 450);
      paint.fillStyle = b!;
      paint.fillRect(0, 450, 1440, 450);
      return canvas.toDataURL('image/webp', 1);
    },
    [over, under],
  );
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

/**
 * The screen's column `x` between two heights: where its colour changes most, and by how much. The
 * two halves of the picture meet there.
 */
async function edge(page: Page, x: number): Promise<{ y: number; by: number }> {
  const shot = (await page.screenshot()).toString('base64');
  const reader = await page.context().newPage();
  try {
    return await reader.evaluate(
      async ({ shot, x }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), {
          width: image.width,
          height: image.height,
        });
        const paint = canvas.getContext('2d')!;
        paint.drawImage(image, 0, 0);
        const [top, rows] = [400, 120];
        const { data } = paint.getImageData(x, top, 1, rows);
        let most = { y: -1, by: 0 };
        for (let row = 1; row < rows; row++) {
          let by = 0;
          for (let part = 0; part < 3; part++) {
            by += Math.abs(data[row * 4 + part]! - data[(row - 1) * 4 + part]!);
          }
          if (by > most.by) most = { y: top + row, by };
        }
        return most;
      },
      { shot, x },
    );
  } finally {
    await reader.close();
  }
}

test.describe('The projects window: one look with its Symbiotes', () => {
  const cleanup: (() => unknown)[] = [];
  test.afterEach(async () => {
    for (const step of cleanup.splice(0).reverse()) await step();
  });

  /** One settings folder and one cache for the nexus and every Symbiote, as on one machine. */
  function machine() {
    const cache = cacheFolder();
    const settings = settingsFolder();
    cleanup.push(
      () => cache.remove(),
      () => settings.remove(),
    );
    return {
      appearance: join(settings.dir, 'symbiote', 'appearance.json'),
      pictures: join(settings.dir, 'symbiote', 'backgrounds'),
      symbiote: async (name: string): Promise<Served> => {
        const repo = repository(name);
        cleanup.push(() => repo.remove());
        const served = await startView(repo.dir, cache.dir, settings.dir);
        cleanup.push(() => served.stop());
        return served;
      },
      nexus: async (): Promise<Served> => {
        const served = await startNexus(cache.dir, undefined, settings.dir);
        cleanup.push(() => served.stop());
        return served;
      },
    };
  }

  const framed = (page: Page, served: Served): Frame => {
    const frame = page.frame({ url: (url) => url.href.startsWith(served.url) });
    if (!frame) throw new Error(`no frame at ${served.url}`);
    return frame;
  };

  for (const theme of ['dark', 'light'] as const) {
    test(`one picture behind the window and what is framed in it (${theme})`, async ({ page }) => {
      const errors = pageErrors(page);
      const { appearance, pictures, symbiote, nexus } = machine();
      mkdirSync(pictures, { recursive: true });
      for (const [name, over, under] of [
        ['dark', '#d01010', '#1010d0'],
        ['light', '#30b030', '#e0a020'],
        ['tile', '#000000', '#ffffff'],
      ] as const) {
        writeFileSync(join(pictures, `own-${name}.webp`), await halves(page, over, under));
      }
      writeFileSync(appearance, JSON.stringify(PICTURE));
      const alpha = await symbiote('alpha');
      const served = await nexus();
      await page.addInitScript((chosen) => {
        if (window.parent === window) localStorage.setItem('symbiote.viewer.theme', chosen);
      }, theme);
      await page.goto(served.url);
      await expect(page.locator('html')).toHaveAttribute('data-glass', '');

      // Projects: the picture's halves meet in the middle of the window, 900 px high.
      const own = await edge(page, 1400);
      expect(own.by).toBeGreaterThan(20);
      expect(Math.abs(own.y - 450)).toBeLessThanOrEqual(1);

      // A Symbiote's sidebar, 52 px lower: at the same height of the window. A picture of its own,
      // from its frame's top, would have them meet at 476; a ground of its own, not at all.
      await tab(page, /alpha/).click();
      await expect(overviewOf(page, 'alpha')).toBeVisible();
      await expect(page.locator('iframe.nexus-frame')).not.toHaveAttribute('data-loading');
      const theirs = await edge(page, 385);
      expect(theirs.by).toBeGreaterThan(20);
      expect(Math.abs(theirs.y - 450)).toBeLessThanOrEqual(1);
      const marks = await framed(page, alpha).evaluate(() => ({
        ...document.documentElement.dataset,
      }));
      expect(marks).toMatchObject({ framed: '', glass: '', theme });

      // The solid look: the framed page has its own ground, and none shows through.
      await framed(page, alpha).evaluate(() => {
        const { symbioteLook } = window as unknown as Looks;
        symbioteLook.show({ ...symbioteLook.appearance, background: 'none' });
      });
      await expect(page.locator('html')).not.toHaveAttribute('data-glass');
      expect((await edge(page, 385)).by).toBeLessThan(6);
      expect(errors).toEqual([]);
    });
  }

  test('a look chosen in a Symbiote is the window’s and every other Symbiote’s, and is kept', async ({
    page,
  }) => {
    const errors = pageErrors(page);
    const { symbiote, nexus } = machine();
    const alpha = await symbiote('alpha');
    const beta = await symbiote('beta');
    const served = await nexus();
    await page.goto(served.url);
    for (const name of ['beta', 'alpha']) {
      await tab(page, new RegExp(name)).click();
      await expect(overviewOf(page, name)).toBeVisible();
    }
    const roots = [page.mainFrame(), framed(page, alpha), framed(page, beta)];
    const everywhere = async (selector: string) => {
      for (const frame of roots) await expect(frame.locator(`html${selector}`)).toHaveCount(1);
    };
    await everywhere('[data-theme="dark"][data-glass][data-accent="blue"]:not([data-text-size])');

    const choose = (choice: (look: Look) => void) =>
      framed(page, alpha).evaluate(`(${choice.toString()})(window.symbioteLook)`);
    await choose((look) => look.showTheme('light'));
    await everywhere('[data-theme="light"]');
    await choose((look) => look.showTextSize('large'));
    await everywhere('[data-theme="light"][data-text-size="large"]');
    await choose((look) => look.show({ ...look.appearance, background: 'none', accent: 'green' }));
    await everywhere('[data-accent="green"]:not([data-glass])');

    // A Symbiote opened after: light and large from its first paint, though its address keeps none.
    const gamma = await symbiote('gamma');
    await tab(page, /gamma/).click({ timeout: 5000 });
    await expect(overviewOf(page, 'gamma')).toBeVisible();
    expect(
      await framed(page, gamma).evaluate(() => [
        document.documentElement.dataset.theme,
        document.documentElement.dataset.textSize,
        localStorage.getItem('symbiote.viewer.theme'),
      ]),
    ).toEqual(['light', 'large', null]);

    // The window keeps the theme and the text size for its next page.
    await page.reload();
    await expect(page.locator('html[data-theme="light"][data-text-size="large"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('follows what another window of this machine chose, once this one is in front', async ({
    page,
  }) => {
    const { appearance, symbiote, nexus } = machine();
    const alpha = await symbiote('alpha');
    const served = await nexus();
    await page.goto(served.url);
    await tab(page, /alpha/).click();
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    mkdirSync(join(appearance, '..'), { recursive: true });
    writeFileSync(
      appearance,
      JSON.stringify({ background: 'sea', glass: 60, accent: 'pink', buttons: 'left' }),
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    for (const frame of [page.mainFrame(), framed(page, alpha)]) {
      await expect(frame.locator('html[data-accent="pink"]')).toHaveCount(1);
      expect(
        await frame.evaluate(() => document.documentElement.style.getPropertyValue('--g')),
      ).toBe('0.6');
    }
    expect(
      await page.evaluate(() => document.documentElement.style.getPropertyValue('--wall')),
    ).toContain('sea-dark.webp');
  });

  test('says a Symbiote opens, and shows no white, until its page is there', async ({ page }) => {
    const { symbiote, nexus } = machine();
    const alpha = await symbiote('alpha');
    const served = await nexus();
    let answer = () => {};
    const asked = new Promise<void>((resolve) => (answer = resolve));
    await page.route(`${alpha.url}**`, async (route) => {
      if (route.request().resourceType() === 'document') await asked;
      await route.continue();
    });
    await page.goto(served.url);
    await tab(page, /alpha/).click();
    await expect(page.getByText('Opening alpha…')).toBeVisible();
    const frame = page.locator('iframe.nexus-frame');
    // A frame without a page is white, in the dark too: it is not drawn, and has the focus.
    await expect(frame).toHaveCSS('opacity', '0');
    await page.keyboard.press('Tab');
    answer();
    await expect(overviewOf(page, 'alpha')).toBeVisible();
    await expect(frame).toHaveCSS('opacity', '1');
    await expect(page.getByText('Opening alpha…')).toHaveCount(0);
  });
});
