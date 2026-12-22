// Live's controls, in the page's toolbar (V119): the zoom, and behind the "?" beside the title every
// key and what the signs mean. The canvas itself holds the map and nothing in a box around it. They
// read React Flow's store: the page wraps its toolbar and its canvas in one `ReactFlowProvider`.
import { useReactFlow, useStore } from '@xyflow/react';
import type { ReactNode, RefObject } from 'react';
import { Help } from '../ui/Help.js';
import { FitIcon, MinusIcon, PlusIcon } from '../ui/icons.js';
import { StatusLabel, type StatusTone } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import type { LiveSpec } from './live-spec.js';
import type { LiveViewport } from './live-view.js';

/**
 * Out, how large, in, and all of the map. `whole`: the view that shows it all, as laid out last;
 * `off`: there is no map yet.
 */
export function LiveZoom({
  whole,
  off = false,
}: {
  whole: RefObject<LiveViewport>;
  off?: boolean;
}) {
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  const most = useStore((s) => s.transform[2] >= s.maxZoom);
  const least = useStore((s) => s.transform[2] <= s.minZoom);
  const button = (label: string, keys: string, icon: ReactNode, run: () => void, end = false) => (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-keyshortcuts={keys === '−' ? '-' : keys}
      {...tip(label, { keys, side: 'bottom' })}
      disabled={off || end}
      onClick={run}
    >
      {icon}
    </button>
  );
  return (
    <span className="tools live-zoom" role="group" aria-label="Zoom">
      {button('Zoom out', '−', <MinusIcon />, () => void zoomOut({ duration: 150 }), least)}
      <span className="live-zoom-value">{Math.round(zoom * 100)} %</span>
      {button('Zoom in', '+', <PlusIcon />, () => void zoomIn({ duration: 150 }), most)}
      {button(
        'Show all of it',
        'f',
        <FitIcon />,
        () => void setViewport(whole.current, { duration: 200 }),
      )}
    </span>
  );
}

/** What each sign says, on a card and on a wire. */
const SIGNS: { tone: StatusTone; words: string }[] = [
  { tone: 'you', words: 'Waits for you' },
  { tone: 'run', words: 'At work' },
  { tone: 'ok', words: 'Done' },
  { tone: 'info', words: 'Paused' },
  { tone: 'error', words: 'Failed' },
  { tone: 'idle', words: 'To come' },
];

/** The "?" beside the title. */
export function LiveHelp({ spec }: { spec: LiveSpec }) {
  return (
    <Help label="Live’s keys">
      <dl className="live-keys">
        {spec.everyKey.map(([keys, words]) => (
          <div key={keys}>
            <dt>{keys}</dt>
            <dd>{words}</dd>
          </div>
        ))}
      </dl>
      <div className="live-signs">
        {SIGNS.map(({ tone, words }) => (
          <StatusLabel key={tone} tone={tone}>
            {words}
          </StatusLabel>
        ))}
      </div>
    </Help>
  );
}
