import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  AskedTest,
  CheckPlace,
  Graph,
  LocalReview,
  ToCheckAnswer,
  ToCheckResult,
  WorkspaceSummary,
} from '@symbiote/core';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { RepositoryOptions } from '../src/server-context.js';
import { serverKeys } from '../src/server-keys.js';
import { startViewServer, type ViewServer } from '../src/server.js';

const pair = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
const viewer = mkdtempSync(join(tmpdir(), 'symbiote-check-routes-'));
writeFileSync(join(viewer, 'index.html'), '<!doctype html><title>viewer</title>');
afterAll(() => rmSync(viewer, { recursive: true, force: true }));

let server: ViewServer | undefined;
afterEach(() => server?.close());

/** Its graph, where a test needs it analyzed. */
const graph = {
  nodes: [],
  edges: [],
  files: [],
  findings: [],
  revisions: { base: { ref: 'a' }, head: { ref: 'b', sha: pair.head }, from: pair.base },
} as unknown as Graph;

const place = (id: string, more: Partial<CheckPlace> = {}): CheckPlace => ({
  id,
  path: 'src/cart.ts',
  name: 'total',
  from: 4,
  to: 4,
  around: [1, 6],
  lines: 1,
  gist: 'sum > 100',
  tries: [{ code: 'sum > 100', said: 'with >= for >', tests: 2 }],
  marks: [],
  hash: 'h',
  ...more,
});

/** `symbiote view` with one branch to review, its check a stand-in. */
async function serve(
  answer: ToCheckAnswer,
  workspace?: Partial<WorkspaceSummary>,
  { analyzed = false, byItself = true } = {},
) {
  const finish = vi.fn<
    (info: unknown, review: LocalReview, read: unknown, asked?: AskedTest[]) => Promise<unknown>
  >(() => Promise.resolve({ text: 'sent' }));
  const toCheck = {
    seen: () => Promise.resolve(null),
    opened: vi.fn(() => Promise.resolve()),
    answer: vi.fn(() => Promise.resolve(answer)),
    start: vi.fn(() => Promise.resolve({ state: 'waiting' })),
    stop: vi.fn(() => Promise.resolve({ state: 'idle' })),
    byItself: () => byItself,
    forget: () => Promise.resolve(),
    onChange: vi.fn<(told: () => void) => void>(),
    close: () => Promise.resolve(),
  };
  const list = vi.fn(() => Promise.resolve({ workspaces: [], place: 'repository' }));
  const keys = serverKeys();
  const info = { branch: 'fix/a', ref: 'fix/a', ...pair, reviewed: null, since: null };
  server = await startViewServer({
    viewerDir: viewer,
    keys,
    repository: {
      history: {},
      status: () => Promise.resolve({}),
      refs: () => Promise.resolve({ branches: [], remotes: [], tags: [] }),
      checkout: () => Promise.resolve({}),
      isCommit: () => Promise.resolve(true),
      diffs: {
        status: () => (analyzed ? { status: 'done', graph } : { status: 'running' }),
        start: () => undefined,
      },
      readFile: () => Promise.resolve(''),
      reviews: { resolve: () => Promise.resolve({ info, pair }), state: () => ({}), finish },
      ...(workspace ? { workspaces: { summaryOf: () => Promise.resolve(workspace), list } } : {}),
      toCheck,
    } as unknown as RepositoryOptions,
  });
  const { url } = server;
  const at = `${url}review/fix%2Fa/api/`;
  const read = async (path: string) => (await fetch(at + path)).json();
  const post = (path: string, body: unknown, key = keys.page) =>
    fetch(at + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1', 'x-symbiote-key': key },
      body: JSON.stringify(body),
    });
  const press = (body: unknown, key?: string) => post('check', body, key);
  return { toCheck, finish, url, read, press, post, list };
}

describe('a branch review’s check (V120d)', () => {
  it('is read, and begun and stopped at a press', async () => {
    const { toCheck, read, press } = await serve({ state: 'running', step: 'unit' });
    expect(await read('check')).toEqual({ state: 'running', step: 'unit' });
    // Of its branch: what the agent said of the places stands at them (V120f).
    expect(toCheck.answer).toHaveBeenCalledWith(pair, 'fix/a');
    expect(await (await press({ action: 'start' })).json()).toEqual({ state: 'waiting' });
    expect(toCheck.start).toHaveBeenCalledWith('fix/a', pair);
    expect(await (await press({ action: 'stop' })).json()).toEqual({ state: 'idle' });
    expect((await press({ action: 'dance' })).status).toBe(400);
    expect((await press({ action: 'start' }, 'not the key')).status).toBe(403);
    expect(toCheck.start).toHaveBeenCalledTimes(1);
  });

  it('is in what the page can do from its first paint, but not where there is none', async () => {
    const some = await serve({ state: 'done' });
    expect(await some.read('capabilities')).toMatchObject({ toCheck: 'done' });
    await server?.close();
    const none = await serve({ state: 'off', why: 'No Vitest.' });
    expect(await none.read('capabilities')).not.toHaveProperty('toCheck');
    expect(await none.read('check')).toEqual({ state: 'off', why: 'No Vitest.' });
  });

  it('tells the open pages as it begins and ends: their rows say so', async () => {
    const { toCheck, url, list } = await serve({ state: 'running' }, { agent: { state: 'ready' } });
    const page = new AbortController();
    const stream = await fetch(`${url}api/events`, { signal: page.signal });
    await stream.body?.getReader().read();
    const before = list.mock.calls.length;
    const [told] = toCheck.onChange.mock.calls[0] ?? [];
    told?.();
    await vi.waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(before));
    page.abort();
  });

  it('is asked for as an agent’s review opens, by what its workspace is at', async () => {
    const { toCheck, read } = await serve(
      { state: 'idle' },
      {
        agent: { state: 'not-running' },
      },
    );
    await read('capabilities');
    await read('check');
    expect(toCheck.opened).toHaveBeenCalledTimes(1);
    const [branch, of, work] = toCheck.opened.mock.calls[0] as unknown as [
      string,
      typeof pair,
      () => Promise<unknown>,
    ];
    expect([branch, of]).toEqual(['fix/a', pair]);
    expect(await work()).toEqual({ hive: false, done: true, judged: false });
  });

  it('says in the verdict where a test is asked for, by the places of the check read', async () => {
    const result = { places: [place('p1'), place('p2', { from: 9, tries: [] })] };
    const { finish, post } = await serve(
      { state: 'done', result: result as unknown as ToCheckResult },
      undefined,
      { analyzed: true },
    );
    const review = { event: 'request-changes', body: '', comments: [] };
    expect((await post('review', { ...review, tests: ['p2'] })).status).toBe(200);
    expect(finish.mock.lastCall?.[3]).toEqual([
      { id: 'p2', path: 'src/cart.ts', line: 9, name: 'total', breaks: [] },
    ]);
    // A review that asks for none says nothing of tests.
    expect((await post('review', { ...review, body: 'Rename it.' })).status).toBe(200);
    expect(finish.mock.lastCall?.[3]).toBeUndefined();
    // A place of another check: nothing is sent, and the person is told.
    const calls = finish.mock.calls.length;
    const refused = await post('review', { ...review, tests: ['p1', 'gone'] });
    expect(refused.status).toBe(400);
    expect(await refused.text()).toBe('The change was checked again since: reload the review.');
    for (const tests of ['p1', [1], ['']])
      expect((await post('review', { ...review, tests })).status).toBe(400);
    expect(finish.mock.calls).toHaveLength(calls);
  });

  it('says when what was asked for comes back checked', async () => {
    const result = { places: [place('p1')] } as unknown as ToCheckResult;
    const send = async (
      workspace?: Partial<WorkspaceSummary>,
      byItself?: boolean,
      tests = ['p1'],
    ) => {
      await server?.close();
      const { post } = await serve({ state: 'done', result }, workspace, {
        analyzed: true,
        ...(byItself === undefined ? {} : { byItself }),
      });
      const review = { event: 'request-changes', body: 'Rename it.', comments: [] };
      return (await post('review', { ...review, ...(tests.length > 0 ? { tests } : {}) })).json();
    };
    const agents: Partial<WorkspaceSummary> = { agent: { state: 'not-running' } };
    expect(await send(agents)).toEqual({ text: 'sent', again: true });
    // Switched off, no agent's branch, Hive's own, or no test asked for: nothing is promised.
    expect(await send(agents, false)).toEqual({ text: 'sent' });
    expect(await send()).toEqual({ text: 'sent' });
    const hive = { ...agents, hive: {} } as unknown as Partial<WorkspaceSummary>;
    expect(await send(hive)).toEqual({ text: 'sent' });
    expect(await send(agents, true, [])).toEqual({ text: 'sent' });
  });

  it('is nowhere but on a branch’s review', async () => {
    const { url, toCheck } = await serve({ state: 'done' });
    for (const site of [url, `${url}diff/${pair.base}..${pair.head}/`]) {
      expect((await fetch(`${site}api/check`)).status).toBe(404);
      const can = await fetch(`${site}api/capabilities`);
      expect(await can.json()).not.toHaveProperty('toCheck');
    }
    expect(toCheck.answer).not.toHaveBeenCalled();
  });
});
