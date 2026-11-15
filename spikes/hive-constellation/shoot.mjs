// Renders the constellation's proofs: `env -u WAYLAND_DISPLAY node spikes/hive-constellation/shoot.mjs
// [--png] [shot…]` from the repository's root, after `pnpm install` (Geist from the viewer's
// node_modules, Playwright from the root's). A shot is `page?query`: `constellation?state=several`,
// `constellation?state=several&theme=light`, `…&w=1440`. 1×, at the person's screen (2560 × 1360:
// a 27" 1440p at 100 %, the window maximized, less the taskbar and the app's title bar) unless `w`
// says otherwise. Writes `proofs/<name>.webp`, lossless (Chromium's own encoder).
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const png = args.includes('--png');
const out = args.find((a) => a.startsWith('--out='))?.slice(6) ?? `${here}/proofs`;

export const STATES = [
  ['idle', '01-idle'],
  ['writing', '02-writing'],
  ['several', '03-several'],
  ['six', '03b-six'],
  ['issue', '04-issue'],
  ['paused', '05-paused'],
  ['stopped', '06-stopped'],
  ['merge', '07-your-merge'],
  ['yourturn', '08-your-turn'],
  ['trust', '09-trust'],
  ['landing', '10-landing'],
  ['conflict', '11-conflict'],
  ['off', '12-hive-off'],
];
const named = args.filter((a) => !a.startsWith('--'));
const all = [
  ...STATES.flatMap(([s, n]) => [
    [`constellation?state=${s}`, n],
    [`constellation?state=${s}&theme=light`, `${n}-light`],
  ]),
  ['constellation?state=several&hover=1', '13-hover'],
  ['constellation?state=several&hover=1&theme=light', '13-hover-light'],
  ['constellation?state=writing&pick=g1.jump', '14-jump-from'],
  ['constellation?state=writing&pick=g1.jump&theme=light', '14-jump-from-light'],
  ['jump?state=writing', '15-jump-to'],
  ['jump?state=writing&theme=light', '15-jump-to-light'],
  ['constellation?state=six&w=1440', '16b-six-1440'],
  ['constellation?state=six&w=1440&theme=light', '16b-six-1440-light'],
  ['constellation?state=several&w=1440', '16-several-1440'],
  ['constellation?state=several&w=1440&theme=light', '16-several-1440-light'],
  ['constellation?state=several&w=1440&pick=g2&float=1', '17-picked-1440'],
  ['constellation?state=several&w=1440&pick=g2&float=1&theme=light', '17-picked-1440-light'],
  ['constellation?state=several&layout=orbit', 'a-orbit'],
  ['constellation?state=several&layout=orbit&theme=light', 'a-orbit-light'],
  ['sky', 'c-sky'],
  ['sky?theme=light', 'c-sky-light'],
];
const shots = named.length
  ? named.map((s) => [s, s.replace(/[?&=]/g, '-')])
  : all;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const [shot, name] of shots) {
  const [page0, query = ''] = shot.split('?');
  const q = new URLSearchParams(query);
  const width = Number(q.get('w') ?? 2560);
  const height = width === 2560 ? 1360 : 900;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${shot}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${shot}: ${m.text()}`));
  page.on('requestfailed', (r) => errors.push(`${shot}: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`file://${here}/src/${page0}.html${query ? `?${query}` : ''}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(60);
  const buf = await page.screenshot({ type: 'png', animations: 'disabled' });
  if (png) writeFileSync(`${out}/${name}.png`, buf);
  else {
    // Lossless WebP through Chromium's encoder.
    const b64 = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      c.getContext('2d').drawImage(img, 0, 0);
      const blob = await c.convertToBlob({ type: 'image/webp', quality: 1 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    }, buf.toString('base64'));
    writeFileSync(`${out}/${name}.webp`, Buffer.from(b64, 'base64'));
  }
  await page.close();
  console.log(name);
}
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
