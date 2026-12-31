// Live's nodes (V112c, V119), drawn where the layout put them (`live-flow.ts`): the line through the
// spine, each participant on it, and each working group: a plain card with its steps on a line, a
// sign each. The one that acts turns the grey wheel, the one that waits for the person has the blue
// mark; reduced motion holds the wheel still (`ui/loading.css`). Each node carries one unseen handle
// each way: React Flow draws an edge between handles, and the wire draws the layout's own path. The
// stations' names and the participants' icons are the mode's (V117a, decision 1226): the canvas
// gives its spec to the nodes through `LiveSpecContext`.
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { createContext, useContext, type ReactNode } from 'react';
import { clockWords, timeOfDay } from '../ui/clock-words.js';
import {
  DoneIcon,
  FailedIcon,
  IdleIcon,
  LeftOutIcon,
  NowIcon,
  PausedIcon,
  SpinIcon,
  StoppedIcon,
  WaitingIcon,
} from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { useNow } from '../workspaces/clock.js';
import { shortAge } from '../workspaces/workspaces.js';
import { ageWords } from './live-age.js';
import type { LiveGroupData, LiveParticipantData, LiveStationData } from './live-flow.js';
import type { LiveSpec, LiveStationState, LiveTone } from './live-spec.js';
import { useSecond } from './useSecond.js';

/** The mode's spec, for the nodes and the hover card: `LiveCanvas` provides it. */
export const LiveSpecContext = createContext<LiveSpec | null>(null);

/** The spec the canvas draws: a node is only ever drawn inside it. */
export function useLiveSpec(): LiveSpec {
  const spec = useContext(LiveSpecContext);
  if (!spec) throw new Error('A Live node drawn outside LiveCanvas');
  return spec;
}

/** A tone's sign: at a card's foot, and before a row of the details. */
export const TONE_SIGNS: Record<LiveTone, () => ReactNode> = {
  run: SpinIcon,
  ok: DoneIcon,
  fail: FailedIcon,
  info: PausedIcon,
  idle: IdleIcon,
  you: WaitingIcon,
};

/** A step's sign on a card, and its state for who hears the page. */
export const STATION_SIGNS: Record<LiveStationState, () => ReactNode> = {
  todo: IdleIcon,
  done: DoneIcon,
  now: SpinIcon,
  you: NowIcon,
  bad: FailedIcon,
  info: PausedIcon,
  off: LeftOutIcon,
};
export const STATION_STATES: Record<LiveStationState, string> = {
  todo: 'to come',
  done: 'done',
  now: 'now',
  you: 'waits for you',
  bad: 'failed',
  info: 'paused',
  off: 'left out',
};

function Handles() {
  return (
    <>
      <Handle type="target" position={Position.Top} className="live-handle" isConnectable={false} />
      <Handle
        type="source"
        position={Position.Bottom}
        className="live-handle"
        isConnectable={false}
      />
    </>
  );
}

/** How long since `at`, counting on each second. */
export function Since({ at, clock }: { at: string; clock?: boolean }) {
  const now = useSecond();
  if (!clock) return <>{ageWords(at, now)}</>;
  return <span className="clock">{clockWords(now - Date.parse(at))}</span>;
}

/** How long it has waited, in a few characters, as in the sidebar's row: "6m". */
export function Waited({ at }: { at: string }) {
  return <>{shortAge(at, useNow())}</>;
}

/** Seconds until `at`, counting down. */
function Until({ at }: { at: string }) {
  const now = useSecond();
  return <>{Math.max(0, Math.ceil((Date.parse(at) - now) / 1000))} s</>;
}

/** The core's words with less room than this leave the line after them too short to be one. */
const STUB_UNDER = 150;

/** The line through the spine's participants. */
export function SpineNode() {
  return (
    <svg className="live-spine">
      <line x1="0" x2="100%" y1="1.5" y2="1.5" />
    </svg>
  );
}

/** A participant on the spine: its disc, its name and what it does, under it or beside the core. */
export function ParticipantNode({ data }: NodeProps<Node<LiveParticipantData>>) {
  const { name, words, tone, core, room, beside } = data;
  const Icon = useLiveSpec().participantIcons[name]!;
  // Modifiers are attributes: class names are global, and `.hive` or `.main` are taken.
  return (
    <div
      className="live-participant"
      data-participant={name}
      {...(core ? { 'data-core': '' } : {})}
      {...(beside ? { 'data-beside': '' } : {})}
      {...(words.quiet ? { 'data-quiet': '' } : {})}
      {...(words.lit ? { 'data-lit': '' } : {})}
      {...(tone && tone !== 'muted' ? { 'data-tone': tone } : {})}
    >
      <span className="live-disc">
        <Icon />
      </span>
      <span
        className="live-participant-words"
        // Beside the core they take what little there is to the next disc: no stub of the line.
        style={{ maxWidth: room, ...(beside && room < STUB_UNDER ? { minWidth: room } : {}) }}
      >
        <span className="live-participant-name" {...tip(words.name)}>
          {words.name}
        </span>
        {words.line && (
          <span className="live-participant-line" {...(words.next ? {} : tip(words.line))}>
            {words.line}
            {/* The label watch's next read, counting down. */}
            {words.next && (
              <>
                {' '}
                <Until at={words.next} />
              </>
            )}
          </span>
        )}
      </span>
      <Handles />
    </div>
  );
}

/** The time at a card's foot: a clock while it runs, else how long ago; a landed one's leaving. */
function FootTime({ live }: { live: NonNullable<NonNullable<LiveGroupData['words']>['live']> }) {
  if (live.leaves)
    return (
      <span className="live-now-age">
        leaves in <Until at={live.leaves} />
      </span>
    );
  if (!live.since) return null;
  return (
    <span className="live-now-age">
      {live.tone === 'run' ? <Since at={live.since} clock /> : <Waited at={live.since} />}
    </span>
  );
}

/** A working group: its title and branch, its steps, the last things it did, and what goes on now. */
export function GroupNode({ data }: NodeProps<Node<LiveGroupData>>) {
  const { words, branch, forming, track, tall } = data;
  const live = words?.live;
  const Sign = live && (words.look === 'stopped' ? StoppedIcon : TONE_SIGNS[live.tone]);
  return (
    <div
      className="live-group"
      data-group={data.key}
      {...(forming ? { 'data-forming': '' } : {})}
      {...(words?.look ? { 'data-look': words.look } : {})}
      {...(live ? { 'data-tone': live.tone } : {})}
    >
      <span className="live-group-title" {...tip(words?.title ?? data.key)}>
        {words?.title ?? data.key}
      </span>
      <span className="live-group-branch">
        <span className="live-branch" {...(branch ? tip(branch) : {})}>
          {branch ?? 'No branch yet'}
        </span>
        {words?.round && <span>{words.round}</span>}
      </span>
      {track.map((t) => (
        <i
          key={t.x1}
          className="live-track"
          style={{ left: t.x1, top: data.signs, width: t.x2 - t.x1 }}
        />
      ))}
      <span className="live-steps-room" />
      {tall && (
        <ol className="live-last" aria-label="Its last steps">
          {(words?.last ?? []).map((step, i) => (
            <li key={i}>
              <time dateTime={step.at}>{timeOfDay(step.at)}</time>
              <span className="live-last-words" {...tip(step.words)}>
                {step.words}
              </span>
            </li>
          ))}
        </ol>
      )}
      <span className="live-now">
        {live && Sign && (
          <>
            <Sign />
            <span className="live-now-words" {...tip(live.words)}>
              {live.words}
            </span>
            <FootTime live={live} />
          </>
        )}
      </span>
      <Handles />
    </div>
  );
}

/** A station of a group's loop: its sign, and its name under it. */
export function StationNode({ data }: NodeProps<Node<LiveStationData>>) {
  const { name, words, acting } = data;
  const said = useLiveSpec().stationNames[name]!;
  const Sign = STATION_SIGNS[words.state];
  return (
    <div
      className="live-station"
      data-station={name}
      data-state={words.state}
      {...(acting ? { 'data-acting': '' } : {})}
      role="img"
      aria-label={`${said}, ${STATION_STATES[words.state]}`}
    >
      <Sign />
      <span className="live-station-name">{said}</span>
      <Handles />
    </div>
  );
}

/** React Flow's node types: one object for the page's life, so no node draws again for it. */
export const LIVE_NODE_TYPES = {
  'live-spine': SpineNode,
  'live-participant': ParticipantNode,
  'live-group': GroupNode,
  'live-station': StationNode,
};
