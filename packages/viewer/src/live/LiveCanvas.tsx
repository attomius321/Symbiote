// Live's canvas (V112c): React Flow at V112b's positions, nothing laid out by React Flow. The layout
// runs here, on the main thread (decision 1159): when the groups, the wires drawn or the canvas's
// width change, never on the clock's tick, a pick or a hover; it takes back the last layout's
// `kept`, which the tab keeps for a reload (1169). The first view fits both rows and the spine
// (1168), or is the view the tab kept at this size (V112d, 1173). A wire the page is told of after
// its first paint pulses once (1166). A click picks (V112d): a pick and a hover change the picked
// nodes' and the lit edge's classes only (1175); a hover shows its card in the canvas's box (1176).
// V112e: Live's keys (1179, `useLiveKeys.ts`) and their hints in the foot, which sheds them as the
// canvas narrows (1183); Hive on with no group, a free slot says what starts one (proof 01).
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type Node,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type {
  LiveShared,
  LiveStation as LiveStationName,
  LiveWire,
  WorkspaceSummary,
} from '@symbiote/core';
import { useTheme } from '../shell/theme.js';
import { useTextSize } from '../shell/text-size.js';
import { Help } from '../ui/Help.js';
import { FitIcon, MinusIcon, PlusIcon } from '../ui/icons.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { livePhase } from './live-age.js';
import { liveEdges, liveNodes, participantTones } from './live-flow.js';
import type { LiveGroupIn } from './live-groups.js';
import { LARGE_ABOVE, liveLayout, type LiveKept, type LiveLayout } from './live-layout.js';
import { liveFrame, liveView, readKept, writeKept } from './live-view.js';
import type { LiveGroupWords, LiveParticipantWords } from './live-words.js';
import { LIVE_NODE_TYPES } from './LiveNodes.js';
import type { LiveJump } from './live-card.js';
import { useLiveKeys } from './useLiveKeys.js';
import {
  LIVE_EDGE_TYPES,
  LiveChipActions,
  LivePulses,
  pulseMs,
  type LiveChipEvents,
} from './LiveWire.js';
import { routeHover, stationHover, type LiveHover } from './live-hover.js';
import {
  HIVE_PICK,
  decorateLive,
  keptViewport,
  pickOfNode,
  pickOfRoute,
  readLiveView,
  writeLiveView,
  type LivePick,
} from './live-pick.js';
import { LiveHoverCardView, type LiveAnchor } from './LiveHover.js';

export interface LiveCanvasProps {
  groups: readonly LiveGroupIn[];
  /** The wires drawn: the `hive` part's, aged by the page's clock (`now`). */
  wires: readonly LiveWire[];
  now: number;
  groupWords: Readonly<Record<string, LiveGroupWords>>;
  participants: Readonly<Record<LiveShared, LiveParticipantWords>>;
  /** The stream sent the `hive` part: its wires from now on are news, and pulse. */
  heard: boolean;
  /** The groups' workspaces: a station's hover card. */
  workspaces: readonly WorkspaceSummary[];
  /** What the pick marks; null: nothing marked. */
  picked: LivePick | null;
  /** What is picked, marked or not: the keys move from it. */
  current: LivePick;
  onPick: (pick: LivePick) => void;
  /** The card's jumps as drawn, for the keys that open them. */
  jumps: RefObject<readonly LiveJump[]>;
  /** Hive on with no group drawn: a free slot says what starts one, and the label watched. */
  idle: { label?: string } | null;
}

const PRO_OPTIONS = { hideAttribution: true };
const CAPTION: Record<ReturnType<typeof useTextSize>, number> = {
  compact: 12,
  default: 13,
  large: 14,
};

/** The canvas's size, as its box is now; null before it is measured. */
function useSize(box: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      setSize((was) =>
        was && was.width === width && was.height === height ? was : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [box]);
  return size;
}

/** What the layout takes back: the last one's at the same scale, its slots at another (1169). */
function keptFor(
  last: { scale: LiveLayout['scale']; kept: LiveKept } | null,
  scale: LiveLayout['scale'],
) {
  if (!last) return readKept(scale);
  return last.scale === scale ? last.kept : { slots: last.kept.slots, routes: {} };
}

/** The canvas: see the file's head. */
export function LiveCanvas(props: LiveCanvasProps) {
  const box = useRef<HTMLDivElement>(null);
  const size = useSize(box);
  return (
    <ReactFlowProvider>
      <div className="live-stage" ref={box}>
        {size && box.current && (
          <Canvas {...props} width={size.width} height={size.height} stage={box.current} />
        )}
      </div>
      <LiveFoot width={size?.width} height={size?.height} />
    </ReactFlowProvider>
  );
}

/** What the pointer is over, and the box its card is placed by. */
interface Hovered {
  what: LiveHover;
  anchor: LiveAnchor;
}
const boxOf = (r: DOMRect): LiveAnchor => ({
  left: r.left,
  top: r.top,
  right: r.right,
  bottom: r.bottom,
});

function Canvas({
  groups,
  wires,
  now,
  groupWords,
  participants,
  heard,
  workspaces,
  picked,
  current,
  onPick,
  jumps,
  idle,
  width,
  height,
  stage,
}: LiveCanvasProps & { width: number; height: number; stage: HTMLDivElement }) {
  const theme = useTheme();
  const caption = CAPTION[useTextSize()];
  const { setViewport } = useReactFlow();
  const last = useRef<{ scale: LiveLayout['scale']; kept: LiveKept } | null>(null);
  // The layout's input, as a key: a wire's words or a group's state change nothing it places.
  const placing = wires
    .map((w) => `${w.id}|${w.from}|${w.to}|${w.at}|${w.holds ? 1 : 0}`)
    .join('\n');
  const groupsKey = JSON.stringify(groups);
  const layout = useMemo(
    () => {
      const scale = width > LARGE_ABOVE ? 'large' : 'small';
      const started = performance.now();
      const laid = liveLayout({ width, groups, wires }, keptFor(last.current, scale));
      // In the browser's performance timeline: a pick or a hover lays nothing out (1159, 1175).
      performance.measure('live layout', { start: started });
      return laid;
    },
    // `placing` and `groupsKey` stand for `wires` and `groups`: what moves a route or a slot.
    [width, groupsKey, placing],
  );
  useEffect(() => {
    last.current = { scale: layout.scale, kept: layout.kept };
    writeKept(layout.scale, layout.kept);
    // How many layouts the canvas ran, on its box: the e2e test's count, whose clock is a fake
    // one and keeps no performance entry. Written outside React: nothing is drawn again for it.
    stage.dataset.layouts = String(Number(stage.dataset.layouts ?? 0) + 1);
  }, [layout, stage]);

  const tones = useMemo(() => participantTones(wires, now), [wires, now]);
  const drawnNodes = useMemo(() => {
    const nodes = liveNodes(layout, groupWords, participants, tones) as Node[];
    if (!idle) return nodes;
    // Slot 1, as the first group would take it: laid out apart, so nothing it places is kept.
    const first = liveLayout({ width, groups: [{ key: '#free' }], wires: [] }).groups[0];
    return first
      ? [
          ...nodes,
          {
            id: 'free',
            type: 'live-free',
            position: { x: first.x, y: first.y },
            width: first.width,
            height: first.height,
            measured: { width: first.width, height: first.height },
            data: idle,
            selectable: false,
          },
        ]
      : nodes;
  }, [layout, groupWords, participants, tones, idle, width]);
  const drawnEdges = useMemo(
    () => liveEdges(layout, wires, now, caption).map((e) => ({ ...e, zIndex: 1 })) as Edge[],
    [layout, wires, now, caption],
  );
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const lit = hovered?.what.kind === 'route' ? hovered.what.key : null;
  // The marks (1175): only the picked nodes and the lit edge are new objects.
  const nodes = useMemo(
    () => decorateLive(drawnNodes, [], picked, null).nodes,
    [drawnNodes, picked],
  );
  // The lit route drawn over the others (a layer of its own), as its trace is.
  const edges = useMemo(
    () =>
      decorateLive([], drawnEdges, null, lit).edges.map((e) =>
        e.className === 'live-lit' ? { ...e, zIndex: 2 } : e,
      ),
    [drawnEdges, lit],
  );

  // The first view, and again when the canvas is resized (1168): never on a part's change. The
  // view the tab kept at this size comes back first (1173).
  const [kept] = useState(() => keptViewport(readLiveView(), width, height));
  const first = useRef(kept ?? liveView(liveFrame(width), width, height));
  const restored = useRef(kept !== null);
  useEffect(() => {
    if (restored.current) {
      restored.current = false;
      return;
    }
    void setViewport(liveView(liveFrame(width), width, height));
  }, [width, height, setViewport]);
  const onMoveEnd = useCallback(
    (_event: unknown, view: { x: number; y: number; zoom: number }) => {
      const stored = readLiveView();
      writeLiveView({ pick: stored?.pick ?? HIVE_PICK, view: { ...view, width, height } });
    },
    [width, height],
  );

  // Picks and hovers: the routes by key, read by handlers that keep their identity.
  const routes = useRef(new Map<string, (typeof layout.routes)[number]>());
  routes.current = new Map(layout.routes.map((r) => [r.key, r]));
  const pick = useRef(onPick);
  pick.current = onPick;
  const onNodeClick = useCallback((_e: ReactMouseEvent, node: Node) => {
    pick.current(pickOfNode(node.id));
  }, []);
  const onPaneClick = useCallback(() => pick.current(HIVE_PICK), []);
  const pickRoute = useCallback((key: string) => {
    const route = routes.current.get(key);
    if (route) pick.current(pickOfRoute(route));
  }, []);
  const onEdgeClick = useCallback(
    (_e: ReactMouseEvent, edge: Edge) => pickRoute(edge.id.slice(2)),
    [pickRoute],
  );
  const onNodeMouseEnter = useCallback((event: ReactMouseEvent, node: Node) => {
    if (node.type !== 'live-station') return;
    const at = node.id.lastIndexOf(':');
    setHovered({
      what: {
        kind: 'station',
        key: node.id.slice(2, at),
        station: node.id.slice(at + 1) as LiveStationName,
      },
      anchor: boxOf(event.currentTarget.getBoundingClientRect()),
    });
  }, []);
  const onNodeMouseLeave = useCallback((_e: ReactMouseEvent, node: Node) => {
    setHovered((was) =>
      was?.what.kind === 'station' && node.id === `s:${was.what.key}:${was.what.station}`
        ? null
        : was,
    );
  }, []);
  const onEdgeMouseEnter = useCallback((event: ReactMouseEvent, edge: Edge) => {
    if (
      !edge.id.startsWith('r:') ||
      (edge.data as { kind?: string } | undefined)?.kind === 'tether'
    )
      return;
    const { clientX: x, clientY: y } = event;
    setHovered({
      what: { kind: 'route', key: edge.id.slice(2) },
      anchor: { left: x, top: y - 8, right: x, bottom: y + 8 },
    });
  }, []);
  const leaveRoute = useCallback((key: string) => {
    setHovered((was) => (was?.what.kind === 'route' && was.what.key === key ? null : was));
  }, []);
  const onEdgeMouseLeave = useCallback(
    (_e: ReactMouseEvent, edge: Edge) => leaveRoute(edge.id.slice(2)),
    [leaveRoute],
  );
  const onMoveStart = useCallback(() => setHovered(null), []);
  const chipActions = useMemo<LiveChipEvents>(
    () => ({
      enter: (key, box) => setHovered({ what: { kind: 'route', key }, anchor: boxOf(box) }),
      leave: leaveRoute,
      pick: pickRoute,
    }),
    [leaveRoute, pickRoute],
  );

  // The hover card's words, from what is drawn: a station's group, a route's wires.
  const card = useMemo(() => {
    if (!hovered) return null;
    const what = hovered.what;
    if (what.kind === 'station') {
      const workspace = workspaces.find((w) => w.branch === what.key && w.hive);
      const words = groupWords[what.key];
      return stationHover({
        ...(workspace ? { workspace } : {}),
        ...(words ? { words } : {}),
        station: what.station,
        now: Date.now(),
      });
    }
    const route = layout.routes.find((r) => r.key === what.key);
    return route ? routeHover(route, wires) : null;
  }, [hovered, workspaces, groupWords, layout, wires]);

  const pulsing = usePulses(wires, now, layout, heard);
  useLiveKeys({ layout, groupWords, tones, current, onPick, jumps, width, height });

  return (
    <LivePulses.Provider value={pulsing}>
      <LiveChipActions.Provider value={chipActions}>
        <ReactFlow
          className="live-flow"
          nodes={nodes}
          edges={edges}
          nodeTypes={LIVE_NODE_TYPES}
          edgeTypes={LIVE_EDGE_TYPES}
          defaultViewport={first.current}
          minZoom={0.25}
          maxZoom={2}
          colorMode={theme}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          proOptions={PRO_OPTIONS}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onEdgeClick={onEdgeClick}
          onNodeMouseEnter={onNodeMouseEnter}
          onNodeMouseLeave={onNodeMouseLeave}
          onEdgeMouseEnter={onEdgeMouseEnter}
          onEdgeMouseLeave={onEdgeMouseLeave}
          onMoveStart={onMoveStart}
          onMoveEnd={onMoveEnd}
        >
          <Background gap={24} />
        </ReactFlow>
        {hovered && card && <LiveHoverCardView card={card} anchor={hovered.anchor} stage={stage} />}
      </LiveChipActions.Provider>
    </LivePulses.Provider>
  );
}

/**
 * The wires pulsing now (1166): each wire the page is told of after its first paint while bright,
 * for as long as its pulse runs. The wires drawn at the first paint never pulse.
 */
function usePulses(
  wires: readonly LiveWire[],
  now: number,
  layout: LiveLayout,
  heard: boolean,
): ReadonlySet<string> {
  const seen = useRef<Set<string> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [pulsing, setPulsing] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!heard) return;
    if (!seen.current) {
      seen.current = new Set(wires.map((w) => w.id));
      return;
    }
    const known = seen.current;
    const fresh = wires.filter((w) => !known.has(w.id));
    for (const w of fresh) known.add(w.id);
    const pulse = fresh.filter((w) => livePhase(w, now) === 'bright').map((w) => w.id);
    if (pulse.length === 0) return;
    const length = new Map(layout.routes.flatMap((r) => r.wires.map((id) => [id, r.length])));
    const longest = Math.max(...pulse.map((id) => pulseMs(length.get(id) ?? 0)));
    setPulsing((was) => new Set([...was, ...pulse]));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setPulsing((was) => new Set([...was].filter((id) => !pulse.includes(id))));
    }, longest + 100);
    timers.current.add(timer);
  }, [wires, now, layout, heard]);
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running) clearTimeout(timer);
    };
  }, []);
  return pulsing;
}

const LEGEND: { tone: 'run' | 'you' | 'ok' | 'error' | 'info'; words: string }[] = [
  { tone: 'run', words: 'the agent’s turn' },
  { tone: 'you', words: 'your turn' },
  { tone: 'ok', words: 'passed, landed' },
  { tone: 'error', words: 'failed, stopped' },
  { tone: 'info', words: 'paused' },
];

/**
 * The keys the foot names (decision 1179), each with how narrow a canvas still shows it: `all`
 * from 1,300 px, `some` from 900 (proof 16b's three), `?` always.
 */
const HINTS: { keys: string[]; words: string; shown: 'all' | 'some' | 'always' }[] = [
  { keys: ['j', 'k'], words: 'a group', shown: 'some' },
  { keys: ['←', '→'], words: 'its stations', shown: 'all' },
  { keys: ['↵'], words: 'its terminal', shown: 'some' },
  { keys: ['r'], words: 'Run tab', shown: 'all' },
  { keys: ['o'], words: 'issue', shown: 'all' },
  { keys: ['y'], words: 'your turn', shown: 'all' },
];

/** Every key, behind the foot's "?" (and `?`). */
const EVERY_KEY: [string, string][] = [
  ['j k', 'the next or previous group'],
  ['← →', "the picked group's stations, then the spine"],
  ['↵', "the picked group's terminal"],
  ['r', 'its Run tab'],
  ['o', 'its issue on the Issues page'],
  ['⇧O', 'its request, or its issue, on the forge'],
  ['y', 'the next thing that waits for you'],
  ['f', 'both rows and the spine in view'],
  ['+ −', 'zoom'],
  ['Esc', 'Hive picked again'],
  ['l', 'Live, from any page'],
  ['?', 'this list'],
];

/** The canvas's foot: what the colours say, Live's keys, and the zoom. */
function LiveFoot({ width, height }: { width: number | undefined; height: number | undefined }) {
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  const most = useStore((s) => s.transform[2] >= s.maxZoom);
  const least = useStore((s) => s.transform[2] <= s.minZoom);
  const fit = () => {
    if (width && height)
      void setViewport(liveView(liveFrame(width), width, height), { duration: 200 });
  };
  const button = (label: string, keys: string, icon: ReactNode, run: () => void, off = false) => (
    <button
      type="button"
      className="icon-button live-zoom-button"
      aria-label={label}
      aria-keyshortcuts={keys === '−' ? '-' : keys}
      {...tip(label, { keys })}
      disabled={off}
      onClick={run}
    >
      {icon}
    </button>
  );
  return (
    <div className="live-foot">
      {LEGEND.map((l) => (
        // Its words in its tip where the canvas is too narrow for them (decision 1183).
        <span key={l.tone} className="live-legend-item" {...tip(l.words)}>
          <StatusLabel tone={l.tone} className="live-legend">
            {l.words}
          </StatusLabel>
        </span>
      ))}
      <span className="live-hints" aria-label="Live's keys">
        {HINTS.map((hint) => (
          <span key={hint.words} className="live-hint" data-shown={hint.shown}>
            {hint.keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
            {hint.words}
          </span>
        ))}
        <span className="live-hint" data-shown="always">
          <Help label="Live's keys">
            <span className="live-keys-help">
              {EVERY_KEY.map(([keys, words]) => (
                <span key={keys}>
                  <b>{keys}</b> {words}
                </span>
              ))}
            </span>
          </Help>
          keys
        </span>
      </span>
      <span className="live-zoom">
        {button('Zoom out', '−', <MinusIcon />, () => void zoomOut({ duration: 150 }), least)}
        <span className="live-zoom-value">{Math.round(zoom * 100)} %</span>
        {button('Zoom in', '+', <PlusIcon />, () => void zoomIn({ duration: 150 }), most)}
        {button('Fit both rows and the spine', 'f', <FitIcon />, fit)}
      </span>
    </div>
  );
}
