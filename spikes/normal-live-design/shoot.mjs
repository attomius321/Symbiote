// Renders the takes' proofs: `env -u WAYLAND_DISPLAY node spikes/normal-live-design/shoot.mjs
// [--png] [shot…]` from the repository's root, after `pnpm install` (Geist from the viewer's
// node_modules, Playwright from the root's). A shot is a query of src/live.html:
// `take=b&moment=merge`, `…&theme=light`, `…&w=1440`. 1×, at the person's screen (2560 × 1360)
// unless `w` says 1440 (× 900). Writes `proofs/<name>.webp`, lossless (Chromium's encoder).
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const png = args.includes('--png');
const out = args.find((a) => a.startsWith('--out='))?.slice(6) ?? `${here}/proofs`;

const MOMENTS = ['several', 'day', 'nucleus', 'merge', 'queue'];
const all = [];
for (const take of ['a', 'b', 'c']) {
  MOMENTS.forEach((m, i) => {
    const n = `${take}-${i + 1}-${m}`;
    all.push([`take=${take}&moment=${m}`, n], [`take=${take}&moment=${m}&theme=light`, `${n}-light`]);
  });
  for (const m of ['several', 'merge']) {
    const n = `${take}-1440-${m}`;
    all.push([`take=${take}&moment=${m}&w=1440`, n], [`take=${take}&moment=${m}&w=1440&theme=light`, `${n}-light`]);
  }
}
const named = args.filter((a) => !a.startsWith('--'));
const shots = named.length ? named.map((s) => [s, s.replace(/[?&=]/g, '-')]) : all;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const [query, name] of shots) {
  const q = new URLSearchParams(query);
  const width = Number(q.get('w') ?? 2560);
  const height = width === 2560 ? 1360 : 900;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${query}: ${e.stack}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${query}: ${m.text()}`));
  page.on('requestfailed', (r) => errors.push(`${query}: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`file://${here}/src/live.html?${query}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(60);
  const buf = await page.screenshot({ type: 'png', animations: 'disabled' });
  if (png) writeFileSync(`${out}/${name}.png`, buf);
  else {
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
