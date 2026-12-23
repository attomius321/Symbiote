// A branch reviewed and approved as Finish Review does it (V16), by the same two requests: for specs about
// what comes after an approval, which need not walk through the review's page.
import { expect, type Page } from '@playwright/test';

const HEADERS = { 'content-type': 'application/json', 'x-symbiote': '1' };

/** Approves `branch`'s tip at `url`'s `symbiote view`, to merge into the branch it is reviewed against. */
export async function approveBranch(page: Page, url: string, branch: string): Promise<void> {
  const opened = await page.request.post(new URL('/api/reviews', url).href, {
    headers: HEADERS,
    data: { ref: branch },
  });
  if (!opened.ok()) throw new Error(await opened.text());
  const at = new URL(((await opened.json()) as { url: string }).url, url);
  // Its change is analyzed first (202 until then): a review is finished against its graph.
  await expect
    .poll(async () => (await page.request.get(new URL('./api/graph', at).href)).status(), {
      timeout: 30_000,
    })
    .toBe(200);
  const finished = await page.request.post(new URL('./api/review', at).href, {
    headers: HEADERS,
    data: { event: 'approve', body: '', comments: [] },
  });
  if (!finished.ok()) throw new Error(await finished.text());
}

/** Queues the approved `branch` to merge into `into`, as Merge into does (V26a, V67). */
export async function queueMerge(
  page: Page,
  url: string,
  branch: string,
  into = 'main',
): Promise<void> {
  const queued = await page.request.post(new URL('/api/merges', url).href, {
    headers: HEADERS,
    data: { branch, into },
  });
  if (!queued.ok()) throw new Error(await queued.text());
}
