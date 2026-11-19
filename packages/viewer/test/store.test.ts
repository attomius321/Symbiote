import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serverStore } from '../src/diff/store.js';

// The review's marks and drafts kept by `symbiote view` (fix/flaky-e2e-specs): a value saved while
// an earlier one was on its way waited for that one's answer, and a reload in between lost it.

interface Sent {
  body: string;
  keepalive: boolean;
  signal: AbortSignal | undefined;
  answer: () => void;
}

let sent: Sent[] = [];
let pagehide: (() => void) | undefined;

beforeEach(() => {
  sent = [];
  pagehide = undefined;
  vi.stubGlobal('window', {
    location: { hash: '', pathname: '/', search: '' },
    localStorage: { getItem: () => 'page-key', setItem: () => undefined },
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    addEventListener: (type: string, listener: () => void) => {
      if (type === 'pagehide') pagehide = listener;
    },
    dispatchEvent: () => true,
  });
  vi.stubGlobal(
    'fetch',
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const entry: Sent = {
          body: init.body as string,
          keepalive: init.keepalive === true,
          signal: init.signal ?? undefined,
          answer: () => resolve(new Response(null, { status: 204 })),
        };
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        sent.push(entry);
      }),
  );
});

afterEach(() => vi.unstubAllGlobals());

/** Until every timer and promise due now has run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("the server's store, as the page goes", () => {
  it('sends the newest value, kept alive, when it waited behind a save still on its way', async () => {
    const store = serverStore();
    store.save('drafts', { drafts: ['a'] });
    await settle();
    expect(sent.map((s) => s.body)).toEqual(['{"drafts":["a"]}']);
    // The second draft, saved while the first is unanswered: it waits its turn.
    store.save('drafts', { drafts: ['a', 'b'] });
    await settle();
    expect(sent).toHaveLength(1);

    pagehide?.();
    await settle();
    const last = sent.at(-1);
    expect(last?.body).toBe('{"drafts":["a","b"]}');
    expect(last?.keepalive).toBe(true);
    // The older write on its way is dropped: the newest goes after it.
    expect(sent[0]?.signal?.aborted).toBe(true);
  });

  it('sends a save still on its way again, kept alive: a reload cancels a page’s own requests', async () => {
    const store = serverStore();
    store.save('drafts', { drafts: ['a'] });
    await settle();
    pagehide?.();
    await settle();
    expect(sent.map((s) => [s.body, s.keepalive])).toEqual([
      ['{"drafts":["a"]}', false],
      ['{"drafts":["a"]}', true],
    ]);
  });

  it('sends a value whose save had not started yet, kept alive', async () => {
    const store = serverStore();
    store.save('drafts', { drafts: ['a'] }, 400);
    pagehide?.();
    await settle();
    expect(sent.map((s) => [s.body, s.keepalive])).toEqual([['{"drafts":["a"]}', true]]);
  });

  it('sends nothing again once every save was answered; a newer value waiting replaces an older one', async () => {
    const store = serverStore();
    store.save('drafts', { drafts: ['a'] });
    await settle();
    store.save('drafts', { drafts: ['a', 'b'] });
    store.save('review', { x: true });
    await settle();
    store.save('drafts', { drafts: ['a', 'b', 'c'] });
    await settle();
    // Answered: the waiting newest goes; the one between them is never sent.
    sent[0]?.answer();
    await settle();
    expect(sent.map((s) => s.body)).toEqual([
      '{"drafts":["a"]}',
      '{"x":true}',
      '{"drafts":["a","b","c"]}',
    ]);
    for (const s of sent) s.answer();
    await settle();
    pagehide?.();
    await settle();
    expect(sent).toHaveLength(3);
  });
});

describe('a value too large to outlive the page', () => {
  it('leaves the same value on its way alone, and sends a newer one as any request', async () => {
    const large = { drafts: ['x'.repeat(70_000)] };
    const store = serverStore();
    store.save('review', large);
    await settle();
    pagehide?.();
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.signal?.aborted).toBe(false);

    const next = serverStore();
    next.save('review', { a: 1 });
    await settle();
    next.save('review', large);
    await settle();
    pagehide?.();
    await settle();
    expect(sent.slice(1).map((s) => [s.body.length, s.keepalive])).toEqual([
      [7, false],
      [JSON.stringify(large).length, false],
    ]);
  });
});
