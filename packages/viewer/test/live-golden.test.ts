// Hive's Live as main drew it before V117a (decision 1226): at each of V112a's real moments
// (`e2e/live-data.ts`, over `fixtures/live/`), the layout at 1,828 and 1,016 px and the nodes and
// edges React Flow is given, written once and compared on every run. Built as `LivePage` builds
// them: the groups, their words and the participants' from the moment's parts, the wires aged by
// the moment's clock. Each run's later moments are laid out a second time with the earlier
// moment's `kept`, as the page does: on these records the picture is the same file. V117a moved
// Hive's values out of Live's engine: these files must not change (no `-u`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MOMENTS, runOf, type LiveMoment } from '../e2e/live-data.js';
import { liveWiresAt } from '../src/live/live-age.js';
import { liveEdges, liveNodes } from '../src/live/live-flow.js';
import { liveGroups } from '../src/live/live-groups.js';
import { liveLayout, participantTones } from '../src/live/hive-live-spec.js';
import type { LiveKept } from '../src/live/live-layout.js';
import { groupWords, liveParticipants, type LiveGroupWords } from '../src/live/live-words.js';

const zone = process.env.TZ;
beforeAll(() => {
  // The records' times are UTC, as the proofs show them.
  process.env.TZ = 'UTC';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

/** The two widths: the large scale (the design's 2560 px window) and the small one. */
const WIDTHS = [1828, 1016] as const;

/** Everything Live's engine draws at `m`, `kept` from the last layout or none. */
function drawn(m: LiveMoment, width: number, kept?: LiveKept) {
  const now = Date.parse(m.at);
  const workspaces = m.workspaces.workspaces;
  const groups = liveGroups(workspaces, m.reviews, m.hive, now);
  const words: Record<string, LiveGroupWords> = {};
  for (const g of groups) {
    const workspace = workspaces.find((w) => w.branch === g.branch);
    const entry = m.hive.queue?.entries.find((e) => e.number === g.issue);
    words[g.key] = groupWords({
      group: g,
      ...(workspace ? { workspace } : {}),
      ...(entry ? { entry } : {}),
      merges: m.merges,
      now,
    });
  }
  const participants = liveParticipants({
    workspaces,
    hive: m.hive,
    merges: m.merges,
    nucleus: null,
    groups,
    now,
  });
  const wires = liveWiresAt(m.hive.wires, now);
  const layout = liveLayout({ width, groups, wires }, kept);
  const tones = participantTones(wires, now);
  return {
    layout,
    nodes: liveNodes(layout, words, participants, tones),
    edges: liveEdges(layout, wires, now),
  };
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

describe("Hive's Live at V112a's real moments", () => {
  it('covers every moment of the fixtures', () => {
    expect(MOMENTS.map((m) => m.name)).toEqual([
      'hv13b-151520',
      'hv13b-151724',
      'hv13b-151737',
      'hv12-130240',
      'hv12-131145',
      'hv4-082251',
      'hv4-084830',
      'off-194930',
    ]);
  });

  for (const width of WIDTHS) {
    it.each(MOMENTS.map((m) => [m.name, m] as const))(`%s at ${width} px`, async (name, m) => {
      await expect(json(drawn(m, width))).toMatchFileSnapshot(
        `./__snapshots__/live/${name}-${width}.json`,
      );
    });

    it(`each run's later moments with the earlier one's kept: the same, at ${width} px`, async () => {
      const last = new Map<string, LiveKept>();
      for (const m of MOMENTS) {
        const run = runOf(m);
        const kept = last.get(run);
        const now = drawn(m, width, kept);
        last.set(run, now.layout.kept);
        if (!kept) continue;
        await expect(json(now)).toMatchFileSnapshot(`./__snapshots__/live/${m.name}-${width}.json`);
      }
    });
  }
});
