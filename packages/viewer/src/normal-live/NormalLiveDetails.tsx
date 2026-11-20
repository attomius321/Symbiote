// Normal mode's Live: the details card (V117c, decision 1245, option A): what the picked group,
// participant or You said last, and its jumps, in the frame of Hive's card (`Live.css`'s
// `.live-details`). Beside the canvas from 2,000 px, always there; narrower, over the canvas while
// something else than You is picked. A group's card reads its thread, and its calls while its agent
// works, only while it shows; the words are `normal-card.ts`'s.
import { useEffect, useMemo, type ReactNode } from 'react';
import {
  CloseIcon,
  GitIcon,
  MergeIcon,
  NucleusIcon,
  ReviewIcon,
  TerminalIcon,
  ThreadIcon,
} from '../ui/icons.js';
import { StatusLabel, type StatusTone } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { useTools } from '../workspaces/activity/api.js';
import { useThread } from '../workspaces/ThreadTab.js';
import { Since } from '../live/LiveNodes.js';
import { MARKS, SaidLine } from '../live/LiveSaid.js';
import type { LiveTone } from '../live/live-spec.js';
import {
  normalCard,
  normalCardReads,
  type NormalCardInput,
  type NormalCardSection,
  type NormalJump,
} from './normal-card.js';
import type { NormalPick } from './normal-live-spec.js';

const STATUS: Record<LiveTone, StatusTone> = {
  run: 'run',
  ok: 'ok',
  fail: 'error',
  info: 'info',
  idle: 'idle',
  you: 'you',
};
const HEX = '8,1 14.5,4.75 14.5,12.25 8,16 1.5,12.25 1.5,4.75';

function JumpIcon({ jump }: { jump: NormalJump }) {
  if (jump.kind === 'terminal') return <TerminalIcon />;
  if (jump.kind === 'review') return <ReviewIcon />;
  if (jump.kind === 'thread') return <ThreadIcon />;
  if (jump.href.startsWith('/nucleus')) return <NucleusIcon />;
  if (jump.href.startsWith('/git')) return <GitIcon />;
  return <MergeIcon />;
}

function Section({
  section,
  onPick,
  groupKey,
}: {
  section: NormalCardSection;
  onPick: (pick: NormalPick) => void;
  groupKey?: string;
}) {
  let body: ReactNode;
  switch (section.kind) {
    case 'said':
      body = (
        <>
          {section.lead && <p className="live-details-lead">{section.lead}</p>}
          {section.words && <p className="live-details-words">{section.words}</p>}
          {section.lines.length > 0 ? (
            <ol className="live-said">
              {section.lines.map((line, i) => (
                <SaidLine key={i} line={line} />
              ))}
            </ol>
          ) : (
            !section.lead && <p className="live-details-none">{section.none}</p>
          )}
        </>
      );
      break;
    case 'loop':
      body = (
        <ul className="live-loop">
          {section.rows.map((row) => (
            <li key={row.station}>
              <button
                type="button"
                className="live-loop-row"
                data-state={row.state}
                aria-pressed={row.shown}
                onClick={() =>
                  groupKey !== undefined &&
                  onPick({ kind: 'group', key: groupKey, station: row.station })
                }
              >
                <svg className="live-loop-hex" viewBox="0 0 16 17" aria-hidden="true">
                  <polygon points={HEX} />
                </svg>
                <span className="live-loop-name">{row.name}</span>
                <span className="live-loop-fact">{row.fact}</span>
                <span className="live-loop-time">
                  {row.since && <Since at={row.since} clock />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      );
      break;
    case 'rows':
      body =
        section.rows.length > 0 ? (
          <ul className="live-rows">
            {section.rows.map((row, i) => {
              const Mark = MARKS[row.tone];
              const inner = (
                <>
                  <span className="live-row-mark" data-tone={row.tone}>
                    <Mark />
                  </span>
                  <span className="live-row-words">{row.words}</span>
                  {(row.end || row.since) && (
                    <span className="live-row-end">
                      {row.end ?? <Since at={row.since!} clock />}
                    </span>
                  )}
                </>
              );
              return (
                <li key={i}>
                  {row.pick ? (
                    <button
                      type="button"
                      className="live-row"
                      onClick={() => onPick(row.pick!)}
                      {...tip('Pick it on the canvas')}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className="live-row">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="live-details-none">{section.none}</p>
        );
      break;
    case 'words':
      body = <p className="live-details-words">{section.words}</p>;
      break;
  }
  const end = section.kind === 'said' ? section.end : undefined;
  return (
    <section className="live-details-section" aria-label={section.label}>
      <div className="live-details-label">
        <span>{section.label}</span>
        {end && <span className="live-details-label-end">{end}</span>}
      </div>
      {body}
    </section>
  );
}

export interface NormalLiveDetailsProps {
  input: Omit<NormalCardInput, 'thread' | 'tools'>;
  /** What makes a group's records read again: the workspace list's read. */
  version: unknown;
  floating: boolean;
  onPick: (pick: NormalPick) => void;
  /** Its ×: You picked again. Absent where You's card has nothing to close. */
  onClose?: () => void;
  /** Hears the card's jumps as drawn, for the keys that open them. */
  onJumps?: (jumps: readonly NormalJump[]) => void;
}

/** A group's card: its thread, and its calls while it works, read while it shows. */
function GroupDetails(props: NormalLiveDetailsProps & { branch: string; tools: boolean }) {
  const [thread] = useThread(props.branch, props.version);
  const tools = useTools(props.branch, props.version, props.tools);
  return (
    <Card
      {...props}
      thread={thread?.entries ?? null}
      tools={props.tools ? (tools?.tools ?? null) : null}
    />
  );
}

function Card({
  input,
  floating,
  onPick,
  onClose,
  onJumps,
  thread,
  tools,
}: NormalLiveDetailsProps & Pick<NormalCardInput, 'thread' | 'tools'>) {
  const card = useMemo(() => normalCard({ ...input, thread, tools }), [input, thread, tools]);
  useEffect(() => onJumps?.(card.jumps), [card.jumps, onJumps]);
  const { pick } = input;
  return (
    <aside
      className="live-details normal-live-details"
      aria-label="Details"
      {...(floating ? { 'data-floating': '' } : {})}
    >
      <div className="live-details-head">
        <StatusLabel tone={STATUS[card.head.tone]} className="live-details-state">
          {card.head.word}
        </StatusLabel>
        {card.head.more && (
          <span className="live-details-more">
            · {card.head.more}
            {card.head.since && (
              <>
                {' '}
                <Since at={card.head.since} clock />
              </>
            )}
          </span>
        )}
        {onClose && (
          <button
            type="button"
            className="icon-button live-details-close"
            aria-label="Close"
            {...tip('Close: You picked again', { keys: 'Esc' })}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="live-details-body">
        <div className="live-details-top">
          <h2 className="live-details-title">{card.title}</h2>
          {(card.branch || card.facts.length > 0) && (
            <div className="live-details-sub">
              {card.branch && <span className="mono">{card.branch}</span>}
              {card.facts.map((fact, i) => (
                <span key={i}>{fact}</span>
              ))}
            </div>
          )}
          {card.jumps.length > 0 && (
            <div className="live-details-jumps">
              {card.jumps.map((jump) => (
                <a
                  key={jump.href}
                  className="button secondary live-jump"
                  data-jump={jump.kind}
                  href={jump.href}
                  {...(jump.key ? tip(jump.label, { keys: jump.key }) : {})}
                >
                  <JumpIcon jump={jump} />
                  {jump.label}
                  {jump.key && <kbd aria-hidden="true">{jump.key}</kbd>}
                </a>
              ))}
            </div>
          )}
        </div>
        {card.sections.map((section) => (
          <Section
            key={section.label}
            section={section}
            onPick={onPick}
            {...(pick.kind === 'group' ? { groupKey: pick.key } : {})}
          />
        ))}
      </div>
    </aside>
  );
}

/** The details card: see the file's head. */
export function NormalLiveDetails(props: NormalLiveDetailsProps) {
  const reads = normalCardReads(props.input);
  return reads ? (
    <GroupDetails {...props} branch={reads.branch} tools={reads.tools} />
  ) : (
    <Card {...props} thread={null} tools={null} />
  );
}
