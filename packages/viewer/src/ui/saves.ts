// Saves of one value to `symbiote view` that outlive the page (fix/flaky-e2e-specs): the review's
// marks and drafts, the Start page's draft. A save still on its way, or waiting for one, when the
// page went (a reload, a closed window, an address typed) was lost: the browser cancels a page's
// requests with it, and JavaScript ends before a waiting one is sent.
import { write } from './http.js';

/** What the requests that outlive their page may carry: Chromium's 64 KiB, all of them at once. */
const KEEPALIVE_BYTES = 60_000;
let room = KEEPALIVE_BYTES;
if (typeof window !== 'undefined') {
  // A page brought back from the back-forward cache sends again.
  window.addEventListener('pageshow', () => {
    room = KEEPALIVE_BYTES;
  });
}

export interface Saves {
  /** Sends `body` once the saves before it are answered; a newer one waiting replaces it. */
  save(body: string): void;
  /** Settled once every save made so far is answered (or failed). */
  settled(): Promise<void>;
  /**
   * The page goes (its `pagehide`): the newest body not yet answered goes now, in a request that
   * outlives the page, and the one on its way is dropped; the server takes requests in the order
   * they came. One too large to outlive the page is sent as any other, unless it is on its way.
   */
  leave(): void;
}

/** Saves to `path` by `method`, one at a time in the order they were made. */
export function saves(path: string, method: 'PUT' | 'POST'): Saves {
  let queue: Promise<void> = Promise.resolve();
  let unanswered: string | null = null;
  let onTheWay: { body: string; controller: AbortController } | null = null;
  return {
    save(body) {
      unanswered = body;
      queue = queue.then(async () => {
        if (unanswered !== body) return;
        const controller = new AbortController();
        onTheWay = { body, controller };
        await write(path, { method, body, signal: controller.signal }).catch(() => undefined);
        if (onTheWay?.controller === controller) onTheWay = null;
        if (unanswered === body) unanswered = null;
      });
    },
    settled: () => queue,
    leave() {
      const body = unanswered;
      if (body === null) return;
      const way = onTheWay;
      unanswered = null;
      onTheWay = null;
      const size = new Blob([body]).size;
      if (size <= room) {
        room -= size;
        way?.controller.abort();
        void write(path, { method, body, keepalive: true }).catch(() => undefined);
      } else if (way?.body !== body) {
        void write(path, { method, body }).catch(() => undefined);
      }
    },
  };
}
