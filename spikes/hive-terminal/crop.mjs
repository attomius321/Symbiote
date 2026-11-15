// A 1× crop of a shot, to check spacing and letters: `node crop.mjs '<page?query>' x y w h out.png`.
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const [shot, x, y, w, h, out] = process.argv.slice(2);
const [page0, query = ''] = shot.split('?');
const width = Number(new URLSearchParams(query).get('w') ?? 2560);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: width === 2560 ? 1360 : 900 } });
await page.goto(`file://${here}/src/${page0}.html${query ? `?${query}` : ''}`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, clip: { x: +x, y: +y, width: +w, height: +h } });
await browser.close();
