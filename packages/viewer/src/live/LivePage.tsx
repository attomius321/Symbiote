// Live (V112), Hive's working groups as a graph: who talks to whom now. V112c draws its canvas at
// `/live`, a page with no sidenav entry until V112e (decision 1170). What it draws comes from the
// stream: the `workspaces` part's Hive workspaces and the `hive` part's queue and wires
// (`live-groups.ts`), in the words of `live-words.ts`. The page ages the wires by its own clock
// (decision 1165): the clock moves on when the part changes and when a wire's phase does, never on
// a timer of its own between those.
import { useEffect, useMemo, useState } from 'react';
import type { LiveShared, LiveWire } from '@symbiote/core';
import { PageHead } from '../ui/PageHead.js';
import { OrbitIcon } from '../ui/icons.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { liveWiresAt, nextPhaseIn } from './live-age.js';
import { liveGroups, type LiveGroupIn } from './live-groups.js';
import { LIVE_REGIONS } from './live-layout.js';
import {
  groupWords,
  participantWords,
  type LiveGroupWords,
  type LiveParticipantWords,
} from './live-words.js';
import { LiveCanvas } from './LiveCanvas.js';
import { useLiveHive, useStreamless } from './useLive.js';
import { Loading } from '../ui/Loading.js';

const NONE: readonly LiveWire[] = [];
const SHARED = LIVE_REGIONS.flatMap((r) => r.participants);

/** The page's clock for the wires: now when the part changes, then at each wire's next phase. */
function usePhaseNow(wires: readonly LiveWire[]): number {
  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState(wires);
  if (seen !== wires) {
    setSeen(wires);
    setNow(Date.now());
  }
  useEffect(() => {
    const next = nextPhaseIn(wires, now);
    if (next === null) return;
    const timer = setTimeout(() => setNow(Date.now()), next + 20);
    return () => clearTimeout(timer);
  }, [wires, now]);
  return now;
}

export function LivePage() {
  const hive = useLiveHive();
  const streamless = useStreamless();
  const { list, reviews, merges, nucleus } = useWorkspaces();
  // Laid out once its parts are read: a layout of no group would give the tab's kept slots away.
  const ready = list !== null && (hive !== null || streamless);
  const now = usePhaseNow(hive?.wires ?? NONE);
  const wires = useMemo(() => liveWiresAt(hive?.wires ?? NONE, now), [hive, now]);

  const found = useMemo(
    () => liveGroups(list?.workspaces, reviews, hive, now),
    [list, reviews, hive, now],
  );
  // The same groups keep the same array: the layout runs only when one comes or goes.
  const groupsKey = JSON.stringify(found);
  const groups = useMemo(() => JSON.parse(groupsKey) as LiveGroupIn[], [groupsKey]);

  const groupWordsByKey = useMemo(() => {
    const workspaces = new Map((list?.workspaces ?? []).map((w) => [w.branch, w]));
    const entries = new Map((hive?.queue?.entries ?? []).map((e) => [e.number, e]));
    const out: Record<string, LiveGroupWords> = {};
    for (const g of groups) {
      const workspace = g.branch !== undefined ? workspaces.get(g.branch) : undefined;
      const entry = g.issue !== undefined ? entries.get(g.issue) : undefined;
      out[g.key] = groupWords({
        group: g,
        ...(workspace ? { workspace } : {}),
        ...(entry ? { entry } : {}),
        merges,
        now,
      });
    }
    return out;
  }, [groups, list, hive, merges, now]);

  const participants = useMemo(() => {
    const ours = (list?.workspaces ?? []).filter((w) => w.hive);
    const forge =
      ours.find((w) => w.hive?.request)?.hive?.request?.forge ??
      ours.find((w) => w.issue)?.issue?.forge;
    const main = ours.find((w) => w.hive?.landing)?.hive?.landing?.into ?? ours[0]?.from;
    const input = {
      hive,
      merges,
      nucleus,
      groups: groups.filter((g) => !g.forming).length,
      forming: groups.filter((g) => g.forming).length,
      now,
      ...(forge ? { forge } : {}),
      ...(main ? { main } : {}),
    };
    return Object.fromEntries(
      SHARED.map((name) => [name, participantWords(name, input)]),
    ) as Record<LiveShared, LiveParticipantWords>;
  }, [list, hive, merges, nucleus, groups, now]);

  return (
    <div className="live">
      <PageHead icon={<OrbitIcon />} title="Live" />
      <div className="live-body">
        <section className="live-card" aria-label="Hive’s working groups">
          {ready ? (
            <LiveCanvas
              groups={groups}
              wires={wires}
              now={now}
              groupWords={groupWordsByKey}
              participants={participants}
              heard={hive !== null}
            />
          ) : (
            <div className="live-reading">
              <Loading>Reading Hive’s working groups</Loading>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
