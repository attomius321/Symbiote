// Each direction on the three changes, drawn over a real `symbiote view` page: the change's main
// symbol picked as in today's shots, then the canvas card and the panel replaced by the
// direction's, both themes, into ../shots/<direction>-<change>-<theme>.png.
// Usage: node shoot.mjs <origin with #k=…> [a|b|c…] [-- small|feature|large…]
import { join } from 'node:path';
import { build, load } from './model.mjs';
import { CHANGES, here, newPage, openBrowser, shotBoth } from './lib.mjs';
import { CSS, directionA, directionB, directionC, panel } from './render.mjs';

const args = process.argv.slice(2);
const start = args.shift();
const split = args.indexOf('--');
const dirs = (split < 0 ? args : args.slice(0, split)).filter(Boolean);
const only = split < 0 ? [] : args.slice(split + 1);
const DIRS = { a: directionA, b: directionB, c: directionC };
const origin = new URL(start).origin;

/** The large change opens on its riskiest finding (V109); the others whole. */
const FOCUS = { large: 'packages/viewer/src/workspaces/activity/events.ts#ActivityEvent' };

const browser = await openBrowser();
const page = await newPage(browser, 'dark');
await page.goto(start);
await page.waitForTimeout(1200);

for (const change of CHANGES.filter((c) => only.length === 0 || only.includes(c.key))) {
  const m = build(load(join(here, `../data/${change.merge}.json`)));
  await page.goto(`${origin}/diff/${change.base}..${change.head}/?view=graph`);
  await page.locator('.react-flow__node').first().waitFor({ timeout: 300_000 });
  await page.waitForFunction(() => !document.querySelector('.analysis-state'), null, { timeout: 300_000 });
  await page.getByRole('tab', { name: /Changes/ }).click();
  await page.locator('.search-input').fill(change.pick);
  await page.waitForTimeout(400);
  await page.locator('.list-link', { hasText: change.pick }).first().click();
  await page.locator('.panel').waitFor();
  await page.waitForTimeout(1200);
  await page.mouse.move(1300, 1430);
  await page.waitForTimeout(400);
  const rects = await page.evaluate(() => {
    const r = (s) => {
      const b = document.querySelector(s)?.getBoundingClientRect();
      return b && { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    return { canvas: r('.canvas-card'), panel: r('.panel') };
  });
  const pickId = m.prod.find((n) => m.nameOf(n) === change.pick)?.id;
  const panelHtml = panel(m, pickId, change);
  for (const d of dirs.length ? dirs : ['a', 'b', 'c']) {
    const area = { w: rects.canvas.w - 2, h: rects.canvas.h - 48 };
    const { html, scale } = DIRS[d](m, { focusId: FOCUS[change.key] ?? null, pickId, area });
    console.log(d, change.key, 'scale', scale.toFixed(2));
    await page.evaluate(
      ({ css, html, panelHtml, rects }) => {
        document.querySelectorAll('.hg-root,.hg-panel,#hg-css').forEach((e) => e.remove());
        const style = document.createElement('style');
        style.id = 'hg-css';
        style.textContent = css;
        document.head.append(style);
        const place = (el, r) =>
          Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
        const root = document.createElement('div');
        root.className = 'hg-root';
        root.innerHTML = html;
        place(root, rects.canvas);
        document.body.append(root);
        const p = document.createElement('div');
        p.className = 'hg-panel';
        p.innerHTML = panelHtml;
        place(p, rects.panel);
        document.body.append(p);
      },
      { css: CSS, html, panelHtml, rects },
    );
    await page.waitForTimeout(300);
    await shotBoth(page, `${d}-${change.key}`);
  }
  await page.evaluate(() => document.querySelectorAll('.hg-root,.hg-panel,#hg-css').forEach((e) => e.remove()));
  await page.locator('.search-input').fill('');
}
if (page.errors.length) console.log('errors', page.errors);
await browser.close();
