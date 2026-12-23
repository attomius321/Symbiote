import dagre, { type Graph as DagreGraph } from '@dagrejs/dagre';
import type { NodeHandle, Position } from '@xyflow/react';
import type {
  Finding,
  Graph,
  GraphEdge,
  GraphNode,
  Project,
  ProjectKind,
  Severity,
} from '@symbiote/core';
import type { Clearing } from './map-labels.js';
import { pathInProject, projectOf } from './projects.js';

/** How a node is drawn: what changed, or what kind of neighbour it is. */
export type Tone = 'added' | 'removed' | 'modified' | 'moved' | 'context' | 'external' | 'unknown';

export interface SymbolData extends Record<string, unknown> {
  node: GraphNode;
  tone: Tone;
  label: string;
  /** Its second line (`cardSignature`). */
  signature: string;
  /** `signature`, `body`, `moved` for modified symbols. */
  tags: string[];
  findings: Record<Severity, number>;
  reviewed: boolean;
  /** With `--since`: changed the same way as in the earlier version, and those are hidden. */
  settled: boolean;
}

/** A node's size and its edges' ends (`sized`): what React Flow would else measure in the page. */
export interface Sized {
  width: number;
  height: number;
  measured: { width: number; height: number };
  handles: NodeHandle[];
}

export interface SymbolFlowNode extends Sized {
  id: string;
  type: 'symbol';
  position: { x: number; y: number };
  data: SymbolData;
  /** The file (or package) group it sits in; its position is relative to that group. */
  parentId: string;
  extent: 'parent';
  selected?: boolean;
}

/** The unchanged neighbours of one changed symbol on one side, drawn as a single node. */
export interface SummaryData extends Record<string, unknown> {
  /** The changed symbol they use (`users`) or that uses them (`uses`). */
  of: string;
  side: 'users' | 'uses';
  /** How many neighbours, and in how many files. */
  count: number;
  files: number;
  /** Every link of theirs is a call: "12 callers", else "12 places use it" (V118, 1248). */
  calls: boolean;
  /** In how many projects, when more than one. */
  projects?: number;
  /** Shown: every neighbour is laid out too, and this node hides them again. */
  expanded: boolean;
}

export interface SummaryFlowNode extends Sized {
  id: string;
  type: 'summary';
  position: { x: number; y: number };
  data: SummaryData;
  /** The box of the symbol it summarizes neighbours of. */
  parentId: string;
  extent: 'parent';
}

export interface FileData extends Record<string, unknown> {
  /** The file's path, `package <name>`, or `dynamic calls`. */
  label: string;
  /** In a project's frame: the path from the project's folder. */
  local?: string;
  changed: boolean;
  /**
   * The worst severity among its symbols' findings that the head counts (V100, decision 970):
   * its name's colour on the map.
   */
  severity?: Severity;
  /**
   * Its symbols' findings counts drawn on the map (V100, decision 970), for the symbols with a
   * finding the head counts: each its card's count, at the card's top-right corner in the box.
   * The box draws them, not the card: on the map a box and its name are drawn above its cards. In
   * a frame, the frame draws them instead, above its name (V96, `mapLabels`).
   */
  counts?: MapCount[];
  /**
   * The zoom below which a project's name is drawn over its name on the map (V96, decision 939):
   * there, once the zoom rests, its name is faint. Set after the layout (`mapLabels`).
   */
  cover?: number;
}

/** A symbol's findings count on the map: its card's, at the card's top-right corner. */
export interface MapCount {
  symbol: string;
  /** In the box, as the card's position. */
  x: number;
  y: number;
  count: number;
  severity: Severity;
  /** What keeps it clear of its file's name (V119): set where a frame draws it (`mapLabels`). */
  clear?: Clearing;
}

/** A box around the symbols of one file, package, or the dynamic calls. */
export interface FileFlowNode extends Sized {
  id: string;
  type: 'file';
  /** Relative to its project's frame, when it has one. */
  position: { x: number; y: number };
  data: FileData;
  selectable: false;
  parentId?: string;
  extent?: 'parent';
}

export interface ProjectData extends Record<string, unknown> {
  name: string;
  /** Repo-relative; `''` for the repository root. */
  folder: string;
  kind?: ProjectKind;
  /** Changed symbols drawn in it; none when only neighbours of a change come from it. */
  changed: number;
  /**
   * Its files' findings counts on the map, at their cards' corners in the frame: drawn above its
   * name (V96, keeping V100's). Set after the layout (`mapLabels`).
   */
  counts?: MapCount[];
}

/** A frame around the files of one app or library, when what is drawn spans two or more. */
export interface ProjectFlowNode extends Sized {
  id: string;
  type: 'project';
  position: { x: number; y: number };
  data: ProjectData;
  selectable: false;
}

/**
 * A stylesheet's changed rules as one card in its file's box (V105, decision 979): its counts by
 * kind of change, its rules' findings; a click shows its rules, as a summary shows its symbols.
 */
export interface StylesheetData extends Record<string, unknown> {
  file: string;
  /** The file's name, without its folder. */
  name: string;
  /** Its changed symbols drawn: in it, or shown once it is open. */
  count: number;
  kinds: Record<ChangeKind, number>;
  /** A stylesheet's rules, or a test file's symbols (V118). */
  kind: CardKind;
  /** What it counts (`stylesheetNoun`). */
  noun: StylesheetNoun;
  /** Its colour on the map and the minimap: its one kind of change, or modified. */
  tone: Tone;
  /** Its symbols' findings, summed. */
  findings: Record<Severity, number>;
  /** Every symbol of the file it holds, changed or not: a pick among them rings the card. */
  symbols: string[];
  /** Its changed symbols: the card is reviewed when every one is. */
  changed: string[];
  /** With `--since`: every one changed the same way as in the earlier version. */
  sameSince: boolean;
  /** Shown: its symbols are laid out, and this card hides them again. */
  expanded: boolean;
  reviewed: boolean;
  /** With `--since`, and `sameSince`. */
  settled: boolean;
}

export type ChangeKind = 'added' | 'modified' | 'removed' | 'moved';

/** What a stylesheet's card or row counts: its symbols' one kind, rules or variables, or symbols. */
export type StylesheetNoun = 'rule' | 'variable' | 'symbol' | 'test symbol';

/** `rule` or `variable` when every one of `nodes` is one, else `symbol` (V105). */
export function stylesheetNoun(nodes: readonly GraphNode[]): StylesheetNoun {
  if (nodes.every((n) => n.kind === 'rule')) return 'rule';
  return nodes.every((n) => n.kind === 'variable') ? 'variable' : 'symbol';
}

/** What a card or its row counts: a test file's test symbols (V118), a stylesheet's as V105. */
export function cardNoun(kind: CardKind, nodes: readonly GraphNode[]): StylesheetNoun {
  return kind === 'tests' ? 'test symbol' : stylesheetNoun(nodes);
}

export interface StylesheetFlowNode extends Sized {
  id: string;
  type: 'stylesheet';
  position: { x: number; y: number };
  data: StylesheetData;
  /** Its file's box. */
  parentId: string;
  extent: 'parent';
  /** A pick among its symbols, while it is closed. */
  selected?: boolean;
}

export type FlowNode =
  ProjectFlowNode | FileFlowNode | SymbolFlowNode | SummaryFlowNode | StylesheetFlowNode;

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  className: string;
  /** The selected symbol's edges only (V90): drawn above every node. */
  zIndex?: number;
  /** One of those with a way of its own around the cards between (`routes.ts`, V119). */
  type?: 'routed';
  /**
   * The graph's edge; `null` for the edge between a summary and its symbol, and for a file
   * pair's edge or a stylesheet card's (V105), which have the `count` of symbol edges they stand
   * for.
   */
  data: { edge: GraphEdge | null; count?: number; path?: string };
}

/** What is drawn and where; reviewing (selection, marks) never changes it. */
export interface FlowLayout {
  nodes: FlowNode[];
  edges: FlowEdge[];
  /** For the map: one edge per pair of linked file boxes, in place of their symbols' edges. */
  fileEdges: FlowEdge[];
  /**
   * The type references the view hides, between symbols it draws (V101, decision 972): they
   * place nothing, and only a pick's are drawn (`edgesToDraw`). None when the view shows them.
   */
  hiddenEdges: FlowEdge[];
  /** Symbols drawn only as part of a collapsed summary: symbol → summary node. */
  hidden: Map<string, string>;
  /** Every summary's neighbours, and every stylesheet card's symbols, shown or not. */
  members: Map<string, string[]>;
}

export interface LayoutOptions {
  /** Show `type-reference` edges (hidden by default: they are numerous and rarely decisions). */
  typeReferences?: boolean;
  /** Show unchanged neighbours, packages and top-level code. */
  context?: boolean;
  /** Show only these symbols (e.g. a selection's neighbourhood). */
  focus?: ReadonlySet<string>;
  /** Summary nodes whose neighbours are shown. */
  expanded?: ReadonlySet<string>;
}

export interface DecorateOptions {
  /** Symbols the reviewer has marked as reviewed. */
  reviewed?: ReadonlySet<string>;
  /** With `--since`: dim symbols changed the same way as in the earlier version. */
  sinceOnly?: boolean;
  selected?: string | null;
}

export type FlowOptions = LayoutOptions & DecorateOptions;

/**
 * A card's two lines and the room around them (SymbolNode.css): 58 px at the reading zoom, where a
 * name is drawn at 14 (V119).
 */
export const NODE_HEIGHT = 50;
/** No card is narrower, so a column of short names reads as one; a longer name is cut with "…". */
const NODE_WIDTH = { min: 208, max: 448 };
/** A name's character (Geist Mono is 0.6 em wide, a name 12 px) and a card's edge and padding. */
const NAME_CHAR = 7.2;
const CARD_PAD = 22;
/** At a name's end: "Removed", the widest kind of change, a finding's sign, and the gaps. */
const WORD_ROOM = 72;
/** More unchanged neighbours than this on one side of a changed symbol become one summary. */
export const NEIGHBOUR_LIMIT = 8;
export const SUMMARY_WIDTH = NODE_WIDTH.min;
/** Above this many edges drawn, a moving view draws only the selected symbol's (V8c). */
export const MOVING_EDGE_LIMIT = 400;
/** A file's box: its path's line, then 10 px at the reading zoom around its cards. */
export const GROUP_PAD = { top: 32, side: 9, bottom: 9 };
/** Room for a project's name band above its files; a frame of neighbours only has a smaller one. */
const FRAME_PAD = { top: 40, side: 16, bottom: 16 };
const LIGHT_FRAME_PAD = { top: 34, side: 14, bottom: 14 };
/** Symbols with no edge inside their box are stacked in columns of at most this many. */
const WRAP_ROWS = 6;
/**
 * Edges inside one box past which it is laid out in columns, not by dagre: a stylesheet's rules
 * and the tokens they use took dagre 70 s to order (Symbiote 3fff617: 2,186 edges in
 * `styles.css`); TypeScript's densest boxes seen hold under 100.
 */
export const MAX_BOX_EDGES = 1000;
const WRAP_GAP = { x: 16, y: 12 };
/** Space between separate clusters of boxes, and the page shape they are packed into. */
const CLUSTER_GAP = 80;
const PAGE_ASPECT = 1.6;
const MARGIN = 20;

/** A test file, or anything in a tests' folder: the Files page's tests (V102) and V118's cards. */
const TESTS = /(?:^|\/)(?:test|tests|__tests__|e2e)\/|\.(?:test|spec)\.[^/]*$/;
/** A stylesheet by its name: a stylesheet in a tests' folder is a stylesheet's card. */
const STYLESHEET_FILE = /\.(?:css|scss|sass|less)$/i;

/** Whether a path is a test's: a `.test.` or `.spec.` name, or in a `test/`, `tests/`, `__tests__/` or `e2e/` folder. */
export function isTestFile(path: string): boolean {
  return TESTS.test(path);
}

/**
 * The card a file's changed symbols are drawn as: a stylesheet's rules (V105, decision 979), or a
 * test file's symbols and its top level (V118, decision 1250).
 */
export function cardId(file: string): string {
  return isTestFile(file) && !STYLESHEET_FILE.test(file) ? `tests:${file}` : `rules:${file}`;
}

/** What a card holds: a stylesheet's rules, or a test file's symbols. */
export type CardKind = 'stylesheet' | 'tests';

/** A card's kind by its id. */
export function cardKind(id: string): CardKind {
  return id.startsWith('tests:') ? 'tests' : 'stylesheet';
}

/** Symbols of a stylesheet: rules, custom properties, keyframes, SCSS members (L1–L2). */
const STYLESHEET_LANGUAGES: ReadonlySet<string> = new Set(['css', 'scss']);

/**
 * The files whose changed symbols are all stylesheet symbols, two or more (V105, decisions
 * 979–980): each is one card on the canvas, one row of the change list and one item of the
 * review. A stylesheet with one changed rule is that rule.
 */
export function stylesheetFiles(nodes: readonly GraphNode[]): Set<string> {
  // Changed stylesheet symbols per file; -1 once the file holds any other change.
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.status === 'unchanged') continue;
    const { file } = groupOf(node);
    const was = counts.get(file ?? '') ?? 0;
    if (file === undefined || was < 0) continue;
    counts.set(file, STYLESHEET_LANGUAGES.has(node.language) ? was + 1 : -1);
  }
  return new Set([...counts].filter(([, n]) => n >= 2).map(([file]) => file));
}

/**
 * The files drawn as one card (V105's stylesheets, decision 979, and V118's tests, 1250): a
 * stylesheet as `stylesheetFiles` says; a test file with two or more changed symbols. Each is one
 * card on the canvas, one row of the change list and one item of the review (`cardId`).
 */
export function cardFiles(nodes: readonly GraphNode[]): Set<string> {
  const files = stylesheetFiles(nodes);
  const tests = new Map<string, number>();
  for (const node of nodes) {
    if (node.status === 'unchanged' || node.kind === 'external' || node.kind === 'unknown')
      continue;
    const { file } = groupOf(node);
    if (file === undefined || !isTestFile(file) || files.has(file)) continue;
    tests.set(file, (tests.get(file) ?? 0) + 1);
  }
  for (const [file, count] of tests)
    if (count >= 2 && cardKind(cardId(file)) === 'tests') files.add(file);
  return files;
}

export function summaryId(side: SummaryData['side'], of: string): string {
  return `summary:${side}:${of}`;
}

/** Graph JSON → laid-out and decorated React Flow nodes and edges. Pure, so it is unit-tested. */
export function toFlow(graph: Graph, options: FlowOptions = {}): FlowLayout {
  const layout = layoutFlow(graph, options);
  return { ...layout, nodes: decorate(layout.nodes, options) };
}

/**
 * Which symbols are drawn and where. A changed symbol's unchanged neighbours are drawn when
 * there are few of them on that side; more than `NEIGHBOUR_LIMIT` become one summary node,
 * unless expanded. Symbols are boxed by file, boxes connected by calls form clusters, and the
 * clusters are packed into a page instead of one long column.
 */
export function layoutFlow(graph: Graph, options: LayoutOptions = {}): FlowLayout {
  const { typeReferences = false, context = true, focus, expanded = new Set<string>() } = options;
  const findings = countFindings(graph);
  const listed = listedSeverities(graph.findings);

  // Only the repository's own code (V118, decision 1249): an untraced call or a package export
  // is said in the panel, never drawn.
  const shown = graph.nodes.filter(
    (n) =>
      n.kind !== 'unknown' &&
      n.kind !== 'external' &&
      (context || n.status !== 'unchanged') &&
      (!focus || focus.has(n.id)),
  );
  const shownEdges = graph.edges.filter((e) => typeReferences || e.kind !== 'type-reference');
  // A stylesheet of changed rules is one card (V105): its symbols leave the layout, the card
  // takes their place and their links. With none, everything below is as before.
  const { visible, candidateEdges, cards, weights } = foldStylesheets(
    shown,
    shownEdges,
    cardFiles(graph.nodes),
    expanded,
  );
  const byId = new Map(visible.map((n) => [n.id, n]));
  if (cards.size > 0) addCardFindings(cards, findings, listed);
  const width = (node: GraphNode) => cards.get(node.id)?.width ?? nodeWidth(node);
  const boxGroup = (node: GraphNode) => cards.get(node.id)?.group ?? groupOf(node);

  const { drawn, grouped, summaries, hidden } = summarize(
    neighboursOf(candidateEdges, byId),
    expanded,
    graph.findings,
  );

  const { nodes, edges } = drawnSymbols(visible, candidateEdges, drawn, grouped);

  const projects = graph.projects ?? [];
  const spans = summarySpans(summaries, byId, projects);

  const { boxes, boxOf } = fileBoxes(nodes, summaries, byId, width, boxGroup);

  const summaryEdges = summaryEdgesOf(summaries, boxOf);
  const links = [
    ...edges.map((e) => ({ from: e.from, to: e.to })),
    ...summaryEdges.map((e) => ({ from: e.source, to: e.target })),
  ];

  const { inner, boxSizes } = layoutBoxes(boxes, boxOf, links);

  const between = links
    .map((l) => ({ from: boxOf.get(l.from) ?? '', to: boxOf.get(l.to) ?? '' }))
    .filter((l) => l.from && l.to && l.from !== l.to);

  const { projectOfBox, frameOf, frames } = projectFrames(boxes, projects);
  const placedIn = placedInFrames(frameOf, frames, between);

  const { boxPositions, frameRects } = placeBoxes(boxSizes, between, frames, placedIn);

  const projectNodes = projectNodesOf(frames, frameRects);

  const boxSeverity = worstByBox(nodes, boxOf, listed);
  const boxCounts = mapCounts(nodes, boxOf, inner, findings, listed);
  const fileNodes: FileFlowNode[] = [...boxes].map(([id, box]) => {
    const size = boxSizes.get(id) ?? { width: 0, height: 0 };
    const frame = placedIn.get(id);
    const project = frameOf.has(id) ? projectOfBox.get(id) : undefined;
    return {
      id,
      type: 'file',
      position: boxPositions.get(id) ?? { x: 0, y: 0 },
      ...sized(size.width, size.height),
      selectable: false,
      ...(frame ? { parentId: frame, extent: 'parent' as const } : {}),
      data: {
        label: box.label,
        ...(project && box.file ? { local: pathInProject(box.file, project) } : {}),
        changed: box.changed,
        ...(boxSeverity.has(id) ? { severity: boxSeverity.get(id) } : {}),
        ...(boxCounts.has(id) ? { counts: boxCounts.get(id) } : {}),
      },
    };
  });

  const symbolNodes = symbolNodesOf(
    cards.size > 0 ? nodes.filter((n) => !cards.has(n.id)) : nodes,
    boxOf,
    inner,
    findings,
  );

  const summaryNodes: SummaryFlowNode[] = summaries
    .filter((s) => boxOf.has(s.id))
    .map((s) => {
      const span = spans.get(s.id);
      return {
        id: s.id,
        type: 'summary',
        parentId: boxOf.get(s.id) ?? '',
        extent: 'parent',
        ...placeOf(inner, s.id),
        data: {
          of: s.of,
          side: s.side,
          count: s.members.size,
          files: new Set([...s.members].map((m) => groupOf(byId.get(m) as GraphNode).id)).size,
          calls: s.calls,
          ...(span ? { projects: span } : {}),
          expanded: s.expanded,
        },
      };
    });

  const stylesheetNodes = stylesheetNodesOf(cards, boxOf, inner, findings);

  /** Between two projects' frames (not to a package outside every project). */
  const crosses = (edge: GraphEdge) => {
    const from = frameOf.get(boxOf.get(edge.from) ?? '');
    const to = frameOf.get(boxOf.get(edge.to) ?? '');
    return from !== undefined && to !== undefined && from !== to;
  };
  /** A symbol's edge, or a card's (V105): the links it stands for counted, no graph edge. */
  const flowEdge = (edge: GraphEdge) => {
    const flow = symbolEdge(edge, crosses(edge));
    const count = weights.get(edge.id);
    return count === undefined ? flow : { ...flow, data: { edge: null, count } };
  };

  const fileEdges = fileEdgesOf(edges, boxOf, crosses, weights);
  // After placement, so they move nothing.
  const hiddenEdges = typeReferences
    ? []
    : graph.edges
        .filter((e) => e.kind === 'type-reference' && boxOf.has(e.from) && boxOf.has(e.to))
        .map((edge) => symbolEdge(edge, crosses(edge)));

  return {
    // Parents before their children, as React Flow requires.
    nodes: [...projectNodes, ...fileNodes, ...symbolNodes, ...summaryNodes, ...stylesheetNodes],
    edges: [...edges.map(flowEdge), ...summaryEdges],
    fileEdges,
    hiddenEdges,
    hidden,
    members: new Map([
      ...summaries.map((s): [string, string[]] => [s.id, [...s.members]]),
      ...[...cards].map(([id, card]): [string, string[]] => [id, card.symbols.map((n) => n.id)]),
    ]),
  };
}

/**
 * Review state on a layout: reviewed marks, `--since` dimming and the selection. Nodes that
 * carry none of it are passed through unchanged, so a mark re-renders only what it touches.
 */
export function decorate(nodes: readonly FlowNode[], options: DecorateOptions = {}): FlowNode[] {
  const { reviewed, sinceOnly = false, selected = null } = options;
  return nodes.map((n) => {
    if (n.type === 'stylesheet') return decorateCard(n, reviewed, sinceOnly, selected);
    if (n.type !== 'symbol') return n;
    const isReviewed = reviewed?.has(n.id) ?? false;
    const settled = sinceOnly && n.data.node.since === 'same';
    const isSelected = n.id === selected;
    if (!isReviewed && !settled && !isSelected) return n;
    return {
      ...n,
      ...(isSelected ? { selected: true } : {}),
      data: { ...n.data, reviewed: isReviewed, settled },
    };
  });
}

/**
 * A stylesheet's card (V105): reviewed when every changed symbol in it is, settled when every one
 * is, ringed while closed on a pick among its symbols (the pick stays where it is, in the card).
 */
function decorateCard(
  n: StylesheetFlowNode,
  reviewed: ReadonlySet<string> | undefined,
  sinceOnly: boolean,
  selected: string | null,
): StylesheetFlowNode {
  const { changed, symbols, expanded, sameSince } = n.data;
  const isReviewed = changed.length > 0 && !!reviewed && changed.every((id) => reviewed.has(id));
  const settled = sinceOnly && sameSince;
  const holds = !expanded && selected !== null && symbols.includes(selected);
  if (!isReviewed && !settled && !holds) return n;
  return {
    ...n,
    ...(holds ? { selected: true } : {}),
    data: { ...n.data, reviewed: isReviewed, settled },
  };
}

/** The node that draws `id`: itself, the closed stylesheet card holding it (V105), or none. */
export function drawnAs(nodes: readonly FlowNode[], id: string): string {
  if (nodes.some((n) => n.id === id)) return id;
  const card = nodes.find(
    (n) => n.type === 'stylesheet' && !n.data.expanded && n.data.symbols.includes(id),
  );
  return card?.id ?? id;
}

/**
 * The project frame under a point of the canvas (flow coordinates), if any. Frames never take the
 * pointer on the map (their names would cover files, V8b): a click there reaches the canvas, which
 * asks this.
 */
export function projectAt(
  nodes: readonly FlowNode[],
  point: { x: number; y: number },
): string | undefined {
  // Frames are top-level nodes: their position is on the canvas.
  return nodes.find(
    (n) =>
      n.type === 'project' &&
      point.x >= n.position.x &&
      point.x <= n.position.x + n.width &&
      point.y >= n.position.y &&
      point.y <= n.position.y + n.height,
  )?.id;
}

/**
 * The edges React Flow is given, decorated. It checks every one on every frame of a move, and
 * edges were up to half the map's elements (V8c): on the map, a file pair's edges are drawn as
 * one; while the view of a large graph moves, only the selected symbol's are. The selected
 * symbol's edges include its type references the view hides (V101, decision 972); no other
 * hidden edge is given.
 */
export function edgesToDraw(
  layout: Pick<FlowLayout, 'edges' | 'fileEdges' | 'hiddenEdges'>,
  view: { map: boolean; moving: boolean; selected: string | null },
): FlowEdge[] {
  const { selected } = view;
  const own = (e: FlowEdge) => e.source === selected || e.target === selected;
  const picked = selected ? layout.hiddenEdges.filter(own) : [];
  const ownEdges = () => [...layout.edges.filter(own), ...picked];
  const all = view.map
    ? [...layout.fileEdges, ...ownEdges()]
    : picked.length > 0
      ? [...layout.edges, ...picked]
      : layout.edges;
  const drawn = view.moving && all.length > MOVING_EDGE_LIMIT ? ownEdges() : all;
  return decorateEdges(drawn, selected);
}

/**
 * The symbols on the canvas for a pick: drawn, or grouped in one of its own summaries, which is
 * linked to it, or in a closed stylesheet card (V105), which takes its symbols' links and, for a
 * pick in it, their summaries. One grouped in another symbol's summary is not: nothing on the
 * canvas links it to the pick. The detail panel marks a neighbour that is none of these (V101,
 * decision 972).
 */
export function onCanvas(layout: Pick<FlowLayout, 'nodes' | 'members'>, pick: string): Set<string> {
  const ids = new Set<string>();
  // A pick in a closed card is drawn as the card: its groups are the pick's own.
  const holder = drawnAs(layout.nodes, pick);
  for (const node of layout.nodes) {
    if (node.type === 'symbol') ids.add(node.id);
    else if (node.type === 'summary' && (node.data.of === pick || node.data.of === holder)) {
      for (const member of layout.members.get(node.id) ?? []) ids.add(member);
    } else if (node.type === 'stylesheet' && !node.data.expanded) {
      for (const symbol of node.data.symbols) ids.add(symbol);
    }
  }
  return ids;
}

/**
 * The level of the selected symbol's edges: over the other edges' 0, under the nodes' 2 (`canvas.css`),
 * so that a name they pass keeps its words (V119). React Flow adds nothing: `zIndexMode="manual"`.
 */
export const RAISED_EDGE_Z = 1;

/**
 * Edges of the selected symbol stand out, so its users and uses can be followed: drawn above the
 * other edges, taking no pointer (`edge-raised`), and around the cards (`routeEdges`), which hid them
 * before (V90, decision 836). Every other edge keeps its identity: only these are drawn again.
 */
export function decorateEdges(edges: readonly FlowEdge[], selected: string | null): FlowEdge[] {
  if (!selected) return [...edges];
  return edges.map((e) =>
    e.source === selected || e.target === selected
      ? { ...e, className: `${e.className} edge-active edge-raised`, zIndex: RAISED_EDGE_Z }
      : e,
  );
}

/** A kind of change in a reviewer's word (V118, decision 1248): on a card, under the panel's name. */
export const CHANGE_WORDS: Record<ChangeKind, string> = {
  added: 'added',
  removed: 'removed',
  modified: 'edited',
  moved: 'moved',
};

/** A node's mark for its kind of change (V90, decision 835): a glyph, an icon for moved. */
export function kindMark(
  tone: Tone,
): { kind: 'added' | 'removed' | 'modified' | 'moved'; glyph: string | null } | null {
  switch (tone) {
    case 'added':
      return { kind: tone, glyph: '+' };
    case 'removed':
      return { kind: tone, glyph: '−' };
    case 'modified':
      return { kind: tone, glyph: '~' };
    case 'moved':
      return { kind: tone, glyph: null };
    default:
      return null;
  }
}

const SEVERITIES: readonly Severity[] = ['error', 'warning', 'info'];
/** A severity's word (V118, decision 1248): an info is a note, as the head and the tab say. */
const SEVERITY_WORD: Record<Severity, string> = {
  error: 'error',
  warning: 'warning',
  info: 'note',
};
const severityWords = (n: number, severity: Severity) =>
  `${n} ${SEVERITY_WORD[severity]}${n === 1 ? '' : 's'}`;

/**
 * A node's findings as one count in the worst severity's colour, and each severity in words for
 * its tip (V90, decision 835); null without findings.
 */
export function findingCount(
  findings: Record<Severity, number>,
): { count: number; severity: Severity; words: string } | null {
  const present = SEVERITIES.filter((severity) => findings[severity] > 0);
  const worst = present[0];
  if (!worst) return null;
  return {
    count: present.reduce((n, severity) => n + findings[severity], 0),
    severity: worst,
    words: present.map((severity) => severityWords(findings[severity], severity)).join(', '),
  };
}

/**
 * A signature change with nothing left to update (V100, decision 969): an info whose change is
 * compatible, or whose users were all updated in this change. The Findings tab folds it, and the
 * head and the map do not count it. A graph from before `compatibility` and `untouched` has none.
 */
export function settled(finding: Finding): boolean {
  const { compatibility, untouched } = finding.data;
  return (
    finding.rule === 'signature-changed' &&
    finding.severity === 'info' &&
    (compatibility === 'compatible' || untouched === 0)
  );
}

/** Each symbol's worst finding that is not settled: what the map shows of it. */
function listedSeverities(findings: readonly Finding[]): Map<string, Severity> {
  const worst = new Map<string, Severity>();
  for (const finding of findings) {
    if (settled(finding)) continue;
    const was = worst.get(finding.symbol);
    if (!was || SEVERITIES.indexOf(finding.severity) < SEVERITIES.indexOf(was)) {
      worst.set(finding.symbol, finding.severity);
    }
  }
  return worst;
}

/** Each file box's map counts: its drawn symbols with a listed finding, at their cards' corners. */
function mapCounts(
  nodes: readonly GraphNode[],
  boxOf: ReadonlyMap<string, string>,
  inner: ReadonlyMap<string, Place>,
  findings: ReadonlyMap<string, Record<Severity, number>>,
  listed: ReadonlyMap<string, Severity>,
): Map<string, MapCount[]> {
  const counts = new Map<string, MapCount[]>();
  for (const node of nodes) {
    const box = boxOf.get(node.id);
    const at = inner.get(node.id);
    const count = findingCount(findings.get(node.id) ?? { error: 0, warning: 0, info: 0 });
    if (!listed.has(node.id) || !box || !at || !count) continue;
    counts.set(box, [
      ...(counts.get(box) ?? []),
      {
        symbol: node.id,
        x: at.x + at.width,
        y: at.y,
        count: count.count,
        severity: count.severity,
      },
    ]);
  }
  return counts;
}

/** Each file box's worst listed finding, over the symbols drawn in it. */
function worstByBox(
  nodes: readonly GraphNode[],
  boxOf: ReadonlyMap<string, string>,
  listed: ReadonlyMap<string, Severity>,
): Map<string, Severity> {
  const worst = new Map<string, Severity>();
  for (const node of nodes) {
    const severity = listed.get(node.id);
    const box = boxOf.get(node.id);
    if (!severity || !box) continue;
    const was = worst.get(box);
    if (!was || SEVERITIES.indexOf(severity) < SEVERITIES.indexOf(was)) worst.set(box, severity);
  }
  return worst;
}

interface Neighbours {
  id: string;
  of: string;
  side: SummaryData['side'];
  members: Set<string>;
  /** Every link between them and `of` is a call. */
  calls: boolean;
}

interface Member {
  id: string;
  width: number;
  changed: boolean;
}

/** The unchanged neighbours of each changed symbol, by side: one group per summary id. */
function neighboursOf(
  edges: readonly GraphEdge[],
  byId: ReadonlyMap<string, GraphNode>,
): Map<string, Neighbours> {
  const neighbours = new Map<string, Neighbours>();
  const addNeighbour = (
    of: string,
    side: SummaryData['side'],
    member: string,
    kind: GraphEdge['kind'],
  ) => {
    const id = summaryId(side, of);
    let group = neighbours.get(id);
    if (!group) neighbours.set(id, (group = { id, of, side, members: new Set(), calls: true }));
    group.members.add(member);
    if (kind !== 'call') group.calls = false;
  };
  for (const edge of edges) {
    const from = byId.get(edge.from) as GraphNode;
    const to = byId.get(edge.to) as GraphNode;
    if (to.status !== 'unchanged' && from.status === 'unchanged')
      addNeighbour(to.id, 'users', from.id, edge.kind);
    if (from.status !== 'unchanged' && to.status === 'unchanged')
      addNeighbour(from.id, 'uses', to.id, edge.kind);
  }
  return neighbours;
}

/** A group of neighbours past `NEIGHBOUR_LIMIT`, drawn as one node unless expanded. */
type Summary = Neighbours & { expanded: boolean };

/**
 * Few neighbours are drawn; many become a summary. A neighbour another side draws anyway, or a
 * user a finding names as still using something removed, is drawn too. `grouped` is every
 * neighbour; `hidden` the symbols drawn only inside a collapsed summary (symbol → summary).
 */
function summarize(
  neighbours: ReadonlyMap<string, Neighbours>,
  expanded: ReadonlySet<string>,
  findings: Graph['findings'],
): { drawn: Set<string>; grouped: Set<string>; summaries: Summary[]; hidden: Map<string, string> } {
  const drawn = new Set<string>();
  const grouped = new Set<string>();
  const summaries: Summary[] = [];
  for (const group of neighbours.values()) {
    for (const member of group.members) grouped.add(member);
    const big = group.members.size > NEIGHBOUR_LIMIT;
    const open = expanded.has(group.id);
    if (!big || open) for (const member of group.members) drawn.add(member);
    if (big) summaries.push({ ...group, expanded: open });
  }
  for (const finding of findings) {
    if (finding.rule !== 'removed-still-referenced') continue;
    for (const id of finding.related) if (grouped.has(id)) drawn.add(id);
  }
  const hidden = new Map<string, string>();
  for (const summary of summaries) {
    if (summary.expanded) continue;
    for (const member of summary.members) {
      if (!drawn.has(member) && !hidden.has(member)) hidden.set(member, summary.id);
    }
  }
  return { drawn, grouped, summaries, hidden };
}

/**
 * The symbols drawn and the edges between them: changed ones, neighbours drawn, and unchanged
 * symbols that are nobody's neighbour (deeper context) if an edge holds them.
 */
function drawnSymbols(
  visible: readonly GraphNode[],
  candidateEdges: readonly GraphEdge[],
  drawn: ReadonlySet<string>,
  grouped: ReadonlySet<string>,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const kept = (n: GraphNode) => n.status !== 'unchanged' || drawn.has(n.id) || !grouped.has(n.id);
  const candidates = new Set(visible.filter(kept).map((n) => n.id));
  const edges = candidateEdges.filter((e) => candidates.has(e.from) && candidates.has(e.to));
  const connected = new Set(edges.flatMap((e) => [e.from, e.to]));
  const nodes = visible.filter(
    (n) => candidates.has(n.id) && (n.status !== 'unchanged' || connected.has(n.id)),
  );
  return { nodes, edges };
}

/** How many projects a summary's neighbours come from, when more than one: summary → count. */
function summarySpans(
  summaries: readonly Summary[],
  byId: ReadonlyMap<string, GraphNode>,
  projects: readonly Project[],
): Map<string, number> {
  const spans = new Map<string, number>();
  if (projects.length > 1) {
    for (const summary of summaries) {
      const held = new Set<Project>();
      for (const member of summary.members) {
        const { file } = groupOf(byId.get(member) as GraphNode);
        const project = file === undefined ? undefined : projectOf(file, projects);
        if (project) held.add(project);
      }
      if (held.size > 1) spans.set(summary.id, held.size);
    }
  }
  return spans;
}

/** A file's or a package's box: its symbols and summaries, and whether any of them changed. */
interface Box {
  label: string;
  file: string | undefined;
  changed: boolean;
  members: Member[];
}

/** Boxes: a file or package each; a summary sits in its symbol's box. `boxOf`: member → box. */
function fileBoxes(
  nodes: readonly GraphNode[],
  summaries: readonly Summary[],
  byId: ReadonlyMap<string, GraphNode>,
  width: (node: GraphNode) => number,
  boxGroup: (node: GraphNode) => ReturnType<typeof groupOf>,
): { boxes: Map<string, Box>; boxOf: Map<string, string> } {
  const boxOf = new Map<string, string>();
  const boxes = new Map<string, Box>();
  const join = (member: Member, box: ReturnType<typeof groupOf>, changed: boolean) => {
    let entry = boxes.get(box.id);
    if (!entry) {
      boxes.set(
        box.id,
        (entry = { label: box.label, file: box.file, changed: false, members: [] }),
      );
    }
    entry.changed ||= changed;
    entry.members.push(member);
    boxOf.set(member.id, box.id);
  };
  for (const node of nodes) {
    join(
      { id: node.id, width: width(node), changed: node.status !== 'unchanged' },
      boxGroup(node),
      node.status !== 'unchanged',
    );
  }
  for (const summary of summaries) {
    const owner = byId.get(summary.of);
    if (!owner || !boxOf.has(summary.of)) continue;
    join({ id: summary.id, width: SUMMARY_WIDTH, changed: false }, boxGroup(owner), false);
  }
  return { boxes, boxOf };
}

/** Each summary drawn, linked to its symbol: from the summary for users, to it for uses. */
function summaryEdgesOf(
  summaries: readonly Summary[],
  boxOf: ReadonlyMap<string, string>,
): FlowEdge[] {
  return summaries
    .filter((s) => boxOf.has(s.id))
    .map((s) => ({
      id: `summary-edge:${s.id}`,
      source: s.side === 'users' ? s.id : s.of,
      target: s.side === 'users' ? s.of : s.id,
      className: 'edge-summary',
      data: { edge: null },
    }));
}

/** A stylesheet's card while laid out: its file's box, its size, the symbols it holds. */
interface Card {
  file: string;
  group: ReturnType<typeof groupOf>;
  width: number;
  /** The file's symbols in view, changed or not, in the graph's order. */
  symbols: GraphNode[];
  expanded: boolean;
}

/** A card's node in the layout: a changed node of its own, which takes its file's place. */
function cardNode(id: string, file: string): GraphNode {
  return {
    id,
    kind: 'rule',
    name: file,
    container: null,
    language: 'css',
    exported: false,
    status: 'modified',
    previousId: null,
    base: null,
    head: null,
  };
}

/** How many of `nodes` changed each way. */
function kindsOf(nodes: readonly GraphNode[]): Record<ChangeKind, number> {
  const kinds: Record<ChangeKind, number> = { added: 0, modified: 0, removed: 0, moved: 0 };
  for (const node of nodes) if (node.status !== 'unchanged') kinds[tone(node) as ChangeKind] += 1;
  return kinds;
}

/**
 * A stylesheet's or a test file's card: its file's name, and at its end the one way its symbols
 * changed, or each way with its count ("6 added", some 6 px a character).
 */
function cardWidth(name: string, symbols: readonly GraphNode[]): number {
  const ways = Object.entries(kindsOf(symbols)).filter(([, count]) => count > 0);
  const words = ways.reduce((sum, [kind, count]) => sum + `${count} ${kind}`.length * 6 + 8, 0);
  return clampWidth(name.length * NAME_CHAR + CARD_PAD + Math.max(WORD_ROOM, 28 + words));
}

/**
 * Stylesheets as cards (V105, decision 979): of each file in `files` with a changed symbol in
 * view, the symbols in view become one card, unless `expanded` holds it, which then stands beside
 * them to close it. A closed card's links are its symbols', one per neighbour and direction
 * (`weights`: how many each stands for); those between its own symbols are gone. With no such
 * file, the nodes and edges in view are what they were.
 */
function foldStylesheets(
  shown: readonly GraphNode[],
  shownEdges: readonly GraphEdge[],
  files: ReadonlySet<string>,
  expanded: ReadonlySet<string>,
): {
  visible: GraphNode[];
  candidateEdges: GraphEdge[];
  cards: Map<string, Card>;
  weights: Map<string, number>;
} {
  const cards = new Map<string, Card>();
  const weights = new Map<string, number>();
  const inView = new Set(shown.map((n) => n.id));
  const inViewEdges = shownEdges.filter((e) => inView.has(e.from) && inView.has(e.to));
  if (files.size === 0) return { visible: [...shown], candidateEdges: inViewEdges, cards, weights };

  const byFile = new Map<string, GraphNode[]>();
  for (const node of shown) {
    const { file } = groupOf(node);
    if (file !== undefined && files.has(file))
      byFile.set(file, [...(byFile.get(file) ?? []), node]);
  }
  /** Symbol → its closed card. */
  const cardOf = new Map<string, string>();
  for (const [file, symbols] of byFile) {
    if (!symbols.some((n) => n.status !== 'unchanged')) continue;
    const id = cardId(file);
    const open = expanded.has(id);
    const name = file.slice(file.lastIndexOf('/') + 1);
    cards.set(id, {
      file,
      group: groupOf(symbols[0] as GraphNode),
      width: cardWidth(name, symbols),
      symbols,
      expanded: open,
    });
    if (!open) for (const node of symbols) cardOf.set(node.id, id);
  }
  if (cards.size === 0) return { visible: [...shown], candidateEdges: inViewEdges, cards, weights };

  // The card where its file's first symbol was: boxes keep their order. An open card sits before
  // its symbols.
  const visible: GraphNode[] = [];
  const placed = new Set<string>();
  for (const node of shown) {
    const { file } = groupOf(node);
    const id = file === undefined ? undefined : cardId(file);
    if (id !== undefined && cards.has(id) && !placed.has(id)) {
      placed.add(id);
      visible.push(cardNode(id, file as string));
    }
    if (!cardOf.has(node.id)) visible.push(node);
  }

  // Links to a card's symbols become the card's, merged per pair in the order first met.
  const merged = new Map<string, { edges: GraphEdge[]; from: string; to: string }>();
  const order: (GraphEdge | string)[] = [];
  for (const edge of inViewEdges) {
    const from = cardOf.get(edge.from) ?? edge.from;
    const to = cardOf.get(edge.to) ?? edge.to;
    if (from === edge.from && to === edge.to) order.push(edge);
    else if (from !== to) {
      const id = `${from} → ${to}`;
      const pair = merged.get(id);
      if (pair) pair.edges.push(edge);
      else {
        merged.set(id, { edges: [edge], from, to });
        order.push(id);
      }
    }
  }
  const candidateEdges = order.map((entry): GraphEdge => {
    if (typeof entry !== 'string') return entry;
    const { edges, from, to } = merged.get(entry) as {
      edges: GraphEdge[];
      from: string;
      to: string;
    };
    const [first] = edges as [GraphEdge];
    const sides = new Set(edges.map((e) => e.side));
    const kinds = new Set(edges.map((e) => e.kind));
    const id = `rules-edge:${entry}`;
    weights.set(id, edges.length);
    return {
      id,
      from,
      to,
      kind: kinds.size === 1 ? first.kind : 'reference',
      side: sides.size === 1 ? first.side : 'both',
      resolution: edges.every((e) => e.resolution === 'unknown') ? 'unknown' : 'resolved',
      sites: {},
    };
  });
  return { visible, candidateEdges, cards, weights };
}

/** A closed card's findings are its symbols', summed, and its worst listed one theirs. */
function addCardFindings(
  cards: ReadonlyMap<string, Card>,
  findings: Map<string, Record<Severity, number>>,
  listed: Map<string, Severity>,
): void {
  for (const [id, card] of cards) {
    if (card.expanded) continue;
    const sum = { error: 0, warning: 0, info: 0 };
    let worst: Severity | undefined;
    for (const node of card.symbols) {
      const own = findings.get(node.id);
      if (own) for (const severity of SEVERITIES) sum[severity] += own[severity];
      const severity = listed.get(node.id);
      if (severity && (!worst || SEVERITIES.indexOf(severity) < SEVERITIES.indexOf(worst))) {
        worst = severity;
      }
    }
    if (sum.error + sum.warning + sum.info > 0) findings.set(id, sum);
    if (worst) listed.set(id, worst);
  }
}

/** Each card drawn, in its file's box, with its counts; no review state yet. */
function stylesheetNodesOf(
  cards: ReadonlyMap<string, Card>,
  boxOf: ReadonlyMap<string, string>,
  inner: ReadonlyMap<string, Place>,
  findings: ReadonlyMap<string, Record<Severity, number>>,
): StylesheetFlowNode[] {
  return [...cards]
    .filter(([id]) => boxOf.has(id))
    .map(([id, card]) => {
      const changed = card.symbols.filter((n) => n.status !== 'unchanged');
      const kinds = kindsOf(changed);
      const present = (Object.keys(kinds) as ChangeKind[]).filter((kind) => kinds[kind] > 0);
      const sum = { error: 0, warning: 0, info: 0 };
      for (const node of card.symbols) {
        const own = findings.get(node.id);
        if (own) for (const severity of SEVERITIES) sum[severity] += own[severity];
      }
      return {
        id,
        type: 'stylesheet',
        parentId: boxOf.get(id) ?? '',
        extent: 'parent',
        ...placeOf(inner, id),
        data: {
          file: card.file,
          name: card.file.slice(card.file.lastIndexOf('/') + 1),
          count: changed.length,
          kinds,
          kind: cardKind(id),
          noun: cardNoun(cardKind(id), changed),
          tone: present.length === 1 ? (present[0] as ChangeKind) : 'modified',
          findings: sum,
          symbols: card.symbols.map((n) => n.id),
          changed: changed.map((n) => n.id),
          sameSince: changed.every((n) => n.since === 'same'),
          expanded: card.expanded,
          reviewed: false,
          settled: false,
        },
      };
    });
}

/** Where a card is in its box, and how wide: as wide as its column (V119). */
interface Place {
  x: number;
  y: number;
  width: number;
}

/** A card's place as React Flow takes it. */
function placeOf(
  inner: ReadonlyMap<string, Place>,
  id: string,
): { position: { x: number; y: number } } & Sized {
  const { x, y, width } = inner.get(id) ?? { x: 0, y: 0, width: NODE_WIDTH.min };
  return { position: { x, y }, ...sized(width, NODE_HEIGHT) };
}

/**
 * A node's size, and the middle of its sides, where its edges end (V119). React Flow measures them in
 * the page when a node does not say them, and again each time the node's object changes (a pick, a
 * mark). When two changes came close together it did not: the pick stood without its edges, and no
 * fit moved the view.
 */
export function sized(width: number, height: number): Sized {
  const y = height / 2;
  return {
    width,
    height,
    measured: { width, height },
    handles: [
      { type: 'target', position: 'left' as Position, x: 0, y, width: 0, height: 0 },
      { type: 'source', position: 'right' as Position, x: width, y, width: 0, height: 0 },
    ],
  };
}

/**
 * Inside each box: dagre for symbols linked inside it, columns for the rest. `inner`: each
 * member's place in its box, padding included; `boxSizes`: each box's size.
 */
function layoutBoxes(
  boxes: ReadonlyMap<string, Box>,
  boxOf: ReadonlyMap<string, string>,
  links: readonly { from: string; to: string }[],
): {
  inner: Map<string, Place>;
  boxSizes: Map<string, { width: number; height: number }>;
} {
  const inner = new Map<string, Place>();
  const boxSizes = new Map<string, { width: number; height: number }>();
  for (const [id, box] of boxes) {
    const internal = links.filter((l) => boxOf.get(l.from) === id && boxOf.get(l.to) === id);
    const placed = layoutBox(box.members, internal);
    for (const [member, at] of placed.positions) {
      inner.set(member, { ...at, x: at.x + GROUP_PAD.side, y: at.y + GROUP_PAD.top });
    }
    boxSizes.set(id, {
      width: placed.width + 2 * GROUP_PAD.side,
      height: placed.height + GROUP_PAD.top + GROUP_PAD.bottom,
    });
  }
  return { inner, boxSizes };
}

/** A project's frame: its project and how many of its symbols drawn changed. */
interface Frame {
  project: Project;
  changed: number;
}

/**
 * Projects: when the files drawn belong to two or more, each is a frame around its files.
 * `projectOfBox`: each box's project, framed or not; `frameOf`: each framed box's frame.
 */
function projectFrames(
  boxes: ReadonlyMap<string, Box>,
  projects: readonly Project[],
): {
  projectOfBox: Map<string, Project>;
  frameOf: Map<string, string>;
  frames: Map<string, Frame>;
} {
  const projectOfBox = new Map<string, Project>();
  for (const [id, box] of boxes) {
    const project = box.file === undefined ? undefined : projectOf(box.file, projects);
    if (project) projectOfBox.set(id, project);
  }
  const frameOf = new Map<string, string>();
  const frames = new Map<string, Frame>();
  if (new Set(projectOfBox.values()).size > 1) {
    for (const [box, project] of projectOfBox) {
      const id = `project:${project.folder}`;
      let frame = frames.get(id);
      if (!frame) frames.set(id, (frame = { project, changed: 0 }));
      frame.changed += boxes.get(box)?.members.filter((m) => m.changed).length ?? 0;
      frameOf.set(box, id);
    }
  }
  return { projectOfBox, frameOf, frames };
}

/**
 * The frame each box is drawn in: its own, or for a box in no project (a package, the dynamic
 * calls) the frame it has the most links with, among its users as without frames: beside every
 * frame, a package used by hundreds of symbols drew long fans of edges (Qwik). It still belongs to
 * no project.
 */
function placedInFrames(
  frameOf: ReadonlyMap<string, string>,
  frames: ReadonlyMap<string, Frame>,
  between: readonly { from: string; to: string }[],
): Map<string, string> {
  const placedIn = new Map(frameOf);
  if (frames.size > 0) {
    const weights = new Map<string, Map<string, number>>();
    for (const { from, to } of between) {
      for (const [box, other] of [
        [from, to],
        [to, from],
      ] as const) {
        const frame = frameOf.get(other);
        if (frameOf.has(box) || !frame) continue;
        const byFrame = weights.get(box) ?? new Map<string, number>();
        byFrame.set(frame, (byFrame.get(frame) ?? 0) + 1);
        weights.set(box, byFrame);
      }
    }
    for (const [box, byFrame] of weights) {
      let best: [string, number] | undefined;
      for (const entry of byFrame) if (!best || entry[1] > best[1]) best = entry;
      if (best) placedIn.set(box, best[0]);
    }
  }
  return placedIn;
}

/**
 * Between boxes: clusters connected by edges, each laid out by dagre, packed into a page. With
 * frames, the boxes in a frame are packed so inside it; frames (and a box in none, linked to no
 * frame) are placed in rows in the order of the links between them. A box in a frame is placed
 * from its frame's corner.
 */
function placeBoxes(
  boxSizes: ReadonlyMap<string, { width: number; height: number }>,
  between: readonly { from: string; to: string }[],
  frames: ReadonlyMap<string, Frame>,
  placedIn: ReadonlyMap<string, string>,
): { boxPositions: Map<string, { x: number; y: number }>; frameRects: Map<string, Rect> } {
  const boxPositions = new Map<string, { x: number; y: number }>();
  const frameRects = new Map<string, Rect>();
  if (frames.size === 0) {
    const packed = packClusters([...boxSizes], between, { x: MARGIN, y: MARGIN });
    for (const [id, at] of packed.positions) boxPositions.set(id, at);
  } else {
    for (const [id, frame] of frames) {
      const light = frame.changed === 0;
      const pad = light ? LIGHT_FRAME_PAD : FRAME_PAD;
      const inside = new Set([...placedIn].filter(([, at]) => at === id).map(([box]) => box));
      const packed = packClusters(
        [...inside].map((box) => [box, boxSizes.get(box) ?? { width: 0, height: 0 }]),
        between.filter((l) => inside.has(l.from) && inside.has(l.to)),
        { x: pad.side, y: pad.top },
      );
      for (const [box, at] of packed.positions) boxPositions.set(box, at);
      frameRects.set(id, {
        x: 0,
        y: 0,
        width: Math.max(bandWidth(frame.project), packed.width + 2 * pad.side),
        height: packed.height + pad.top + pad.bottom,
      });
    }
    const outer = (box: string) => placedIn.get(box) ?? box;
    const placed = packFrames(
      [...frameRects, ...[...boxSizes].filter(([id]) => !placedIn.has(id))],
      between.map((l) => ({ from: outer(l.from), to: outer(l.to) })).filter((l) => l.from !== l.to),
      { x: MARGIN, y: MARGIN },
    );
    for (const [id, at] of placed.positions) {
      const frame = frameRects.get(id);
      if (frame) frameRects.set(id, { ...frame, ...at });
      else boxPositions.set(id, at);
    }
  }
  return { boxPositions, frameRects };
}

/** Each frame as a node, at its place on the page. */
function projectNodesOf(
  frames: ReadonlyMap<string, Frame>,
  frameRects: ReadonlyMap<string, Rect>,
): ProjectFlowNode[] {
  return [...frames].map(([id, { project, changed }]) => {
    const rect = frameRects.get(id) ?? { x: 0, y: 0, width: 0, height: 0 };
    return {
      id,
      type: 'project',
      position: { x: rect.x, y: rect.y },
      // No edge ends at a frame.
      ...sized(rect.width, rect.height),
      handles: [],
      selectable: false,
      data: {
        name: project.name,
        folder: project.folder,
        ...(project.kind ? { kind: project.kind } : {}),
        changed,
      },
    };
  });
}

/** Each symbol drawn as a node in its box, with its findings counted; no review state yet. */
function symbolNodesOf(
  nodes: readonly GraphNode[],
  boxOf: ReadonlyMap<string, string>,
  inner: ReadonlyMap<string, Place>,
  findings: ReadonlyMap<string, Record<Severity, number>>,
): SymbolFlowNode[] {
  return nodes.map((node) => ({
    id: node.id,
    type: 'symbol',
    parentId: boxOf.get(node.id) ?? '',
    extent: 'parent',
    ...placeOf(inner, node.id),
    data: {
      node,
      tone: tone(node),
      label: canvasLabel(node),
      signature: cardSignature(node),
      tags: node.delta
        ? Object.entries(node.delta)
            .filter(([, on]) => on)
            .map(([tag]) => tag)
        : [],
      findings: findings.get(node.id) ?? { error: 0, warning: 0, info: 0 },
      reviewed: false,
      settled: false,
    },
  }));
}

/** A symbol's edge, styled by its side, kind and resolution, and whether it crosses frames. */
function symbolEdge(edge: GraphEdge, cross: boolean): FlowEdge {
  return {
    id: edge.id,
    source: edge.from,
    target: edge.to,
    className: [
      `edge-${edge.side}`,
      `edge-${edge.kind}`,
      edge.resolution === 'unknown' ? 'edge-unknown' : '',
      cross ? 'edge-cross' : '',
    ]
      .filter(Boolean)
      .join(' '),
    data: { edge },
  };
}

/**
 * For the map: one edge per pair of linked boxes, as thick as its symbols' edges are many (a
 * stylesheet card's edge counts the links it stands for, `weights`). A file pair's edge is drawn
 * as its symbols' edges are when they all share a side.
 */
function fileEdgesOf(
  edges: readonly GraphEdge[],
  boxOf: ReadonlyMap<string, string>,
  crosses: (edge: GraphEdge) => boolean,
  weights: ReadonlyMap<string, number>,
): FlowEdge[] {
  const pairs = new Map<
    string,
    { source: string; target: string; sides: Set<GraphEdge['side']>; count: number; cross: boolean }
  >();
  for (const edge of edges) {
    const source = boxOf.get(edge.from);
    const target = boxOf.get(edge.to);
    if (!source || !target || source === target) continue;
    const id = `files:${source} → ${target}`;
    let pair = pairs.get(id);
    if (!pair) pairs.set(id, (pair = { source, target, sides: new Set(), count: 0, cross: false }));
    pair.sides.add(edge.side);
    pair.count += weights.get(edge.id) ?? 1;
    pair.cross ||= crosses(edge);
  }
  return [...pairs].map(([id, pair]) => {
    const [side = 'both'] = pair.sides.size === 1 ? pair.sides : [];
    return {
      id,
      source: pair.source,
      target: pair.target,
      className: [
        'edge-files',
        `edge-files-${pair.count >= 10 ? 4 : pair.count >= 4 ? 3 : pair.count >= 2 ? 2 : 1}`,
        `edge-${side}`,
        pair.cross ? 'edge-cross' : '',
      ]
        .filter(Boolean)
        .join(' '),
      data: { edge: null, count: pair.count },
    };
  });
}

/**
 * Places inside a box (top-left corners, from 0): dagre, left to right, for members with an edge
 * inside the box; the others, changed ones first, in columns to the right. Every card of a column
 * is as wide as the widest, which takes no room: dagre's own columns are that wide.
 */
function layoutBox(
  members: readonly Member[],
  internal: readonly { from: string; to: string }[],
): { positions: Map<string, Place>; width: number; height: number } {
  const positions = new Map<string, Place>();
  const dense = internal.length > MAX_BOX_EDGES;
  const linked = new Set(dense ? [] : internal.flatMap((l) => [l.from, l.to]));
  let width = 0;
  let height = 0;

  const layered = members.filter((m) => linked.has(m.id));
  if (layered.length > 0) {
    const local = new dagre.graphlib.Graph();
    local.setGraph({ rankdir: 'LR', nodesep: 12, ranksep: 40 });
    local.setDefaultEdgeLabel(() => ({}));
    for (const m of layered) local.setNode(m.id, { width: m.width, height: NODE_HEIGHT });
    for (const l of internal) local.setEdge(l.from, l.to);
    dagre.layout(local);
    const placed = layered.map((m) => ({ id: m.id, ...placement(local, m.id) }));
    // Left to right, a rank's nodes share their centre's x.
    const widest = new Map<number, number>();
    const rank = (p: Placement) => Math.round(p.x);
    for (const p of placed) widest.set(rank(p), Math.max(widest.get(rank(p)) ?? 0, p.width));
    const left = Math.min(...placed.map((p) => p.x - p.width / 2));
    const top = Math.min(...placed.map((p) => p.y - p.height / 2));
    for (const p of placed) {
      const wide = widest.get(rank(p)) ?? p.width;
      const x = p.x - wide / 2 - left;
      const y = p.y - p.height / 2 - top;
      positions.set(p.id, { x, y, width: wide });
      width = Math.max(width, x + wide);
      height = Math.max(height, y + p.height);
    }
  }

  const loose = members
    .filter((m) => !linked.has(m.id))
    .sort((a, b) => Number(b.changed) - Number(a.changed));
  let x = layered.length > 0 ? width + 2 * WRAP_GAP.x : 0;
  // A dense box is all columns: about square (symbols are some four times wider than tall).
  const rows = dense ? Math.max(WRAP_ROWS, Math.ceil(Math.sqrt(loose.length * 4))) : WRAP_ROWS;
  for (let start = 0; start < loose.length; start += rows) {
    const column = loose.slice(start, start + rows);
    const wide = Math.max(...column.map((m) => m.width));
    column.forEach((m, row) =>
      positions.set(m.id, { x, y: row * (NODE_HEIGHT + WRAP_GAP.y), width: wide }),
    );
    width = Math.max(width, x + wide);
    height = Math.max(height, column.length * (NODE_HEIGHT + WRAP_GAP.y) - WRAP_GAP.y);
    x += wide + WRAP_GAP.x;
  }
  return { positions, width, height };
}

/**
 * Top-left corners of the boxes, from `origin`: boxes connected by edges form a cluster laid out
 * left to right by dagre; clusters are placed in rows, tallest first, on a page about
 * `PAGE_ASPECT` wide. Also the size they take, from `origin`.
 */
function packClusters(
  boxes: readonly [string, { width: number; height: number }][],
  links: readonly { from: string; to: string }[],
  origin: { x: number; y: number },
): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
  // Union-find over boxes.
  const parent = new Map(boxes.map(([id]) => [id, id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    parent.set(id, root);
    return root;
  };
  for (const l of links) parent.set(find(l.from), find(l.to));
  const clusters = new Map<string, [string, { width: number; height: number }][]>();
  for (const box of boxes) {
    const root = find(box[0]);
    clusters.set(root, [...(clusters.get(root) ?? []), box]);
  }

  const laidOut = [...clusters.values()].map((members, order) => {
    const ids = new Set(members.map(([id]) => id));
    const positions = new Map<string, { x: number; y: number }>();
    if (members.length === 1) {
      const [[id, size]] = members as [[string, { width: number; height: number }]];
      positions.set(id, { x: 0, y: 0 });
      return { positions, width: size.width, height: size.height, order };
    }
    const graph = new dagre.graphlib.Graph();
    graph.setGraph({ rankdir: 'LR', nodesep: 30, ranksep: 90 });
    graph.setDefaultEdgeLabel(() => ({}));
    for (const [id, size] of members) graph.setNode(id, { ...size });
    for (const l of links) if (ids.has(l.from) && ids.has(l.to)) graph.setEdge(l.from, l.to);
    dagre.layout(graph);
    const placed = members.map(([id]) => ({ id, ...placement(graph, id) }));
    const left = Math.min(...placed.map((p) => p.x - p.width / 2));
    const top = Math.min(...placed.map((p) => p.y - p.height / 2));
    let width = 0;
    let height = 0;
    for (const p of placed) {
      const x = p.x - p.width / 2 - left;
      const y = p.y - p.height / 2 - top;
      positions.set(p.id, { x, y });
      width = Math.max(width, x + p.width);
      height = Math.max(height, y + p.height);
    }
    return { positions, width, height, order };
  });

  laidOut.sort((a, b) => b.height - a.height || b.width - a.width || a.order - b.order);
  return placeInRows(laidOut, origin);
}

/**
 * Top-left corners of project frames (and of boxes in none), in reading order: dagre ranks them
 * left to right by the links between them (callers before what they call), and they are placed in
 * rows in that order, the tallest first within a rank; those linked to nothing come last. Dagre's
 * own columns run 3 to 8 times wider than high with frames (Bitwarden); rows keep the page about
 * `PAGE_ASPECT` wide.
 */
function packFrames(
  items: readonly [string, Size][],
  links: readonly { from: string; to: string }[],
  origin: { x: number; y: number },
): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({ rankdir: 'LR', nodesep: 30, ranksep: 90 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const [id, { width, height }] of items) graph.setNode(id, { width, height });
  for (const l of links) graph.setEdge(l.from, l.to);
  dagre.layout(graph);
  const linked = new Set(links.flatMap((l) => [l.from, l.to]));
  // Left to right, a rank's nodes share their centre's x.
  const ordered = items.map(([id, size], order) => ({
    positions: new Map([[id, { x: 0, y: 0 }]]),
    width: size.width,
    height: size.height,
    alone: !linked.has(id),
    rank: Math.round(placement(graph, id).x),
    order,
  }));
  ordered.sort(
    (a, b) =>
      Number(a.alone) - Number(b.alone) ||
      a.rank - b.rank ||
      b.height - a.height ||
      b.width - a.width ||
      a.order - b.order,
  );
  return placeInRows(ordered, origin);
}

/** Laid-out groups (positions from their own top-left) placed in rows, in the order given. */
function placeInRows(
  laidOut: readonly {
    positions: Map<string, { x: number; y: number }>;
    width: number;
    height: number;
  }[],
  origin: { x: number; y: number },
): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
  const area = laidOut.reduce(
    (sum, c) => sum + (c.width + CLUSTER_GAP) * (c.height + CLUSTER_GAP),
    0,
  );
  const pageWidth = Math.max(...laidOut.map((c) => c.width), Math.sqrt(area * PAGE_ASPECT));

  const result = new Map<string, { x: number; y: number }>();
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  let width = 0;
  for (const cluster of laidOut) {
    if (x > 0 && x + cluster.width > pageWidth) {
      x = 0;
      y += rowHeight + CLUSTER_GAP;
      rowHeight = 0;
    }
    for (const [id, at] of cluster.positions) {
      result.set(id, { x: origin.x + x + at.x, y: origin.y + y + at.y });
    }
    width = Math.max(width, x + cluster.width);
    x += cluster.width + CLUSTER_GAP;
    rowHeight = Math.max(rowHeight, cluster.height);
  }
  return { positions: result, width, height: y + rowHeight };
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** dagre's placement: a node's center and size. */
type Placement = Rect;

interface Size {
  width: number;
  height: number;
}

/** Wide enough for a frame's name band: the name and kind, the start of the folder, "12 changed". */
function bandWidth(project: Project): number {
  return Math.round(project.name.length * 8 + (project.kind ? 36 : 0) + 190);
}

/** dagre's node labels are untyped; after layout they hold center and size. */
function placement(graph: DagreGraph, id: string): Placement {
  return graph.node(id) as Placement;
}

/** The box a node is drawn in: its file (whose path it gives), its package, or the dynamic calls.
 * */
export function groupOf(node: GraphNode): { id: string; label: string; file?: string } {
  if (node.kind === 'unknown') return { id: 'group:unknown', label: 'dynamic calls' };
  const file = node.id.slice(0, node.id.indexOf('#'));
  if (node.kind === 'external') return { id: `group:package:${file}`, label: `package ${file}` };
  return { id: `group:file:${file}`, label: file, file };
}

export function tone(node: GraphNode): Tone {
  if (node.kind === 'external') return 'external';
  if (node.kind === 'unknown') return 'unknown';
  if (node.status === 'unchanged') return 'context';
  if (
    node.status === 'modified' &&
    node.delta?.moved &&
    !node.delta.signature &&
    !node.delta.body
  ) {
    return 'moved';
  }
  return node.status;
}

/**
 * `Class.method`, a package export, `file (top level)`, the unresolved callee, or a template:
 * its file (`foo.component.html`), or `FooComponent template` when inline.
 */
export function label(node: GraphNode): string {
  const local = node.id.slice(node.id.indexOf('#') + 1);
  if (node.kind === 'module') return 'top level';
  if (node.kind === 'unknown') return node.id.replace(/^unknown:/, '');
  if (local === '(template)')
    return node.id.slice(node.id.lastIndexOf('/') + 1, node.id.indexOf('#'));
  if (local.endsWith('.(template)')) return `${local.slice(0, -'.(template)'.length)} template`;
  return local;
}

/**
 * A card's name on the canvas (V118, decision 1250): top-level code by its file, "tests in
 * transitions.test.ts" or "main.ts, top level", where a card alone would say "top level" of no
 * file; any other symbol by its `label`.
 */
export function canvasLabel(node: GraphNode): string {
  if (node.kind !== 'module') return label(node);
  const file = node.id.slice(0, node.id.indexOf('#'));
  const name = file.slice(file.lastIndexOf('/') + 1);
  return isTestFile(file) ? `tests in ${name}` : `${name}, top level`;
}

/** A signature's characters a node keeps (V90): more than its widest box shows, never laid out
 * whole (a generated type's runs to thousands). */
const SIGNATURE_CHARS = 80;

/** What a signature opens with that says what the symbol is: kept when its name is left out. */
const DECLARES = /(?:^|\s)((?:abstract )?class|interface|enum|namespace|get|set)$/;

/**
 * A card's second line (V119): its signature without its name, which the first line says:
 * "(order: Order): string[]", "= number", "class extends Tool"; its kind when it has no more to say.
 * The file is the box around it.
 */
export function cardSignature(node: GraphNode): string {
  if (node.kind === 'unknown') return 'dynamic call';
  if (node.kind === 'external') return 'package export';
  if (node.kind === 'module') return 'code outside declarations';
  const signature = withoutName((node.head ?? node.base)?.signature ?? '', node.name);
  // One of its name alone ("const carts") says what the symbol is.
  return signature.slice(0, SIGNATURE_CHARS) || kindWord(node);
}

/** A symbol's kind in a word: a `const` is a constant, as a reviewer says it. */
export function kindWord(node: GraphNode): string {
  if (node.kind !== 'variable') return node.kind;
  const signature = (node.head ?? node.base)?.signature ?? '';
  return /^(?:export\s+)?(?:declare\s+)?const\b/.test(signature) ? 'constant' : 'variable';
}

function withoutName(signature: string, name: string): string {
  for (let at = signature.indexOf(name); at >= 0; at = signature.indexOf(name, at + 1)) {
    const [before, after] = [signature.slice(0, at), signature.slice(at + name.length)];
    // Its own name comes after words only ("protected readonly"), and is not a part of another.
    if (name === '' || !/^(?:[\w-]+ )*$/.test(before)) break;
    if (/^[\w$]/.test(after)) continue;
    const declares = DECLARES.exec(before.trimEnd())?.[1] ?? '';
    return (declares ? declares + after : after.replace(/^[?!]?:? /, '')).trim();
  }
  return signature;
}

/** Wide enough for a name, its kind of change and a finding's sign; a signature may be cut. */
function nodeWidth(node: GraphNode): number {
  const changed = node.status !== 'unchanged';
  return clampWidth(canvasLabel(node).length * NAME_CHAR + CARD_PAD + (changed ? WORD_ROOM : 0));
}

function clampWidth(width: number): number {
  return Math.min(NODE_WIDTH.max, Math.max(NODE_WIDTH.min, Math.ceil(width)));
}

/**
 * Each symbol's findings by severity, those the Findings tab lists (V118, decision 1251): a
 * settled signature change is counted in the tab's fold only, so a card agrees with the tab.
 */
function countFindings(graph: Graph): Map<string, Record<Severity, number>> {
  const counts = new Map<string, Record<Severity, number>>();
  for (const finding of graph.findings) {
    if (settled(finding)) continue;
    const count = counts.get(finding.symbol) ?? { error: 0, warning: 0, info: 0 };
    count[finding.severity] += 1;
    counts.set(finding.symbol, count);
  }
  return counts;
}
