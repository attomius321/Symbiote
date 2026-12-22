// The command field by keyboard, in both materials: open, type, move, go, close; what a click outside
// does; and that the terminal keeps its place and its whole rows. node keys.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(process.env.PW ?? join(here, '../../packages/viewer/package.json'))('@playwright/test');
const SRC = join(here, 'src');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname; try { r.writeHead(200, { 'content-type': types[extname(p)] ?? 'text/html' }).end(readFileSync(join(SRC, p === '/' ? 'index.html' : p))); } catch { r.writeHead(404).end(); } }).listen(0);
await new Promise((r) => server.once('listening', r));
const browser = await chromium.launch({ args: ['--disable-gpu'] });
const say = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) process.exitCode = 1; };
for (const g of ['', '&glass=30']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?screen=workspace${g}`);
  const name = g ? 'glass' : 'solid';
  const title = () => page.locator('.bar h1').first().textContent();
  await page.keyboard.press('Control+k');
  say(await page.locator('.cmdk-row').count() === 9, `${name}: opens with what waits and the commands (${await page.locator('.cmdk-row').count()} rows)`);
  say(await page.locator('.cmdk-row.on .dim').textContent() === 'Asks permission', `${name}: the first row says what the sidebar says`);
  await page.keyboard.type('order');
  say(/Fix order total rounding/.test(await page.locator('.cmdk-row.on').textContent()), `${name}: typing finds by any word: ${(await page.locator('.cmdk-row .cut').allTextContents()).join(' | ')}`);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  say(await title() === 'Fix order total rounding' && await page.locator('.cmdk').count() === 0, `${name}: Return goes there: ${await title()}`);
  await page.keyboard.press('Control+k'); await page.keyboard.type('sidebar'); await page.keyboard.press('Enter');
  say(await page.locator('.win.noside').count() === 1, `${name}: a command runs: the sidebar is hidden`);
  await page.keyboard.press('Control+k'); await page.keyboard.type('zzz');
  say(await page.locator('.cmdk-none').count() === 1, `${name}: nothing by that name`);
  await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  say(await page.locator('.cmdk').count() === 0, `${name}: Esc closes it`);
  await page.keyboard.press('Control+k'); await page.mouse.click(1300, 800);
  say(await page.locator('.cmdk').count() === 0, `${name}: a click outside closes it`);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?screen=hive${g}`); await page.keyboard.press('Control+k');
  say(await page.locator('.cmdk h3').first().textContent() === 'Stopped', `${name}: in Hive it starts with what stopped`);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?screen=workspace${g}`); await page.locator('.act').click();
  const [a, p] = [await page.locator('.act').boundingBox(), await page.locator('.askpop').boundingBox()];
  await page.waitForTimeout(350);
  const p2 = await page.locator('.askpop').boundingBox();
  say(Math.abs(a.x + a.width / 2 - (p2.x + p2.width / 2)) <= 1, `${name}: the popover stands under its capsule`);
  await page.keyboard.press('Escape');
  const term = page.locator('.term').first();
  await term.evaluate((t) => { t.scrollTop -= 180; });
  const before = await term.evaluate((t) => t.scrollTop);
  await page.locator('.act').click();
  say(Math.abs(await term.evaluate((t) => t.scrollTop) - before) <= 1, `${name}: opening the panel leaves the terminal where it was scrolled to`);
  await page.keyboard.press('Escape');
  for (const h of [900, 1080, 1360, 771]) {
    await page.setViewportSize({ width: 1440, height: h }); await page.waitForTimeout(80);
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html?screen=workspace${g}`); await page.waitForTimeout(80);
    const cut = await term.evaluate((t) => t.scrollTop % 18);
    if (!g) say(cut === 0, `${name}: whole rows at ${h} px`);
  }
  say(errors.length === 0, `${name}: no page errors ${errors.join(' ')}`);
  await page.close();
}
await browser.close(); server.close();
