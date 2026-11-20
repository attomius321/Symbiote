// Live's canvas (V112c): React Flow at V112b's positions, nothing laid out by React Flow. The layout
// runs here, on the main thread (decision 1159): when the groups, the wires drawn or the canvas's
// width change, never on the clock's tick, a pick or a hover; it takes back the last layout's
// `kept`, which the tab keeps for a reload (1169). The first view fits both rows and the spine
// (1168), or is the view the tab kept at this size (V112d, 1173). A wire the page is told of after
// its first paint pulses once (1166). A click picks (V112d): a pick and a hover change the picked
// nodes' and the lit edge's classes only (1175); a hover shows its card in the canvas's box (1176).
// V112e: Live's keys (1179, `useLiveKeys.ts`) and their hints in the foot, which sheds them as the
// canvas narrows (1183); Hive on with no group, a free slot says what starts one (proof 01).
// V117a (decision 1226): the participants, stations, core and keys are the mode's `spec`, and the
// hover card's words the mode's `hover`: the canvas imports nothing of Hive's.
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
import { useTheme } from '../shell/theme.js';
import { useTextSize } from '../shell/text-size.js';
import { Help } from '../ui/Help.js';
import { FitIcon, MinusIcon, PlusIcon } from '../ui/icons.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { livePhase } from './live-age.js';
import { liveEdges, liveNodes, participantTones } from './live-flow.js';
import { LARGE_ABOVE, liveLayout, type LiveKept, type LiveLayout } from './live-layout.js';
import type {
  LiveGroupIn,
  LiveGroupWords,
  LiveHover,
  LiveHoverCard,
  LiveJumpIn,
  LiveParticipantWords,
  LiveSpec,
  LiveWireIn,
} from './live-spec.js';
import { liveFrame, liveView, readKept, writeKept } from './live-view.js';
import { LIVE_NODE_TYPES, LiveSpecContext } from './LiveNodes.js';
import { useLiveKeys } from './useLiveKeys.js';
import {
  LIVE_EDGE_TYPES,
  LiveChipActions,
  LivePulses,
  pulseMs,
  type LiveChipEvents,
} from './LiveWire.js';
import {
  CORE_PICK,
  decorateLive,
  keptViewport,
  pickOfNode,
  pickOfRoute,
  readLiveView,
  writeLiveView,
  type SpecPick,
} from './live-pick.js';
import { LiveHoverCardView, type LiveAnchor } from './LiveHover.js';

export interface LiveCanvasProps<P extends string, S extends string, C extends P> {
  /** The mode's participants, stations, core and keys (Hive's: `HIVE_LIVE`). */
  spec: LiveSpec<P, S, C>;
  groups: readonly LiveGroupIn[];
  /** The wires drawn: the mode's part's (Hive's `hive`), aged by the page's clock (`now`). */
  wires: readonly LiveWireIn<P | S>[];
  now: number;
  groupWords: Readonly<Record<string, LiveGroupWords<S>>>;
  participants: Readonly<Record<P, LiveParticipantWords>>;
  /** The stream sent the mode's part: its wires from now on are news, and pulse. */
  heard: boolean;
  /** The hover card's words for what the pointer is over; null: no card. */
  hover: (what: LiveHover<S>, layout: LiveLayout<P, S>) => LiveHoverCard<S> | null;
  /** What the pick marks; null: nothing marked. */
  picked: SpecPick<P, S, C> | null;
  /** What is picked, marked or not: the keys move from it. */
  current: SpecPick<P, S, C>;
  onPick: (pick: SpecPick<P, S, C>) => void;
  /** The card's jumps as drawn, for the keys that open them. */
  jumps: RefObject<readonly LiveJumpIn[]>;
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
  spec: Pick<LiveSpec, 'stored'>,
  last: { scale: LiveLayout['scale']; kept: LiveKept } | null,
  scale: LiveLayout['scale'],
) {
  if (!last) return readKept(spec, scale);
  return last.scale === scale ? last.kept : { slots: last.kept.slots, routes: {} };
}

/** The canvas: see the file's head. */
export function LiveCanvas<P extends string, S extends string, C extends P>(
  props: LiveCanvasProps<P, S, C>,
) {
  const box = useRef<HTMLDivElement>(null);
  const size = useSize(box);
  return (
    <ReactFlowProvider>
      <div className="live-stage" ref={box}>
        {size && box.current && (
          <Canvas {...props} width={size.width} height={size.height} stage={box.current} />
        )}
      </div>
      <LiveFoot spec={props.spec} width={size?.width} height={size?.height} />
    </ReactFlowProvider>
  );
}

/** What the pointer is over, and the box its card is placed by. */
interface Hovered<S extends string> {
  what: LiveHover<S>;
  anchor: LiveAnchor;
}
const boxOf = (r: DOMRect): LiveAnchor => ({
  left: r.left,
  top: r.top,
  right: r.right,
  bottom: r.bottom,
});

function Canvas<P extends string, S extends string, C extends P>({
  spec,
  groups,
  wires,
  now,
  groupWords,
  participants,
  heard,
  hover,
  picked,
  current,
  onPick,
  jumps,
  idle,
  width,
  height,
  stage,
}: LiveCanvasProps<P, S, C> & { width: number; height: number; stage: HTMLDivElement }) {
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
      const laid = liveLayout(spec, { width, groups, wires }, keptFor(spec, last.current, scale));
      // In the browser's performance timeline: a pick or a hover lays nothing out (1159, 1175).
      performance.measure('live layout', { start: started });
      return laid;
    },
    // `placing` and `groupsKey` stand for `wires` and `groups`: what moves a route or a slot.
    [spec, width, groupsKey, placing],
  );
  useEffect(() => {
    last.current = { scale: layout.scale, kept: layout.kept };
    writeKept(spec, layout.scale, layout.kept);
    // How many layouts the canvas ran, on its box: the e2e test's count, whose clock is a fake
    // one and keeps no performance entry. Written outside React: nothing is drawn again for it.
    stage.dataset.layouts = String(Number(stage.dataset.layouts ?? 0) + 1);
  }, [layout, stage]);

  const tones = useMemo(() => participantTones(spec, wires, now), [spec, wires, now]);
  const drawnNodes = useMemo(() => {
    const nodes = liveNodes(layout, groupWords, participants, tones) as Node[];
    if (!idle) return nodes;
    // Slot 1, as the first group would take it: laid out apart, so nothing it places is kept.
    const first = liveLayout(spec, { width, groups: [{ key: '#free' }], wires: [] }).groups[0];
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
  }, [spec, layout, groupWords, participants, tones, idle, width]);
  const drawnEdges = useMemo(
    () => liveEdges(layout, wires, now, caption).map((e) => ({ ...e, zIndex: 1 })) as Edge[],
    [layout, wires, now, caption],
  );
  const [hovered, setHovered] = useState<Hovered<S> | null>(null);
  const lit = hovered?.what.kind === 'route' ? hovered.what.key : null;
  // The marks (1175): only the picked nodes and the lit edge are new objects.
  const nodes = useMemo(
    () => decorateLive(spec, drawnNodes, [], picked, null).nodes,
    [spec, drawnNodes, picked],
  );
  // The lit route drawn over the others (a layer of its own), as its trace is.
  const edges = useMemo(
    () =>
      decorateLive(spec, [], drawnEdges, null, lit).edges.map((e) =>
        e.className === 'live-lit' ? { ...e, zIndex: 2 } : e,
      ),
    [spec, drawnEdges, lit],
  );

  // The first view, and again when the canvas is resized (1168): never on a part's change. The
  // view the tab kept at this size comes back first (1173).
  const [kept] = useState(() => keptViewport(readLiveView(spec), width, height));
  const first = useRef(kept ?? liveView(liveFrame(spec, width), width, height));
  const restored = useRef(kept !== null);
  useEffect(() => {
    if (restored.current) {
      restored.current = false;
      return;
    }
    void setViewport(liveView(liveFrame(spec, width), width, height));
  }, [spec, width, height, setViewport]);
  const onMoveEnd = useCallback(
    (_event: unknown, view: { x: number; y: number; zoom: number }) => {
      const stored = readLiveView(spec);
      writeLiveView(spec, { pick: stored?.pick ?? CORE_PICK, view: { ...view, width, height } });
    },
    [spec, width, height],
  );

  // Picks and hovers: the routes by key, read by handlers that keep their identity.
  const routes = useRef(new Map<string, (typeof layout.routes)[number]>());
  routes.current = new Map(layout.routes.map((r) => [r.key, r]));
  const pick = useRef(onPick);
  pick.current = onPick;
  const onNodeClick = useCallback(
    (_e: ReactMouseEvent, node: Node) => {
      pick.current(pickOfNode(spec, node.id));
    },
    [spec],
  );
  const onPaneClick = useCallback(() => pick.current(CORE_PICK), []);
  const pickRoute = useCallback(
    (key: string) => {
      const route = routes.current.get(key);
      if (route) pick.current(pickOfRoute(spec, route));
    },
    [spec],
  );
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
        station: node.id.slice(at + 1) as S,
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

  // The hover card's words, the mode's, from what is drawn: a station's group, a route's wires.
  const card = useMemo(
    () => (hovered ? hover(hovered.what, layout) : null),
    [hovered, hover, layout],
  );

  const pulsing = usePulses(wires, now, layout, heard);
  useLiveKeys({ spec, layout, groupWords, tones, current, onPick, jumps, width, height });

  return (
    <LiveSpecContext.Provider value={spec}>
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
          {hovered && card && (
            <LiveHoverCardView card={card} anchor={hovered.anchor} stage={stage} />
          )}
        </LiveChipActions.Provider>
      </LivePulses.Provider>
    </LiveSpecContext.Provider>
  );
}

/**
 * The wires pulsing now (1166): each wire the page is told of after its first paint while bright,
 * for as long as its pulse runs. The wires drawn at the first paint never pulse.
 */
function usePulses<P extends string, S extends string>(
  wires: readonly LiveWireIn<P | S>[],
  now: number,
  layout: LiveLayout<P, S>,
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

/** The canvas's foot: what the colours say, Live's keys, and the zoom. */
function LiveFoot({
  spec,
  width,
  height,
}: {
  spec: LiveSpec;
  width: number | undefined;
  height: number | undefined;
}) {
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  const most = useStore((s) => s.transform[2] >= s.maxZoom);
  const least = useStore((s) => s.transform[2] <= s.minZoom);
  const fit = () => {
    if (width && height)
      void setViewport(liveView(liveFrame(spec, width), width, height), { duration: 200 });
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
        {spec.hints.map((hint) => (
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
              {spec.everyKey.map(([keys, words]) => (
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
