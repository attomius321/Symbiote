// The prototype used as a person would: choices, a comment, Finish Review, Approve, the reminder, and no
// sideways scroll at four widths.
//
//   node flow.mjs [folder for pictures]
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const ROOT = fileURLToPath(new URL('../prototype/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const pictures = process.argv[2];
if (pictures) mkdirSync(pictures, { recursive: true });
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
  try {
    const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
    response.writeHead(200, {
      'content-type':
        TYPES[extname(path)] ?? (path === '/' ? TYPES['.html'] : 'application/octet-stream'),
    });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const b = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
const fails = [];
const ok = (c, m) => {
  if (!c) fails.push(m);
};
const open = async (w, h, theme, hash) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  const p = await c.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => fails.push(String(e)));
  p.on('response', (r) => {
    if (r.status() >= 400) fails.push(`${r.status()} ${r.url()}`);
  });
  await p.goto(`${url}#theme=${theme}&${hash}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(200);
  return p;
};
const shot = async (p, n) => {
  if (pictures) await p.screenshot({ path: join(pictures, `${n}.png`) });
};
await Promise.all([
  (async () => {
    const p = await open(1440, 900, 'dark', 'change=feature');
    await shot(p, 'a-short');
    await p.getByRole('button', { name: 'Finish Review…' }).click();
    await p.waitForTimeout(350);
    ok(await p.locator('input[value=approve]').isChecked(), 'approve is not the start');
    ok(
      /2 choices not answered/.test(await p.locator('.finish').innerText()),
      'unanswered not said',
    );
    ok(/open History once/.test(await p.locator('.finish').innerText()), 'no reminder by Approve');
    await shot(p, 'b-finish');
    await p.keyboard.press('Escape');
    ok((await p.locator('.finish').count()) === 0, 'Escape does not close');
    await p.locator('.guide-choice').nth(0).getByRole('radio', { name: 'Keep' }).click();
    await p.locator('.guide-choice').nth(1).getByRole('radio', { name: 'Change…' }).click();
    ok(
      (await p.evaluate(() => document.activeElement.dataset.field)) === 'change',
      'the field has no focus',
    );
    await p.keyboard.type(' Please.');
    await shot(p, 'c-change');
    await p.getByRole('button', { name: 'Finish Review…' }).click();
    await p.waitForTimeout(350);
    ok(await p.locator('input[value=request]').isChecked(), 'a change does not ask for changes');
    ok(
      /Please\./.test(await p.locator('[data-field=body]').inputValue()),
      'the change is not in the review',
    );
    await shot(p, 'd-request');
    await p.locator('.finish button[type=submit]').click();
    ok(/Changes requested/.test(await p.locator('.finish').innerText()), 'not requested');
  })(),
  (async () => {
    const p = await open(1440, 900, 'light', 'change=feature&step=1');
    await shot(p, 'e-step-light');
    await p.locator('.fold').first().click();
    ok((await p.locator('.fold[aria-expanded=true]').count()) === 1, 'a comment does not open');
    await p.getByRole('button', { name: 'Comment…' }).click();
    await p.keyboard.type('Say which file was missing.');
    await shot(p, 'f-comment-light');
    await p.keyboard.press('Tab');
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press('j');
    ok(
      /Older workspaces, once/.test(await p.locator('.guide-lead').innerText()),
      'j does not go on',
    );
    await p.getByRole('button', { name: 'Finish Review…' }).click();
    await p.waitForTimeout(300);
    ok(await p.locator('input[value=comment]').isChecked(), 'a comment is not Comment');
    await shot(p, 'g-finish-light');
  })(),
  (async () => {
    const p = await open(1440, 900, 'dark', 'change=feature&step=4');
    await shot(p, 'h-rest');
    await p.getByRole('button', { name: /^Tests/ }).click();
    await p.locator('.guide-file').first().click();
    await p.waitForTimeout(150);
    ok((await p.locator('.file-view').count()) === 1, 'a file does not open');
    await shot(p, 'i-files');
    await p.getByRole('tab', { name: 'Guide' }).click();
    await p.locator('.guide-row').first().click();
    await p.locator('.guide-case').nth(1).click();
    await p.waitForTimeout(150);
    ok(
      /lower bound/.test(await p.locator('.guide-here').innerText()),
      'a case does not open its test',
    );
    await shot(p, 'j-test');
    await p.getByRole('tab', { name: 'Graph' }).click();
    await p.waitForTimeout(300);
    await shot(p, 'k-graph');
    await p.getByRole('button', { name: 'Finish Review…' }).click();
    await p.locator('.finish button[type=submit]').click();
    await p.waitForTimeout(300);
    await shot(p, 'l-approved');
    await p.waitForTimeout(1600);
    ok(
      /One thing is yours/.test(await p.locator('.notice').innerText()),
      'no reminder after the merge',
    );
    await shot(p, 'm-reminder');
    await p.getByRole('button', { name: 'Open History' }).click();
    ok(/Done/.test(await p.locator('.notice').innerText()), 'the reminder does not end');
  })(),
  (async () => {
    for (const [w, h] of [
      [1100, 760],
      [900, 700],
      [700, 800],
      [400, 800],
    ])
      for (const hash of [
        'change=feature',
        'change=feature&step=1',
        'change=small',
        'change=large&step=5',
      ]) {
        const p = await open(w, h, 'dark', hash);
        const o = await p.evaluate(() => ({
          page: document.documentElement.scrollWidth - innerWidth,
          wide: [...document.querySelectorAll('.guide-shell *')]
            .filter(
              (e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.sidenav'),
            )
            .slice(0, 3)
            .map((e) => e.className),
        }));
        if (o.page > 0 || o.wide.length) fails.push(`${w} ${hash} sideways ${o.page} ${o.wide}`);
        await shot(p, `w${w}-${hash.replace(/\W+/g, '-')}`);
        await p.close();
      }
  })(),
]);
console.log(fails.length ? fails.join('\n') : 'all passed');
await b.close();
server.close();
process.exitCode = fails.length ? 1 : 0;
