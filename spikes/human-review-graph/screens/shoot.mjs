// Each direction on the three changes, drawn over a real `symbiote view` page: the change's main
// symbol picked as in today's shots, then the canvas card and the panel replaced by the
// direction's, both themes, into ../shots/<direction>-<change>-<theme>.png.
// Usage: node shoot.mjs <origin with #k=…> [a|b|c…] [-- small|feature|large…]
import { join } from 'node:path';
import { build, load } from './model.mjs';
import { CHANGES, here, newPage, openBrowser, shotBoth } from './lib.mjs';
import { readFileSync } from 'node:fs';
import { CSS, directionA, directionB, directionC, panel } from './render.mjs';
import { CSS_D, D_WORDS, directionD } from './renderD.mjs';

const args = process.argv.slice(2);
const start = args.shift();
const split = args.indexOf('--');
const dirs = (split < 0 ? args : args.slice(0, split)).filter(Boolean);
const only = split < 0 ? [] : args.slice(split + 1);
const BRIEFS = JSON.parse(readFileSync(join(here, '../data/briefs.json'), 'utf8'));
const DIRS = { a: directionA, b: directionB, c: directionC, d: directionD };
/** D's second screen: one link followed from the feature's pick (hiveCostOf → millionths). */
const STEP = { feature: { pick: 'millionths', story: 'packages/cli/src/workspace-summary.ts#workspaceSummary' } };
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
  for (const d of dirs.length ? dirs : ['a', 'b', 'c', 'd']) {
    if (d === 'd-step') continue;
    const area = { w: rects.canvas.w - 2, h: rects.canvas.h - 48 };
    const opts =
      d === 'd'
        ? { focusId: pickId, pickId, area, brief: BRIEFS[change.key] }
        : { focusId: FOCUS[change.key] ?? null, pickId, area };
    const { html, scale } = DIRS[d](m, opts);
    const panelFor = d === 'd' ? panel(m, pickId, change, { words: D_WORDS }) : panelHtml;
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
      { css: CSS + CSS_D, html, panelHtml: panelFor, rects },
    );
    await page.waitForTimeout(300);
    await shotBoth(page, `${d}-${change.key}`);
  }
  const step = STEP[change.key];
  if (step && dirs.includes('d-step')) {
    // Walk one link: the real page picks the next symbol, the overlay draws D around it.
    await page.locator('.search-input').fill(step.pick);
    await page.waitForTimeout(400);
    await page.locator('.list-link', { hasText: step.pick }).first().click();
    await page.waitForTimeout(1200);
    await page.mouse.move(1300, 1430);
    const nextId = m.prod.find((n) => m.nameOf(n) === step.pick)?.id;
    const area = { w: rects.canvas.w - 2, h: rects.canvas.h - 48 };
    const { html } = directionD(m, { focusId: nextId, area, brief: BRIEFS[change.key], storyOf: step.story });
    const panelNext = panel(m, nextId, change, { words: D_WORDS });
    await page.evaluate(
      ({ html, panelNext }) => {
        document.querySelector('.hg-root').innerHTML = html;
        document.querySelector('.hg-panel').innerHTML = panelNext;
      },
      { html, panelNext },
    );
    await page.waitForTimeout(300);
    await shotBoth(page, `d-step-${change.key}`);
  }
  await page.evaluate(() => document.querySelectorAll('.hg-root,.hg-panel,#hg-css').forEach((e) => e.remove()));
  await page.locator('.search-input').fill('');
}
if (page.errors.length) console.log('errors', page.errors);
await browser.close();
