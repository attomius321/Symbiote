// What glass costs where Symbiote runs under WSL: its own Electron, drawing in software, 2560 × 1360,
// in a window made as the app makes it. Run by glass-cost.sh, which gives it a display of its own.
const { app, BrowserWindow } = require('electron');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join, extname } = require('node:path');
const SRC = join(__dirname, 'src');
app.setPath('userData', process.env.PROFILE);
app.disableHardwareAcceleration(); // as packages/desktop/src/gpu.ts does on WSL
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try { res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(readFileSync(join(SRC, path === '/' ? 'index.html' : path))); } catch { res.writeHead(404).end(); }
});
// Not how it is drawn: the sharp picture, blurred again behind the sidebar and the inspector for every frame.
const LIVE = `[data-glass] .win { background: url(wall-dark.webp) 50% 50% / cover no-repeat; } [data-glass] :is(.side, .insp) { backdrop-filter: blur(30px) saturate(1.35); }`;
const LOOKS = { solid: ['', ''], 'glass, as drawn': ['&glass=30', ''], 'glass, all live': ['&glass=30', LIVE] };
const LOADS = { 'agents work, nothing scrolls': [false, ''], 'a terminal prints 30 times a second': [false, 'print'], 'the same, with a panel open': [true, 'print'], 'the terminal scrolls': [false, 'scroll'] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cpu = () => new Map(app.getAppMetrics().map((m) => [m.pid, m.cpu.cumulativeCPUUsage ?? 0]));
const middle = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
app.whenReady().then(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const win = new BrowserWindow({ width: 2560, height: 1360, x: 0, y: 0, titleBarStyle: 'hidden', transparent: true, backgroundColor: '#00000000', webPreferences: { backgroundThrottling: false } });
  const got = new Map();
  for (let round = 0; round < Number(process.env.ROUNDS ?? 3); round++)
    for (const [look, [query, css]] of Object.entries(LOOKS))
      for (const [load, [pop, js]] of Object.entries(LOADS)) {
        await win.loadURL(`http://127.0.0.1:${server.address().port}/index.html?screen=workspace${query}${pop ? '&pop=1' : ''}`);
        if (css) await win.webContents.insertCSS(css);
        await win.webContents.executeJavaScript('document.fonts.ready.then(() => 0)');
        await wait(350);
        const before = cpu();
        const t0 = performance.now();
        // Printing replaces every row, as xterm.js does when a line scrolls in.
        const frames = await win.webContents.executeJavaScript(`new Promise((done) => {
          const pre = document.querySelector('.term pre'), term = document.querySelector('.term'), rows = pre.innerHTML.split('\\n');
          let i = 0, stop = false;
          if ('${js}' === 'print') { const t = setInterval(() => { if (stop) return clearInterval(t); i++; pre.innerHTML = [...rows.slice(i % 40), ...rows.slice(0, i % 40)].join('\\n').replace(/<\\/?span class="tbox">/g, ''); term.scrollTop = 1e6; }, 33); }
          if ('${js}' === 'scroll') { const more = pre.innerHTML; pre.innerHTML = more + more + more; const step = () => { if (stop) return; term.scrollTop = 200 + 700 * (1 + Math.sin(i++ / 40)); requestAnimationFrame(step); }; step(); }
          const at = [], start = performance.now();
          const tick = (now) => { at.push(now); if (now - start < 1000) requestAnimationFrame(tick); else { stop = true; done((at.length - 1) * 1000 / (at.at(-1) - at[0])); } };
          requestAnimationFrame(tick);
        })`);
        const seconds = (performance.now() - t0) / 1000;
        const used = [...cpu()].reduce((sum, [pid, s]) => sum + s - (before.get(pid) ?? 0), 0) / seconds;
        const key = `${load}|${look}`;
        got.set(key, [...(got.get(key) ?? []), [used * 100, frames]]);
      }
  console.log(['share of one core, frames a second'.padEnd(38), ...Object.keys(LOOKS).map((l) => l.padStart(18))].join(''));
  for (const load of Object.keys(LOADS)) console.log([load.padEnd(38), ...Object.keys(LOOKS).map((look) => { const r = got.get(`${load}|${look}`); return `${middle(r.map((x) => x[0])).toFixed(0)} %, ${middle(r.map((x) => x[1])).toFixed(0)}`.padStart(18); })].join(''));
  win.destroy();
  server.close();
  app.exit(0);
});
