// A diff's canvas (V6, V8): the graph React Flow draws, the map below `MAP_ZOOM`, fewer edges while
// the view moves, and the selection brought into view, readable (V99).
import {
  BaseEdge,
  MiniMap,
  Panel,
  ReactFlow,
  getViewportForBounds,
  useReactFlow,
  useStore,
  useStoreApi,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeMouseHandler,
} from '@xyflow/react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { FileNode } from '../graph/FileNode.js';
import {
  drawnAs,
  edgesToDraw,
  projectAt,
  type FlowEdge,
  type FlowNode,
  type StylesheetData,
  type SymbolData,
} from '../graph/flow.js';
import { MAP_ZOOM, mapZoomStyle, pickView, readingZoom, zoomPercent } from '../graph/mapzoom.js';
import { ProjectNode } from '../graph/ProjectNode.js';
import { placesOf, routeEdges } from '../graph/routes.js';
import { StylesheetNode } from '../graph/StylesheetNode.js';
import { SummaryNode } from '../graph/SummaryNode.js';
import { SymbolNode } from '../graph/SymbolNode.js';
import { useTextSize } from '../shell/text-size.js';
import { useTheme } from '../shell/theme.js';
import { MinusIcon, PlusIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { Loading } from '../ui/Loading.js';

const nodeTypes = {
  symbol: SymbolNode,
  file: FileNode,
  summary: SummaryNode,
  stylesheet: StylesheetNode,
  project: ProjectNode,
};

/** A picked symbol's line that goes around the cards between (`routes.ts`). */
const RoutedEdge = memo(function RoutedEdge({ data }: EdgeProps) {
  return <BaseEdge path={(data as FlowEdge['data']).path ?? ''} interactionWidth={0} />;
});
const edgeTypes = { routed: RoutedEdge };

interface CanvasProps {
  /** Decorated: reviewed marks and the selection. */
  nodes: FlowNode[];
  /** The layout's: the canvas picks and decorates those it draws (`edgesToDraw`). */
  edges: FlowEdge[];
  fileEdges: FlowEdge[];
  /** The type references the view hides: the selected symbol's are drawn (V101). */
  hiddenEdges: FlowEdge[];
  /** The undecorated layout: it changes only when what is drawn changes. */
  layoutNodes: FlowNode[];
  /** A layout for a newer view is being made: this one stays until it arrives. */
  pending: boolean;
  selected: string | null;
  /** In focus mode the whole (small) neighbourhood is fitted; otherwise the selection is centered.
   * */
  focus: boolean;
  /** The one project shown (by folder), or null: a new one is fitted as a whole, once. */
  scope: string | null;
  /** The whole graph in a corner (V119: asked for in the Show menu). */
  smallMap: boolean;
  onSelect: (id: string | null) => void;
  onToggleSummary: (id: string) => void;
  /** Symbols to bring into view: a group just shown or hidden. */
  reveal: string[] | null;
  /**
   * Bumped by F (V109): the view is framed anew as the first layout is, the whole change or the
   * riskiest finding.
   */
  framing: number;
}

/** How long after React Flow's end of a move the edges come back, unless it moves again. */
const MOVE_END_DELAY = 100;
/** Nothing uses edge clicks or hovers: no invisible wide path beside each edge. */
const EDGE_OPTIONS = { interactionWidth: 0 };
const PRO_OPTIONS = { hideAttribution: true };
/** Smaller than React Flow's 200 × 150 (V37): beside the detail panel it covered the nodes. */
const MINIMAP_SIZE = { width: 160, height: 112 };

/** The sidebar or the inspector is being dragged wider or narrower (`Resizer`'s owners say so). */
const paneDragged = () =>
  document.documentElement.classList.contains('resizing-panes') ||
  document.querySelector('.shell.resizing') !== null;

/** The minimap draws every node: its class must not change identity with each render. */
function minimapClass(n: Node): string {
  if (n.type === 'symbol') return `minimap-${(n.data as SymbolData).tone}`;
  if (n.type === 'summary') return 'minimap-summary';
  if (n.type === 'stylesheet') return `minimap-${(n.data as StylesheetData).tone}`;
  return n.type === 'project' ? 'minimap-project' : 'minimap-file';
}

/** The graph; brings the selected symbol into view when it, or the layout, changes. */
export function Canvas({
  nodes,
  edges,
  fileEdges,
  hiddenEdges,
  layoutNodes,
  pending,
  selected,
  focus,
  scope,
  smallMap,
  onSelect,
  onToggleSummary,
  reveal,
  framing,
}: CanvasProps) {
  const { fitView, screenToFlowPosition, getNodesBounds, getViewport, setCenter } = useReactFlow();
  // The reading zoom (V99, decision 967): names at the person's body size. A fit comes no closer
  // (the first, V93's at most 1×; Focus and a group's, 1.1 before), and an unreadable pick comes
  // to it. React Flow's default let a few symbols fill the canvas at 2×.
  const reading = readingZoom(useTextSize());
  const fitOptions = useMemo(() => ({ maxZoom: reading }), [reading]);
  // Zoomed out, the canvas is a map; labels scale with `--symbiote-zoom`, set without re-rendering
  // and only where they read it.
  const map = useStore((state) => state.transform[2] < MAP_ZOOM);
  // The canvas narrows when the detail panel opens or a panel is resized: centre the selection
  // again then (after the drop: following the drag would shake the canvas).
  const size = useStore((state) => `${state.width}x${state.height}`);
  const store = useStoreApi();
  useEffect(() => {
    const labels = mapZoomStyle(document);
    labels.update(store.getState().transform[2]);
    const unsubscribe = store.subscribe((state) => labels.update(state.transform[2]));
    return () => {
      unsubscribe();
      labels.remove();
    };
  }, [store]);

  // While the view moves, a large graph draws fewer edges. A move starts with the view's first
  // change (React Flow's start comes with any press, a click included) and ends a little after
  // React Flow says so: an animation interrupted by the next one ends after the next has started.
  const [moving, setMoving] = useState(false);
  const stop = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The person moved the view (a drag, a wheel): the first view is theirs now (V118).
  const touched = useRef(false);
  const move = useCallback((event: unknown) => {
    if (event) touched.current = true;
    clearTimeout(stop.current);
    setMoving(true);
  }, []);
  const moved = useCallback(() => {
    clearTimeout(stop.current);
    stop.current = setTimeout(() => setMoving(false), MOVE_END_DELAY);
  }, []);
  useEffect(() => () => clearTimeout(stop.current), []);
  const places = useMemo(() => placesOf(layoutNodes), [layoutNodes]);
  const drawn = useMemo(
    () =>
      routeEdges(edgesToDraw({ edges, fileEdges, hiddenEdges }, { map, moving, selected }), places),
    [edges, fileEdges, hiddenEdges, map, moving, selected, places],
  );

  // Stable, as React Flow hands them to every node: a new one re-renders thousands of them.
  const onNodeClick = useCallback<NodeMouseHandler>(
    (_, node) => {
      if (node.type === 'symbol') onSelect(node.id);
      // A group of neighbours, or a stylesheet's rules (V105): shown or hidden in place.
      else if (node.type === 'summary' || node.type === 'stylesheet') onToggleSummary(node.id);
      // On the map, a file box is what is clicked: zoom into it.
      else if (node.type === 'file' && map) {
        void fitView({ nodes: [{ id: node.id }], duration: 300, maxZoom: reading });
      }
    },
    [map, reading, fitView, onSelect, onToggleSummary],
  );
  const onPaneClick = useCallback(
    (event: ReactMouseEvent) => {
      // On the map, an empty part of a frame (frames never take the pointer there): zoom into
      // the frame. Anywhere else, the canvas: deselect.
      const frame = map
        ? projectAt(layoutNodes, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
        : undefined;
      if (frame) void fitView({ nodes: [{ id: frame }], duration: 300, maxZoom: reading });
      else onSelect(null);
    },
    [map, reading, layoutNodes, fitView, screenToFlowPosition, onSelect],
  );

  // The project last fitted as a whole: walking its symbols then centres each, as without one.
  const fitted = useRef(scope);
  // The first layout drawn is fitted whole (V93, decision 886): the canvas as proof 03 frames it,
  // a pick then moving it only when the symbol is out of view or unreadable (V99).
  const framed = useRef(false);
  // F (V109) asks for a first view again: the whole change, or the riskiest finding focused.
  const framedFor = useRef(framing);
  // The size and the view the first fit was made for: the canvas resized before the person moved
  // it (the summary card's words arriving above it, V118) is framed again, as first.
  const framedAt = useRef<{ size: string; view: string } | null>(null);
  /** Bumped when a pane beside it is dropped: the canvas centres the pick again then. */
  const [dropped, setDropped] = useState(0);
  useEffect(() => {
    // Fit once the layout asked for is drawn, not the one it replaces: the view moves once.
    if (pending) return;
    if (paneDragged()) {
      const again = () => setDropped((n) => n + 1);
      window.addEventListener('pointerup', again, { once: true });
      return () => window.removeEventListener('pointerup', again);
    }
    // Wait a frame so React Flow has measured nodes that just appeared.
    const frame = requestAnimationFrame(() => {
      const [width = 0, height = 0] = size.split('x').map(Number);
      // Not measured yet: a fit to no size would frame nothing. The canvas's size comes next.
      if (width === 0 || height === 0) return;
      const rescoped = fitted.current !== scope;
      fitted.current = scope;
      const again = framedFor.current !== framing;
      framedFor.current = framing;
      const view = `${selected ?? ''}|${String(focus)}|${scope ?? ''}`;
      const resized =
        framed.current &&
        !touched.current &&
        framedAt.current?.view === view &&
        framedAt.current.size !== size;
      const first = (again || !framed.current || resized) && layoutNodes.length > 0;
      if (first) {
        framed.current = true;
        framedAt.current = { size, view };
        touched.current = false;
      }
      /** The layout fitted whole, at most at the reading zoom: where `fitView` puts it. */
      const wholeFit = () =>
        getViewportForBounds(
          getNodesBounds(layoutNodes.map((node) => node.id)),
          width,
          height,
          0.05,
          fitOptions.maxZoom,
          0.1,
        );
      /**
       * The pick at the centre of a view fitted whole at `zoom`, when its name would be drawn
       * under 11 px there (V109, decision 986): the first view's (the riskiest finding, or a pick
       * carried from Files) and Focus's. It comes to the reading zoom instead (966), its
       * neighbours around it. A pick in a closed stylesheet card is its card (V105).
       */
      const unreadablePick = (zoom: number) => {
        if (!selected || pickView(zoom, true) !== 'zoom') return undefined;
        const pick = drawnAs(layoutNodes, selected);
        return layoutNodes.some((node) => node.id === pick) ? pick : undefined;
      };
      // A fit, not `setCenter`: React Flow's own first fit waits for the nodes to be measured and
      // would land after a move made now; a fit asked for now replaces it.
      const toReading = (pick: string, duration: number) =>
        void fitView({ nodes: [{ id: pick }], minZoom: reading, maxZoom: reading, duration });
      if (first && !reveal) {
        // Asked by F, the view moves there; the page's first view is drawn there at once.
        const duration = again && !resized ? 300 : 0;
        const want = wholeFit();
        const pick = unreadablePick(want.zoom);
        if (pick) return toReading(pick, duration);
        // Only when React Flow's own first fit framed another layout: a second fit of the same
        // one would only move the view again.
        const now = getViewport();
        const off =
          Math.abs(want.zoom - now.zoom) > 0.01 ||
          Math.abs(want.x - now.x) > 2 ||
          Math.abs(want.y - now.y) > 2;
        if (off) void fitView({ ...fitOptions, duration });
      } else if (reveal)
        void fitView({ nodes: reveal.map((id) => ({ id })), duration: 300, maxZoom: reading });
      else if (focus || rescoped) {
        const pick = focus ? unreadablePick(wholeFit().zoom) : undefined;
        if (pick) toReading(pick, 300);
        else void fitView({ duration: 300, maxZoom: reading });
      } else if (selected) {
        // The picked symbol readable and in view (V99, decision 966, amending V93's 886): a name
        // drawn under 11 px comes to the reading zoom; a readable one moves nothing when it is in
        // view (the canvas as proof 03 frames it), and is panned to at the person's zoom when not.
        // A pick in a closed stylesheet card is its card (V105).
        const bounds = getNodesBounds([drawnAs(layoutNodes, selected)]);
        const { x, y, zoom } = getViewport();
        const left = -x / zoom;
        const top = -y / zoom;
        const shown =
          bounds.width > 0 &&
          bounds.x >= left &&
          bounds.y >= top &&
          bounds.x + bounds.width <= left + width / zoom &&
          bounds.y + bounds.height <= top + height / zoom;
        const move = pickView(zoom, shown);
        if (move !== 'stay' && bounds.width > 0) {
          void setCenter(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, {
            zoom: move === 'zoom' ? reading : zoom,
            duration: 300,
          });
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    selected,
    focus,
    scope,
    layoutNodes,
    size,
    reveal,
    framing,
    dropped,
    pending,
    reading,
    fitOptions,
    fitView,
    getNodesBounds,
    getViewport,
    setCenter,
  ]);

  const theme = useTheme();
  return (
    <ReactFlow<Node, Edge>
      nodes={nodes}
      edges={drawn}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultEdgeOptions={EDGE_OPTIONS}
      onMove={move}
      onMoveEnd={moved}
      fitView
      fitViewOptions={fitOptions}
      onlyRenderVisibleElements
      zIndexMode="manual"
      {...(map ? { className: 'map' } : {})}
      colorMode={theme}
      minZoom={0.05}
      nodesConnectable={false}
      // The layout is computed: a drag that starts on a box pans the canvas instead of moving it.
      nodesDraggable={false}
      onNodeClick={onNodeClick}
      onPaneClick={onPaneClick}
      proOptions={PRO_OPTIONS}
    >
      <EdgeHeads />
      <Zoom reading={reading} />
      {/* No `<title>`: the window system would draw it on hover (V54). */}
      {smallMap && (
        <MiniMap pannable zoomable ariaLabel="" nodeClassName={minimapClass} style={MINIMAP_SIZE} />
      )}
      {pending && (
        <Panel position="top-center" className="layout-pending" role="status">
          <Loading inline>Laying out…</Loading>
        </Panel>
      )}
    </ReactFlow>
  );
}

/** An edge's head in each colour (V119): `graph/canvas.css` puts them at the paths' ends. */
const EdgeHeads = memo(function EdgeHeads() {
  return (
    <svg className="edge-heads" aria-hidden="true">
      <defs>
        {['both', 'active', 'added', 'removed'].map((kind) => (
          <marker
            key={kind}
            id={`edge-head-${kind}`}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerUnits="userSpaceOnUse"
            markerWidth="10.5"
            markerHeight="10.5"
            orient="auto"
          >
            <path className={`head-${kind}`} d="M1 1l6 3-6 3" />
          </marker>
        ))}
      </defs>
    </svg>
  );
});

/**
 * Closer and further, and between them how close, 100 % where names are read (V119): a click on it
 * fits the whole view. React Flow's own `Controls` give each a `title`, which the window system draws
 * (V54); its class names stay on the buttons, for what finds them by those.
 */
function Zoom({ reading }: { reading: number }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const percent = useStore((s) => zoomPercent(s.transform[2], reading));
  const most = useStore((s) => s.transform[2] >= s.maxZoom);
  const least = useStore((s) => s.transform[2] <= s.minZoom);
  return (
    <Panel position="bottom-left" className="zoom">
      <button
        type="button"
        className="icon-button react-flow__controls-zoomout"
        aria-label="Zoom out"
        {...tip('Zoom out')}
        disabled={least}
        onClick={() => void zoomOut()}
      >
        <MinusIcon />
      </button>
      <button
        type="button"
        className="icon-button zoom-fit react-flow__controls-fitview"
        aria-label={`Fit the view, now at ${percent} %`}
        {...tip('Fit the view')}
        onClick={() => void fitView()}
      >
        {percent} %
      </button>
      <button
        type="button"
        className="icon-button react-flow__controls-zoomin"
        aria-label="Zoom in"
        {...tip('Zoom in')}
        disabled={most}
        onClick={() => void zoomIn()}
      >
        <PlusIcon />
      </button>
    </Panel>
  );
}
