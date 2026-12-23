import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToCheckAnswer, WorkspaceSummary } from '@symbiote/core';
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

/** `symbiote view` with one branch to review, its check a stand-in. */
async function serve(answer: ToCheckAnswer, workspace?: Partial<WorkspaceSummary>) {
  const toCheck = {
    seen: () => Promise.resolve(null),
    opened: vi.fn(() => Promise.resolve()),
    answer: vi.fn(() => Promise.resolve(answer)),
    start: vi.fn(() => Promise.resolve({ state: 'waiting' })),
    stop: vi.fn(() => Promise.resolve({ state: 'idle' })),
    close: () => Promise.resolve(),
  };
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
      diffs: { status: () => ({ status: 'running' }), start: () => undefined },
      readFile: () => Promise.resolve(''),
      reviews: { resolve: () => Promise.resolve({ info, pair }), state: () => ({}) },
      ...(workspace ? { workspaces: { summaryOf: () => Promise.resolve(workspace) } } : {}),
      toCheck,
    } as unknown as RepositoryOptions,
  });
  const { url } = server;
  const at = `${url}review/fix%2Fa/api/`;
  const read = async (path: string) => (await fetch(at + path)).json();
  const press = (body: unknown, key = keys.page) =>
    fetch(`${at}check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1', 'x-symbiote-key': key },
      body: JSON.stringify(body),
    });
  return { toCheck, url, read, press };
}

describe('a branch review’s check (V120d)', () => {
  it('is read, and begun and stopped at a press', async () => {
    const { toCheck, read, press } = await serve({ state: 'running', step: 'unit' });
    expect(await read('check')).toEqual({ state: 'running', step: 'unit' });
    expect(toCheck.answer).toHaveBeenCalledWith(pair);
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

  it('is nowhere but on a branch’s review', async () => {
    const { url } = await serve({ state: 'done' });
    const diff = `${url}diff/${pair.base}..${pair.head}/api/check`;
    expect((await fetch(diff)).status).toBe(404);
  });
});
