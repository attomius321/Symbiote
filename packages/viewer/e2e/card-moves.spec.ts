import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Frame, type Page } from '@playwright/test';
import type { WorkspaceList } from '@symbiote/core';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';
import { mockOverview, normalMocks } from './overview-data.js';

// The sidenav's cards in a frame the nexus hides and shows (fix/card-moves-hidden-frame): the
// nexus hides every Symbiote but the shown one with `hidden` (display: none, decision 521), and
// a hidden frame's page still draws each read, its `visibilityState` still 'visible'. A card that
// moved while it was hidden must not slide once it is shown again, nor any card at the next read;
// a card whose workspace changes group while it is shown still slides (V48).
let symbiote: RunningWorkspaces;
let host: Server | null = null;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  host?.close();
  host = null;
  expect(errors).toEqual([]);
});

const POLL = { timeout: 15_000 };

/** Each card's slide (not a new card's fade), by branch, as `useCardMoves` starts it. */
async function recordSlides(page: Page) {
  await page.addInitScript(() => {
    const slides: string[] = [];
    (window as { slides?: string[] }).slides = slides;
    // The page's own `animate`, called on each card with its `this`.
    const animate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
      ?.value as Element['animate'];
    Element.prototype.animate = function (this: Element, keyframes, options) {
      const first = Array.isArray(keyframes) ? keyframes[0] : undefined;
      const branch = (this as HTMLElement).dataset.branch;
      const slide =
        String(first?.transform ?? '').startsWith('translateY(') && !('opacity' in (first ?? {}));
      if (branch && slide) slides.push(branch);
      return animate.call(this, keyframes, options);
    };
  });
}

const slides = (frame: Frame) =>
  frame.evaluate(() => [...((window as { slides?: string[] }).slides ?? [])]);
const forget = (frame: Frame) =>
  frame.evaluate(() => (window as { slides?: string[] }).slides?.splice(0));
/** The cards' animations under way, each as its card's branch and its progress. */
const running = (frame: Frame) =>
  frame.evaluate(() =>
    document.getAnimations().flatMap((a) => {
      const card = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
      const branch = card?.dataset.branch;
      if (!branch || a.playState !== 'running') return [];
      return [`${branch} ${(a.effect?.getComputedTiming().progress ?? 0).toFixed(2)}`];
    }),
  );

/** Waits for the frame's next read of the list, and two frames of the page after it. */
async function nextRead(page: Page, frame: Frame) {
  await page.waitForRequest((request) => new URL(request.url()).pathname === '/api/workspaces', {
    timeout: 15_000,
  });
  await frame.evaluate(
    () =>
      new Promise<void>((resolve) =>
        setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())), 100),
      ),
  );
}

test('a frame hidden and shown again: no card slides from where it was while hidden; a group change while shown still slides', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ agent: false });
  const mocks = normalMocks();
  await page.addInitScript(() => {
    try {
      localStorage.setItem('symbiote.viewer.done', 'open');
    } catch {
      // A page with no storage keeps Done folded.
    }
  });
  await recordSlides(page);
  await mockOverview(page, mocks);
  // The list as it is at each read: one working agent's tool changes, so each read draws again.
  let reads = 0;
  let list: WorkspaceList = mocks.list;
  const needsYou = (branch: string) => {
    list = {
      ...list,
      workspaces: list.workspaces.map((w) =>
        w.branch === branch ? { ...w, agent: { ...w.agent, state: 'needs-you' as const } } : w,
      ),
    };
  };
  await page.route('**/api/workspaces', (route) => {
    reads += 1;
    const workspaces = list.workspaces.map((w) =>
      w.branch === 'feature/order-pages' && w.activity
        ? { ...w, activity: { ...w.activity, doing: { tool: 'Edit', subject: `f${reads}.ts` } } }
        : w,
    );
    return route.fulfill({ json: { ...list, workspaces } });
  });
  // A page that holds Symbiote in a frame, as the nexus does: served on this machine (a routed
  // page is not, and Chromium blocks its frame's local address).
  host = createServer((_, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      `<!doctype html><style>html,body{margin:0;height:100%}iframe{position:absolute;inset:0;border:0;width:100%;height:100%;display:block}iframe[hidden]{display:none}</style><iframe src="${symbiote.url}git"></iframe>`,
    );
  });
  await new Promise<void>((resolve) => host?.listen(0, '127.0.0.1', resolve));
  const { port } = host.address() as AddressInfo;
  await page.goto(`http://localhost:${port}/`);
  const frame = await (await page.locator('iframe').elementHandle())?.contentFrame();
  if (!frame) throw new Error('no frame');
  const iframe = page.locator('iframe');
  await expect(frame.locator('.workspace-row[data-branch]')).toHaveCount(9, POLL);
  // The first layout and a read with nothing moved: no slide.
  await nextRead(page, frame);
  expect(await slides(frame)).toEqual([]);

  // Hidden, as another Symbiote is shown: its reads go on. An agent there now waits for the
  // person: its card goes to Waiting for you, the cards between move down.
  await iframe.evaluate((f) => ((f as HTMLIFrameElement).hidden = true));
  needsYou('feature/order-pages');
  // Drawn in the hidden frame (no accessibility tree there: by its markup).
  await expect(
    frame.locator(
      '.workspace-group[aria-label="Waiting for you"] .workspace-row[data-branch="feature/order-pages"]',
    ),
  ).toHaveCount(1, POLL);
  // Longer than a slide (200 ms).
  await page.waitForTimeout(1000);
  // Shown again: nothing slides from where it was before it was hidden.
  await iframe.evaluate((f) => ((f as HTMLIFrameElement).hidden = false));
  await page.waitForTimeout(50);
  expect(await running(frame)).toEqual([]);
  // Nor at the next read.
  await forget(frame);
  await nextRead(page, frame);
  expect(await slides(frame)).toEqual([]);

  // A workspace whose agent now waits for the person changes group: its card slides there.
  needsYou('feature/stock-levels');
  await expect.poll(() => slides(frame), POLL).toContain('feature/stock-levels');
});
