// Live in normal mode (V117c, decisions 1218–1225, 1238–1246): take A, the spine, at `/live`, key
// `l`, second in the sidenav. Nucleus · You · Landing on one line, each open workspace a group in a
// slot of its own with its loop Plan · Work · Review · Merge, and the hand-offs between them as
// wires: V117b's `normal` part, in this page's words (`normal-live-words.ts`). Drawn by Live's
// engine with normal mode's spec (`normal-live-spec.ts`); Hive's page is `live/LivePage.tsx`, and
// `live/LiveRoute.tsx` picks one by mode. As Hive's page: the clock moves on when the part changes
// and at each wire's next phase (1165); a click picks, the details card says what it said last
// (1174), beside the canvas from 2,000 px, over it narrower (1175); the pick and the view are kept
// in the tab, under this page's own keys (1239).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { NormalShared, NormalStation, WorkspaceSummary } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import { OrbitIcon, PlusIcon } from '../ui/icons.js';
import { keyIsTaken } from '../ui/keys.js';
import { Loading } from '../ui/Loading.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { liveWiresAt, nextChangeIn } from '../live/live-age.js';
import { LiveCanvas } from '../live/LiveCanvas.js';
import type { LiveLayout } from '../live/live-layout.js';
import { CORE_PICK, pickDrawn, readLiveView, writeLiveView } from '../live/live-pick.js';
import type { LiveGroupIn, LiveGroupWords, LiveHover, LiveJumpIn } from '../live/live-spec.js';
import type { NormalJump } from './normal-card.js';
import {
  normalFigures,
  normalGroups,
  normalGroupWords,
  normalParticipants,
  normalWiresDrawn,
  type NormalLiveIn,
} from './normal-groups.js';
import { NORMAL_LIVE, type NormalPick } from './normal-live-spec.js';
import { routeHover, stationHover, wireIn, type NormalWireIn } from './normal-live-words.js';
import { NormalLiveDetails } from './NormalLiveDetails.js';
import { useNormalLive, useStreamless } from './useNormalLive.js';

const NO_WORKSPACES: readonly WorkspaceSummary[] = [];
const NO_LEAVES: readonly string[] = [];
const STATIONS = NORMAL_LIVE.stations.map((name) => ({ name }));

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

/**
 * The page's clock for the wires and the landed groups: now when the part changes, then at each
 * wire's next phase or a landed group's leaving, whichever comes first.
 */
function usePhaseNow(changed: unknown, wires: readonly NormalWireIn[], leaves: readonly string[]) {
  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState(changed);
  if (seen !== changed) {
    setSeen(changed);
    setNow(Date.now());
  }
  useEffect(() => {
    const next = nextChangeIn(wires, leaves, now);
    if (next === null) return;
    const timer = setTimeout(() => setNow(Date.now()), next + 20);
    return () => clearTimeout(timer);
  }, [wires, leaves, now]);
  return now;
}

/** The browser's local midnight before `now`: today's landings. */
const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0);

/** The head's three figures, as Hive's strip draws them. */
function Figures({ figures }: { figures: ReturnType<typeof normalFigures> }) {
  const rows = [
    { name: 'Working', value: figures.working },
    { name: 'Your turn', value: figures.yourTurn, tone: figures.yourTurn ? 'you' : undefined },
    { name: 'Merging', value: figures.merging },
  ];
  return (
    <dl className="live-figures" aria-label="Your workspaces' figures">
      {rows.map((f) => (
        <div key={f.name} className="live-figure" {...(f.tone ? { 'data-tone': f.tone } : {})}>
          <dt>{f.name}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function NormalLivePage() {
  const shell = useShell();
  const normal = useNormalLive();
  const streamless = useStreamless();
  const state = useWorkspaces();
  const { list, reviews, merges, nucleus } = state;
  // Laid out once its parts are read: a layout of no group would give the tab's kept slots away.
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

  // The same groups keep the same array: the layout runs only when one comes or goes.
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
  const figures = useMemo(() => normalFigures(live), [live]);

  // The pick, kept in the tab with the view; while it is not drawn, You's.
  const wide = useWide();
  const [pick, setPick] = useState<NormalPick>(
    () => readLiveView<Exclude<NormalShared, 'you'>, NormalStation>(NORMAL_LIVE)?.pick ?? CORE_PICK,
  );
  const onPick = useCallback((next: NormalPick) => {
    setPick(next);
    const view = readLiveView(NORMAL_LIVE)?.view;
    writeLiveView(NORMAL_LIVE, { pick: next, ...(view ? { view } : {}) });
  }, []);
  const shown = useMemo(
    () =>
      pickDrawn(
        pick,
        groups.map((g) => ({ key: g.key, stations: STATIONS })),
      ),
    [pick, groups],
  );
  const carded = ready && (wide || shown.kind !== 'core');
  const closable = !wide || shown.kind !== 'core';
  const close = useCallback(() => onPick(CORE_PICK), [onPick]);
  const cardInput = useMemo(
    () => ({ pick: shown, live, groupWords, wires }),
    [shown, live, groupWords, wires],
  );

  // The card's jumps as drawn: ↵ and o open them through the engine's keys; r is this page's.
  const jumps = useRef<readonly LiveJumpIn[]>([]);
  const drawnJumps = useRef<readonly NormalJump[]>([]);
  const onJumps = useCallback((drawn: readonly NormalJump[]) => {
    drawnJumps.current = drawn;
    jumps.current = drawn;
  }, []);
  // `r`: the picked workspace's review, a page of its own, loaded anew (outside the shell).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'r' || keyIsTaken(event)) return;
      if (event.target instanceof Element && event.target.closest('.sidenav')) return;
      const review = drawnJumps.current.find((j) => j.kind === 'review');
      if (!review) return;
      event.preventDefault();
      window.location.assign(review.href);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The hover card's words, from what is drawn: a station's group, a route's wires.
  const hover = useCallback(
    (what: LiveHover<NormalStation>, layout: LiveLayout<NormalShared, NormalStation>) => {
      if (what.kind === 'station') {
        const created = workspaces.find((w) => w.branch === what.key)?.created;
        const words = groupWords[what.key];
        return stationHover({
          ...(words ? { words } : {}),
          station: what.station,
          ...(created ? { created } : {}),
        });
      }
      const route = layout.routes.find((r) => r.key === what.key);
      return route ? routeHover(route.wires, wires) : null;
    },
    [workspaces, groupWords, wires],
  );

  const into = mergeList.at(-1)?.into ?? 'main';
  return (
    <div className="live normal-live">
      <PageHead
        className="live-head"
        icon={<OrbitIcon />}
        title="Live"
        line={
          <span className="live-head-line">
            <span>
              You start, answer and approve; the merge queue lands in{' '}
              <span className="mono">{into}</span>
            </span>
          </span>
        }
        actions={
          <>
            <Figures figures={figures} />
            <button
              type="button"
              className="button primary"
              {...tip('Start a workspace', { keys: 'n' })}
              onClick={() => shell?.startWorkspace()}
            >
              <PlusIcon />
              New workspace
            </button>
          </>
        }
      />
      <div className="live-body">
        <section className="live-card" aria-label="Your workspaces">
          {ready && groups.length === 0 && (
            <div className="live-off normal-live-empty" role="note">
              <b>No workspace open.</b>
              <span>New workspace starts one; it shows here with its loop.</span>
            </div>
          )}
          {ready ? (
            <LiveCanvas
              spec={NORMAL_LIVE}
              groups={groups}
              wires={wires}
              now={now}
              groupWords={groupWords}
              participants={participants}
              heard={normal !== null}
              hover={hover}
              picked={carded ? shown : null}
              current={shown}
              onPick={onPick}
              jumps={jumps}
              idle={null}
            />
          ) : (
            <div className="live-reading">
              <Loading>Reading your workspaces</Loading>
            </div>
          )}
        </section>
        {carded && (
          <NormalLiveDetails
            key={
              shown.kind === 'group'
                ? `g:${shown.key}`
                : shown.kind === 'participant'
                  ? `p:${shown.name}`
                  : 'you'
            }
            input={cardInput}
            version={list}
            floating={!wide}
            onPick={onPick}
            onJumps={onJumps}
            {...(closable ? { onClose: close } : {})}
          />
        )}
      </div>
    </div>
  );
}
