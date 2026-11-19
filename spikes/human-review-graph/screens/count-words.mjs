// What today's first view draws on the three changes, counted in the DOM (only what is in view is
// rendered): cards by kind, "unchanged" badges, group cards, untraced calls, package exports and
// top-level code. Usage: node count-words.mjs <origin with #k=…>  → ../data/today-counts.json
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHANGES, here, newPage, openBrowser } from './lib.mjs';

const start = process.argv[2];
const origin = new URL(start).origin;
const browser = await openBrowser();
const page = await newPage(browser, 'dark');
await page.goto(start);
await page.waitForTimeout(1000);
const out = {};
for (const c of CHANGES) {
  await page.goto(`${origin}/diff/${c.base}..${c.head}/?view=graph`);
  await page.locator('.react-flow__node').first().waitFor({ timeout: 300_000 });
  await page.waitForTimeout(2000);
  out[c.key] = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.symbol')];
    const kinds = {};
    for (const n of cards) {
      const k = n.querySelector('.symbol-kind')?.textContent ?? '?';
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const legend = document.querySelector('.legend')?.innerText.replace(/\s+/g, ' ');
    return {
      cards: cards.length,
      changed: cards.filter((n) => n.querySelector('.symbol-mark')).length,
      unchangedBadges: document.querySelectorAll('.symbol-unchanged').length,
      groupCards: [...document.querySelectorAll('.summary-node')].map((n) => n.innerText.replace(/\s+/g, ' ')),
      kinds,
      groups: [...document.querySelectorAll('.file-label')].map((n) => n.textContent).filter((t) => /^package |^dynamic calls/.test(t)),
      legend,
      zoom: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.react-flow__viewport')).transform).a,
    };
  });
}
writeFileSync(join(here, '../data/today-counts.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
