// Line crossings on each screen, counted from the drawn paths: today's React Flow edges (the
// first view and the pick) and each direction's lines, over the same page as the shots. Each path
// is sampled into a polyline in screen pixels; a crossing is a point where two lines meet inside
// the canvas, more than 12 px from either line's ends (lines meeting at a card are not crossings).
// Usage: node crossings.mjs <origin with #k=…>  → ../data/crossings.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build, load } from './model.mjs';
import { CHANGES, here, newPage, openBrowser } from './lib.mjs';
import { CSS, directionA, directionB, directionC } from './render.mjs';
import { CSS_D, directionD } from './renderD.mjs';

const BRIEFS = JSON.parse(readFileSync(join(here, '../data/briefs.json'), 'utf8'));
const FOCUS = { large: 'packages/viewer/src/workspaces/activity/events.ts#ActivityEvent' };

/** Runs in the page: crossings among the paths `selector` finds, inside `rect`. */
function count({ selector, rect }) {
  const polys = [];
  for (const p of document.querySelectorAll(selector)) {
    const len = p.getTotalLength?.();
    if (!len) continue;
    const m = p.getScreenCTM();
    const n = Math.max(8, Math.min(80, Math.ceil(len / 12)));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const q = p.getPointAtLength((len * i) / n);
      pts.push([m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f]);
    }
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    polys.push({ pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  }
  const inside = ([x, y]) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  const near = (q, poly) => {
    const a = poly.pts[0];
    const b = poly.pts[poly.pts.length - 1];
    return Math.hypot(q[0] - a[0], q[1] - a[1]) < 12 || Math.hypot(q[0] - b[0], q[1] - b[1]) < 12;
  };
  const hit = (p1, p2, p3, p4) => {
    const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
    if (Math.abs(d) < 1e-9) return null;
    const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
    const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
    return t > 0 && t <= 1 && u > 0 && u <= 1 ? [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])] : null;
  };
  let crossings = 0;
  for (let i = 0; i < polys.length; i++)
    for (let j = i + 1; j < polys.length; j++) {
      const a = polys[i];
      const b = polys[j];
      if (a.box[2] < b.box[0] || b.box[2] < a.box[0] || a.box[3] < b.box[1] || b.box[3] < a.box[1]) continue;
      for (let s = 0; s < a.pts.length - 1; s++)
        for (let k = 0; k < b.pts.length - 1; k++) {
          const q = hit(a.pts[s], a.pts[s + 1], b.pts[k], b.pts[k + 1]);
          if (q && inside(q) && !near(q, a) && !near(q, b)) crossings++;
        }
    }
  return { lines: polys.length, crossings };
}

const start = process.argv[2];
const origin = new URL(start).origin;
const browser = await openBrowser();
const page = await newPage(browser, 'dark');
await page.goto(start);
await page.waitForTimeout(1200);
const out = {};
for (const change of CHANGES) {
  const m = build(load(join(here, `../data/${change.merge}.json`)));
  const row = {};
  await page.goto(`${origin}/diff/${change.base}..${change.head}/?view=graph`);
  await page.locator('.react-flow__node').first().waitFor({ timeout: 300_000 });
  await page.waitForTimeout(2000);
  const canvasRect = async () =>
    page.evaluate(() => {
      const b = document.querySelector('.canvas-card').getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height - 46 };
    });
  row.todayFirst = await page.evaluate(count, { selector: '.react-flow__edge-path', rect: await canvasRect() });
  await page.getByRole('tab', { name: /Changes/ }).click();
  await page.locator('.search-input').fill(change.pick);
  await page.waitForTimeout(400);
  await page.locator('.list-link', { hasText: change.pick }).first().click();
  await page.waitForTimeout(1500);
  const rect = await canvasRect();
  row.today = await page.evaluate(count, { selector: '.react-flow__edge-path', rect });
  const pickId = m.prod.find((n) => m.nameOf(n) === change.pick)?.id;
  const area = { w: rect.w - 2, h: rect.h - 2 };
  const views = {
    a: directionA(m, { focusId: FOCUS[change.key] ?? null, pickId, area }),
    b: directionB(m, { focusId: FOCUS[change.key] ?? null, pickId, area }),
    c: directionC(m, { pickId, area }),
    d: directionD(m, { focusId: pickId, area, brief: BRIEFS[change.key] }),
  };
  for (const [key, { html }] of Object.entries(views)) {
    await page.evaluate(
      ({ css, html, rect }) => {
        document.querySelectorAll('.hg-root,#hg-css').forEach((e) => e.remove());
        const style = document.createElement('style');
        style.id = 'hg-css';
        style.textContent = css;
        document.head.append(style);
        const root = document.createElement('div');
        root.className = 'hg-root';
        root.innerHTML = html;
        Object.assign(root.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h + 46}px` });
        document.body.append(root);
      },
      { css: CSS + CSS_D, html, rect },
    );
    await page.waitForTimeout(200);
    row[key] = await page.evaluate(count, { selector: '.hg-root svg[style*="position:absolute"] > path', rect });
  }
  out[change.key] = row;
  console.log(change.key, JSON.stringify(row));
}
writeFileSync(join(here, '../data/crossings.json'), JSON.stringify(out, null, 1));
await browser.close();
