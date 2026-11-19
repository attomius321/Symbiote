// The Thread's spine (V111, decisions 1131–1137): a message on the rail, its words as Markdown
// whoever wrote them; the brief folded to its heading; the plan typeset; the line a stretch of
// work folds to; a task's end with no work beside it.
import { memo, type MouseEvent, type ReactNode } from 'react';
import type { Token } from 'marked';
import {
  ActivityIcon,
  AgentIcon,
  BellIcon,
  ChevronIcon,
  CommentIcon,
  FileIcon,
  HexagonIcon,
  MergeIcon,
  NucleusIcon,
  QuestionIcon,
  ReviewIcon,
  WorkingIcon,
} from '../../ui/icons.js';
import { markdownLine, markdownNodes, type Lexer } from '../../ui/markdown.js';
import { StatusLabel } from '../../ui/StatusLabel.js';
import { tip } from '../../ui/tip.js';
import { longDate } from '../../history/commits.js';
import { askedFor } from '../thread-items.js';
import type { ActivityEvent } from './events.js';
import { timeOf } from './EventFacts.js';
import type { ActivityGroup } from './group-parts.js';
import type { SpineRow } from './spine.js';
import { NoticeRow } from './TaskRow.js';
import { durationText, tokensText } from './words.js';

/** Texts already lexed: a read every few seconds draws the same messages again. */
const LEXED = new Map<string, Token[]>();
const LEXED_MAX = 400;

function lexed(lexer: Lexer, text: string): Token[] {
  let tokens = LEXED.get(text);
  if (!tokens) {
    if (LEXED.size >= LEXED_MAX) LEXED.clear();
    tokens = lexer(text);
    LEXED.set(text, tokens);
  }
  return tokens;
}

/** Words drawn as Markdown once the lexer is loaded; as written until then. */
function Words({ text, lexer }: { text: string; lexer: Lexer | null }) {
  return lexer ? (
    <div className="spine-text markdown">{markdownNodes(lexed(lexer, text))}</div>
  ) : (
    <div className="spine-text plain">{text}</div>
  );
}

/** Its sender's mark on the rail. */
function senderIcon(group: ActivityGroup): () => ReactNode {
  if (group.kind === 'asks') return QuestionIcon;
  if (group.from === 'verdict' || group.side === 'reviewer') return ReviewIcon;
  if (group.side === 'agent') return AgentIcon;
  if (group.side === 'brief') return FileIcon;
  if (group.from === 'hive') return HexagonIcon;
  if (group.from === 'nucleus') return NucleusIcon;
  if (group.from === 'merger') return MergeIcon;
  return CommentIcon;
}

const When = ({ at, took }: { at?: string; took?: number }) => (
  <span className="activity-when">
    {at && (
      <time dateTime={at} {...tip(longDate(at))}>
        {timeOf(at)}
      </time>
    )}
    {took !== undefined && took > 0 && <span className="activity-took">{durationText(took)}</span>}
  </span>
);

/** What an ask says: each question and its options, or the permission it asks for. */
function AskWords({ group, lexer }: { group: ActivityGroup; lexer: Lexer | null }) {
  const asks = group.events[0]?.kind === 'asks' ? group.events[0].entry : null;
  if (!asks) return null;
  if (!asks.questions) return <div className="spine-text plain">{askedFor(asks)}</div>;
  return (
    <ul className="spine-questions">
      {asks.questions.map((q, i) => (
        <li key={i}>
          <Words text={q.question} lexer={lexer} />
          {q.options.length > 0 && (
            <span className="activity-options">
              {q.options.map((o, j) => (
                <span key={j} className="chip">
                  {o}
                </span>
              ))}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function MessageRowView({
  group,
  plan,
  open,
  onToggle,
  lexer,
  fresh = false,
}: {
  group: ActivityGroup;
  plan: boolean;
  open: boolean;
  onToggle: (key: string) => void;
  lexer: Lexer | null;
  fresh?: boolean;
}) {
  const side = group.side ?? 'agent';
  const waiting = group.status === 'waiting';
  const Icon = senderIcon(group);
  const classes = [
    'spine-message',
    `side-${side}`,
    `kind-${group.kind}`,
    plan ? 'spine-plan' : '',
    waiting ? 'waiting' : '',
    fresh ? 'fresh' : '',
  ]
    .filter((c) => c !== '')
    .join(' ');
  const sender = <span className="spine-sender">{group.sender}</span>;
  return (
    <li className={classes} data-key={group.key}>
      <When {...(group.start ? { at: group.start } : {})} />
      <span className="activity-rail" aria-hidden="true">
        <span className="activity-tile">
          <Icon />
        </span>
      </span>
      {side === 'brief' ? (
        <details className="spine-body spine-brief" open={open}>
          <summary
            onClick={(e: MouseEvent) => {
              e.preventDefault();
              onToggle(group.key);
            }}
          >
            <span className="spine-who">
              {sender}
              <span className="spine-heading">
                {lexer && group.summary ? markdownLine(lexed(lexer, group.summary)) : group.summary}
              </span>
              <ChevronIcon open={open} />
            </span>
          </summary>
          {open && <Words text={group.text ?? ''} lexer={lexer} />}
        </details>
      ) : (
        <div className="spine-body">
          <div className="spine-who">
            {sender}
            {plan && <span className="spine-tag">Plan · waits for your OK</span>}
            {waiting && (
              <StatusLabel tone="you" className="spine-status">
                Waiting for you
              </StatusLabel>
            )}
            {group.tokens && (
              <span className="spine-tokens">
                {tokensText(group.tokens)}
                {group.took !== undefined && ` · ${durationText(group.took)}`}
              </span>
            )}
          </div>
          <div className="spine-bubble">
            {group.kind === 'asks' ? (
              <AskWords group={group} lexer={lexer} />
            ) : (
              <Words text={group.text ?? ''} lexer={lexer} />
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** A message drawn again only when what it shows changed: reads give new group objects. */
export const MessageRow = memo(
  MessageRowView,
  (a, b) =>
    a.plan === b.plan &&
    a.open === b.open &&
    a.fresh === b.fresh &&
    a.lexer === b.lexer &&
    a.onToggle === b.onToggle &&
    a.group.key === b.group.key &&
    a.group.text === b.group.text &&
    a.group.sender === b.group.sender &&
    a.group.status === b.group.status &&
    a.group.summary === b.group.summary &&
    a.group.start === b.group.start &&
    a.group.took === b.group.took &&
    (a.group.tokens && tokensText(a.group.tokens)) ===
      (b.group.tokens && tokensText(b.group.tokens)),
);

/** A stretch of work folded to its line (decision 1134): what it did, how long; opens to its phases. */
export function FoldRow({
  row,
  open,
  onToggle,
  fresh = false,
}: {
  row: Extract<SpineRow, { kind: 'work' }>;
  open: boolean;
  onToggle: (key: string) => void;
  fresh?: boolean;
}) {
  const ms = row.start && row.end ? Date.parse(row.end) - Date.parse(row.start) : undefined;
  const phases = row.groups.filter((g) => g.events.some((e) => e.kind === 'call')).length;
  const count = `${phases.toLocaleString('en-US')} ${phases === 1 ? 'phase' : 'phases'}`;
  return (
    <li
      className={`spine-fold${open ? ' open' : ''}${row.running ? ' running' : ''}${fresh ? ' fresh' : ''}`}
      data-key={row.key}
    >
      <When {...(row.start ? { at: row.start } : {})} {...(ms !== undefined ? { took: ms } : {})} />
      <span className="activity-rail" aria-hidden="true">
        <span className="activity-tile spine-fold-tile">
          {row.running ? <WorkingIcon /> : <ActivityIcon />}
        </span>
      </span>
      <button
        type="button"
        className="spine-fold-line"
        aria-expanded={open}
        onClick={() => onToggle(row.key)}
      >
        <span className="spine-fold-kinds" aria-hidden="true">
          {row.kinds.map((kind) => (
            <span key={kind} className={`phase-${kind}`} />
          ))}
        </span>
        <span className="spine-fold-words">
          {row.parts.map((part, i) => (
            <span key={i} className={part.tone ? `tone-${part.tone}` : undefined}>
              {part.joined ? ' (' : i > 0 && <span className="activity-sep"> · </span>}
              {part.text}
              {part.joined && ')'}
            </span>
          ))}
        </span>
        <span className="spine-fold-count">{open ? 'Hide' : count}</span>
        <ChevronIcon open={open} />
      </button>
    </li>
  );
}

/** Whether a mark is a task's end or a hand-back with no work beside it. */
export const isLoneNotice = (group: ActivityGroup) =>
  group.kind === 'notice' && group.events[0]?.kind === 'prompt';

/** A task's end with no work beside it (decision 1135): its small row on the spine. */
export function LoneNoticeRow({ group }: { group: ActivityGroup }) {
  const event = group.events[0] as Extract<ActivityEvent, { kind: 'prompt' }>;
  return (
    <li className="spine-fold spine-notice" data-key={group.key}>
      <When {...(group.start ? { at: group.start } : {})} />
      <span className="activity-rail" aria-hidden="true">
        <span className="activity-tile spine-fold-tile">
          <BellIcon />
        </span>
      </span>
      <ol className="activity-events spine-notice-box" aria-label={group.title}>
        <NoticeRow event={event} />
      </ol>
    </li>
  );
}
