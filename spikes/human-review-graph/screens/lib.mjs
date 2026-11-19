// The spike's shared bits: the three changes, the person's screen (2560×1440 at 1x), a browser
// with the theme set before the first paint, and both-theme screenshots into ../shots/.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, '../../..');
export const shots = join(here, '../shots');
const { chromium } = createRequire(join(root, 'package.json'))('@playwright/test');

/** The person's screen: 27" 1440p at 100 %. */
export const SCREEN = { width: 2560, height: 1440 };

/**
 * The three changes: recent merges into main, each compared from its merge-base to the
 * branch's tip, as a review of the branch does. `pick` is the symbol the panel shots open.
 */
export const CHANGES = [
  {
    key: 'small',
    merge: '4dd6caef',
    branch: 'fix/card-moves-hidden-frame',
    title: 'Sidenav cards slide oddly after switching Symbiotes',
    base: 'bade0093c98da1c17a4b8a58779f74a5169bdf42',
    head: '1b19b6f92ac4eeb969cd6fdaeed127c8ecd026cf',
    pick: 'moves',
  },
  {
    key: 'feature',
    merge: '84dbc159',
    branch: 'feature/history-hive-cost',
    title: "A Hive workspace's total cost in History",
    base: 'bade0093c98da1c17a4b8a58779f74a5169bdf42',
    head: 'b52675e4dce2cbe099747a07cf0511ce84c9bbd5',
    pick: 'hiveCostOf',
  },
  {
    key: 'large',
    merge: 'c7b4b553',
    branch: 'feature/hive-reviewer-words',
    title: "The Hive running reviewer's words in the Run and Thread tabs",
    base: 'bade0093c98da1c17a4b8a58779f74a5169bdf42',
    head: '483f87b981332a24c3993d809fcca22473689c52',
    pick: 'ActivityEvent',
  },
];

export async function openBrowser() {
  return chromium.launch({ headless: true });
}

/** A page with the theme set before the first paint, as the app's own inline script reads it. */
export async function newPage(browser, theme = 'dark', size = SCREEN) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
  await context.addInitScript((t) => {
    try {
      localStorage.setItem('symbiote.viewer.theme', t);
    } catch {}
  }, theme);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.errors = errors;
  return page;
}

export async function setTheme(page, theme) {
  await page.evaluate((t) => {
    localStorage.setItem('symbiote.viewer.theme', t);
    document.documentElement.dataset.theme = t;
  }, theme);
  await page.waitForTimeout(200);
}

/** Dark, then light, into shots/<name>-<theme>.png. */
export async function shotBoth(page, name) {
  mkdirSync(shots, { recursive: true });
  // The scratch server's tab has no page key: its read-only notice is not part of the graph.
  await page.addStyleTag({ content: '.key-notice{display:none!important}' });
  const out = [];
  for (const t of ['dark', 'light']) {
    await setTheme(page, t);
    const path = join(shots, `${name}-${t}.png`);
    await page.screenshot({ path });
    out.push(path);
  }
  await setTheme(page, 'dark');
  return out;
}
