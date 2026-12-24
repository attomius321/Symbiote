// The prototype used as a person would: answers, a test asked for, a comment, Finish Review, Files and back; by mouse and by keys; at several sizes.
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
const pictures = process.argv[2];
if (pictures) mkdirSync(pictures, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
  const file = path === '/' ? 'index.html' : path;
  try {
    const body = await readFile(join(ROOT, file));
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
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
  const c = await b.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    colorScheme: theme,
  });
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
const shot = (p, n) => (pictures ? p.screenshot({ path: join(pictures, `${n}.png`) }) : undefined);
const count = (p) => p.locator('.scope.active').first().innerText();
const button = (p, name) => p.locator('.rv-answer').getByRole('button', { name });
const waits = (p) => p.locator('.rv-legend li.left b').innerText().then(Number);
await Promise.all([
  (async () => {
    const p = await open(1440, 900, 'dark', 'change=feature');
    const total = Number(/\d+/.exec(await count(p))[0]);
    const lines = await waits(p);
    await shot(p, 'a-first');
    await button(p, 'It’s Right').click();
    ok(/\d+/.exec(await count(p))[0] === String(total - 1), 'an answer does not count down');
    ok((await waits(p)) < lines, 'its lines still wait');
    ok(
      (await p.locator('.rv-row').nth(1).getAttribute('aria-current')) === 'step',
      'it does not go on to the next',
    );
    ok((await p.locator('.rv-row .sign-ok').count()) === 1, 'no check in the list');
    await button(p, 'Ask for a Test').click();
    await button(p, 'Comment…').click();
    ok(
      (await p.evaluate(() => document.activeElement.dataset.field)) === 'note',
      'the comment has no focus',
    );
    await p.keyboard.type('Say it in one line.');
    await p.waitForTimeout(100);
    await shot(p, 'b-comment');
    await p.getByRole('button', { name: 'Finish Review…' }).first().click();
    await p.waitForTimeout(350);
    ok(
      await p.locator('input[value=request]').isChecked(),
      'a test asked for does not request changes',
    );
    const body = await p.locator('[data-field=body]').inputValue();
    ok(
      /No test fails when this breaks/.test(body) &&
        /- line \d+/.test(body) &&
        /Say it in one line\./.test(body),
      `the review text: ${body}`,
    );
    await shot(p, 'c-request');
    await p.locator('.finish button[type=submit]').click();
    ok(/Changes requested/.test(await p.locator('.finish').innerText()), 'not requested');
    await shot(p, 'd-requested');
    await p.getByRole('button', { name: 'Start Again' }).click();
    ok((await waits(p)) === lines, 'Start Again keeps answers');
  })(),
  (async () => {
    const p = await open(1440, 900, 'light', 'change=feature');
    await shot(p, 'e-first-light');
    await p.getByRole('button', { name: 'Finish Review…' }).first().click();
    await p.waitForTimeout(350);
    ok(await p.locator('input[value=approve]').isChecked(), 'Approve is not the start');
    ok(
      /places are not looked at/.test(await p.locator('.finish').innerText()),
      'what is left is not said',
    );
    await shot(p, 'f-approve-light');
    await p.keyboard.press('Escape');
    ok((await p.locator('.finish').count()) === 0, 'Escape does not close');
    await p.evaluate(() => document.activeElement.blur());
    for (
      let i = 0;
      i < 40 && (await p.locator('.rv-title', { hasText: 'Nothing left to check' }).count()) === 0;
      i++
    ) {
      await p.keyboard.press(i % 3 ? 'y' : 't');
      await p.waitForTimeout(15);
      if (await p.locator('.rv-title', { hasText: 'Older tests' }).count())
        await p.keyboard.press('y');
    }
    ok(
      (await p.locator('.rv-title', { hasText: 'Nothing left to check' }).count()) === 1,
      'the keys do not come to the end',
    );
    ok(!/\d/.test(await count(p)), 'the tab still counts');
    await shot(p, 'g-done-light');
    await p.getByRole('button', { name: 'Read the New Tests' }).click();
    ok(/promise/.test(await p.locator('.rv-title').innerText()), 'no new tests');
    await p.locator('.rv-case').first().click();
    ok((await p.locator('.file-view .rv-here').count()) === 1, 'a test does not open its line');
    await shot(p, 'h-test-in-files');
  })(),
  (async () => {
    const p = await open(1440, 900, 'dark', 'change=feature');
    await p.getByRole('button', { name: 'Ask for All Tests' }).click();
    await p.waitForTimeout(350);
    const body = await p.locator('[data-field=body]').inputValue();
    ok(
      (body.match(/^- /gm) ?? []).length === (await p.locator('.rv-row-name.code').count()),
      'not a line for each place',
    );
    await shot(p, 'i-all');
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Show in Files' }).click();
    ok((await p.locator('.file-view mark').count()) > 0, 'no marks in Files');
    await shot(p, 'j-files');
    await p.getByRole('tab', { name: 'Graph' }).click();
    await p.waitForTimeout(300);
    await shot(p, 'k-graph');
    await p.getByRole('tab', { name: /To Check/ }).click();
    await p.keyboard.press('j');
    ok(
      (await p.locator('.rv-row').nth(1).getAttribute('aria-current')) === 'step',
      'j does not go on',
    );
    await p.locator('.rv-run.seen').last().click();
    await shot(p, 'l-by-strip');
  })(),
  (async () => {
    const p = await open(1440, 900, 'dark', 'change=large');
    const row = (i) => p.locator('.rv-row').nth(i),
      left = (i) => row(i).locator('.rv-row-end').innerText().then(Number);
    const all = await p.evaluate(() => window.REVIEWS.large.places.length);
    ok((await p.locator('.rv-row-name.code').count()) === 0, 'a long list names places');
    ok(
      (
        await Promise.all(
          Array.from({ length: (await p.locator('.rv-row').count()) - 1 }, (_, i) => left(i)),
        )
      ).reduce((a, x) => a + x, 0) === all,
      'the files do not add up',
    );
    const many = await left(0);
    ok(
      /1 of \d+/.test(await p.locator('.rv-place').innerText()),
      'not where one stands in the file',
    );
    await button(p, 'It’s Right').click();
    ok((await left(0)) === many - 1, 'the file does not count down');
    ok(/2 of \d+/.test(await p.locator('.rv-place').innerText()), 'it does not go on in the file');
    const third = await row(2).locator('.rv-row-name').innerText();
    await row(2).click();
    ok(
      (await p.locator('.rv-place').innerText()).includes(third),
      'a file does not open its first place',
    );
    ok((await row(2).getAttribute('aria-current')) === 'step', 'the file is not picked');
    ok((await p.locator('.rv-many').count()) === 1, 'no word that it is a lot');
    await shot(p, 'm-large');
    await p.getByRole('button', { name: 'Ask for All Tests' }).click();
    await p.waitForTimeout(350);
    const body = await p.locator('[data-field=body]').inputValue();
    ok(
      (body.match(/^- /gm) ?? []).length === all - 1,
      'not a line for each place of the large one',
    );
    ok((await p.locator('.rv-many').count()) === 0, 'still a lot when all is asked for');
    await shot(p, 'n-large-all');
    const box = await p.locator('.finish').boundingBox();
    ok(
      box.y >= 0 && box.y + box.height <= 900,
      `Finish Review leaves the window: ${JSON.stringify(box)}`,
    );
    await p.locator('.finish button[type=submit]').click();
    ok(/Only what still goes unnoticed/.test(await p.locator('.finish').innerText()), 'not sent');
  })(),
  (async () => {
    for (const [w, h] of [
      [1280, 800],
      [1000, 700],
      [700, 800],
      [400, 800],
    ])
      for (const hash of [
        'change=feature',
        'change=feature&at=9',
        'change=feature&at=10',
        'change=small',
        'change=large',
      ]) {
        const p = await open(w, h, w === 1000 ? 'light' : 'dark', hash);
        const o = await p.evaluate(() => ({
          page: document.documentElement.scrollWidth - innerWidth,
          wide: [...document.querySelectorAll('.rv-shell *')]
            .filter(
              (e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.sidenav'),
            )
            .slice(0, 3)
            .map((e) => e.className),
        }));
        if (o.page > 0 || o.wide.length) fails.push(`${w} ${hash} sideways ${o.page} ${o.wide}`);
        await shot(p, `w${w}-${hash.replace(/\W+/g, '-')}`);
        await p.context().close();
      }
  })(),
]);
console.log(fails.length ? fails.join('\n') : 'all passed');
await b.close();
server.close();
process.exit(fails.length ? 1 : 0);
