// Live's nodes (V112c), drawn where the layout put them (`live-flow.ts`): the spine's bus and region
// labels, each participant on it, each working group and its stations. A station whose agent acts
// now (or whose turn is the person's) has a ring that breathes; reduced motion holds it still
// (`Live.css`). Each node carries one unseen handle each way: React Flow draws an edge between
// handles, and the wire draws the layout's own path.
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { LiveShared, LiveStation } from '@symbiote/core';
import type { ReactNode } from 'react';
import { StatusLabel, type StatusTone } from '../ui/StatusLabel.js';
import {
  BranchIcon,
  GaugeIcon,
  HiveMindIcon,
  IssuesIcon,
  ListChecksIcon,
  ListOrderedIcon,
  MergeIcon,
  NucleusIcon,
  PencilIcon,
  PullRequestIcon,
  ReviewIcon,
  ScaleIcon,
  TagIcon,
} from '../ui/icons.js';
import { clockWords } from '../workspaces/hive-live.js';
import { ageWords } from './live-age.js';
import type {
  LiveGroupData,
  LiveParticipantData,
  LiveRegionsData,
  LiveSpineData,
  LiveStationData,
} from './live-flow.js';
import type { LiveTone } from './live-words.js';
import { useSecond } from './useLive.js';

/** A station's hexagon (30 × 33) and the ring round the one that acts (46 × 51). */
const HEX = '15,1 28.5,8.75 28.5,24.25 15,32 1.5,24.25 1.5,8.75';
const RING = '23,1 44,13 44,38 23,50 2,38 2,13';

export const STATION_ICONS: Record<LiveStation, () => ReactNode> = {
  write: PencilIcon,
  check: ListChecksIcon,
  review: ReviewIcon,
  land: MergeIcon,
  request: PullRequestIcon,
};
const STATION_NAMES: Record<LiveStation, string> = {
  write: 'Write',
  check: 'Check',
  review: 'Review',
  land: 'Land',
  request: 'Request',
};

/** Hive's mark on the spine: its crimson hexagon, the identity (never a state). */
const HiveMark = () => (
  <svg className="live-hive-mark" viewBox="0 0 52 52" aria-hidden="true">
    <polygon className="outer" points="26,2 47,14 47,38 26,50 5,38 5,14" />
    <polygon className="core" points="26,17 33.8,21.5 33.8,30.5 26,35 18.2,30.5 18.2,21.5" />
  </svg>
);

const PARTICIPANT_ICONS: Record<LiveShared, () => ReactNode> = {
  watch: TagIcon,
  issues: ListOrderedIcon,
  classifier: ScaleIcon,
  alpha: () => <HiveMindIcon />,
  hive: HiveMark,
  limits: GaugeIcon,
  'merge-queue': MergeIcon,
  main: BranchIcon,
  forge: PullRequestIcon,
};

/** A status's tone as `StatusLabel` takes it. */
const STATUS: Record<LiveTone, StatusTone> = {
  run: 'run',
  ok: 'ok',
  fail: 'error',
  info: 'info',
  idle: 'idle',
  you: 'you',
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
  return <>{clock ? clockWords(now - Date.parse(at)) : ageWords(at, now)}</>;
}

/** How long until `at`, counting down: a landed group's leaving (V112e, decision 1181). */
function Until({ at }: { at: string }) {
  const now = useSecond();
  return <>leaves in {Math.max(0, Math.ceil((Date.parse(at) - now) / 1000))} s</>;
}

/** The label watch's next read, counting down. */
function Next({ at }: { at: string }) {
  const now = useSecond();
  return <> · next in {Math.max(0, Math.ceil((Date.parse(at) - now) / 1000))} s</>;
}

/** The spine's bus through the participants, and the arrows between its regions. */
export function SpineNode({ data }: NodeProps<Node<LiveSpineData>>) {
  const { bus, arrows } = data;
  return (
    <div className="live-spine">
      <svg className="live-spine-lines" aria-hidden="true">
        <path className="live-bus" d={`M${bus.x1},${bus.y} L${bus.x2},${bus.y}`} />
        {arrows.map((a) => (
          <path
            key={a.x}
            className="live-bus-arrow"
            d={`M${a.x - 3},${a.y - 5} L${a.x + 3},${a.y} L${a.x - 3},${a.y + 5} Z`}
          />
        ))}
      </svg>
    </div>
  );
}

/** The spine's region labels: Issues, Hive, Landing. */
export function RegionsNode({ data }: NodeProps<Node<LiveRegionsData>>) {
  return (
    <div className="live-spine">
      {data.regions.map((r) => (
        <span key={r.name} className="live-region" style={{ left: r.x, top: r.y }}>
          {r.name}
        </span>
      ))}
    </div>
  );
}

/** A participant on the spine: its disc, its name, a line or two. */
export function ParticipantNode({ data }: NodeProps<Node<LiveParticipantData>>) {
  const { name, words, tone, disc } = data;
  // Hive off: Alpha Ceph is Nucleus again, by its own mark (V112e, decision 1182).
  const Icon = name === 'alpha' && words.name === 'Nucleus' ? NucleusIcon : PARTICIPANT_ICONS[name];
  // Modifiers are attributes: class names are global, and `.hive` or `.main` are taken.
  return (
    <div
      className="live-participant"
      data-participant={name}
      {...(words.quiet ? { 'data-quiet': '' } : {})}
      {...(tone && tone !== 'muted' ? { 'data-tone': tone } : {})}
    >
      <span className="live-disc" style={{ marginTop: disc.y - disc.r }}>
        <Icon />
      </span>
      <span className="live-participant-name">{words.name}</span>
      {words.lines.map((line, i) => (
        <span key={i} className="live-participant-line">
          {line}
          {i === 0 && words.next && <Next at={words.next} />}
        </span>
      ))}
      {/* `main`'s stars: a landing today each, nine at most drawn (V112e, decision 1181). */}
      {words.stars !== undefined && (
        <span className="live-stars" aria-hidden="true">
          {Array.from({ length: Math.min(words.stars, 9) }, (_, i) => (
            <i key={i} />
          ))}
          {words.stars > 9 && <b>+{words.stars - 9}</b>}
        </span>
      )}
      <Handles />
    </div>
  );
}

/** A working group: its tab, title and state, its round, the track, and who acts now. */
export function GroupNode({ data }: NodeProps<Node<LiveGroupData>>) {
  const { words, branch, issue, forming, track, arc } = data;
  return (
    <div
      className="live-group"
      data-group={data.key}
      {...(forming ? { 'data-forming': '' } : {})}
      // How its state looks (V112e, decision 1181): an attribute, nothing laid out.
      {...(words?.look ? { 'data-look': words.look } : {})}
      {...(words ? { 'data-tone': words.status.tone } : {})}
    >
      <span className="live-tab" style={{ maxWidth: data.tab.maxWidth }}>
        {branch ? (
          <>
            <BranchIcon />
            <span className="live-tab-branch">{branch}</span>
            {issue !== undefined && (
              <span className="live-tab-from">
                from <b>#{issue}</b>
              </span>
            )}
          </>
        ) : (
          <>
            <IssuesIcon />
            <span className="live-tab-from">
              <b>#{issue}</b> · no branch until it starts
            </span>
          </>
        )}
      </span>
      {words && (
        <>
          <div className="live-group-head">
            <span className="live-group-title">{words.title}</span>
            <StatusLabel tone={STATUS[words.status.tone]} className="live-group-status">
              {words.status.word}
            </StatusLabel>
          </div>
          <div className="live-group-sub">{words.sub}</div>
        </>
      )}
      <svg className="live-group-lines" aria-hidden="true">
        {track.map((t) => (
          <path
            key={t.to}
            className="live-track"
            data-to={t.to}
            {...(t.done ? { 'data-done': '' } : {})}
            d={`M${t.x1},${t.y} L${t.x2},${t.y}`}
          />
        ))}
        {words?.round && (
          <>
            <path className="live-arc" d={arc.path} />
            <path className="live-arc-arrow" d={arc.arrow} />
          </>
        )}
      </svg>
      {words?.round && (
        <span className="live-round" style={{ left: arc.chip.x, top: arc.chip.y }}>
          <span className="live-pips">
            {words.round.pips.map((pip, i) => (
              <i key={i} data-pip={pip} />
            ))}
          </span>
          {words.round.words}
        </span>
      )}
      {words?.live && (
        <div className="live-now" data-tone={words.live.tone} style={{ top: data.live }}>
          <StatusLabel tone={STATUS[words.live.tone]} className="live-now-who">
            {words.live.who}
          </StatusLabel>
          <span className="live-now-words">{words.live.words}</span>
          {words.live.leaves ? (
            <span className="live-now-age">
              <Until at={words.live.leaves} />
            </span>
          ) : (
            words.live.since && (
              <span className="live-now-age">
                <Since at={words.live.since} clock />
              </span>
            )
          )}
        </div>
      )}
      <Handles />
    </div>
  );
}

/** A station of a group's loop: its hexagon (the request a round star), its name and its fact. */
export function StationNode({ data }: NodeProps<Node<LiveStationData>>) {
  const { name, words, acting } = data;
  const Icon = STATION_ICONS[name];
  return (
    <div
      className="live-station"
      data-station={name}
      data-state={words.state}
      {...(acting ? { 'data-acting': '' } : {})}
    >
      <span className="live-hex">
        {acting && (
          <svg className="live-ring" viewBox="0 0 46 51" aria-hidden="true">
            <polygon points={RING} />
          </svg>
        )}
        {name !== 'request' && (
          <svg className="live-hex-shape" viewBox="0 0 30 33" aria-hidden="true">
            <polygon points={HEX} />
          </svg>
        )}
        <Icon />
      </span>
      <span className="live-station-name">{STATION_NAMES[name]}</span>
      {(words.fact || words.since) && (
        <span className="live-station-fact">
          {words.fact}
          {words.since && (
            <>
              {words.fact ? ' · ' : ''}
              <Since at={words.since} clock />
            </>
          )}
        </span>
      )}
      <Handles />
    </div>
  );
}

/**
 * Hive on and nothing drawn (proof 01): slot 1 free, saying what starts a group there. Not a
 * group: it picks nothing and leaves when one comes.
 */
export function FreeSlotNode({ data }: NodeProps<Node<{ label?: string }>>) {
  return (
    <div className="live-free">
      <b>Nothing in flight</b>
      <span>
        A goal (<kbd>n</kbd>, or Alpha Ceph)
        {data.label ? (
          <>
            {' '}
            or the label <code>{data.label}</code>
            <br />
            on an issue starts a group here.
          </>
        ) : (
          <>
            <br />
            starts a group here.
          </>
        )}
      </span>
    </div>
  );
}

/** React Flow's node types: one object for the page's life, so no node draws again for it. */
export const LIVE_NODE_TYPES = {
  'live-spine': SpineNode,
  'live-regions': RegionsNode,
  'live-participant': ParticipantNode,
  'live-group': GroupNode,
  'live-station': StationNode,
  'live-free': FreeSlotNode,
};
