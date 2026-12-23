// Many breaks at once under the browser tests that are left to each (V120). What nobody noticed so
// far is seldom noticed at all, and most of it is reached by the same hundred tests: together they run
// those once. Where a test passes, none of the breaks that ran in it is noticed by it. One that did
// not run, for another had skipped it, is tried again without that one.
import type { BrowserTest } from './to-check-report.js';
import type { UnitResult } from './to-check-unit.js';

/** How many breaks are on at once, round by round: at last each alone, with nothing to hide it. */
const ROUNDS = [12, 12, 4, 1];
/** How many failures that are nobody's a group may have in one round: some breaks only fail together. */
const NOBODYS = 4;

/** What tests did with some breaks on, up to the first failure. */
export interface GroupRun {
  passed: readonly BrowserTest[];
  failed: readonly BrowserTest[];
  /** The tests each of the breaks ran in, by their keys. */
  reached: ReadonlyMap<number, ReadonlySet<string>>;
  /** No test ran: the app does not start with all of them on. */
  error?: string;
}

export interface TogetherOptions {
  /** How many runs of one break go side by side. */
  slots: number;
  run: (ids: readonly number[], tests: readonly BrowserTest[]) => Promise<GroupRun>;
  /** A break alone under some tests: the one that notices it. */
  noticed: (
    id: number,
    tests: readonly BrowserTest[],
    slot: string,
  ) => Promise<UnitResult | undefined>;
  /** Told once of each break: what noticed it, or nothing did. */
  end: (id: number, by?: UnitResult) => void;
}

/** Tests by their keys. */
type Tests = Map<string, BrowserTest>;

/** Ends each break as all of its tests in `reach` would end it alone. */
export async function together(
  reach: ReadonlyMap<number, readonly BrowserTest[]>,
  { slots, run, noticed, end }: TogetherOptions,
): Promise<void> {
  let left = new Map([...reach].map(([id, tests]) => [id, byKey(tests)]));
  for (const most of ROUNDS) {
    const next = new Map<number, Tests>();
    // Those that many tests reach together: a group runs what any of its breaks needs.
    const sorted = [...left].sort(([, a], [, b]) => b.size - a.size);
    for (let at = 0; at < sorted.length; at += most) {
      const members = new Map(sorted.slice(at, at + most));
      for (const [id, tests] of await group(members, most === 1))
        if (tests.size > 0) next.set(id, tests);
        else end(id);
    }
    left = next;
  }

  /** Runs a group's tests; the breaks nobody noticed, with what is left to each: the tests that it
   * did not run in, and those that did not run. */
  async function group(members: Map<number, Tests>, alone: boolean): Promise<Map<number, Tests>> {
    const hidden = new Map([...members.keys()].map((id) => [id, new Map() as Tests]));
    for (let nobodys = 0; alone || nobodys < NOBODYS;) {
      const asked = new Map([...members.values()].flatMap((tests) => [...tests]));
      if (asked.size === 0) break;
      const { passed, failed, reached, error } = await run(
        [...members.keys()],
        [...asked.values()],
      );
      const before = members.size;
      await inTurn([...members], slots, async ([id, tests], slot) => {
        // An app that does not start says nothing of whose it is: each has its own tests alone.
        const mine =
          error === undefined ? failed.filter((t) => tests.has(t.key)) : [...tests.values()];
        const by = mine.length > 0 ? await noticed(id, mine, slot) : undefined;
        for (const { key } of mine) tests.delete(key);
        if (!by) return;
        members.delete(id);
        end(id, by);
      });
      for (const [id, tests] of members)
        for (const test of passed) {
          if (!tests.delete(test.key)) continue;
          if (!alone && !reached.get(id)?.has(test.key)) hidden.get(id)?.set(test.key, test);
        }
      if (error !== undefined) break;
      // Without a failure all of them ran. One that skipped itself says nothing, however often asked.
      if (failed.length === 0) {
        if (alone) for (const tests of members.values()) tests.clear();
        break;
      }
      if (members.size === before) nobodys += 1;
    }
    return new Map(
      [...members].map(([id, tests]) => [id, new Map([...tests, ...(hidden.get(id) ?? [])])]),
    );
  }
}

const byKey = (tests: readonly BrowserTest[]): Tests => new Map(tests.map((t) => [t.key, t]));

/** Runs `task` for each of `list`, `count` at a time, each with the name of its slot. One that fails
 * ends them all, once those that run have ended. */
export async function inTurn<T>(
  list: readonly T[],
  count: number,
  task: (item: T, slot: string) => Promise<void>,
): Promise<void> {
  const queue = [...list];
  const ends = await Promise.allSettled(
    Array.from({ length: Math.min(count, queue.length) }, async (_, i) => {
      try {
        for (let item = queue.shift(); item !== undefined; item = queue.shift())
          await task(item, String(i));
      } catch (error) {
        queue.length = 0;
        throw error;
      }
    }),
  );
  const failed = ends.find((end) => end.status === 'rejected');
  if (failed) throw failed.reason;
}
