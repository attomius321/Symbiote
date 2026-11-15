// Renders Hive's terminal to proofs: `node spikes/hive-terminal/shoot.mjs [--png] [shot…]` from the
// repository's root, after `pnpm install` (Geist comes from the viewer's node_modules, Playwright from
// the root's). A shot is `page[?query]`: `terminal?state=several`, `a-panes`, `terminal?state=several&w=1440`.
// `&theme=light` renders the light theme. 1×, at the person's screen (2560 × 1360: a 27" 1440p at
// 100 %, the window maximized, less the taskbar and the app's title bar) unless `w` says otherwise.
// Writes `proofs/<name>.webp`, lossless (Chromium's encoder: no image tools needed). On WSL, run it
// with `env -u WAYLAND_DISPLAY`, or headless Chromium draws no frames.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const png = args.includes('--png');
const STATES = ['idle', 'writing', 'several', 'issue', 'paused', 'stopped', 'merge', 'host', 'trust', 'off'];
const named = args.filter((a) => !a.startsWith('--'));
const shots = named.length
  ? named
  : [
      ...STATES.flatMap((s) => [`terminal?state=${s}`, `terminal?state=${s}&theme=light`]),
      'terminal?state=several&keys=1',
      'terminal?state=several&keys=1&theme=light',
      'terminal?state=several&w=1440',
      'terminal?state=several&w=1440&theme=light',
      'a-panes',
      'a-panes?theme=light',
      'b-lanes',
      'b-lanes?theme=light',
    ];

const names = {
  idle: '01-idle',
  writing: '02-writing',
  several: '03-several',
  issue: '04-issue',
  paused: '05-paused',
  stopped: '06-stopped',
  merge: '07-your-merge',
  host: '08-your-turn',
  trust: '09-trust',
  off: '10-hive-off',
};

mkdirSync(`${here}/proofs`, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const shot of shots) {
  const [page0, query = ''] = shot.split('?');
  const q = new URLSearchParams(query);
  const width = Number(q.get('w') ?? 2560);
  const height = width === 2560 ? 1360 : 900;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${shot}: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`${shot}: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`file://${here}/src/${page0}.html${query ? `?${query}` : ''}`);
  await page.evaluate(() => document.fonts.ready);
  const base =
    page0 === 'terminal'
      ? q.get('keys')
        ? '11-keys'
        : `${names[q.get('state')] ?? q.get('state')}${width !== 2560 ? `-${width}` : ''}`
      : page0;
  const file = `${here}/proofs/${base}${q.get('theme') === 'light' ? '-light' : ''}`;
  const shotPng = await page.screenshot();
  if (png) {
    writeFileSync(`${file}.png`, shotPng);
  } else {
    // Quality 1 is WebP's lossless mode in Chromium: the proof keeps every pixel.
    const webp = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', 1).split(',')[1];
    }, shotPng.toString('base64'));
    writeFileSync(`${file}.webp`, Buffer.from(webp, 'base64'));
  }
  console.log(`${file}.${png ? 'png' : 'webp'}`);
  await page.close();
}
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
