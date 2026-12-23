// The page's one stream (V94a, decisions 897–899): the whole state on connect, then only the parts
// whose JSON changed; each part read 30 ms after a trigger, then at most once in `between`; a
// safety read while a page is connected; nothing read with none. Served by a bare http server here,
// read as a browser's EventSource reads it.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EVENT_PARTS,
  eventStream,
  liveOf,
  normalOfRecord,
  normalOfWrite,
  partsOfRecord,
  partsOfWrite,
  type EventPart,
  type EventStream,
} from '../src/events.js';
import { appendFileTold, writeFileWhole } from '../src/file-write.js';

interface Event {
  name: string;
  data: unknown;
}

/** An SSE reader: each event as it arrives, and the `retry:` it was told. */
async function listen(url: string) {
  const controller = new AbortController();
  const response = await fetch(url, { signal: controller.signal });
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  const events: Event[] = [];
  const waiting: (() => void)[] = [];
  let retry: number | undefined;
  let ended = false;
  let buffer = '';
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let end: number;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          let name = 'message';
          let data = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('retry: ')) retry = Number(line.slice(7));
            else if (line.startsWith('event: ')) name = line.slice(7);
            else if (line.startsWith('data: ')) data += line.slice(6);
          }
          if (data) events.push({ name, data: JSON.parse(data) as unknown });
          for (const wake of waiting.splice(0)) wake();
        }
      }
    } catch {
      // Aborted.
    }
    ended = true;
    for (const wake of waiting.splice(0)) wake();
  })();
  /** The next event named `name` after the first `after` events, waited for up to `ms`. */
  async function next(name: string, after = 0, ms = 2_000): Promise<Event> {
    const until = Date.now() + ms;
    for (;;) {
      const found = events.slice(after).find((e) => e.name === name);
      if (found) return found;
      if (ended || Date.now() > until) throw new Error(`no ${name} event`);
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
        setTimeout(resolve, 20);
      });
    }
  }
  return {
    events,
    next,
    retry: () => retry,
    ended: () => ended,
    close: () => controller.abort(),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: Server | undefined;
let stream: EventStream | undefined;
const folders: string[] = [];
afterEach(async () => {
  stream?.close();
  stream = undefined;
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A stream over parts whose values the test sets, counting their reads. */
async function serve(
  timing: { first?: number; between?: number; safety?: number; alive?: number } = {},
  roots: string[] = [],
  slow: Partial<Record<EventPart, number>> = {},
) {
  const values: Partial<Record<EventPart, unknown>> = {
    workspaces: { workspaces: [] },
    reviews: { reviews: [] },
    merges: { merges: [] },
    nucleus: null,
    scribe: null,
    asks: { asks: [] },
  };
  const reads: Record<string, number> = {};
  const read = Object.fromEntries(
    EVENT_PARTS.map((part) => [
      part,
      async () => {
        reads[part] = (reads[part] ?? 0) + 1;
        const value = values[part];
        if (slow[part]) await wait(slow[part]);
        return value;
      },
    ]),
  );
  stream = eventStream({
    read,
    roots: () => Promise.resolve(roots),
    timing: { first: 5, between: 100, safety: 60_000, alive: 25_000, ...timing },
  });
  const events = stream;
  server = createServer((req, res) => void events.open(req, res));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`;
  return { values, reads, url, stream: events };
}

describe('the stream (V94a)', () => {
  it('says to retry after 1 s, gives the stream its id, then the whole state', async () => {
    const { url } = await serve();
    const page = await listen(url);
    const id = await page.next('id');
    expect(id.data).toEqual({ id: expect.stringMatching(/^[0-9a-f]{16}$/) as unknown });
    const state = await page.next('state');
    expect(page.retry()).toBe(1000);
    expect(state.data).toEqual({
      parts: {
        workspaces: { workspaces: [] },
        reviews: { reviews: [] },
        merges: { merges: [] },
        nucleus: null,
        scribe: null,
        asks: { asks: [] },
        hive: null,
        normal: null,
      },
    });
    page.close();
  });

  it('sends only the parts whose JSON changed after a trigger', async () => {
    const { url, values, stream } = await serve();
    const page = await listen(url);
    await page.next('state');
    values.workspaces = { workspaces: [{ branch: 'a' }] };
    stream.changed(['workspaces', 'reviews'], 'test');
    const change = await page.next('change');
    expect(change.data).toEqual({ parts: { workspaces: { workspaces: [{ branch: 'a' }] } } });
    // Nothing changed: nothing sent.
    const seen = page.events.length;
    stream.changed(['workspaces', 'reviews'], 'test');
    await wait(150);
    expect(page.events.slice(seen)).toEqual([]);
    page.close();
  });

  it("sends Live's part on its own: its wires never wait on a slower part's read (V112a)", async () => {
    const { url, values, stream } = await serve({}, [], { workspaces: 300 });
    const page = await listen(url);
    await page.next('state');
    values.workspaces = { workspaces: [{ branch: 'a' }] };
    values.hive = { wires: [{ id: 'm' }] };
    const t0 = Date.now();
    stream.changed(['workspaces', 'hive'], 'test');
    const first = await page.next('change');
    expect(first.data).toEqual({ parts: { hive: { wires: [{ id: 'm' }] } } });
    expect(Date.now() - t0).toBeLessThan(250);
    const second = await page.next('change', page.events.indexOf(first) + 1);
    expect(second.data).toEqual({ parts: { workspaces: { workspaces: [{ branch: 'a' }] } } });
    page.close();
  });

  it('reads a part at most once in `between`, and once more after a trigger meanwhile', async () => {
    // `between` 1 s: the burst of 20 triggers 5 ms apart took over 200 ms on macOS's runner
    // (fix-ci-green), and a second read after `between` is the right one.
    const { url, reads, values, stream } = await serve({ first: 5, between: 1_000 });
    const page = await listen(url);
    await page.next('state');
    // The page's own read counts: the burst starts once `between` has passed since it.
    await wait(1_050);
    const before = reads.workspaces ?? 0;
    for (let i = 0; i < 20; i++) {
      stream.changed(['workspaces'], 'burst');
      await wait(5);
    }
    values.workspaces = { workspaces: [{ branch: 'last' }] };
    stream.changed(['workspaces'], 'burst');
    await wait(80);
    // The first trigger's read, 5 ms in; the rest wait for 1 s after it.
    expect((reads.workspaces ?? 0) - before).toBe(1);
    const change = await page.next('change', 0, 2_000);
    expect(change.data).toEqual({ parts: { workspaces: { workspaces: [{ branch: 'last' }] } } });
    expect((reads.workspaces ?? 0) - before).toBe(2);
    page.close();
  });

  it('reads nothing while no page is connected, not even its safety read', async () => {
    const { url, reads, stream } = await serve({ safety: 50 });
    stream.changed(EVENT_PARTS, 'nobody');
    await wait(120);
    expect(reads).toEqual({});
    const page = await listen(url);
    await page.next('state');
    page.close();
    await wait(30);
    const after = { ...reads };
    stream.changed(EVENT_PARTS, 'gone');
    await wait(150);
    expect(reads).toEqual(after);
    expect(stream.connected).toBe(0);
  });

  it('reads every part again every `safety` while a page is connected', async () => {
    const { url, reads, values } = await serve({ safety: 150, between: 10 });
    const page = await listen(url);
    await page.next('state');
    values.merges = { merges: [{ id: 'm1' }] };
    const change = await page.next('change', 0, 1_000);
    expect(change.data).toEqual({ parts: { merges: { merges: [{ id: 'm1' }] } } });
    for (const part of EVENT_PARTS) expect(reads[part]).toBeGreaterThanOrEqual(2);
    page.close();
  });

  it('sends `alive` while nothing changes, so a page can tell a quiet stream from a dead one', async () => {
    const { url } = await serve({ alive: 60 });
    const page = await listen(url);
    await page.next('state');
    const alive = await page.next('alive', 0, 1_000);
    expect(alive.data).toEqual({ at: expect.any(Number) as unknown });
    page.close();
  });

  it("keeps a trigger that comes while a page's first state is read", async () => {
    // The workspaces take 150 ms to read; an ask is held 20 ms after the page connects, once the
    // asks were read for its state.
    const { url, values, stream } = await serve({}, [], { workspaces: 150 });
    const page = await listen(url);
    await wait(20);
    values.asks = { asks: [{ id: 'a1' }] };
    stream.changed(['asks'], 'asks');
    // In its state, or in a change right after it.
    const state = (await page.next('state')).data as { parts: { asks: unknown } };
    const asks =
      JSON.stringify(state.parts.asks) === JSON.stringify({ asks: [{ id: 'a1' }] })
        ? state.parts.asks
        : ((await page.next('change', 0, 1_000)).data as { parts: { asks: unknown } }).parts.asks;
    expect(asks).toEqual({ asks: [{ id: 'a1' }] });
    page.close();
  });

  it('tells pages already connected of a change a new page read first', async () => {
    const { url, values } = await serve();
    const first = await listen(url);
    await first.next('state');
    values.asks = { asks: [{ id: 'a1' }] };
    const second = await listen(url);
    expect((await second.next('state')).data).toMatchObject({
      parts: { asks: { asks: [{ id: 'a1' }] } },
    });
    expect((await first.next('change')).data).toEqual({
      parts: { asks: { asks: [{ id: 'a1' }] } },
    });
    first.close();
    second.close();
  });

  it("hears this process's writes to a record: its parts read at once", async () => {
    const root = mkdtempSync(join(tmpdir(), 'events-'));
    folders.push(root);
    const { url, values } = await serve({}, [root]);
    const page = await listen(url);
    await page.next('state');
    values.reviews = { reviews: [{ branch: 'b' }] };
    await writeFileWhole(join(root, 'reviews', 'b', 'ada@example.com.json'), '{}\n');
    const change = await page.next('change');
    expect(change.data).toEqual({ parts: { reviews: { reviews: [{ branch: 'b' }] } } });
    page.close();
  });

  it("hears this process's appends to Hive's and the issues' events: the hive part read at once", async () => {
    const root = mkdtempSync(join(tmpdir(), 'events-'));
    folders.push(root);
    const { url, values } = await serve({}, [root]);
    const page = await listen(url);
    await page.next('state');
    values.hive = { wires: [{ id: 'a' }] };
    await appendFileTold(join(root, 'hive', 'fix', 'a.jsonl'), '{"kind":"message"}\n');
    expect((await page.next('change')).data).toEqual({ parts: { hive: { wires: [{ id: 'a' }] } } });
    const after = page.events.length;
    values.hive = { wires: [{ id: 'b' }] };
    await appendFileTold(join(root, 'issues', '14.jsonl'), '{"event":"let-in"}\n');
    expect((await page.next('change', after)).data).toEqual({
      parts: { hive: { wires: [{ id: 'b' }] } },
    });
    page.close();
  });

  it('ends every stream when closed, and reads nothing after', async () => {
    const { url, reads, stream } = await serve({ safety: 40, alive: 40 });
    const page = await listen(url);
    await page.next('state');
    stream.close();
    await wait(50);
    expect(page.ended()).toBe(true);
    const after = { ...reads };
    await wait(120);
    expect(reads).toEqual(after);
  });
});

describe('what a write touches (V94a)', () => {
  it("maps a record's path in the records' folder to the parts it changes", () => {
    expect(partsOfRecord('reviews/feature/x/ada@example.com.json')).toEqual([
      'reviews',
      'workspaces',
    ]);
    expect(partsOfRecord('workspaces/feature/x.json')).toEqual(['workspaces', 'reviews']);
    expect(partsOfRecord('threads/feature/x.jsonl')).toEqual(['workspaces']);
    expect(partsOfRecord('activity/feature/x.jsonl')).toEqual(['workspaces']);
    expect(partsOfRecord('hive/feature/x.json')).toEqual(['workspaces', 'hive']);
    expect(partsOfRecord('hive/feature/x.jsonl')).toEqual(['workspaces', 'hive']);
    // A check's or a review's log, a round's tests: the Run tab's, not Live's.
    expect(partsOfRecord('hive/feature/x/logs/2026-11-15T15-17-13-797Z-a3a97a.jsonl')).toEqual([
      'workspaces',
    ]);
    expect(partsOfRecord('hive/feature/x/r1/test/a.test.ts')).toEqual(['workspaces']);
    expect(partsOfRecord('hive.json')).toEqual(['workspaces', 'hive']);
    // The issues' records (V112a): Live's alone.
    expect(partsOfRecord('issues/13.jsonl')).toEqual(['hive']);
    expect(partsOfRecord('issues/13.json')).toEqual(['hive']);
    expect(partsOfRecord('issues/queue.json')).toEqual(['hive']);
    expect(partsOfRecord('issues/watch.json')).toEqual(['hive']);
    expect(partsOfRecord('nucleus.json')).toEqual(['nucleus']);
    expect(partsOfRecord('nucleus-activity.jsonl')).toEqual(['nucleus']);
    expect(partsOfRecord('scribe.json')).toEqual(['scribe']);
    expect(partsOfRecord('merges.json')).toEqual(['merges', 'workspaces', 'reviews', 'hive']);
    // A change's check (V120): its workspace's card says that it runs, and what it left.
    expect(partsOfRecord('to-check/abc..def.json')).toEqual(['workspaces']);
    expect(partsOfRecord('to-check/.abc..def.json.1.tmp')).toEqual([]);
    expect(partsOfRecord('config.json')).toEqual(['merges', 'workspaces', 'hive']);
    // What Symbiote writes on reads, or keeps for itself: nothing to tell.
    expect(partsOfRecord('claude-settings.json')).toEqual([]);
    expect(partsOfRecord('AGENTS.md')).toEqual([]);
    expect(partsOfRecord('reviews/.x.json.123.abc.tmp')).toEqual([]);
  });

  it("maps the server's own write requests to the parts they change; a terminal's keys to none", () => {
    expect(partsOfWrite('/api/workspaces')).toEqual(['workspaces', 'reviews']);
    expect(partsOfWrite('/api/workspaces/stop')).toEqual(['workspaces', 'reviews']);
    expect(partsOfWrite('/api/workspaces/draft')).toEqual([]);
    expect(partsOfWrite('/api/merges/approve')).toEqual([
      'merges',
      'workspaces',
      'reviews',
      'hive',
    ]);
    expect(partsOfWrite('/api/reviews')).toEqual(['reviews']);
    expect(partsOfWrite('/api/state/abc/review')).toEqual(['reviews']);
    expect(partsOfWrite('/review/feature%2Fx/api/state/review')).toEqual(['reviews']);
    expect(partsOfWrite('/api/nucleus/send')).toEqual(['nucleus', 'workspaces']);
    expect(partsOfWrite('/api/scribe/send')).toEqual(['scribe']);
    expect(partsOfWrite('/api/mcp')).toEqual(['asks', 'workspaces', 'reviews', 'merges']);
    expect(partsOfWrite('/api/mcp/answer')).toEqual(['asks', 'workspaces', 'reviews', 'merges']);
    expect(partsOfWrite('/api/hive')).toEqual(['workspaces', 'hive']);
    expect(partsOfWrite('/api/hive/pacing')).toEqual(['workspaces', 'hive']);
    expect(partsOfWrite('/api/issues/13/classify')).toEqual(['hive']);
    expect(partsOfWrite('/api/issues/13/start')).toEqual(['hive']);
    expect(partsOfWrite('/api/terminals/abc123/in')).toEqual([]);
    expect(partsOfWrite('/api/logs')).toEqual([]);
    expect(partsOfWrite('/api/events/ping')).toEqual([]);
  });
});

describe("a terminal's output on the page's stream (V94b, decision 903)", () => {
  /** A terminal that keeps what it printed and replays it to each new listener, as terminal.ts. */
  function fakeTerminals() {
    const listeners = new Map<string, Set<{ out(d: string): void; exit(c: number): void }>>();
    const kept = new Map<string, string>([['t1', 'kept ']]);
    return {
      listeners,
      listen(id: string, listener: { out(d: string): void; exit(c: number): void }) {
        if (!kept.has(id)) return undefined;
        if (kept.get(id)) listener.out(kept.get(id) ?? '');
        const set = listeners.get(id) ?? new Set();
        set.add(listener);
        listeners.set(id, set);
        return () => set.delete(listener);
      },
      print(id: string, data: string) {
        kept.set(id, (kept.get(id) ?? '') + data);
        for (const l of listeners.get(id) ?? []) l.out(data);
      },
      exit(id: string, code: number) {
        for (const l of listeners.get(id) ?? []) l.exit(code);
        listeners.delete(id);
        kept.delete(id);
      },
    };
  }

  async function serveWithTerminals() {
    const terminals = fakeTerminals();
    stream = eventStream({
      read: { asks: () => Promise.resolve({ asks: [] }) },
      terminals,
      timing: { first: 5, between: 100, safety: 60_000, alive: 25_000 },
    });
    const events = stream;
    server = createServer((req, res) => void events.open(req, res));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`;
    return { terminals, url, stream: events };
  }

  it("sends a listened terminal's replay, then its output, then its end", async () => {
    const { terminals, url, stream } = await serveWithTerminals();
    const page = await listen(url);
    const { id } = (await page.next('id')).data as { id: string };
    expect(stream.listen(id, 't1')).toBe('ok');
    terminals.print('t1', 'more');
    terminals.exit('t1', 0);
    await page.next('exit');
    expect(page.events.filter((e) => e.name !== 'state' && e.name !== 'id')).toEqual([
      { name: 'listening', data: { terminal: 't1' } },
      { name: 'out', data: { terminal: 't1', data: 'kept ' } },
      { name: 'out', data: { terminal: 't1', data: 'more' } },
      { name: 'exit', data: { terminal: 't1', code: 0 } },
    ]);
    page.close();
  });

  it('says which is unknown: the stream, or the terminal', async () => {
    const { url, stream } = await serveWithTerminals();
    const page = await listen(url);
    const { id } = (await page.next('id')).data as { id: string };
    expect(stream.listen('nope', 't1')).toBe('no-stream');
    expect(stream.listen(id, 'gone')).toBe('no-terminal');
    page.close();
  });

  it('sends one copy for two tabs listening on one stream, and stops when both stop', async () => {
    const { terminals, url, stream } = await serveWithTerminals();
    const page = await listen(url);
    const { id } = (await page.next('id')).data as { id: string };
    stream.listen(id, 't1');
    stream.listen(id, 't1');
    expect(terminals.listeners.get('t1')?.size).toBe(1);
    terminals.print('t1', 'x');
    await wait(30);
    expect(
      page.events.filter((e) => e.name === 'out' && (e.data as { data: string }).data === 'x'),
    ).toHaveLength(1);
    expect(stream.listen(id, 't1', true)).toBe('ok');
    expect(terminals.listeners.get('t1')?.size).toBe(1);
    stream.listen(id, 't1', true);
    expect(terminals.listeners.get('t1')?.size).toBe(0);
    page.close();
  });

  it('stops listening when the page goes', async () => {
    const { terminals, url, stream } = await serveWithTerminals();
    const page = await listen(url);
    const { id } = (await page.next('id')).data as { id: string };
    stream.listen(id, 't1');
    page.close();
    await wait(50);
    expect(terminals.listeners.get('t1')?.size).toBe(0);
  });
});

describe('changes from outside (V94c, decisions 904–906)', () => {
  /** A stream whose parts count their reads, over a records folder and a git folder of the test's. */
  async function outside(
    workspaces: unknown,
    timing: { live?: number; first?: number; between?: number } = {},
  ) {
    const records = mkdtempSync(join(tmpdir(), 'events-records-'));
    const gitDir = mkdtempSync(join(tmpdir(), 'events-git-'));
    folders.push(records, gitDir);
    mkdirSync(join(records, 'threads'));
    mkdirSync(join(gitDir, 'refs', 'heads'), { recursive: true });
    const reads: Record<string, number> = {};
    let sessionsValue: unknown = [{ id: 's1', status: 'busy' }];
    let sessionReads = 0;
    const count = (part: string, value: unknown) => () => {
      reads[part] = (reads[part] ?? 0) + 1;
      return Promise.resolve(value);
    };
    stream = eventStream({
      read: {
        workspaces: () => {
          reads.workspaces = (reads.workspaces ?? 0) + 1;
          return Promise.resolve(workspaces);
        },
        reviews: count('reviews', { reviews: [] }),
        hive: count('hive', { wires: [] }),
      },
      roots: () => Promise.resolve([records]),
      git: gitDir,
      sessions: () => {
        sessionReads += 1;
        return Promise.resolve(sessionsValue);
      },
      timing: { first: 5, between: 50, safety: 60_000, alive: 25_000, live: 100, ...timing },
    });
    const events = stream;
    server = createServer((req, res) => void events.open(req, res));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`;
    return {
      url,
      records,
      gitDir,
      reads,
      stream: events,
      sessionReads: () => sessionReads,
      setSessions: (value: unknown) => (sessionsValue = value),
    };
  }
  const working = {
    workspaces: [{ branch: 'feature/x', agent: { state: 'working', kind: 'claude' } }],
  };
  const finished = {
    workspaces: [{ branch: 'feature/x', agent: { state: 'ready', kind: 'claude' } }],
  };

  it("reads Claude Code's list every tick while an agent works; a change reads the workspaces", async () => {
    const t = await outside(working);
    const page = await listen(t.url);
    await page.next('state');
    await wait(350);
    expect(t.sessionReads()).toBeGreaterThanOrEqual(2);
    const before = t.reads.workspaces ?? 0;
    t.setSessions([{ id: 's1', status: 'idle' }]);
    await wait(250);
    expect(t.reads.workspaces).toBeGreaterThan(before);
    page.close();
  });

  it("reads the list for a page's first state once a Claude agent is listed; none while none is live", async () => {
    const t = await outside(finished);
    const page = await listen(t.url);
    await page.next('state');
    // The first page: nothing listed yet, the workspaces' read takes the list itself.
    expect(t.sessionReads()).toBe(0);
    const second = await listen(t.url);
    await second.next('state');
    expect(t.sessionReads()).toBe(1);
    await wait(350);
    expect(t.sessionReads()).toBe(1);
    page.close();
    second.close();
  });

  it("reads the parts on the list's first read too: it may have moved since they were read", async () => {
    const t = await outside(working);
    const page = await listen(t.url);
    await page.next('state');
    const before = t.reads.workspaces ?? 0;
    // The first tick's list is the first read of it: the workspaces are read after it.
    await wait(160);
    expect(t.sessionReads()).toBeGreaterThanOrEqual(1);
    expect(t.reads.workspaces).toBeGreaterThan(before);
    page.close();
  });

  it("hears a hook's write in threads/: the workspaces read, and Claude Code's list at once", async () => {
    const t = await outside(finished, { live: 60_000 });
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    const before = t.reads.workspaces ?? 0;
    appendFileSync(join(t.records, 'threads', 'x.jsonl'), '{"kind":"report"}\n');
    await wait(150);
    expect(t.reads.workspaces).toBeGreaterThan(before);
    expect(t.sessionReads()).toBeGreaterThanOrEqual(1);
    page.close();
  });

  it("hears a commit's ref and packed-refs: the workspaces and the reviews read", async () => {
    const t = await outside(finished, { live: 60_000 });
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    const before = { ...t.reads };
    await writeFileWhole(join(t.gitDir, 'refs', 'heads', 'main'), 'a'.repeat(40));
    await wait(150);
    expect(t.reads.workspaces).toBeGreaterThan(before.workspaces ?? 0);
    expect(t.reads.reviews).toBeGreaterThan(before.reviews ?? 0);
    const after = { ...t.reads };
    await wait(100);
    writeFileSync(join(t.gitDir, 'packed-refs'), '# pack-refs\n');
    await wait(150);
    expect(t.reads.reviews).toBeGreaterThan(after.reviews ?? 0);
    page.close();
  });

  it("hears another process's writes to the issues' records: the hive part read (V112a)", async () => {
    const t = await outside(finished, { live: 60_000 });
    mkdirSync(join(t.records, 'issues'));
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    const before = t.reads.hive ?? 0;
    appendFileSync(join(t.records, 'issues', '14.jsonl'), '{"event":"let-in"}\n');
    await wait(150);
    expect(t.reads.hive).toBeGreaterThan(before);
    page.close();
  });

  it('names the files a page reads beside the parts when they change (`touched`)', async () => {
    const t = await outside(finished, { live: 60_000 });
    mkdirSync(join(t.records, 'activity', 'feature'), { recursive: true });
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    appendFileSync(join(t.records, 'activity', 'feature', 'x.jsonl'), '{}\n');
    appendFileSync(join(t.records, 'nucleus-activity.jsonl'), '{}\n');
    const paths = new Set<string>();
    for (let i = 0; i < 20 && paths.size < 2; i++) {
      await wait(20);
      for (const e of page.events) {
        if (e.name === 'touched')
          for (const p of (e.data as { paths: string[] }).paths) paths.add(p);
      }
    }
    expect([...paths].sort()).toEqual(['activity/feature/x.jsonl', 'nucleus-activity.jsonl']);
    page.close();
  });

  it('names files only in `touched`: a folder made under the records is not one', async () => {
    const t = await outside(finished, { live: 60_000 });
    mkdirSync(join(t.records, 'activity'));
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    mkdirSync(join(t.records, 'activity', 'feature'));
    await wait(50);
    appendFileSync(join(t.records, 'activity', 'feature', 'x.jsonl'), '{}\n');
    const paths = new Set<string>();
    for (let i = 0; i < 50 && !paths.has('activity/feature/x.jsonl'); i++) {
      await wait(20);
      for (const e of page.events) {
        if (e.name === 'touched')
          for (const p of (e.data as { paths: string[] }).paths) paths.add(p);
      }
    }
    expect([...paths]).toEqual(['activity/feature/x.jsonl']);
    page.close();
  });

  it("takes a hook's ping: a thread's read with Claude Code's list, a tool's without it", async () => {
    const t = await outside(finished, { live: 60_000 });
    const page = await listen(t.url);
    await page.next('state');
    await wait(50);
    const before = t.reads.workspaces ?? 0;
    const listed = t.sessionReads();
    t.stream.pinged('activity');
    await wait(100);
    expect(t.reads.workspaces).toBeGreaterThan(before);
    expect(t.sessionReads()).toBe(listed);
    t.stream.pinged('thread');
    await wait(100);
    expect(t.sessionReads()).toBeGreaterThan(listed);
    page.close();
  });
});

describe("Codex's app server, heard while a Codex agent is live (V94c)", () => {
  it('holds one connection while a Codex agent is there: a status change reads the workspaces; let go once it stopped', async () => {
    let state = 'working';
    let reads = 0;
    let opened = 0;
    let stopped = 0;
    let tell = () => {};
    stream = eventStream({
      read: {
        workspaces: () => {
          reads += 1;
          return Promise.resolve({ workspaces: [{ agent: { state, kind: 'codex' } }] });
        },
      },
      codex: (onChange) => {
        opened += 1;
        tell = onChange;
        return Promise.resolve({ stop: () => (stopped += 1), closed: new Promise<void>(() => {}) });
      },
      timing: { first: 5, between: 20, safety: 60_000, alive: 25_000, live: 50 },
    });
    const events = stream;
    server = createServer((req, res) => void events.open(req, res));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const page = await listen(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`,
    );
    await page.next('state');
    await wait(180);
    expect(opened).toBe(1);
    // No read every tick while it is heard.
    const before = reads;
    await wait(150);
    expect(reads).toBe(before);
    state = 'stopped';
    tell();
    await wait(60);
    expect(reads).toBe(before + 1);
    await wait(120);
    expect(stopped).toBe(1);
    page.close();
  });
});

describe('liveOf (V94c, decision 906)', () => {
  it("hears Claude Code's list while a Claude agent works or waits; Codex's server while a Codex agent does", () => {
    const of = (agent: Record<string, unknown>) =>
      liveOf({ workspaces: { workspaces: [{ agent }] } });
    expect(of({ state: 'working', kind: 'claude' })).toEqual({ sessions: true, codex: [] });
    expect(of({ state: 'needs-you', kind: 'claude' })).toEqual({ sessions: true, codex: [] });
    expect(of({ state: 'ready', kind: 'claude' })).toEqual({ sessions: false, codex: [] });
    expect(of({ state: 'working', kind: 'codex' })).toEqual({
      sessions: false,
      codex: ['workspaces'],
    });
    // Codex idle too: a turn typed in the person's own terminal starts it, no hook says so.
    expect(of({ state: 'plan-ready', kind: 'codex' })).toEqual({
      sessions: false,
      codex: ['workspaces'],
    });
    expect(of({ state: 'stopped', kind: 'codex' })).toEqual({ sessions: false, codex: [] });
    expect(
      liveOf({
        nucleus: { conversation: { state: 'working', kind: 'claude' } },
        scribe: { conversation: { state: 'needs-you', kind: 'codex' } },
      }),
    ).toEqual({ sessions: true, codex: ['scribe'] });
    expect(liveOf({})).toEqual({ sessions: false, codex: [] });
  });
});

describe('a terminal shown (V94c, decision 161 on the server)', () => {
  it("reads Claude Code's list every tick while a terminal is shown, and two ticks after", async () => {
    let sessionReads = 0;
    const terminals = {
      listen: (_id: string, listener: { out(d: string): void }) => {
        listener.out('');
        return () => {};
      },
    };
    stream = eventStream({
      read: {
        workspaces: () =>
          Promise.resolve({ workspaces: [{ agent: { state: 'ready', kind: 'claude' } }] }),
      },
      sessions: () => {
        sessionReads += 1;
        return Promise.resolve([]);
      },
      terminals,
      timing: { first: 5, between: 20, safety: 60_000, alive: 25_000, live: 60 },
    });
    const events = stream;
    server = createServer((req, res) => void events.open(req, res));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const page = await listen(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`,
    );
    const { id } = (await page.next('id')).data as { id: string };
    await page.next('state');
    await wait(200);
    const idle = sessionReads;
    expect(idle).toBe(0);
    events.listen(id, 't1');
    await wait(200);
    expect(sessionReads).toBeGreaterThanOrEqual(idle + 2);
    events.listen(id, 't1', true);
    await wait(300);
    const after = sessionReads;
    await wait(200);
    expect(sessionReads).toBe(after);
    page.close();
  });
});

describe("the sidenav's Refresh (V115)", () => {
  /** The answer's parts, parsed. */
  const answered = async (s: EventStream) =>
    (JSON.parse(await s.refresh()) as { parts: Record<string, unknown> }).parts;

  it('reads the five parts now, answers each in full, and sends what changed to every page', async () => {
    const { values, reads, url, stream: s } = await serve({ first: 5_000, between: 5_000 });
    const page = await listen(url);
    await page.next('state');
    const before = { ...reads };
    values.workspaces = { workspaces: [{ branch: 'feature/a' }] };
    const at = Date.now();
    const parts = await answered(s);
    // Neither the trigger's wait nor the gap between reads holds it back.
    expect(Date.now() - at).toBeLessThan(1_000);
    expect(parts).toEqual({
      workspaces: { workspaces: [{ branch: 'feature/a' }] },
      reviews: { reviews: [] },
      merges: { merges: [] },
      nucleus: null,
      scribe: null,
    });
    for (const part of ['workspaces', 'reviews', 'merges', 'nucleus', 'scribe']) {
      expect(reads[part], part).toBe((before[part] ?? 0) + 1);
    }
    // Live's wires and the asks are not the sidenav's.
    expect(reads.hive).toBe(before.hive);
    expect(reads.asks).toBe(before.asks);
    const change = await page.next('change');
    expect(change.data).toEqual({
      parts: { workspaces: { workspaces: [{ branch: 'feature/a' }] } },
    });
    page.close();
  });

  it('answers with no page connected, and a page opened after has what it read', async () => {
    const { values, url, stream: s } = await serve();
    values.reviews = { reviews: [{ branch: 'feature/b' }] };
    expect((await answered(s)).reviews).toEqual({ reviews: [{ branch: 'feature/b' }] });
    const page = await listen(url);
    const state = (await page.next('state')).data as { parts: Record<string, unknown> };
    expect(state.parts.reviews).toEqual({ reviews: [{ branch: 'feature/b' }] });
    page.close();
  });

  it("reads Claude Code's list anew first, so the parts read take the new one", async () => {
    const order: string[] = [];
    stream = eventStream({
      read: {
        workspaces: () => {
          order.push('workspaces');
          return Promise.resolve({ workspaces: [] });
        },
      },
      sessions: () => {
        order.push('sessions');
        return Promise.resolve([]);
      },
      timing: { first: 5, between: 100, safety: 60_000, alive: 25_000 },
    });
    // No page listens: the stream itself reads the list only for one.
    await stream.refresh();
    expect(order).toEqual(['sessions', 'workspaces']);
  });

  it('leaves out a part whose read failed: the page keeps what it has', async () => {
    stream = eventStream({
      read: {
        workspaces: () => Promise.resolve({ workspaces: [] }),
        merges: () => Promise.reject(new Error('locked')),
      },
      timing: { first: 5, between: 100, safety: 60_000, alive: 25_000 },
    });
    expect(JSON.parse(await stream.refresh())).toEqual({
      parts: { workspaces: { workspaces: [] } },
      failed: ['merges'],
    });
  });
});

describe("normal mode's Live wires, a part of their own (V117b)", () => {
  /** What a record triggers in all: the shell's and Hive's parts, then normal mode's. */
  const all = (path: string) => [...partsOfRecord(path), ...normalOfRecord(path)];

  it('maps the records normal mode writes to the normal part, beside the parts they had', () => {
    expect(all('threads/feature/x.jsonl')).toEqual(['workspaces', 'normal']);
    expect(all('activity/feature/x.jsonl')).toEqual(['workspaces', 'normal']);
    expect(all('workspaces/feature/x.json')).toEqual(['workspaces', 'reviews', 'normal']);
    expect(all('reviews/feature/x/ada@example.com.json')).toEqual([
      'reviews',
      'workspaces',
      'normal',
    ]);
    expect(all('nucleus-activity.jsonl')).toEqual(['nucleus', 'normal']);
    expect(all('nucleus-activity.1.jsonl')).toEqual(['nucleus', 'normal']);
    expect(all('merges.json')).toEqual(['merges', 'workspaces', 'reviews', 'hive', 'normal']);
    // Hive's and the issues' records, Nucleus's state, the settings: not normal mode's wires.
    for (const path of [
      'hive/feature/x.json',
      'hive/feature/x.jsonl',
      'hive.json',
      'issues/13.jsonl',
      'nucleus.json',
      'scribe-activity.jsonl',
      'config.json',
      'threads/.x.jsonl.tmp',
      'reviews/feature/x/.ada.json.1.tmp',
    ]) {
      expect(normalOfRecord(path)).toEqual([]);
    }
  });

  it('a thread write never yields the hive part', () => {
    for (const path of ['threads/feature/x.jsonl', 'threads/hive/x.jsonl', 'threads/x.jsonl']) {
      expect(all(path)).not.toContain('hive');
    }
  });

  it('maps the write requests that may change its wires', () => {
    for (const path of [
      '/api/workspaces',
      '/api/workspaces/stop',
      '/api/merges/approve',
      '/api/nucleus/send',
      '/api/mcp',
      '/api/mcp/answer',
    ]) {
      expect(normalOfWrite(path)).toEqual(['normal']);
    }
    for (const path of [
      '/api/workspaces/draft',
      '/api/hive',
      '/api/issues/3',
      '/api/scribe/send',
    ]) {
      expect(normalOfWrite(path)).toEqual([]);
    }
  });

  /** A stream over the normal part, Hive's and the workspaces, Claude Code's list as slow as asked. */
  async function normalStream(slow: { hive?: number; sessions?: number } = {}) {
    const records = mkdtempSync(join(tmpdir(), 'events-normal-'));
    folders.push(records);
    mkdirSync(join(records, 'threads'));
    const values: Partial<Record<EventPart, unknown>> = {
      workspaces: { workspaces: [] },
      hive: { wires: [] },
      normal: { wires: [], turns: [], merges: {} },
    };
    const reads: Record<string, number> = {};
    const read =
      (part: EventPart, ms = 0) =>
      async () => {
        reads[part] = (reads[part] ?? 0) + 1;
        if (ms) await wait(ms);
        return values[part];
      };
    stream = eventStream({
      read: {
        workspaces: read('workspaces'),
        hive: read('hive', slow.hive),
        normal: read('normal'),
      },
      roots: () => Promise.resolve([records]),
      ...(slow.sessions
        ? { sessions: () => wait(slow.sessions!).then(() => [{ id: 's', status: 'busy' }]) }
        : {}),
      timing: { first: 5, between: 50, safety: 60_000, alive: 25_000, live: 60_000 },
    });
    const events = stream;
    server = createServer((req, res) => void events.open(req, res));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/events`;
    return { url, records, values, reads, stream: events };
  }

  it("sends the normal part on its own, never waiting for Hive's", async () => {
    const t = await normalStream({ hive: 300 });
    const page = await listen(t.url);
    await page.next('state');
    t.values.hive = { wires: [{ id: 'h' }] };
    t.values.normal = { wires: [{ id: 'n' }], turns: [], merges: {} };
    const t0 = Date.now();
    t.stream.changed(['hive', 'normal'], 'test');
    const first = await page.next('change');
    expect(first.data).toEqual({
      parts: { normal: { wires: [{ id: 'n' }], turns: [], merges: {} } },
    });
    expect(Date.now() - t0).toBeLessThan(250);
    const second = await page.next('change', page.events.indexOf(first) + 1);
    expect(second.data).toEqual({ parts: { hive: { wires: [{ id: 'h' }] } } });
    page.close();
  });

  it("reads it at once on a thread's line from another process, not behind Claude Code's list", async () => {
    const t = await normalStream({ sessions: 400 });
    const page = await listen(t.url);
    await page.next('state');
    const hive = t.reads.hive ?? 0;
    t.values.normal = { wires: [{ id: 'said' }], turns: [], merges: {} };
    const t0 = Date.now();
    appendFileSync(join(t.records, 'threads', 'x.jsonl'), '{"kind":"prompt"}\n');
    const change = await page.next('change');
    expect(change.data).toEqual({
      parts: { normal: { wires: [{ id: 'said' }], turns: [], merges: {} } },
    });
    expect(Date.now() - t0).toBeLessThan(300);
    expect(t.reads.hive ?? 0).toBe(hive);
    page.close();
  });

  it("reads it on a hook's ping, of a thread or of a call", async () => {
    const t = await normalStream();
    const page = await listen(t.url);
    await page.next('state');
    await wait(60);
    const before = t.reads.normal ?? 0;
    t.stream.pinged('activity');
    await wait(80);
    expect(t.reads.normal).toBe(before + 1);
    t.stream.pinged('thread');
    await wait(80);
    expect(t.reads.normal).toBe(before + 2);
    page.close();
  });
});
