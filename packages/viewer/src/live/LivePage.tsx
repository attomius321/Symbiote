// Live (V112), Hive's working groups as a graph: who talks to whom now. V112c draws its canvas at
// `/live`, a page with no sidenav entry until V112e (decision 1170). What it draws comes from the
// stream: the `workspaces` part's Hive workspaces and the `hive` part's queue and wires
// (`live-groups.ts`), in the words of `live-words.ts`. The page ages the wires by its own clock
// (decision 1165): the clock moves on when the part changes and when a wire's phase does, never on
// a timer of its own between those. V112d: a click picks a group, a station, a participant or Hive
// (decision 1173), and the details card says what it said last (1174): beside the canvas in a
// window 2000 px or wider, always there; narrower, over the canvas while something else is picked.
// Its place never changes the canvas's size, so a pick lays nothing out (1175).
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { LiveWire, WorkspaceSummary } from '@symbiote/core';
import { PageHead } from '../ui/PageHead.js';
import { OrbitIcon } from '../ui/icons.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { liveWiresAt, nextPhaseIn } from './live-age.js';
import { liveGroups, type LiveGroupIn } from './live-groups.js';
import { groupWords, liveParticipants, type LiveGroupWords } from './live-words.js';
import { HIVE_PICK, pickDrawn, readLiveView, writeLiveView, type LivePick } from './live-pick.js';
import { LiveCanvas } from './LiveCanvas.js';
import { LiveDetails } from './LiveDetails.js';
import { useLiveHive, useStreamless } from './useLive.js';
import { Loading } from '../ui/Loading.js';

const NONE: readonly LiveWire[] = [];
const NO_WORKSPACES: readonly WorkspaceSummary[] = [];
const STATIONS = ['write', 'check', 'review', 'land'] as const;

/** A window this wide or wider has the details card beside the canvas (the design's 2000 px). */
const WIDE = '(min-width: 2000px)';
function useWide(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(WIDE).matches,
  );
}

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

  const participants = useMemo(
    () =>
      liveParticipants({ workspaces: list?.workspaces ?? [], hive, merges, nucleus, groups, now }),
    [list, hive, merges, nucleus, groups, now],
  );

  // The pick, kept in the tab with the view (1173); while it is not drawn, Hive's.
  const wide = useWide();
  const [pick, setPick] = useState<LivePick>(() => readLiveView()?.pick ?? HIVE_PICK);
  const onPick = useCallback((next: LivePick) => {
    setPick(next);
    const view = readLiveView()?.view;
    writeLiveView({ pick: next, ...(view ? { view } : {}) });
  }, []);
  const shown = useMemo(
    () =>
      pickDrawn(
        pick,
        groups.map((g) => ({
          key: g.key,
          stations: [...STATIONS, ...(g.request ? ['request' as const] : [])].map((name) => ({
            name,
          })),
        })),
      ),
    [pick, groups],
  );
  const carded = ready && (wide || shown.kind !== 'hive');
  const workspaces = list?.workspaces ?? NO_WORKSPACES;
  const input = useMemo(
    () => ({
      pick: shown,
      groups,
      groupWords: groupWordsByKey,
      participants,
      workspaces,
      hive,
      merges,
      wires,
      now,
    }),
    [shown, groups, groupWordsByKey, participants, workspaces, hive, merges, wires, now],
  );
  const closable = !wide || shown.kind !== 'hive';
  const close = useCallback(() => onPick(HIVE_PICK), [onPick]);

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
              workspaces={workspaces}
              picked={carded ? shown : null}
              onPick={onPick}
            />
          ) : (
            <div className="live-reading">
              <Loading>Reading Hive’s working groups</Loading>
            </div>
          )}
        </section>
        {carded && (
          <LiveDetails
            // A group's records are read again for another group: its reads start afresh.
            key={
              shown.kind === 'group'
                ? `g:${shown.key}`
                : shown.kind === 'participant'
                  ? `p:${shown.name}`
                  : 'hive'
            }
            input={input}
            version={list}
            floating={!wide}
            onPick={onPick}
            {...(closable ? { onClose: close } : {})}
          />
        )}
      </div>
    </div>
  );
}
