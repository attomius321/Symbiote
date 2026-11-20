// Live (V112), Hive's working groups as a graph: who talks to whom now, at `/live`, key `l`, second
// in the sidenav (V112e, decision 1178). What it draws comes from the stream: the `workspaces`
// part's Hive workspaces and the `hive` part's queue and wires (`live-groups.ts`), in the words of
// `live-words.ts`. The page ages the wires by its own clock (decision 1165): the clock moves on when
// the part changes, when a wire's phase does and when a landed group leaves (1181), never on a
// timer of its own between those. V112d: a click picks a group, a station, a participant or Hive
// (decision 1173), and the details card says what it said last (1174): beside the canvas in a
// window 2000 px or wider, always there; narrower, over the canvas while something else is picked.
// Its place never changes the canvas's size, so a pick lays nothing out (1175). V112e: the head's
// line and Hive's figures (1180); with Hive off, a strip on the canvas's card and Turn on Hive
// (1182); the keys (1179, in the canvas).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type {
  HiveLandingSetting,
  HiveState,
  LiveShared,
  LiveStation,
  LiveWire,
  WorkspaceSummary,
} from '@symbiote/core';
import { hiveFigures } from '../overview/hive-overview.js';
import { useDay } from '../overview/useDay.js';
import { TurnOnHive } from '../settings/TurnOnHive.js';
import { useHive } from '../shell/hive.js';
import { useShell } from '../shell/shell-context.js';
import { getJson } from '../ui/http.js';
import { PageHead } from '../ui/PageHead.js';
import { OrbitIcon, PlusIcon, PowerIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { liveWiresAt, nextChangeIn } from './live-age.js';
import type { LiveJump } from './live-card.js';
import { liveFigures, liveHeadLine, type LiveFigure } from './live-figures.js';
import { liveGroups, type LiveGroupIn } from './live-groups.js';
import { groupWords, liveParticipants, type LiveGroupWords } from './live-words.js';
import {
  HIVE_LIVE,
  HIVE_PICK,
  readLiveView,
  writeLiveView,
  type LivePick,
} from './hive-live-spec.js';
import { routeHover, stationHover, type LiveHover } from './live-hover.js';
import type { LiveLayout } from './live-layout.js';
import { pickDrawn } from './live-pick.js';
import { LiveCanvas } from './LiveCanvas.js';
import { LiveDetails } from './LiveDetails.js';
import { useLiveHive, useStreamless } from './useLive.js';
import { Loading } from '../ui/Loading.js';

const NONE: readonly LiveWire[] = [];
const NO_WORKSPACES: readonly WorkspaceSummary[] = [];
const NO_LEAVES: readonly string[] = [];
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

/**
 * The page's clock for the wires and the landed groups: now when the part changes, then at each
 * wire's next phase or a landed group's leaving, whichever comes first (`leaves`).
 */
function usePhaseNow(wires: readonly LiveWire[], leaves: readonly string[]): number {
  const [now, setNow] = useState(() => Date.now());
  const [seen, setSeen] = useState(wires);
  if (seen !== wires) {
    setSeen(wires);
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

/**
 * What the head's line reads once (and again at a change of mode): since when Hive is on, and how
 * it lands. Settings changes them; the Overview reads the same.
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

/** The head's figures (decision 1180), as the design's strip draws them. */
function Figures({ figures }: { figures: readonly LiveFigure[] }) {
  return (
    <dl className="live-figures" aria-label="Hive's figures">
      {figures.map((f) => (
        <div key={f.name} className="live-figure" {...(f.tone ? { 'data-tone': f.tone } : {})}>
          <dt>{f.name}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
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
  // Laid out once its parts are read: a layout of no group would give the tab's kept slots away.
  const ready = list !== null && (hive !== null || streamless);
  const [leaves, setLeaves] = useState<readonly string[]>(NO_LEAVES);
  const now = usePhaseNow(hive?.wires ?? NONE, leaves);
  const wires = useMemo(() => liveWiresAt(hive?.wires ?? NONE, now), [hive, now]);

  const found = useMemo(
    () => liveGroups(list?.workspaces, reviews, hive, now),
    [list, reviews, hive, now],
  );
  // The same groups keep the same array: the layout runs only when one comes or goes.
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

  // The head (decision 1180): Hive's figures from the Overview's day read and the groups drawn.
  const workspaces = list?.workspaces ?? NO_WORKSPACES;
  const { day, today } = useDay(state);
  const counted = useMemo(() => hiveFigures(workspaces, day, today), [workspaces, day, today]);
  const figures = useMemo(() => {
    const words = Object.values(groupWordsByKey);
    const pause = hive?.limits.pause;
    return liveFigures({
      hive: !on ? 'off' : pause && pause.reason !== 'trust' ? 'paused' : 'on',
      inFlight: on ? counted.inFlight.count : words.filter((w) => w.look === 'off').length,
      yourTurn: words.filter((w) => w.status.tone === 'you').length,
      stopped: words.filter((w) => w.look === 'stopped').length,
      issuesWaiting: hive?.queue?.entries.length ?? 0,
      landedToday: counted.landed.today,
      spentToday: counted.spend.today,
    });
  }, [groupWordsByKey, hive, on, counted]);
  const head = useHiveHead(on);
  const line = liveHeadLine({
    on,
    ...(head.since ? { since: head.since } : {}),
    ...(day?.into ? { into: day.into } : {}),
    ...(head.by ? { by: head.by } : {}),
    budget: hive?.limits.budget ?? null,
    ...(hive?.watch.on && hive.queue
      ? { watch: { label: hive.queue.label, every: hive.watch.every } }
      : {}),
  });
  const [error, setError] = useState<string | null>(null);
  // Hive on, nothing drawn: slot 1 says what starts a group, the label watched named (proof 01).
  const empty = on && groups.length === 0;
  const watched = hive?.watch.on ? hive.queue?.label : undefined;
  const idle = useMemo(
    () => (empty ? (watched ? { label: watched } : {}) : null),
    [empty, watched],
  );

  const participants = useMemo(
    () =>
      liveParticipants({
        workspaces,
        hive,
        merges,
        nucleus,
        groups,
        now,
        // `main`'s stars: the landings the head counts (decision 1181).
        landedToday: counted.landed.today,
      }),
    [workspaces, hive, merges, nucleus, groups, now, counted.landed.today],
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
  const carded = ready && (wide || shown.kind !== HIVE_PICK.kind);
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
  const closable = !wide || shown.kind !== HIVE_PICK.kind;
  const close = useCallback(() => onPick(HIVE_PICK), [onPick]);
  // The card's jumps as drawn: the keys open them (1179).
  const jumps = useRef<readonly LiveJump[]>([]);
  const onJumps = useCallback((drawn: readonly LiveJump[]) => {
    jumps.current = drawn;
  }, []);

  // The hover card's words (V112d, decision 1176), from what is drawn: a station's group, a route's
  // wires. A hover reads nothing.
  const hover = useCallback(
    (what: LiveHover, layout: LiveLayout<LiveShared, LiveStation>) => {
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
      return route ? routeHover(route, wires) : null;
    },
    [workspaces, groupWordsByKey, wires],
  );

  return (
    <div className="live">
      <PageHead
        className="live-head"
        icon={<OrbitIcon />}
        title="Live"
        line={
          <span className="live-head-line">
            {line.map((part, i) => (
              <span key={i}>{part}</span>
            ))}
          </span>
        }
        actions={
          <>
            <Figures figures={figures} />
            {on ? (
              <button
                type="button"
                className="button primary"
                {...tip('Start a workspace: Hive drives it', { keys: 'n' })}
                onClick={() => shell?.startWorkspace()}
              >
                <PlusIcon />
                New goal
              </button>
            ) : (
              <TurnOnHive label="Turn on Hive" onError={setError} />
            )}
          </>
        }
      />
      {error && (
        <p className="live-error error" role="alert">
          {error}
        </p>
      )}
      <div className="live-body">
        <section className="live-card" aria-label="Hive’s working groups">
          {/* Hive off (decision 1182): the page stays, and says so over the canvas. */}
          {!on && ready && (
            <div className="live-off" role="note">
              <PowerIcon />
              <b>Hive is off.</b>
              <span>Each group keeps its step; Turn on Hive goes on from it.</span>
            </div>
          )}
          {ready ? (
            <LiveCanvas
              spec={HIVE_LIVE}
              groups={groups}
              wires={wires}
              now={now}
              groupWords={groupWordsByKey}
              participants={participants}
              heard={hive !== null}
              hover={hover}
              picked={carded ? shown : null}
              current={shown}
              onPick={onPick}
              jumps={jumps}
              idle={idle}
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
            onJumps={onJumps}
            {...(closable ? { onClose: close } : {})}
          />
        )}
      </div>
    </div>
  );
}
