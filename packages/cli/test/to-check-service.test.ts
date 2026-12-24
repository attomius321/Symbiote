import { join } from 'node:path';
import type { ToCheckAnswer, ToCheckResult } from '@symbiote/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import type { Pair } from '../src/diffs.js';
import { toCheckService, type ToCheckServiceOptions } from '../src/to-check-service.js';
import { toCheckStore } from '../src/to-check-store.js';

const sha = (n: number) => String(n).repeat(40);
const pair = (head: number): Pair => ({ base: sha(1), head: sha(head) });

/** A check's result with so many places left to look at. */
const result = ({ base, head }: Pair, places: number) =>
  ({
    base,
    head,
    lines: { check: places, held: 3, quiet: 1 },
    places: Array.from({ length: places }, (_, i) => ({ id: `p${i}`, hash: `h${i}` })),
    expectations: [],
  }) as unknown as ToCheckResult;

const services: { close(): Promise<void> }[] = [];
afterEach(async () => {
  for (const service of services.splice(0)) await service.close();
});

/** A service whose checks end when the test says so. */
function made(options: Partial<ToCheckServiceOptions> = {}, folder = join(tempDir(), 'state')) {
  const store = toCheckStore(folder);
  const runs: {
    pair: Pair;
    signal: AbortSignal;
    tell: (
      progress: Parameters<Parameters<ToCheckServiceOptions['run']>[1]['onProgress']>[0],
    ) => void;
    end: (places: number) => Promise<void>;
    fail: (why: string) => void;
  }[] = [];
  const changes = vi.fn();
  const service = toCheckService({
    store,
    byItself: () => true,
    unable: () => Promise.resolve(null),
    busy: () => Promise.resolve(false),
    quietMs: 0,
    everyMs: 5,
    run: (of, { signal, onProgress }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('stopped')));
        runs.push({
          pair: of,
          signal,
          tell: onProgress,
          end: async (places) => {
            await store.write(of.base, of.head, { state: 'done', result: result(of, places) });
            resolve();
          },
          fail: (why) => reject(new Error(why)),
        });
      }),
    ...options,
  });
  services.push(service);
  service.onChange(changes);
  return { service, store, runs, changes, folder };
}

/** What a workspace's summary asks, its agent done unless told otherwise. */
const seen = (
  head: number,
  more: {
    branch?: string;
    done?: boolean;
    judged?: boolean;
    at?: string;
    marks?: Record<string, string>;
  } = {},
) => ({
  branch: more.branch ?? 'feature/a',
  pair: pair(head),
  done: more.done ?? true,
  at: more.at ?? new Date(Date.now() + 1000).toISOString(),
  judged: () => Promise.resolve(more.judged ?? false),
  marks: () => Promise.resolve(more.marks ?? {}),
});

const until = (check: () => unknown) =>
  vi.waitFor(async () => expect(await check()).toBeTruthy(), 2_000);
const states = async (service: ReturnType<typeof made>['service'], of: Pair) =>
  (await service.answer(of)).state;

describe('toCheckService (V120d)', () => {
  it('checks a change once its agent is done, and holds its card until then', async () => {
    const { service, runs, store, changes } = made();
    expect(await service.seen(seen(2, { done: false }))).toBeNull();
    expect(await states(service, pair(2))).toBe('idle');

    // The first read that finds the agent done says so at once: the card is never ready between.
    const first = await service.seen(seen(2));
    expect(first).toMatchObject({ holds: true, check: { state: 'waiting' } });
    await until(() => runs.length === 1);
    expect(runs[0]?.pair).toEqual(pair(2));
    runs[0]?.tell({ step: 'breaks', count: { done: 3, of: 9 } });
    expect(await service.answer(pair(2))).toMatchObject({
      state: 'running',
      step: 'breaks',
      count: { done: 3, of: 9 },
    });
    expect(await service.seen(seen(2))).toMatchObject({ holds: true, check: { state: 'running' } });

    await runs[0]?.end(4);
    await until(async () => (await service.seen(seen(2)))?.holds === false);
    expect(await service.seen(seen(2))).toEqual({
      holds: false,
      check: { state: 'done', left: 4 },
    });
    // What the person called right in an earlier round does not wait for them again.
    const marks = { 'place:p0': 'right:h0', 'place:p1': 'right:other', 'place:p2': 'test:abc' };
    expect((await service.seen(seen(2, { marks })))?.check).toEqual({ state: 'done', left: 3 });
    expect(await service.answer(pair(2))).toMatchObject({
      state: 'done',
      result: { lines: { check: 4 } },
    });
    expect((await store.read(sha(1), sha(2)))?.state).toBe('done');
    // It is told when it starts, runs and ends, not at every step.
    expect(changes.mock.calls.length).toBeLessThanOrEqual(4);
    expect(runs).toHaveLength(1);
  });

  it('runs one at a time, and drops the check of code that has moved on', async () => {
    const { service, runs } = made();
    await service.seen(seen(2));
    await service.seen(seen(3, { branch: 'feature/b' }));
    await until(() => runs.length === 1);
    expect(await states(service, pair(3))).toBe('waiting');
    // Its agent goes on: the check of what it has committed goes on too, until it commits again.
    expect(await service.seen(seen(2, { done: false }))).toMatchObject({ holds: false });
    expect(runs[0]?.signal.aborted).toBe(false);
    await service.seen(seen(4, { done: false }));
    expect(runs[0]?.signal.aborted).toBe(true);
    expect(await states(service, pair(2))).toBe('idle');
    await until(() => runs.length === 2);
    expect(runs[1]?.pair).toEqual(pair(3));
  });

  it('waits until its agent has been quiet for a while', async () => {
    const { service, runs } = made({ quietMs: 80 });
    await service.seen(seen(2));
    expect(await service.seen(seen(2, { done: false }))).toBeNull();
    expect(await states(service, pair(2))).toBe('idle');
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(runs).toHaveLength(0);
    await service.seen(seen(2));
    await until(() => runs.length === 1);
  });

  it('leaves alone what was done before it started, what is judged, and all when it is turned off', async () => {
    const early = made();
    const before = new Date(Date.now() - 60_000).toISOString();
    expect(await early.service.seen(seen(2, { at: before }))).toBeNull();
    expect(await early.service.seen(seen(2, { judged: true }))).toBeNull();
    const off = made({ byItself: () => false });
    expect(await off.service.seen(seen(2))).toBeNull();
    const unable = made({ unable: () => Promise.resolve('No Vitest here.') });
    expect(await unable.service.seen(seen(2))).toBeNull();
    expect(await unable.service.answer(pair(2))).toEqual({ state: 'off', why: 'No Vitest here.' });
    expect([...early.runs, ...off.runs, ...unable.runs]).toEqual([]);
  });

  it('drops the check of a change the person has judged meanwhile', async () => {
    const { service, runs } = made();
    await service.seen(seen(2));
    await until(() => runs.length === 1);
    expect(await service.seen(seen(2, { judged: true }))).toBeNull();
    expect(runs[0]?.signal.aborted).toBe(true);
  });

  it('checks any branch at a press, before what waits, and never holds its card for it', async () => {
    const { service, runs } = made();
    await service.seen(seen(2));
    await service.seen(seen(3, { branch: 'feature/b' }));
    await until(() => runs.length === 1);
    expect((await service.start('feature/c', pair(5))).state).toBe('waiting');
    await runs[0]?.end(0);
    await until(() => runs.length === 2);
    expect(runs[1]?.pair).toEqual(pair(5));
    expect(await service.seen(seen(5, { branch: 'feature/c' }))).toMatchObject({ holds: false });
    expect((await service.stop(pair(5))).state).toBe('idle');
    expect(runs[1]?.signal.aborted).toBe(true);
    await until(() => runs.length === 3);
  });

  it('checks what was done before it started once its review is opened', async () => {
    const { service, runs } = made();
    const work = (more: object) => ({ hive: false, done: true, judged: false, ...more });
    await service.opened('feature/a', pair(2), () => Promise.resolve(work({ hive: true })));
    await service.opened('feature/a', pair(2), () => Promise.resolve(work({ done: false })));
    await service.opened('feature/a', pair(2), () => Promise.resolve(work({ judged: true })));
    await service.opened('feature/a', pair(2), () => Promise.resolve(null));
    expect(await states(service, pair(2))).toBe('idle');
    await service.opened('feature/a', pair(2), () => Promise.resolve(work({})));
    expect(await states(service, pair(2))).not.toBe('idle');
    await until(() => runs.length === 1);
    await runs[0]?.end(1);
    await until(async () => (await states(service, pair(2))) === 'done');
    await service.opened('feature/a', pair(2), () => Promise.resolve(work({})));
    expect(runs).toHaveLength(1);
  });

  it('says why a check failed, and tries again at a press alone', async () => {
    const { service, runs, folder } = made();
    await service.seen(seen(2));
    await until(() => runs.length === 1);
    runs[0]?.fail('npm ci failed');
    await until(async () => (await states(service, pair(2))) === 'failed');
    expect(await service.answer(pair(2))).toEqual({ state: 'failed', why: 'npm ci failed' });
    expect(await service.seen(seen(2))).toEqual({ holds: false, check: { state: 'failed' } });
    // The next `symbiote view` still knows.
    const next = made({}, folder);
    expect(await states(next.service, pair(2))).toBe('failed');
    expect(await next.service.start('feature/a', pair(2))).toMatchObject({ state: 'waiting' });
    await until(() => next.runs.length === 1);
  });

  it('ends a check that takes too long, so that its card waits no more', async () => {
    const { service, runs } = made({ longestMs: 30 });
    await service.seen(seen(2));
    await until(() => runs.length === 1);
    // While another check of this machine runs, its time does not.
    runs[0]?.tell('waiting');
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await service.seen(seen(2))).toMatchObject({ holds: true });
    runs[0]?.tell({ step: 'unit' });
    await until(() => runs[0]?.signal.aborted);
    await until(async () => (await service.seen(seen(2)))?.holds === false);
    expect(await service.answer(pair(2))).toEqual({
      state: 'failed',
      why: 'The check took too long, and Symbiote stopped it.',
    });
    expect(runs).toHaveLength(1);
  });

  it('starts nothing while a merge or Hive runs the project’s check', async () => {
    let busy = true;
    const { service, runs } = made({ busy: () => Promise.resolve(busy) });
    await service.seen(seen(2));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(runs).toHaveLength(0);
    expect(await states(service, pair(2))).toBe('waiting');
    busy = false;
    await until(() => runs.length === 1);
  });

  it('takes up at the next start what it was at as it closed', async () => {
    const first = made();
    const before = new Date(Date.now() - 60_000).toISOString();
    await first.service.seen(seen(2));
    await until(() => first.runs.length === 1);
    await first.service.close();
    expect(first.runs[0]?.signal.aborted).toBe(true);

    const next = made({}, first.folder);
    expect(await next.service.seen(seen(2, { at: before }))).toMatchObject({ holds: true });
    await until(() => next.runs.length === 1);
  });

  it('leaves to another symbiote view what it is at', async () => {
    const { service, store, runs } = made();
    // This test's parent lives as long as it does.
    const theirs: ToCheckAnswer & { pid: number } = {
      state: 'running',
      since: new Date().toISOString(),
      pid: process.ppid,
    };
    await store.write(sha(1), sha(2), theirs);
    expect(await service.seen(seen(2))).toMatchObject({ holds: true, check: { state: 'running' } });
    expect(await states(service, pair(2))).toBe('running');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(runs).toHaveLength(0);
    // A process that ended, or one that says nothing for hours, is at nothing.
    const old = new Date(Date.now() - 6 * 3_600_000).toISOString();
    await store.write(sha(1), sha(2), { ...theirs, since: old });
    expect(await states(service, pair(2))).toBe('idle');
  });

  describe('with the agent before the person (V120f)', () => {
    const agent = () => ({
      checked: vi.fn(() => Promise.resolve()),
      told: vi.fn((_branch: string, answer: ToCheckAnswer) => Promise.resolve(answer)),
      forget: vi.fn(() => Promise.resolve()),
    });

    it('gives the list to the agent before its card is let go, of a check that began by itself', async () => {
      const first = agent();
      let sent: () => void = () => undefined;
      first.checked.mockImplementation(() => new Promise((resolve) => (sent = resolve)));
      const { service, runs } = made({ agent: first });
      await service.seen(seen(2));
      await until(() => runs.length === 1);
      await runs[0]?.end(4);
      await until(() => first.checked.mock.calls.length === 1);
      expect(first.checked).toHaveBeenCalledWith('feature/a', result(pair(2), 4));
      expect((await service.seen(seen(2)))?.holds).toBe(true);
      sent();
      await until(async () => (await service.seen(seen(2)))?.holds === false);

      // The person asked for this one: they read it themselves.
      await service.start('feature/b', pair(3));
      await until(() => runs.length === 2);
      await runs[1]?.end(4);
      await until(async () => (await states(service, pair(3))) === 'done');
      expect(first.checked).toHaveBeenCalledTimes(1);
    });

    it('leaves the check done when the agent cannot be asked', async () => {
      const first = agent();
      first.checked.mockRejectedValue(new Error('no session'));
      const { service, runs } = made({ agent: first });
      await service.seen(seen(2));
      await until(() => runs.length === 1);
      await runs[0]?.end(1);
      await until(async () => (await service.seen(seen(2)))?.holds === false);
      expect((await service.seen(seen(2)))?.check).toEqual({ state: 'done', left: 1 });
    });

    it('says what the agent said of a branch’s places, and forgets it with the workspace', async () => {
      const first = agent();
      first.told.mockImplementation((_, answer) =>
        Promise.resolve({ ...answer, agent: 'working' }),
      );
      const { service, runs } = made({ agent: first });
      await service.seen(seen(2));
      await until(() => runs.length === 1);
      await runs[0]?.end(1);
      await until(async () => (await states(service, pair(2))) === 'done');
      expect((await service.answer(pair(2))).agent).toBeUndefined();
      expect((await service.answer(pair(2), 'feature/a')).agent).toBe('working');

      await service.seen(seen(3));
      await until(() => runs.length === 2);
      await service.forget('feature/a');
      expect(runs[1]?.signal.aborted).toBe(true);
      expect(first.forget).toHaveBeenCalledWith('feature/a');
      expect(await states(service, pair(3))).toBe('idle');
    });
  });
});
