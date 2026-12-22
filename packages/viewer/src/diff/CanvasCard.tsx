// The Graph page's canvas (V61, V72; V119, decision 1254): its pane, edge to edge, what the change is
// for over it, what it shows in one menu at its corner; and what stands there without a graph.
import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Finding } from '@symbiote/core';
import type { decorate } from '../graph/flow.js';
import type { useLayout } from '../graph/useLayout.js';
import { GraphIcon } from '../ui/icons.js';
import { glassRim } from '../ui/glass-rim.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { readStored, writeStored } from '../ui/stored.js';
import { tip } from '../ui/tip.js';
import { useDismiss } from '../ui/useDismiss.js';
import { Canvas } from './Canvas.js';
import type { FindingFold } from './review.js';
import { SummaryCard } from './SummaryCard.js';
import type { AboutAnswer } from './useAbout.js';
import type { State } from './useDiffGraph.js';

/** Whether this browser shows the small map of the whole graph. */
const MAP_KEY = 'symbiote.viewer.small-map';

/** No graph here: what to run, or a graph file to choose or drop. */
export function DropZone({
  error,
  onFile,
}: {
  error?: string | undefined;
  onFile: (file: File) => void;
}) {
  return (
    <Nothing
      icon={<GraphIcon />}
      title="No Change to Review Here"
      action={
        <label className="button">
          Choose a Graph File…
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
            }}
          />
        </label>
      }
    >
      <p>
        Run <code>symbiote view main</code>, or drop here a graph that{' '}
        <code>symbiote diff main --out graph.json</code> wrote.
      </p>
      {error && <p className="error">{error}</p>}
    </Nothing>
  );
}

/** One thing the canvas shows or not. */
function Toggle({
  on,
  onChange,
  hint,
  keys,
  children,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  hint: string;
  keys?: string;
  children: ReactNode;
}) {
  return (
    <label className="toggle" {...tip(hint, { side: 'top', ...(keys ? { keys } : {}) })}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      {children}
      {keys && <kbd aria-hidden="true">{keys}</kbd>}
    </label>
  );
}

/**
 * What the canvas shows (V119): its boxes to tick (V90, decision 838) and what its lines mean, in the
 * glossary's words (V118, decision 1248), in one menu at its corner; the legend's foot until then.
 */
function ShowMenu({ frames, children }: { frames: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  return (
    <div className="show-box" ref={box}>
      <button
        type="button"
        className="show-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...tip(open ? undefined : 'What the graph shows, and what its lines mean')}
        onClick={() => setOpen((on) => !on)}
      >
        Show
      </button>
      {open && (
        <div
          className="over show-pop"
          role="dialog"
          aria-label="What the graph shows"
          ref={glassRim}
        >
          {children}
          <hr />
          <div className="legend">
            <span className="legend-edge edge-head">added in this branch</span>
            <span className="legend-edge edge-base">removed in this branch</span>
            {frames && <span className="legend-edge edge-cross">crosses projects</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** The canvas's pane: the summary over it, the canvas, its zoom and its Show menu at its corners. */
export function CanvasCard({
  state,
  about,
  layout,
  flowNodes,
  pending,
  selected,
  setSelected,
  focus,
  setFocus,
  project,
  toggleSummary,
  reveal,
  framing,
  sinceOnly,
  setSinceOnly,
  context,
  setContext,
  typeReferences,
  setTypeReferences,
  findings,
  onPick,
  under,
}: {
  state: Extract<State, { status: 'ready' }>;
  /** The commits' and a pull request's words, once read. */
  about: AboutAnswer | null;
  layout: ReturnType<typeof useLayout>['layout'];
  flowNodes: ReturnType<typeof decorate> | undefined;
  pending: boolean;
  selected: string | null;
  setSelected: (id: string | null) => void;
  focus: boolean;
  setFocus: (focus: boolean) => void;
  /** The one project shown, the canvas's scope. */
  project: string | null;
  toggleSummary: (id: string) => void;
  /** What to fit after a group is shown or hidden. */
  reveal: string[] | null;
  /** Bumped by F (V109): the canvas frames its view anew, as its first. */
  framing: number;
  sinceOnly: boolean;
  setSinceOnly: (on: boolean) => void;
  context: boolean;
  setContext: (on: boolean) => void;
  typeReferences: boolean;
  setTypeReferences: (on: boolean) => void;
  /** The listed findings: what the summary names to check first. */
  findings: { shown: Finding[]; folds: FindingFold[] };
  /** Picks the symbol the summary names. */
  onPick: (id: string) => void;
  /** The inspector when it is open over the page (`floats`): the canvas ends at its edge. */
  under: { width: number | undefined } | null;
}) {
  const [smallMap, setSmallMap] = useState(() => readStored(MAP_KEY) === 'shown');
  return (
    <section className="pane canvas-pane" aria-label="The graph">
      {/* What the branch is for, above the canvas (V118, decision 1247). */}
      <SummaryCard
        graph={state.graph}
        findings={findings}
        branch={state.branchReview?.branch}
        answer={about}
        onPick={onPick}
      />
      <div
        className="canvas-stage"
        data-makes-room={under ? '' : undefined}
        {...(under?.width
          ? { style: { '--inspector-width': `${under.width}px` } as CSSProperties }
          : {})}
      >
        {layout && flowNodes ? (
          <Canvas
            nodes={flowNodes}
            edges={layout.edges}
            fileEdges={layout.fileEdges}
            hiddenEdges={layout.hiddenEdges}
            layoutNodes={layout.nodes}
            pending={pending}
            selected={selected}
            focus={focus}
            scope={project}
            smallMap={smallMap}
            onSelect={setSelected}
            onToggleSummary={toggleSummary}
            reveal={reveal}
            framing={framing}
          />
        ) : (
          // The first layout: the list is there meanwhile.
          <Reading className="layout-pending">Laying out…</Reading>
        )}
        {layout && (
          <ShowMenu frames={layout.nodes[0]?.type === 'project'}>
            <Toggle
              on={context}
              onChange={setContext}
              hint="Draw the code this branch did not change that calls or is used by the change"
            >
              Unchanged code
            </Toggle>
            <Toggle
              on={typeReferences}
              onChange={setTypeReferences}
              hint="Draw the links where code only names a type: its parameters, fields, results"
            >
              {/* Its line, as the legend's (V101): Focus and a pick draw them whatever is ticked. */}
              Type uses <span className="legend-edge edge-type-reference" />
            </Toggle>
            <Toggle
              on={focus}
              onChange={setFocus}
              hint="Draw only the picked symbol and what it is linked to"
              keys="f"
            >
              Only its links
            </Toggle>
            {state.graph.since && (
              <Toggle
                on={sinceOnly}
                onChange={setSinceOnly}
                hint="Leave out symbols changed the same way as in the earlier version"
              >
                Only changes since {state.graph.since.sha.slice(0, 7)}
              </Toggle>
            )}
            <Toggle
              on={smallMap}
              onChange={(on) => {
                setSmallMap(on);
                writeStored(MAP_KEY, on ? 'shown' : 'hidden');
              }}
              hint="The whole graph in the corner, to move the view on"
            >
              Small map
            </Toggle>
          </ShowMenu>
        )}
      </div>
    </section>
  );
}
