// Legibility over glass: every word against what is really behind it. node glass-contrast.mjs
// Glass has no ground colour to compute with. So each state is drawn, its words are hidden, the
// pixels where they stood are read, and the word's colour is held against the worst of them (the
// worst 2 % left out: a rim's one-pixel line). Words 4.5:1, icons and disabled words 3:1.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(process.env.PW ?? join(here, '../../packages/viewer/package.json'))('@playwright/test');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname;
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(readFileSync(join(here, 'src', path === '/' ? 'index.html' : path)));
  } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ args: ['--disable-gpu', '--font-render-hinting=none'] });
const { shots } = await import('./shots.mjs');
// The two pages drawn for glass at every step of the slider and both sizes; every other page, and the other six accents, at the clearer steps.
const OTHERS = [...new Set(shots.map(([, q]) => /screen=\w+/.exec(q)[0]))].filter((q) => !/workspace|overview/.test(q));
const todo = [];
for (const theme of (process.env.THEME ?? 'dark,light').split(','))
  for (const g of (process.env.G ?? '0,30,100').split(',').map(Number))
    {
    if (g < 100) {
      const accents = ['purple', 'pink', 'red', 'orange', 'green', 'graphite'].flatMap((a) => ['overview', 'workspace&menu=1', 'files', 'settings'].map((s) => `screen=${s}&accent=${a}`));
      for (const screen of [...OTHERS, ...accents]) todo.push({ theme, g, screen, size: [1440, 900] });
    }
    for (const screen of ['screen=workspace', 'screen=workspace&pop=1', 'screen=workspace&menu=1', 'screen=workspace&find=cart', 'screen=overview'])
      for (const size of [[1440, 900], [2560, 1360]]) {
        todo.push({ theme, g, screen, size });
        // The worst that can scroll under the toolbar and what opens from it: a white screen in the dark, a black one in the light.
        if (screen.includes('pop=1')) todo.push({ theme, g, screen, size, worst: theme === 'dark' ? '#fff' : '#000' });
      }
  }
const total = todo.length;
const found = [];
let checked = 0;
const FLOATS = '.side, .bar, .insp, .over, .menu';
const one = async () => {
  for (let s; (s = todo.shift()); ) {
    const page = await browser.newPage({ viewport: { width: s.size[0], height: s.size[1] }, reducedMotion: 'reduce' });
    await page.goto(`${base}?${s.screen}&theme=${s.theme}&glass=${s.g}`);
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: `.hide-floats :is(${FLOATS}), .hide-floats :is(${FLOATS}) *, .hide-page .win *:not(:is(${FLOATS}), :is(${FLOATS}) *) { color: transparent !important; } .hide-page svg text { fill: transparent !important; }` });
    if (s.worst) await page.addStyleTag({ content: `.termpane, .term, .term pre { background: ${s.worst} !important; }` });
    // Two passes: the words of the page show through the toolbar, so they stay while its own are read.
    for (const pass of s.worst ? ['floats'] : ['floats', 'page']) {
      const words = await page.evaluate(([pass, FLOATS]) => {
        const bar = document.querySelector('.bar').getBoundingClientRect().bottom;
        const text3 = getComputedStyle(document.documentElement).getPropertyValue('--text3').trim();
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.color = text3;
        const faint = getComputedStyle(probe).color;
        probe.remove();
        const over = [...document.querySelectorAll('.over, .menu')].filter((e) => e.offsetWidth).map((e) => [e, e.getBoundingClientRect()]);
        const out = [];
        /** The part of a word that shows: what an ancestor cuts off is not on the screen. */
        const shown = (el, r) => {
          const b = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          for (let e = el; e && e !== document.body; e = e.parentElement) {
            const c = getComputedStyle(e);
            if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
            const p = e.getBoundingClientRect();
            b.left = Math.max(b.left, p.left); b.right = Math.min(b.right, p.right); b.top = Math.max(b.top, p.top); b.bottom = Math.min(b.bottom, p.bottom);
          }
          return { ...b, width: b.right - b.left, height: b.bottom - b.top, whole: b.bottom - b.top > r.height - 1 };
        };
        const take = (el, whole, text, min) => {
          if (el.closest('.off')) return; // disabled: exempt
          const r = shown(el, whole);
          if (!r.whole) return;
          if (r.width < 3 || r.height < 6) return;
          if ((pass === 'floats') !== !!el.closest(FLOATS)) return;
          if (pass === 'page' && r.top < bar) return;
          // Half under a popover: what is read there is the popover's.
          if (over.some(([e, o]) => !e.contains(el) && r.left < o.right + 2 && r.right > o.left - 2 && r.top < o.bottom + 2 && r.bottom > o.top - 2)) return;
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!at || !(at === el || el.contains(at) || at.contains(el))) return;
          const color = getComputedStyle(el).color;
          out.push({ text, min: color === faint ? 3 : min, color, box: [r.left + 1, r.top + 2, r.width - 2, r.height - 4].map(Math.round) });
        };
        const walk = document.createTreeWalker(document.querySelector('.win'), NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode()); ) {
          if (!n.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) take(n.parentElement, r, n.textContent.trim().slice(0, 40), 4.5);
        }
        for (const i of document.querySelectorAll('.win svg.i')) if (!i.closest('.st') && !i.querySelector('[fill]:not([fill=none]):not([fill=currentColor])')) take(i, i.getBoundingClientRect(), `icon in ${i.parentElement.title || i.parentElement.textContent.trim().slice(0, 24) || i.parentElement.className}`, 3);
        return out;
      }, [pass, FLOATS]);
      await page.evaluate((p) => document.documentElement.classList.add(`hide-${p}`), pass);
      const png = (await page.screenshot()).toString('base64');
      await page.evaluate((p) => document.documentElement.classList.remove(`hide-${p}`), pass);
      const rows = await page.evaluate(async ([png, words]) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true });
        c.drawImage(img, 0, 0);
        const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        return words.map((w) => {
          const [x, y, W, H] = w.box;
          const d = c.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, W), Math.max(1, H)).data;
          // A mixed colour is read as color(srgb 0…1), any other as rgb(0…255).
          const n = w.color.match(/[\d.]+(e-?\d+)?/g).map(Number);
          const f = w.color.startsWith('color(') ? [...n.slice(0, 3).map((v) => v * 255), n[3]] : n;
          const a = f[3] ?? 1;
          const all = [];
          for (let i = 0; i < d.length; i += 4) {
            const b = [d[i], d[i + 1], d[i + 2]];
            const [p, q] = [lum(...b.map((v, k) => f[k] * a + v * (1 - a))), lum(...b)];
            all.push((Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05));
          }
          all.sort((m, n) => m - n);
          return { ...w, ratio: all[Math.floor(all.length * 0.02)] };
        });
      }, [png, words]);
      checked += rows.length;
      for (const r of rows) found.push({ ...r, state: `${s.theme} ${s.g} % ${s.screen.replace('screen=', '')} ${s.size.join('×')}${s.worst ? ` over ${s.worst}` : ''}`, key: `${s.theme} ${s.g} %` });
    }
    await page.close();
  }
};
await Promise.all(Array.from({ length: 24 }, one));
await browser.close();
server.close();
const low = found.filter((f) => f.ratio < f.min).sort((a, b) => a.ratio / a.min - b.ratio / b.min);
const seen = new Set();
for (const l of low) {
  const k = `${l.key} ${l.text}`;
  if (seen.has(k)) continue;
  seen.add(k);
  if (seen.size <= 40) console.log(`${l.ratio.toFixed(2)} < ${l.min}  ${l.state}: "${l.text}" ${l.color} at ${l.box.slice(0, 2)}`);
}
for (const key of [...new Set(found.map((f) => f.key))]) {
  const words = found.filter((f) => f.key === key && f.min === 4.5).sort((a, b) => a.ratio - b.ratio)[0];
  console.log(`${key}: lowest word ${words.ratio.toFixed(2)}:1 "${words.text}" (${words.state})`);
}
console.log(`${checked} words and icons in ${total} states, ${low.length} too low (${seen.size} different ones)`);
process.exitCode = low.length ? 1 : 0;
