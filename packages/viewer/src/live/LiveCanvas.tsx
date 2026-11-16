// Live's canvas (V112c): React Flow at V112b's positions, nothing laid out by React Flow. The layout
// runs here, on the main thread (decision 1159): when the groups, the wires drawn or the canvas's
// width change, never on the clock's tick, a pick or a hover; it takes back the last layout's
// `kept`, which the tab keeps for a reload (1169). The first view fits both rows and the spine
// (1168). A wire the page is told of after its first paint pulses once (1166).
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Edge,
  type Node,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { LiveShared, LiveWire } from '@symbiote/core';
import { useTheme } from '../shell/theme.js';
import { useTextSize } from '../shell/text-size.js';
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
import { LIVE_EDGE_TYPES, LivePulses, pulseMs } from './LiveWire.js';

export interface LiveCanvasProps {
  groups: readonly LiveGroupIn[];
  /** The wires drawn: the `hive` part's, aged by the page's clock (`now`). */
  wires: readonly LiveWire[];
  now: number;
  groupWords: Readonly<Record<string, LiveGroupWords>>;
  participants: Readonly<Record<LiveShared, LiveParticipantWords>>;
  /** The stream sent the `hive` part: its wires from now on are news, and pulse. */
  heard: boolean;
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
        {size && <Canvas {...props} width={size.width} height={size.height} />}
      </div>
      <LiveFoot width={size?.width} height={size?.height} />
    </ReactFlowProvider>
  );
}

function Canvas({
  groups,
  wires,
  now,
  groupWords,
  participants,
  heard,
  width,
  height,
}: LiveCanvasProps & { width: number; height: number }) {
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
      return liveLayout({ width, groups, wires }, keptFor(last.current, scale));
    },
    // `placing` and `groupsKey` stand for `wires` and `groups`: what moves a route or a slot.
    [width, groupsKey, placing],
  );
  useEffect(() => {
    last.current = { scale: layout.scale, kept: layout.kept };
    writeKept(layout.scale, layout.kept);
  }, [layout]);

  const tones = useMemo(() => participantTones(wires, now), [wires, now]);
  const nodes = useMemo(
    () => liveNodes(layout, groupWords, participants, tones) as Node[],
    [layout, groupWords, participants, tones],
  );
  const edges = useMemo(
    () => liveEdges(layout, wires, now, caption).map((e) => ({ ...e, zIndex: 1 })) as Edge[],
    [layout, wires, now, caption],
  );

  // The first view, and again when the canvas is resized (1168): never on a part's change.
  const view = liveView(liveFrame(width), width, height);
  const first = useRef(view);
  useEffect(() => {
    void setViewport(liveView(liveFrame(width), width, height));
  }, [width, height, setViewport]);

  const pulsing = usePulses(wires, now, layout, heard);

  return (
    <LivePulses.Provider value={pulsing}>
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
      >
        <Background gap={24} />
      </ReactFlow>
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

/** The canvas's foot: what the colours say, and the zoom. */
function LiveFoot({ width, height }: { width: number | undefined; height: number | undefined }) {
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  const most = useStore((s) => s.transform[2] >= s.maxZoom);
  const least = useStore((s) => s.transform[2] <= s.minZoom);
  const fit = () => {
    if (width && height)
      void setViewport(liveView(liveFrame(width), width, height), { duration: 200 });
  };
  const button = (label: string, icon: ReactNode, run: () => void, off = false) => (
    <button
      type="button"
      className="icon-button live-zoom-button"
      aria-label={label}
      {...tip(label)}
      disabled={off}
      onClick={run}
    >
      {icon}
    </button>
  );
  return (
    <div className="live-foot">
      {LEGEND.map((l) => (
        <StatusLabel key={l.tone} tone={l.tone} className="live-legend">
          {l.words}
        </StatusLabel>
      ))}
      <span className="live-zoom">
        {button('Zoom out', <MinusIcon />, () => void zoomOut({ duration: 150 }), least)}
        <span className="live-zoom-value">{Math.round(zoom * 100)} %</span>
        {button('Zoom in', <PlusIcon />, () => void zoomIn({ duration: 150 }), most)}
        {button('Fit both rows and the spine', <FitIcon />, fit)}
      </span>
    </div>
  );
}
