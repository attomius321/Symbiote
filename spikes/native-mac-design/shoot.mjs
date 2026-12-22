// Renders the screens with Chromium at 1x, several at once: node shoot.mjs [name…]
// Playwright comes from the viewer's packages; PNGs go to $OUT (default coverage/native-mac-design, which git ignores).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(process.env.PW ?? join(here, '../../packages/viewer/package.json'))('@playwright/test');
const OUT = process.env.OUT ?? join(here, '../../coverage/native-mac-design');
mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname;
    const body = readFileSync(join(here, 'src', path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const { shots } = await import('./shots.mjs');
const { measurePage } = await import('./measure-page.mjs');
const want = process.argv.slice(2);
// SIZE=1180x760: every screen once, dark, in a window of that size. MORE='&glass=30&theme=light' adds to each address.
const more = process.env.MORE ?? '';
const size = process.env.SIZE?.split('x').map(Number);
const list = size ? [...new Map(shots.map(([n, q]) => [/screen=(\w+)/.exec(q)[1], n])).keys()].map((s) => [`${s}-${size.join('x')}${more.replace(/\W+/g, '-')}`, `screen=${s}${more}`, size]) : shots;
const todo = list.filter(([n]) => !want.length || want.some((w) => n.includes(w)));
// HINT=1: letters on whole pixels, as a Linux window draws them; without it as a Mac or Windows does.
const browser = await chromium.launch({ args: ['--disable-gpu', ...(process.env.HINT ? [] : ['--font-render-hinting=none'])] });
const problems = [];
const one = async () => {
  for (let s; (s = todo.shift()); ) {
    const [name, query, [width, height] = [1440, 900], scale = 1] = s;
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
    await page.goto(`${base}?${query}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
    // Text cut without the "…" the design means, and anything wider than its box.
    const over = await page.evaluate(() => [...document.querySelectorAll('.win *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth && !e.closest('svg,pre,.free') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).slice(0, 6).map((e) => `${e.className}: ${e.textContent.trim().slice(0, 50)}`));
    if (over.length) problems.push(`${name} overflows: ${over.join(' | ')}`);
    const fills = await page.evaluate(() => { const r = document.querySelector('.win').getBoundingClientRect(); return Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight; });
    if (!fills) problems.push(`${name}: the window does not fill its page`);
    const clipped = await page.evaluate(() => {
      const out = [];
      const walk = document.createTreeWalker(document.querySelector('.win'), NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        if (!n.textContent.trim() || n.parentElement.closest('svg,pre,.code,.term')) continue;
        const r = document.createRange();
        r.selectNodeContents(n);
        const box = r.getBoundingClientRect();
        if (!box.width) continue;
        let elided = false;
        for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) {
          const c = getComputedStyle(e);
          if (c.textOverflow === 'ellipsis' && c.overflowX !== 'visible') { elided = true; break; }
          const p = e.getBoundingClientRect();
          if (c.overflowX !== 'visible' && (box.right > p.right + 1 || box.left < p.left - 1)) { out.push(n.textContent.trim().slice(0, 40)); break; }
        }
        if (!elided && box.right > innerWidth + 1) out.push(`past the window: ${n.textContent.trim().slice(0, 40)}`);
      }
      return out.slice(0, 6);
    });
    if (clipped.length) problems.push(`${name} cuts: ${clipped.join(' | ')}`);
    if (process.env.MEASURE) {
      const m = await page.evaluate(measurePage);
      // What the terminal would hold: its pane, less the padding, in cells of 8 x 18 px as xterm.js draws them today.
      m.terminal = await page.evaluate(() => { const p = document.querySelector('.termpane'); if (!p) return null; const r = p.getBoundingClientRect(); const t = getComputedStyle(p.querySelector('.term')); const top = parseFloat(getComputedStyle(p).paddingTop); return { firstRowTop: r.top + top, rows: Math.floor((r.height - top - parseFloat(t.paddingBottom)) / 18), cols: Math.floor((r.width - 2 * parseFloat(t.paddingLeft)) / 8) }; });
      writeFileSync(join(OUT, `${name}.json`), JSON.stringify(m, null, 1));
    }
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    await page.close();
  }
};
await Promise.all([...Array(6)].map(one));
await browser.close();
server.close();
for (const p of problems) console.log(p);
console.log(problems.length ? `${problems.length} problem(s)` : 'no page errors, nothing overflowing');
