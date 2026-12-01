// Today's Graph page on the three changes, from a real `symbiote view` of main's build: the first
// view as it opens, then the change's main symbol picked from the change list, its panel open.
// Usage: node today.mjs <origin with #k=…> [small|feature|large…]
import { CHANGES, newPage, openBrowser, shotBoth } from './lib.mjs';

const [start, ...only] = process.argv.slice(2);
const origin = new URL(start).origin;
const browser = await openBrowser();
const page = await newPage(browser, 'dark');
await page.goto(start); // stores the page key
await page.waitForTimeout(1500);

for (const change of CHANGES.filter((c) => only.length === 0 || only.includes(c.key))) {
  const t0 = Date.now();
  await page.goto(`${origin}/diff/${change.base}..${change.head}/?view=graph`);
  await page.locator('.react-flow__node').first().waitFor({ timeout: 300_000 });
  await page.waitForFunction(() => !document.querySelector('.analysis-state'), null, {
    timeout: 300_000,
  });
  await page.waitForTimeout(1500);
  console.log(change.key, 'ready', Date.now() - t0, 'ms');
  await shotBoth(page, `today-${change.key}-first`);

  // The main symbol, picked from the change list as a reviewer would.
  await page.getByRole('tab', { name: /Changes/ }).click();
  await page.locator('.search-input').fill(change.pick);
  await page.waitForTimeout(400);
  const row = page.locator('.list-link', { hasText: new RegExp(`^${change.pick}$|${change.pick}`) });
  await row.first().click();
  await page.locator('.panel').waitFor();
  await page.waitForTimeout(1500);
  await shotBoth(page, `today-${change.key}-pick`);
  await page.locator('.search-input').fill('');
  if (page.errors.length) console.log(change.key, 'errors', page.errors);
}
await browser.close();
