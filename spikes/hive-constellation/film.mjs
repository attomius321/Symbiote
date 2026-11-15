// The constellation over time: `env -u WAYLAND_DISPLAY node spikes/hive-constellation/film.mjs` from
// the repository's root (Playwright from the root's node_modules, ffmpeg on the PATH).
//
// - proofs/film/f1…f7.webp (and -light): HV13b's seven moments (states.js `film1`…`film7`), each
//   the canvas cropped to the groups and the spine, 1×.
// - proofs/18-film-strip.webp: the seven, stacked; proofs/18-film.mp4: the same frames, 2 s each,
//   cross-faded (a sketch of the order; the live page moves each group, it does not fade).
// - proofs/19-live.mp4: the `several` state with its animations on (the acting stations breathe,
//   pulses travel the wires), 6 s, as Playwright records it.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = `${here}/proofs`;
const tmp = `${here}/proofs/.film-tmp`;
mkdirSync(`${out}/film`, { recursive: true });
mkdirSync(tmp, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);

const browser = await chromium.launch();
const errors = [];
const CROP = { x: 272, y: 320, w: 2276, h: 700 };
for (const theme of ['dark', 'light']) {
  for (let k = 1; k <= 7; k++) {
    const page = await browser.newPage({ viewport: { width: 2560, height: 1360 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`film${k}: ${e.message}`));
    await page.goto(`file://${here}/src/constellation.html?state=film${k}&theme=${theme}`);
    await page.evaluate(() => document.fonts.ready);
    const png = `${tmp}/f${k}-${theme}.png`;
    await page.screenshot({ path: png, clip: { x: CROP.x, y: CROP.y, width: CROP.w, height: CROP.h } });
    const name = `${out}/film/f${k}${theme === 'light' ? '-light' : ''}.webp`;
    ff('-i', png, '-c:v', 'libwebp', '-lossless', '1', name);
    await page.close();
  }
}

// The strip: the seven dark frames, half size, stacked.
const ins = [];
for (let k = 1; k <= 7; k++) ins.push('-i', `${tmp}/f${k}-dark.png`);
const scaled = [...Array(7).keys()].map((k) => `[${k}]scale=1138:-1[s${k}]`).join(';');
ff(...ins, '-filter_complex', `${scaled};${[...Array(7).keys()].map((k) => `[s${k}]`).join('')}vstack=inputs=7`, '-c:v', 'libwebp', '-lossless', '1', `${out}/18-film-strip.webp`);

// The film: 2 s a frame, 0.5 s cross-fades, 1138 px wide, H.264.
const hold = 2;
const fade = 0.5;
const fins = [];
for (let k = 1; k <= 7; k++) fins.push('-loop', '1', '-t', String(hold + fade), '-i', `${tmp}/f${k}-dark.png`);
let chain = [...Array(7).keys()].map((k) => `[${k}]scale=1138:-2,format=yuv420p,setsar=1[v${k}]`).join(';');
let last = 'v0';
for (let k = 1; k < 7; k++) {
  chain += `;[${last}][v${k}]xfade=transition=fade:duration=${fade}:offset=${(k * hold).toFixed(2)}[x${k}]`;
  last = `x${k}`;
}
ff(...fins, '-filter_complex', chain, '-map', `[${last}]`, '-r', '30', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', `${out}/18-film.mp4`);

// Live: the several state with its animations, recorded.
const ctx = await browser.newContext({
  viewport: { width: 2560, height: 1360 },
  recordVideo: { dir: tmp, size: { width: 1280, height: 680 } },
});
const live = await ctx.newPage();
await live.goto(`file://${here}/src/constellation.html?state=several&live`);
await live.evaluate(() => document.fonts.ready);
await live.waitForTimeout(6500);
await ctx.close();
const webm = readdirSync(tmp).find((f) => f.endsWith('.webm'));
ff('-ss', '0.5', '-i', `${tmp}/${webm}`, '-t', '6', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/19-live.mp4`);

await browser.close();
rmSync(tmp, { recursive: true, force: true });
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('film done');
