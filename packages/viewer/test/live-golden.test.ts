// Hive's Live, drawn from V112a's real moments (`e2e/live-data.ts`, over `fixtures/live/`): the
// layout in the canvases of a 2560 × 1360 and a 1440 × 900 window, and the nodes and edges React
// Flow is given, written once and compared on every run. Built as `LivePage` builds them: the
// groups, their words and the participants' from the moment's parts, the wires aged by the moment's
// clock. Each run's later moments are laid out a second time with the earlier moment's `kept`, as the
// page does: what both draw stands where it stood (decision 1160). V117a (1226) wrote the files, so
// that moving Hive's values out of Live's engine was proved to change nothing; V119 wrote them anew,
// as its drawing changed every place and word. A change that means to move nothing takes no `-u`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayOf, MOMENTS, runOf, type LiveMoment } from '../e2e/live-data.js';
import { liveWiresAt } from '../src/live/live-age.js';
import { liveEdges, liveNodes } from '../src/live/live-flow.js';
import { liveGroups } from '../src/live/live-groups.js';
import { HIVE_LIVE, liveLayout, participantTones } from '../src/live/hive-live-spec.js';
import type { LiveKept, LiveLayout } from '../src/live/live-layout.js';
import {
  groupWords,
  liveParticipants,
  wireSaid,
  type LiveGroupWords,
} from '../src/live/live-words.js';
import { hiveFigures } from '../src/overview/hive-overview.js';

const zone = process.env.TZ;
beforeAll(() => {
  // The records' times are UTC, as the proofs show them.
  process.env.TZ = 'UTC';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

/** The canvas beside the sidebar and under the toolbar, in a 2560 × 1360 and a 1440 × 900 window. */
const CANVASES = [
  { width: 2160, height: 1308 },
  { width: 1040, height: 848 },
] as const;

/** Everything Live's engine draws at `m`, `kept` from the last layout or none. */
function drawn(m: LiveMoment, size: { width: number; height: number }, kept?: LiveKept) {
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
  const counted = hiveFigures(workspaces, dayOf(m), now);
  const participants = liveParticipants({
    workspaces,
    hive: m.hive,
    merges: m.merges,
    nucleus: null,
    inFlight: counted.inFlight.count,
    now,
    landedToday: counted.landed.today,
  });
  const wires = liveWiresAt(m.hive.wires.map(wireSaid), now);
  const layout = liveLayout({ ...size, groups, wires }, kept);
  const tones = participantTones(wires, now);
  return {
    layout,
    nodes: liveNodes(layout, words, participants, tones, HIVE_LIVE.core),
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

  for (const size of CANVASES) {
    const file = (name: string) => `./__snapshots__/live/${name}-${size.width}.json`;

    it.each(MOMENTS.map((m) => [m.name, m] as const))(`%s at ${size.width} px`, async (name, m) => {
      await expect(json(drawn(m, size))).toMatchFileSnapshot(file(name));
    });

    it(`no words stand on others' words, at ${size.width} px (V119)`, () => {
      for (const m of MOMENTS) {
        const chips = drawn(m, size).edges.flatMap(({ data }) => (data?.chip ? [data.chip] : []));
        // Each has a row's ground under it (`--height-row`), so that its line does not cross it.
        for (const [i, a] of chips.entries())
          for (const b of chips.slice(i + 1)) {
            const apart =
              Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= 24;
            expect(apart, `${m.name}: ${a.key} and ${b.key}`).toBe(true);
          }
      }
    });

    it(`each run's later moments keep every place and line of the earlier one, at ${size.width} px`, () => {
      const last = new Map<string, LiveLayout>();
      const shared: string[] = [];
      for (const m of MOMENTS) {
        const before = last.get(runOf(m));
        const { layout } = drawn(m, size, before?.kept);
        last.set(runOf(m), layout);
        if (!before) continue;
        const sides = new Map(before.groups.map((g) => [g.key, g]));
        const stays = (key: string | undefined) =>
          key === undefined ||
          sides.get(key)?.side === layout.groups.find((g) => g.key === key)?.side;
        for (const g of layout.groups) {
          const was = sides.get(g.key);
          if (!was || !stays(g.key)) continue;
          expect([g.x, g.y], g.key).toEqual([was.x, was.y]);
          shared.push(g.key);
        }
        for (const r of layout.routes) {
          const was = before.routes.find((b) => b.key === r.key);
          if (!was || !stays(r.group)) continue;
          expect(r.path, r.key).toBe(was.path);
          shared.push(r.key);
        }
      }
      expect(shared.length).toBeGreaterThan(5);
    });
  }
});
