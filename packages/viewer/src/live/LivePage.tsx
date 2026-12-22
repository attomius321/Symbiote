// Live (V112), Hive's working groups as a graph: who talks to whom now, at `/live`, key `l`, second
// in the sidebar (V112e, decision 1178). What it draws comes from the stream: the `workspaces`
// part's Hive workspaces and the `hive` part's queue and wires (`live-groups.ts`), in the words of
// `live-words.ts`; its page is the engine's (`LiveFrame.tsx`, V119): the toolbar, the canvas in its
// pane, the details beside it or over it. The page ages the wires by its own clock (decision 1165).
// The toolbar's line has Hive's figures (1180); with Hive off the page stays, its line says so, and
// its button turns Hive on (1182).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  HiveLandingSetting,
  HiveState,
  LiveEnd,
  LiveShared,
  LiveStation,
  WorkspaceSummary,
} from '@symbiote/core';
import { hiveFigures } from '../overview/hive-overview.js';
import { useDay } from '../overview/useDay.js';
import { TurnOnHive } from '../settings/TurnOnHive.js';
import { useHive } from '../shell/hive.js';
import { useShell } from '../shell/shell-context.js';
import { getJson } from '../ui/http.js';
import { PlusIcon } from '../ui/icons.js';
import { Nothing } from '../ui/Nothing.js';
import { tip } from '../ui/tip.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { HIVE_LIVE } from './hive-live-spec.js';
import { liveWiresAt } from './live-age.js';
import { hiveLine, type HiveSet } from './live-figures.js';
import { liveGroups, type LiveGroupIn } from './live-groups.js';
import { routeHover } from './live-hand-offs.js';
import { stationHover } from './live-hover.js';
import type { LiveLayout } from './live-layout.js';
import type { LiveHover, LiveWireIn } from './live-spec.js';
import {
  endNames,
  groupWords,
  liveParticipants,
  wireSaid,
  type LiveGroupWords,
} from './live-words.js';
import { LiveDetails } from './LiveDetails.js';
import { LiveFrame } from './LiveFrame.js';
import { useLiveHive, useStreamless } from './useLive.js';
import { usePhaseNow } from './usePhaseNow.js';

const NONE: readonly LiveWireIn<LiveEnd>[] = [];
const NO_WORKSPACES: readonly WorkspaceSummary[] = [];
const NO_LEAVES: readonly string[] = [];

/**
 * What Hive's details read once (and again at a change of mode): since when Hive is on, and how it
 * lands. Settings changes them; the Overview reads the same.
 */
function useHiveHead(on: boolean): { since?: string; by?: HiveLandingSetting['by'] } {
  const [head, setHead] = useState<{ since?: string; by?: HiveLandingSetting['by'] }>({});
  useEffect(() => {
    let live = true;
    void Promise.all([
      getJson<HiveState>('/api/hive/state').catch(() => null),
      getJson<HiveLandingSetting>('/api/hive/landing').catch(() => null),
    ]).then(([state, landing]) => {
      if (!live) return;
      setHead({
        ...(state?.since ? { since: state.since } : {}),
        ...(landing ? { by: landing.by } : {}),
      });
    });
    return () => {
      live = false;
    };
  }, [on]);
  return head;
}

export function LivePage() {
  const shell = useShell();
  const hive = useLiveHive();
  const streamless = useStreamless();
  const state = useWorkspaces();
  const { list, reviews, merges, nucleus } = state;
  // On or off as the part says, else as the page is (its mode, before the part or without one).
  const pageMode = useHive();
  const on = hive ? hive.on : pageMode;
  // Laid out once its parts are read: a layout of no group would give the tab's kept places away.
  const ready = list !== null && (hive !== null || streamless);
  const [leaves, setLeaves] = useState<readonly string[]>(NO_LEAVES);
  const allWires = useMemo(() => hive?.wires.map(wireSaid) ?? NONE, [hive]);
  const now = usePhaseNow(allWires, allWires, leaves);
  const wires = useMemo(() => liveWiresAt(allWires, now), [allWires, now]);

  const found = useMemo(
    () => liveGroups(list?.workspaces, reviews, hive, now),
    [list, reviews, hive, now],
  );
  // The same groups keep the same array: the layout runs only when one comes, goes or changes side.
  const groupsKey = JSON.stringify(found);
  const groups = useMemo(() => JSON.parse(groupsKey) as LiveGroupIn[], [groupsKey]);
  // When a landed group leaves, the clock moves (decision 1181).
  const leavesKey = groups.flatMap((g) => (g.leaves ? [g.leaves] : [])).join(' ');
  useEffect(() => setLeaves(leavesKey ? leavesKey.split(' ') : NO_LEAVES), [leavesKey]);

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

  // The toolbar's line (decision 1180): the Overview's day read and the groups drawn.
  const workspaces = list?.workspaces ?? NO_WORKSPACES;
  const { day, today } = useDay(state);
  const counted = useMemo(() => hiveFigures(workspaces, day, today), [workspaces, day, today]);
  const line = useMemo(() => {
    const words = Object.values(groupWordsByKey);
    const pause = hive?.limits.pause;
    return hiveLine({
      hive: !on ? 'off' : pause && pause.reason !== 'trust' ? 'paused' : 'on',
      inFlight: on ? counted.inFlight.count : words.filter((w) => w.look === 'off').length,
      yourTurn: words.filter((w) => w.status.tone === 'you').length,
      stopped: words.filter((w) => w.look === 'stopped').length,
      issuesWaiting: hive?.queue?.entries.length ?? 0,
      spentToday: counted.spend.today,
    });
  }, [groupWordsByKey, hive, on, counted]);
  const { since, by } = useHiveHead(on);
  const set = useMemo(
    (): HiveSet => ({
      on,
      ...(since ? { since } : {}),
      ...(day?.into ? { into: day.into } : {}),
      ...(by ? { by } : {}),
      budget: hive?.limits.budget ?? null,
      ...(hive?.watch.on && hive.queue
        ? { watch: { label: hive.queue.label, every: hive.watch.every } }
        : {}),
    }),
    [on, since, day?.into, by, hive],
  );
  const [error, setError] = useState<string | null>(null);

  const participants = useMemo(
    () =>
      liveParticipants({
        workspaces,
        hive,
        merges,
        nucleus,
        inFlight: counted.inFlight.count,
        now,
        // `main`'s line: the landings the Overview counts (decision 1181).
        landedToday: counted.landed.today,
      }),
    [workspaces, hive, merges, nucleus, now, counted],
  );

  // The hover card's words (V112d, decision 1176), from what is drawn: a step's group, a route's
  // wires. A hover reads nothing.
  const hover = useCallback(
    (what: LiveHover<LiveStation>, layout: LiveLayout<LiveShared, LiveStation>) => {
      if (what.kind === 'station') {
        const workspace = workspaces.find((w) => w.branch === what.key && w.hive);
        const words = groupWordsByKey[what.key];
        return stationHover({
          ...(workspace ? { workspace } : {}),
          ...(words ? { words } : {}),
          station: what.station,
          now: Date.now(),
        });
      }
      const route = layout.routes.find((r) => r.key === what.key);
      return route ? routeHover(route.wires, wires, endNames(participants)) : null;
    },
    [workspaces, groupWordsByKey, wires, participants],
  );

  // Hive on, nothing drawn: what starts a group, the label watched named (V112e, proof 01).
  const watched = hive?.watch.on ? hive.queue?.label : undefined;
  return (
    <LiveFrame
      spec={HIVE_LIVE}
      label="Hive’s working groups"
      {...(ready ? { line } : { reading: 'Reading Hive’s working groups' })}
      actions={
        on ? (
          <button
            type="button"
            className="button"
            {...tip('New Goal', { keys: 'n' })}
            onClick={() => shell?.startWorkspace()}
          >
            <PlusIcon />
            New Goal
          </button>
        ) : (
          <TurnOnHive label="Turn On Hive" onError={setError} />
        )
      }
      {...(error
        ? {
            notice: (
              <p className="live-notice error" role="alert">
                {error}
              </p>
            ),
          }
        : {})}
      groups={groups}
      wires={wires}
      now={now}
      groupWords={groupWordsByKey}
      participants={participants}
      heard={hive !== null}
      hover={hover}
      nothing={
        <Nothing title="No workspace of Hive’s open">
          {on && (
            <p>
              {watched
                ? `A new goal, or an issue labelled ${watched}, starts one here.`
                : 'A new goal starts one here.'}
            </p>
          )}
        </Nothing>
      }
      details={({ pick, ...at }) => (
        <LiveDetails
          {...at}
          input={{
            pick,
            groups,
            groupWords: groupWordsByKey,
            participants,
            workspaces,
            hive,
            merges,
            wires,
            now,
            set,
          }}
          version={list}
        />
      )}
    />
  );
}
