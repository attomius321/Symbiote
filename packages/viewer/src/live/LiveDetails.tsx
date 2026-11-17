// Live's details card (V112d, decisions 1174–1175): what the picked group, station, participant or
// Hive said last, and its jumps. Beside the canvas when the window is 2000 px or wider, always there
// (Hive's card when nothing else is picked); narrower, over the canvas's right while something else
// is picked. A group's card reads its records for the station shown — its activity, Hive's detail,
// its review's log — while it shows; the words are `live-card.ts`'s.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { IssueRecord } from '@symbiote/core';
import { classificationAddress } from '../issues/classification.js';
import { FEED_ICONS } from '../overview/parts.js';
import {
  CloseIcon,
  DoneIcon,
  ExternalIcon,
  FailedIcon,
  GitIcon,
  HexagonIcon,
  IdleIcon,
  IssuesIcon,
  MergeIcon,
  NucleusIcon,
  SettingsIcon,
  SpinIcon,
  StoppedIcon,
  TerminalIcon,
  WaitingIcon,
} from '../ui/icons.js';
import { StatusLabel, type StatusTone } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { useTools } from '../workspaces/activity/api.js';
import { useReviewLines } from '../workspaces/RunLog.js';
import { useHiveDetail } from '../workspaces/useHiveDetail.js';
import { keyOfJump } from './live-keys.js';
import {
  liveCard,
  liveCardReads,
  liveFormingRead,
  type LiveCardInput,
  type LiveCardSection,
  type LiveJump,
  type LiveSaid,
} from './live-card.js';
import type { LivePick } from './live-pick.js';
import type { LiveTone } from './live-words.js';
import { Since } from './LiveNodes.js';

/** A tone as `StatusLabel` takes it; Hive's head its own mark. */
const STATUS: Record<LiveTone | 'hive', StatusTone> = {
  hive: 'hive',
  run: 'run',
  ok: 'ok',
  fail: 'error',
  info: 'info',
  idle: 'idle',
  you: 'you',
};
/** A row's mark: the tone's icon, as a status draws it. */
const MARKS: Record<LiveTone, () => ReactNode> = {
  run: SpinIcon,
  ok: DoneIcon,
  fail: FailedIcon,
  info: StoppedIcon,
  idle: IdleIcon,
  you: WaitingIcon,
};
const CHECK_MARKS: Record<NonNullable<LiveSaid['mark']>, LiveTone> = {
  passed: 'ok',
  failed: 'fail',
  running: 'run',
  waiting: 'idle',
};
const HEX = '8,1 14.5,4.75 14.5,12.25 8,16 1.5,12.25 1.5,4.75';

/** A jump's icon: what it opens. */
function JumpIcon({ jump }: { jump: LiveJump }) {
  if (jump.kind === 'terminal') return <TerminalIcon />;
  if (jump.kind === 'run') return <HexagonIcon />;
  if (jump.kind === 'issue') return <IssuesIcon />;
  if (jump.external) return <ExternalIcon />;
  if (jump.href.startsWith('/nucleus')) return <NucleusIcon />;
  if (jump.href.startsWith('/settings')) return <SettingsIcon />;
  if (jump.href.startsWith('/git')) return <GitIcon />;
  if (jump.href.startsWith('/?merge')) return <MergeIcon />;
  return <IssuesIcon />;
}

/** A line of what was said: its time, its tool or its wire's icon, its words, how it ended. */
export function SaidLine({ line }: { line: LiveSaid }) {
  const Icon = line.icon ? FEED_ICONS[line.icon] : null;
  const Mark = line.mark ? MARKS[CHECK_MARKS[line.mark]] : null;
  return (
    <li
      className="live-said-line"
      {...(line.tone ? { 'data-tone': line.tone } : {})}
      {...(line.mark ? { 'data-mark': line.mark } : {})}
    >
      {line.at !== undefined ? (
        <span className="live-said-at">{line.at}</span>
      ) : Mark ? (
        <span className="live-said-mark" data-tone={CHECK_MARKS[line.mark!]}>
          <Mark />
        </span>
      ) : (
        <span className="live-said-at" />
      )}
      <span className="live-said-body">
        {Icon && (
          <span className="live-said-icon" data-tone={line.tone ?? 'idle'}>
            <Icon />
          </span>
        )}
        {line.tool && <span className="live-said-tool">{line.tool}</span>}
        <span className={line.quote ? 'live-said-words live-said-quote' : 'live-said-words'}>
          {line.quote ? `“${line.words}”` : line.words}
        </span>
        {line.ends && (
          <span className="live-said-ends">
            {line.ends}
            {line.group ? ` · ${line.group}` : ''}
          </span>
        )}
        {line.end && (
          <span className="live-said-end" data-tone={line.end.tone}>
            {line.end.words}
          </span>
        )}
      </span>
    </li>
  );
}

/** A section's label, its end at the right; a clock that counts on, when something runs. */
function SectionHead({ section }: { section: LiveCardSection }) {
  const since = section.kind === 'said' ? section.since : undefined;
  return (
    <div className="live-details-label">
      <span>{section.label}</span>
      {(section.end || since) && (
        <span className="live-details-label-end">
          {section.end}
          {section.end && since ? ' · ' : ''}
          {since && <Since at={since} clock />}
        </span>
      )}
    </div>
  );
}

function Section({
  section,
  onPick,
  groupKey,
}: {
  section: LiveCardSection;
  onPick: (pick: LivePick) => void;
  groupKey?: string;
}) {
  const body = (() => {
    switch (section.kind) {
      case 'said':
        return (
          <>
            {section.lead && <p className="live-details-lead">{section.lead}</p>}
            {section.lines.length > 0 ? (
              <ol className="live-said">
                {section.lines.map((line, i) => (
                  <SaidLine key={i} line={line} />
                ))}
              </ol>
            ) : (
              <p className="live-details-none">{section.none}</p>
            )}
          </>
        );
      case 'loop':
        return (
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
                  <span className="live-loop-fact">{row.fact ?? ''}</span>
                  <span className="live-loop-time">
                    {row.since && <Since at={row.since} clock />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        );
      case 'rows':
        return section.rows.length > 0 ? (
          <ul className="live-rows">
            {section.rows.map((row, i) => {
              const Mark = MARKS[row.tone];
              const inner = (
                <>
                  <span className="live-row-mark" data-tone={row.tone}>
                    <Mark />
                  </span>
                  <span className="live-row-words">{row.words}</span>
                  {row.end && <span className="live-row-end">{row.end}</span>}
                </>
              );
              return (
                <li key={i}>
                  {row.pick ? (
                    <button
                      type="button"
                      className="live-row"
                      onClick={() => onPick(row.pick!)}
                      {...tip(`Pick it on the canvas`)}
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
          <p className="live-details-none">Nothing</p>
        );
      case 'facts':
        return (
          <>
            {section.facts.length > 0 && (
              <dl className="live-facts">
                {section.facts.map((fact, i) => (
                  <div key={i} className="live-fact">
                    <dt>{fact.name}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {section.words && <p className="live-details-words">{section.words}</p>}
          </>
        );
      case 'text':
        return <pre className="live-details-text">{section.text}</pre>;
      case 'meters':
        return (
          <div className="live-meters">
            {section.meters.map((meter) => (
              <div key={meter.name} className="live-meter">
                <div className="live-meter-head">
                  <span>{meter.name}</span>
                  <span className="live-meter-value">{meter.value}</span>
                </div>
                <div className="live-meter-bar" data-tone={meter.tone}>
                  <i style={{ width: `${Math.min(100, meter.percent)}%` }} />
                  {meter.mark !== undefined && <b style={{ left: `${meter.mark}%` }} />}
                </div>
              </div>
            ))}
          </div>
        );
    }
  })();
  return (
    <section className="live-details-section" aria-label={section.label}>
      <SectionHead section={section} />
      {body}
    </section>
  );
}

/**
 * A forming group's classification, as the Issues page reads it (V112e, decision 1184): read once
 * while its card shows; null until read, or with none.
 */
function useClassification(issue: number | null): IssueRecord | null {
  const [read, setRead] = useState<{ issue: number; record: IssueRecord | null } | null>(null);
  useEffect(() => {
    if (issue === null) return;
    let live = true;
    void fetch(classificationAddress(issue))
      .then(async (response) => (response.ok ? ((await response.json()) as IssueRecord) : null))
      .catch(() => null)
      .then((record) => live && setRead({ issue, record }));
    return () => {
      live = false;
    };
  }, [issue]);
  return read && read.issue === issue ? read.record : null;
}

export interface LiveDetailsProps {
  /** The card's input: the pick, the parts' words, the wires and the page's clock. */
  input: Omit<LiveCardInput, 'tools' | 'detail' | 'review' | 'classification'>;
  /** What makes a group's records read again: the workspace list's read. */
  version: unknown;
  floating: boolean;
  onPick: (pick: LivePick) => void;
  /** Its ×: Hive picked again. Absent where Hive's card has nothing to close. */
  onClose?: () => void;
  /** Hears the card's jumps as drawn, for the keys that open them (V112e, decision 1179). */
  onJumps?: (jumps: readonly LiveJump[]) => void;
}

/** The details card: see the file's head. */
export function LiveDetails({
  input,
  version,
  floating,
  onPick,
  onClose,
  onJumps,
}: LiveDetailsProps) {
  const { pick } = input;
  const workspace =
    pick.kind === 'group'
      ? input.workspaces.find((w) => w.branch === pick.key && w.hive)
      : undefined;
  const branch = workspace?.branch ?? '';
  const { detail } = useHiveDetail(branch, version, workspace !== undefined);
  // A detail read for another group is not this one's.
  const own = detail && detail.branch === branch ? detail : null;
  const reads = liveCardReads(input, own);
  const tools = useTools(branch, version, reads?.tools === true);
  const review = useReviewLines(branch, reads?.log);
  const classification = useClassification(liveFormingRead(input));
  const card = useMemo(
    () =>
      liveCard({
        ...input,
        detail: own,
        ...(reads?.tools ? { tools: tools?.tools ?? null } : {}),
        ...(reads?.log ? { review } : {}),
        classification,
      }),
    [input, own, reads?.tools, reads?.log, tools, review, classification],
  );
  useEffect(() => onJumps?.(card.jumps), [card.jumps, onJumps]);
  return (
    <aside
      className="live-details"
      aria-label="Details"
      {...(floating ? { 'data-floating': '' } : {})}
    >
      <div className="live-details-head">
        <StatusLabel tone={STATUS[card.head.tone]} className="live-details-state">
          {card.head.word}
        </StatusLabel>
        {card.head.more && <span className="live-details-more">· {card.head.more}</span>}
        {onClose && (
          <button
            type="button"
            className="icon-button live-details-close"
            aria-label="Close"
            {...tip('Close: Hive picked again')}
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
              {card.jumps.map((jump) => {
                // Its key's hint (V112e, decision 1179): the key that opens it from the canvas.
                const key = keyOfJump(jump, card.jumps);
                return (
                  <a
                    key={jump.href}
                    className="button secondary live-jump"
                    data-jump={jump.kind}
                    href={jump.href}
                    {...(jump.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                    {...(key ? tip(jump.label, { keys: key }) : {})}
                  >
                    <JumpIcon jump={jump} />
                    {jump.label}
                    {key && <kbd aria-hidden="true">{key}</kbd>}
                  </a>
                );
              })}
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
