// Live's page around its canvas (V119), drawn once for both modes: the toolbar with the canvas's
// controls, the canvas in its pane, edge to edge, and the details of what is picked. In a window of
// 2,000 px or more the details are the page's inspector until the person hides it; where they are
// not beside the canvas, a pick opens them over it. A pick never changes the canvas's size, so it
// lays nothing out (decision 1175); it is kept in the tab with the view (1173).
import { ReactFlowProvider } from '@xyflow/react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Inspector, InspectorButton, useInspector } from '../ui/Inspector.js';
import { Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { useMedia } from '../ui/useMedia.js';
import {
  CORE_PICK,
  pickDrawn,
  readLiveView,
  writeLiveView,
  type LivePick,
  type SpecPick,
} from './live-pick.js';
import type { LiveJumpIn } from './live-spec.js';
import { FIRST_VIEW, type LiveViewport } from './live-view.js';
import { LiveCanvas, type LiveCanvasProps } from './LiveCanvas.js';
import { LiveHelp, LiveZoom } from './LiveTools.js';

/** A window this wide or wider has room for the details beside the canvas. */
const WIDE = '(min-width: 2000px)';

/** What a mode's details are given: what is picked, and what the page hears back. */
export interface LiveDetailsAt<P extends string, S extends string, C extends P> {
  pick: SpecPick<P, S, C>;
  onPick: (pick: SpecPick<P, S, C>) => void;
  /** Over the canvas: closes them, the core picked again. */
  onClose?: () => void;
  /** Hears the jumps as drawn, for the keys that open them (decision 1179). */
  onJumps: (jumps: readonly LiveJumpIn[]) => void;
}

export interface LiveFrameProps<P extends string, S extends string, C extends P> extends Pick<
  LiveCanvasProps<P, S, C>,
  | 'spec'
  | 'groups'
  | 'wires'
  | 'now'
  | 'groupWords'
  | 'participants'
  | 'heard'
  | 'hover'
  | 'nothing'
> {
  /** The canvas's name: "Your workspaces". */
  label: string;
  /** Under the title: who works, what waits. */
  line?: ReactNode;
  /** The page's commands, after the zoom. */
  actions: ReactNode;
  /** Over the canvas's top: what went wrong. */
  notice?: ReactNode;
  /** What is being read, until it is: no canvas yet. */
  reading?: string;
  details: (at: LiveDetailsAt<P, S, C>) => ReactNode;
}

/** A pick as a key: a station's is its group's, whose details stay. */
const keyOf = (pick: LivePick) =>
  pick.kind === 'group' ? `g:${pick.key}` : pick.kind === 'participant' ? `p:${pick.name}` : '';

/** The page: see the file's head. */
export function LiveFrame<P extends string, S extends string, C extends P>(
  props: LiveFrameProps<P, S, C>,
) {
  // The toolbar's zoom reads the canvas's view.
  return (
    <ReactFlowProvider>
      <Frame {...props} />
    </ReactFlowProvider>
  );
}

function Frame<P extends string, S extends string, C extends P>({
  label,
  line,
  actions,
  notice,
  reading,
  details,
  ...canvas
}: LiveFrameProps<P, S, C>) {
  const { spec, groups } = canvas;
  const whole = useRef<LiveViewport>(FIRST_VIEW);
  const wide = useMedia(WIDE);
  const inspector = useInspector('symbiote.viewer.live-details', 'live', {
    away: !wide,
    off: reading !== undefined,
  });
  const { floats, ask, close } = inspector;

  const [kept, setKept] = useState<SpecPick<P, S, C>>(
    () => readLiveView<Exclude<P, C>, S>(spec)?.pick ?? CORE_PICK,
  );
  const onPick = useCallback(
    (next: SpecPick<P, S, C>) => {
      setKept(next);
      const view = readLiveView(spec)?.view;
      writeLiveView(spec, { pick: next, ...(view ? { view } : {}) });
      if (next.kind === 'core') close();
      else ask();
    },
    [spec, ask, close],
  );
  // A pick the tab kept asks for its details too.
  useEffect(() => {
    if (kept.kind !== 'core') ask();
  }, [ask]);
  // While it is not drawn, the core's.
  const pick = useMemo(
    () =>
      pickDrawn(
        kept,
        groups.map((g) => ({
          key: g.key,
          stations: spec.stations
            .filter((name) => name !== spec.asked || g.request)
            .map((name) => ({ name })),
        })),
      ) as SpecPick<P, S, C>,
    [kept, groups, spec],
  );
  const beside = inspector.shown && !floats;
  const over = floats
    ? inspector.shown && !(pick.kind === 'core' && kept.kind !== 'core')
    : !inspector.shown && pick.kind !== 'core';

  const jumps = useRef<readonly LiveJumpIn[]>([]);
  const onJumps = useCallback((drawn: readonly LiveJumpIn[]) => {
    jumps.current = drawn;
  }, []);
  const onClose = useCallback(() => onPick(CORE_PICK), [onPick]);
  const shown =
    beside || over ? (
      <Fragment key={keyOf(pick)}>
        {details({ pick, onPick, onJumps, ...(over ? { onClose } : {}) })}
      </Fragment>
    ) : null;

  return (
    <div className="page live">
      <PageHead
        className="live-head"
        title="Live"
        beside={<LiveHelp spec={spec} />}
        line={reading === undefined ? line : null}
        actions={
          <>
            <LiveZoom whole={whole} off={reading !== undefined} />
            {actions}
          </>
        }
        end={<InspectorButton state={inspector} />}
      />
      <div className="panes">
        <section className="pane" aria-label={label}>
          {notice}
          {reading === undefined ? (
            <LiveCanvas
              {...canvas}
              // The core's mark says nothing: it is what the details are of when nothing is picked.
              picked={shown && pick.kind !== 'core' ? pick : null}
              current={pick}
              onPick={onPick}
              jumps={jumps}
              whole={whole}
              {...(over ? { details: shown } : {})}
            />
          ) : (
            <Reading>{reading}</Reading>
          )}
        </section>
        {beside && reading === undefined && (
          <Inspector state={inspector} label="Details">
            {shown}
          </Inspector>
        )}
      </div>
    </div>
  );
}

/** Live before it is known whose it is, Hive's or the person's: what both modes' toolbars have. */
export function LiveReading({ children }: { children: ReactNode }) {
  const whole = useRef<LiveViewport>(FIRST_VIEW);
  return (
    <ReactFlowProvider>
      <div className="page live">
        <PageHead
          className="live-head"
          title="Live"
          line={null}
          actions={<LiveZoom whole={whole} off />}
        />
        <div className="panes">
          <section className="pane">
            <Reading>{children}</Reading>
          </section>
        </div>
      </div>
    </ReactFlowProvider>
  );
}
