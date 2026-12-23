// Live in normal mode (V117c, decisions 1218–1225, 1238–1246; V119): take A, the spine, at `/live`,
// key `l`, second in the sidebar. Nucleus, You and the landing on one line, each open workspace a
// card with its steps Plan, Work, Review and Merge — under the line what waits for you, over it the
// rest — and the hand-offs between them as wires: V117b's `normal` part, in this page's words
// (`normal-live-words.ts`). Drawn by Live's engine with normal mode's spec (`normal-live-spec.ts`);
// Hive's page is `live/LivePage.tsx`, and `live/LiveRoute.tsx` picks one by mode.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NormalShared, NormalStation, WorkspaceSummary } from '@symbiote/core';
import { liveWiresAt } from '../live/live-age.js';
import { routeHover } from '../live/live-hand-offs.js';
import type { LiveLayout } from '../live/live-layout.js';
import type { LiveGroupIn, LiveGroupWords, LiveHover } from '../live/live-spec.js';
import { LiveFrame } from '../live/LiveFrame.js';
import { usePhaseNow } from '../live/usePhaseNow.js';
import { useShell } from '../shell/shell-context.js';
import { PlusIcon } from '../ui/icons.js';
import { Nothing } from '../ui/Nothing.js';
import { tip } from '../ui/tip.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import {
  normalGroups,
  normalGroupWords,
  normalLine,
  normalParticipants,
  normalWiresDrawn,
  type NormalLiveIn,
} from './normal-groups.js';
import { NORMAL_LIVE } from './normal-live-spec.js';
import { endNames, stationHover, wireIn } from './normal-live-words.js';
import { NormalLiveDetails } from './NormalLiveDetails.js';
import { useNormalLive, useStreamless } from './useNormalLive.js';

const NO_WORKSPACES: readonly WorkspaceSummary[] = [];
const NO_LEAVES: readonly string[] = [];

/** The browser's local midnight before `now`: today's landings. */
const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0);

export function NormalLivePage() {
  const shell = useShell();
  const normal = useNormalLive();
  const streamless = useStreamless();
  const { list, reviews, merges, nucleus } = useWorkspaces();
  // Laid out once its parts are read: a layout of no group would give the tab's kept places away.
  const ready = list !== null && (normal !== null || streamless);
  const workspaces = list?.workspaces ?? NO_WORKSPACES;
  const mergeList = useMemo(() => merges?.merges ?? [], [merges]);

  const [leaves, setLeaves] = useState<readonly string[]>(NO_LEAVES);
  const allWires = useMemo(() => {
    const base: NormalLiveIn = {
      workspaces,
      reviews: reviews?.reviews ?? [],
      merges: mergeList,
      normal,
      nucleus,
      now: Date.now(),
      today: midnight(Date.now()),
    };
    return normalWiresDrawn(base).map((w) => wireIn(w, mergeList));
  }, [workspaces, reviews, mergeList, normal, nucleus]);
  const now = usePhaseNow(normal, allWires, leaves);
  const live = useMemo<NormalLiveIn>(
    () => ({
      workspaces,
      reviews: reviews?.reviews ?? [],
      merges: mergeList,
      normal,
      nucleus,
      now,
      today: midnight(now),
    }),
    [workspaces, reviews, mergeList, normal, nucleus, now],
  );
  const wires = useMemo(() => liveWiresAt(allWires, now), [allWires, now]);

  // The same groups keep the same array: the layout runs only when one comes, goes or changes side.
  const groupsKey = JSON.stringify(normalGroups(live));
  const groups = useMemo(() => JSON.parse(groupsKey) as LiveGroupIn[], [groupsKey]);
  const leavesKey = groups.flatMap((g) => (g.leaves ? [g.leaves] : [])).join(' ');
  useEffect(() => setLeaves(leavesKey ? leavesKey.split(' ') : NO_LEAVES), [leavesKey]);

  const groupWords = useMemo(() => {
    const out: Record<string, LiveGroupWords<NormalStation>> = {};
    for (const g of groups) out[g.key] = normalGroupWords(live, g.key);
    return out;
  }, [groups, live]);
  const participants = useMemo(() => normalParticipants(live), [live]);
  const line = useMemo(() => normalLine(live), [live]);

  // The hover card's words, from what is drawn: a step's group, a route's wires.
  const hover = useCallback(
    (what: LiveHover<NormalStation>, layout: LiveLayout<NormalShared, NormalStation>) => {
      if (what.kind === 'station') return stationHover(groupWords[what.key], what.station);
      const route = layout.routes.find((r) => r.key === what.key);
      return route ? routeHover(route.wires, wires, endNames(participants)) : null;
    },
    [groupWords, wires, participants],
  );

  const start = (
    <button
      type="button"
      className="button secondary"
      {...tip('New Workspace', { keys: 'n' })}
      onClick={() => shell?.startWorkspace()}
    >
      <PlusIcon />
      New Workspace
    </button>
  );
  return (
    <LiveFrame
      spec={NORMAL_LIVE}
      label="Your workspaces"
      {...(ready ? { line } : { reading: 'Reading your workspaces…' })}
      actions={start}
      groups={groups}
      wires={wires}
      now={now}
      groupWords={groupWords}
      participants={participants}
      heard={normal !== null}
      hover={hover}
      nothing={
        <Nothing title="No Open Workspaces">
          <p>The next one you start stands here, with its steps.</p>
        </Nothing>
      }
      details={({ pick, ...at }) => (
        <NormalLiveDetails
          {...at}
          input={{ pick, live, groupWords, participants, wires }}
          version={list}
        />
      )}
    />
  );
}
