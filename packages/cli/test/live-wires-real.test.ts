// Live's wires on real records (V112a): HV13b's issues through the merge queue, HV12's pause,
// requests and conflict, HV4's review rounds and stop (`fixtures/live/README.md`), read by the
// part's own read at the moments the design's proofs show (`spikes/hive-constellation/`). The
// records are as their runs left them: what a wire said at a moment comes from their events.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { LiveHive, MergeEntry } from '@symbiote/core';
import { firstRecord } from '../src/hive-record.js';
import { liveService } from '../src/live-read.js';

const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/live/${name}/`, import.meta.url));

/** The part at `at`, from a run's records; `on`, Hive mode then. */
async function partAt(name: string, at: string, watch = false, on = true): Promise<LiveHive> {
  const root = fixture(name);
  return liveService({
    folder: () => Promise.resolve(`${root}symbiote`),
    on: () => Promise.resolve(on),
    merges: async () =>
      (JSON.parse(await readFile(`${root}state/merges.json`, 'utf8')) as { merges: MergeEntry[] })
        .merges,
    watch: () => ({ on: watch, every: 30 }),
    pacing: () =>
      Promise.resolve({ pauseAt: 90, budget: null, rounds: 3, restarts: 1, read: true }),
    now: () => Date.parse(at),
  }).read();
}

/** Each wire: when (the time of day), its group, its ends, its words. */
const rows = (hive: LiveHive) =>
  hive.wires.map((w) => [
    w.at.slice(11, 19),
    w.group?.branch ?? (w.group?.issue ? `#${w.group.issue}` : ''),
    `${w.from} → ${w.to}`,
    w.words,
  ]);

const I13 = 'fix/13-clock-of-a-negative-span';
const F1 = 'fix/1-parse-1h-30m-throws-a-2';
const F2 = 'feature/2-support-days-d-in-parse-2';

describe('real records', () => {
  it('HV13b at 15:17:24: two issues let in and taken, #13 written, checked and in review', async () => {
    // The proof 04-issue: the watch let in #13 and #14, the classifier took #14, #13 in review.
    expect(rows(await partAt('hv13b', '2026-11-15T15:17:24.000Z', true))).toEqual([
      ['15:16:35', '', 'watch → issues', 'Let in #13, #14'],
      ['15:16:37', I13, 'classifier → issues', '#13 taken'],
      ['15:16:47', I13, 'issues → write', 'Started from its brief'],
      // #14's workspace starts at 15:17:40: until then its group is its issue.
      ['15:16:52', '#14', 'classifier → issues', '#14 taken'],
      ['15:17:10', I13, 'write → hive', 'Turn ended'],
      ['15:17:10', I13, 'write → limits', 'Spent $0.01'],
      ['15:17:13', I13, 'write → forge', 'Pushed · 97ea058'],
      ['15:17:13', I13, 'hive → check', 'Check started · 97ea058'],
      ['15:17:13', I13, 'check → hive', 'Check passed'],
      ['15:17:14', I13, 'hive → review', 'Review started · 97ea058'],
    ]);
  });

  it('HV13b at 15:17:37: #13 landed in main and pushed, the let-ins past their minute', async () => {
    // The proof 10-landing.
    const hive = await partAt('hv13b', '2026-11-15T15:17:37.000Z', true);
    expect(rows(hive).slice(-3)).toEqual([
      ['15:17:28', I13, 'review → hive', 'Review passed: no defect proven'],
      ['15:17:30', I13, 'land → merge-queue', 'Queued to land in main'],
      ['15:17:36', I13, 'land → main', 'Landed in main, pushed'],
    ]);
    expect(rows(hive).map((row) => row[3])).not.toContain('Let in #13, #14');
    // Both landed by the end: nothing holds in the queue.
    expect(hive.wires.filter((w) => w.holds)).toEqual([]);
    expect(hive.watch).toEqual({ on: true, every: 30, at: '2026-11-15T15:19:11.870Z' });
  });

  it('HV12 at 13:02:40: #8 held by the usage pause, #2’s request opened', async () => {
    // The proof 05-paused, from its events: its requests are merged and its pause over by now.
    expect(rows(await partAt('hv12', '2026-11-14T13:02:40.000Z'))).toEqual([
      ['13:01:41', 'feature/2-support-days-d-in-parse', 'request → forge', 'Opened its request'],
      [
        '13:01:43',
        'feature/2-support-days-d-in-parse',
        'hive → forge',
        'Review posted: 0 findings',
      ],
      ['13:02:26', 'fix/8-dur-exits-0-when-an', 'limits → write', 'Paused for usage'],
      ['13:02:26', 'fix/8-dur-exits-0-when-an', 'issues → write', 'Started from its brief'],
    ]);
  });

  it('HV12 at 13:11:45: #1’s landing conflicts with #2’s, and goes back to its writer', async () => {
    // The proof 11-conflict: the queue told Hive, Hive sent its writer `hive.land`.
    const hive = await partAt('hv12', '2026-11-14T13:11:45.000Z');
    expect(rows(hive).slice(-6)).toEqual([
      ['13:11:32', F2, 'land → merge-queue', 'Queued to land in main'],
      ['13:11:34', F2, 'land → main', 'Landed in main'],
      ['13:11:40', F1, 'review → hive', 'Review passed: no defect proven'],
      ['13:11:41', F1, 'land → merge-queue', 'Queued to land in main'],
      ['13:11:43', F1, 'merge-queue → hive', 'Landing failed: conflict'],
      ['13:11:43', F1, 'hive → write', 'Asked to merge main in'],
    ]);
    expect(rows(hive).slice(0, 2)).toEqual([
      ['13:10:52', F1, 'issues → write', 'Started from its brief'],
      ['13:10:54', F2, 'issues → write', 'Started from its brief'],
    ]);
    expect(hive.wires).toHaveLength(19);
  });

  it('HV4: a round’s defects sent back to the writer; the stop after its third round', async () => {
    const H = 'feature/hive-pull-requests';
    expect(rows(await partAt('hv4', '2026-11-02T08:22:51.000Z'))).toEqual([
      ['08:22:50', H, 'review → hive', '2 defects proven by failing tests'],
      ['08:22:50', H, 'hive → write', "Sent the review's defects"],
    ]);
    // Its stop is from before HV11's kinds (decision 1072): it says no more than "Stopped".
    expect(rows(await partAt('hv4', '2026-11-02T08:48:30.000Z'))).toEqual([
      ['08:48:19', H, 'review → hive', '1 defect proven by a failing test'],
      ['08:48:19', H, 'hive → write', 'Stopped'],
    ]);
  });
});

describe('real records, V112e', () => {
  it('HV13b at 15:15:20: Hive on, nothing in flight, the watch reading every 30 s', async () => {
    // The proof 01-idle: before the labels, no group and no wire.
    const hive = await partAt('hv13b', '2026-11-15T15:15:20.000Z', true);
    expect(hive.on).toBe(true);
    expect(rows(hive)).toEqual([]);
  });

  it('this repository at 2 November 19:49:30: Hive off, three workspaces paused at their step', async () => {
    // The proof 12-hive-off: Hive off at 19:49:22 stopped redesign's check and two writers. Its
    // own bookkeeping draws nothing (`off`, `stopped`); the stopped check told Hive.
    const hive = await partAt('off', '2026-11-02T19:49:30.000Z', false, false);
    expect(hive.on).toBe(false);
    expect(rows(hive)).toEqual([
      ['19:49:23', 'feature/redesign-of-the-app', 'check → hive', 'Check stopped'],
    ]);
  });
});

describe('the viewer’s fixtures', () => {
  // Live's layout (V112b) lays these moments' wires out: the viewer's tests read the parts written
  // here, so a change to the wires shows up in their diff.
  const moments: [string, string, boolean, boolean?][] = [
    ['hv13b', '2026-11-15T15:15:20.000Z', true],
    ['hv13b', '2026-11-15T15:17:24.000Z', true],
    ['hv13b', '2026-11-15T15:17:37.000Z', true],
    ['hv12', '2026-11-14T13:02:40.000Z', false],
    ['hv12', '2026-11-14T13:11:45.000Z', false],
    ['hv4', '2026-11-02T08:22:51.000Z', false],
    ['hv4', '2026-11-02T08:48:30.000Z', false],
    // V112e: Hive off, as proof 12.
    ['off', '2026-11-02T19:49:30.000Z', false, false],
  ];
  it.each(moments)('%s at %s', async (name, at, watch, on = true) => {
    const file = `${name}-${at.slice(11, 19).replaceAll(':', '')}.json`;
    await expect(
      `${JSON.stringify(await partAt(name, at, watch, on), null, 2)}\n`,
    ).toMatchFileSnapshot(`../../viewer/test/fixtures/live/${file}`);
  });
});

describe('the read', () => {
  it('finds a record whose name is inside an older one’s, and walks no record’s logs', async () => {
    const root = mkdtempSync(join(tmpdir(), 'live-read-'));
    try {
      const hive = join(root, 'hive');
      const at = '2026-11-15T15:17:00.000Z';
      // A landed `spike`, whose record outlives its branch, and a later `spike/x`.
      mkdirSync(join(hive, 'spike', 'logs'), { recursive: true });
      mkdirSync(join(hive, 'spike', 'r1'), { recursive: true });
      for (const branch of ['spike', 'spike/x']) {
        writeFileSync(join(hive, `${branch}.json`), JSON.stringify(firstRecord(branch, at)));
        writeFileSync(
          join(hive, `${branch}.jsonl`),
          `${JSON.stringify({ at: '2026-11-15T15:17:10.000Z', kind: 'turn-ended' })}\n`,
        );
      }
      // What a record's logs folder holds is never a record, even one that reads like one.
      writeFileSync(
        join(hive, 'spike', 'logs', 'y.json'),
        JSON.stringify(firstRecord('spike/logs/y', at)),
      );
      const part = await liveService({
        folder: () => Promise.resolve(root),
        on: () => Promise.resolve(true),
        merges: () => Promise.resolve([]),
        watch: () => ({ on: false, every: 30 }),
        pacing: () =>
          Promise.resolve({ pauseAt: 90, budget: null, rounds: 3, restarts: 1, read: true }),
        now: () => Date.parse('2026-11-15T15:17:24.000Z'),
      }).read();
      expect(part.wires.map((w) => w.group?.branch).sort()).toEqual(['spike', 'spike/x']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
