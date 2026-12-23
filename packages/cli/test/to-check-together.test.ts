import { describe, expect, it } from 'vitest';
import type { BrowserTest } from '../src/to-check-report.js';
import { together } from '../src/to-check-together.js';

const test = (n: number): BrowserTest => ({
  key: `t${n}`,
  name: `t${n}`,
  path: 'e2e/a.spec.ts',
  line: n,
  who: '0',
  from: 0,
  ms: 100,
  state: 'passed',
});

/** A break as a project's tests see it: which reach it, which notice it, and what it keeps from
 * running while it is on. */
interface Known {
  reach: number[];
  by?: number[];
  hides?: number[];
}

/** Runs `breaks` together in a project whose tests are known: how each ended, and what it took. */
async function ended(breaks: Record<number, Known>, chance: readonly number[] = []) {
  const all = new Map(Object.entries(breaks).map(([id, known]) => [Number(id), known]));
  const flaky = new Set(chance);
  const ends = new Map<number, string>();
  const runs: { ids: number[]; tests: number }[] = [];
  let ran = 0;
  /** The breaks that run in a test, of those that are on. */
  const running = (on: readonly number[], n: number) => {
    const reached = on.filter((id) => all.get(id)?.reach.includes(n)).sort((a, b) => a - b);
    const hidden = new Set<number>();
    for (const id of reached)
      if (!hidden.has(id)) for (const other of all.get(id)?.hides ?? []) hidden.add(other);
    return reached.filter((id) => !hidden.has(id));
  };
  const fails = (on: readonly number[], n: number) =>
    running(on, n).some((id) => all.get(id)?.by?.includes(n));
  await together(new Map([...all].map(([id, { reach }]) => [id, reach.map(test)])), {
    slots: 2,
    run(ids, tests) {
      runs.push({ ids: [...ids], tests: tests.length });
      const reached = new Map(ids.map((id) => [id, new Set<string>()]));
      const passed: BrowserTest[] = [];
      for (const t of tests) {
        ran += 1;
        for (const id of running(ids, t.line)) reached.get(id)?.add(t.key);
        // Once by chance, then no more.
        if (fails(ids, t.line) || flaky.delete(t.line))
          return Promise.resolve({ passed, failed: [t], reached });
        passed.push(t);
      }
      return Promise.resolve({ passed, failed: [], reached });
    },
    noticed: (id, tests) =>
      Promise.resolve(
        tests.some((t) => fails([id], t.line)) ? { state: 'held', tests: 0 } : undefined,
      ),
    end: (id, by) => {
      expect(ends.has(id)).toBe(false);
      ends.set(id, by?.state ?? 'open');
    },
  });
  return { ends: Object.fromEntries([...ends].sort(([a], [b]) => a - b)), runs, ran };
}

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('together: many breaks at once under the tests left to them (V120)', () => {
  it('runs the tests once where none of the breaks is noticed', async () => {
    const { ends, runs } = await ended({
      1: { reach: upTo(150) },
      2: { reach: upTo(150) },
      3: { reach: upTo(140) },
    });
    expect(ends).toEqual({ 1: 'open', 2: 'open', 3: 'open' });
    expect(runs).toEqual([{ ids: [1, 2, 3], tests: 150 }]);
  });

  it('stops at a failure, finds whose it is, and goes on without that one', async () => {
    const { ends, runs } = await ended({
      1: { reach: upTo(100) },
      2: { reach: upTo(100), by: [40, 41, 42, 90] },
      3: { reach: upTo(100), by: [70] },
    });
    expect(ends).toEqual({ 1: 'open', 2: 'held', 3: 'held' });
    // Never again a test that ran: 100, then what was left after 40 and after 70.
    expect(runs.map(({ tests }) => tests)).toEqual([100, 60, 30]);
    expect(runs.at(-1)?.ids).toEqual([1]);
  });

  it('tries a break again that another one kept from running', async () => {
    // The first skips the call the others are in: with it on, nobody could notice them.
    const { ends, runs } = await ended({
      1: { reach: upTo(50), hides: [2, 3] },
      2: { reach: upTo(50), by: [30], hides: [3] },
      3: { reach: upTo(50) },
    });
    expect(ends).toEqual({ 1: 'open', 2: 'held', 3: 'open' });
    expect(runs[0]).toEqual({ ids: [1, 2, 3], tests: 50 });
    expect(runs[1]).toEqual({ ids: [2, 3], tests: 50 });
  });

  it('takes a failure by chance for nobody’s', async () => {
    const { ends } = await ended({ 1: { reach: upTo(30) }, 2: { reach: upTo(30) } }, [7, 19]);
    expect(ends).toEqual({ 1: 'open', 2: 'open' });
  });

  it('gives up on breaks that fail together and not alone, and tries fewer at once', async () => {
    const runs: number[][] = [];
    const ends: number[] = [];
    await together(new Map(upTo(4).map((id) => [id, upTo(60).map(test)])), {
      slots: 2,
      run(ids, tests) {
        runs.push([...ids]);
        const reached = new Map(ids.map((id) => [id, new Set(tests.map((t) => t.key))]));
        // Two of them on at once break every page.
        const failed = ids.length > 1 ? tests.slice(0, 1) : [];
        return Promise.resolve({ passed: ids.length > 1 ? [] : [...tests], failed, reached });
      },
      noticed: () => Promise.resolve(undefined),
      end: (id) => ends.push(id),
    });
    expect(ends.sort()).toEqual([1, 2, 3, 4]);
    expect(runs.length).toBeLessThan(20);
    expect(runs.at(-1)).toHaveLength(1);
  });

  it('gives each its own tests where the app does not start with all of them', async () => {
    const alone: string[] = [];
    const ends = new Map<number, string>();
    await together(
      new Map([
        [1, upTo(3).map(test)],
        [2, upTo(2).map(test)],
      ]),
      {
        slots: 1,
        run: () =>
          Promise.resolve({ passed: [], failed: [], reached: new Map(), error: 'No server' }),
        noticed: (id, tests) => {
          alone.push(`${id}: ${tests.map((t) => t.key).join(' ')}`);
          return Promise.resolve(id === 2 ? { state: 'held', tests: 0 } : undefined);
        },
        end: (id, by) => ends.set(id, by?.state ?? 'open'),
      },
    );
    expect(alone.sort()).toEqual(['1: t1 t2 t3', '2: t1 t2']);
    expect([...ends].sort()).toEqual([
      [1, 'open'],
      [2, 'held'],
    ]);
  });

  it('ends every break as it would end alone, whatever hides what', async () => {
    // A small generator with a seed: the same projects in every run.
    let seed = 7;
    const chance = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const sum = { together: 0, alone: 0 };
    for (let project = 0; project < 60; project++) {
      const breaks: Record<number, Known> = {};
      const count = 2 + Math.floor(chance() * 30);
      for (const id of upTo(count)) {
        const reach = upTo(40).filter(() => chance() < 0.6);
        sum.alone += reach.length;
        breaks[id] = {
          reach,
          by: chance() < 0.3 ? reach.filter(() => chance() < 0.2) : [],
          hides: upTo(count).filter((other) => other > id && chance() < 0.15),
        };
      }
      const { ends, ran } = await ended(
        breaks,
        upTo(40).filter(() => chance() < 0.05),
      );
      for (const [id, { by = [] }] of Object.entries(breaks))
        expect([project, id, ends[id]]).toEqual([project, id, by.length > 0 ? 'held' : 'open']);
      sum.together += ran;
    }
    // Not a third of the tests that each alone would run.
    expect(sum.together).toBeLessThan(sum.alone / 3);
  });
});
