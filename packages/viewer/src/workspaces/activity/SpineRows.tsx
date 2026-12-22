// The Thread's rows (V111, decisions 1131–1137; V119): a message, its sender and its time over its
// words as Markdown, whoever wrote them; the brief folded to its heading; the plan as a document; the
// line a stretch of work folds to; a task's end with no work beside it.
import { memo, type MouseEvent } from 'react';
import type { Token } from 'marked';
import { ActivityIcon, ChevronIcon, SpinIcon } from '../../ui/icons.js';
import { markdownLine, markdownNodes, type Lexer } from '../../ui/markdown.js';
import { StatusLabel } from '../../ui/StatusLabel.js';
import { tip } from '../../ui/tip.js';
import { longDate } from '../../history/commits.js';
import { asksToDo } from '../thread-items.js';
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
    <div className="spine-text markdown doc">{markdownNodes(lexed(lexer, text))}</div>
  ) : (
    <div className="spine-text plain">{text}</div>
  );
}

/** When, muted, after what it is of. */
const When = ({ at }: { at?: string | undefined }) =>
  at ? (
    <time className="activity-when" dateTime={at} {...tip(longDate(at))}>
      {timeOf(at)}
    </time>
  ) : null;

/** What an ask says: each question and its options, or the permission it asks for. */
function AskWords({ group, lexer }: { group: ActivityGroup; lexer: Lexer | null }) {
  const asks = group.events[0]?.kind === 'asks' ? group.events[0].entry : null;
  if (!asks) return null;
  if (!asks.questions) {
    const { verb, subject } = asksToDo(asks);
    // A command is code, whole: a script of forty lines read as prose.
    return verb === 'run' ? (
      <>
        <p className="spine-text">Permission to run</p>
        <pre className="activity-output">{subject}</pre>
      </>
    ) : (
      <p className="spine-text">
        Permission to {verb} <code>{subject}</code>
      </p>
    );
  }
  return (
    <ul className="spine-questions">
      {asks.questions.map((q, i) => (
        <li key={i}>
          <Words text={q.question} lexer={lexer} />
          {q.options.length > 0 && (
            <ul className="activity-options">
              {q.options.map((o, j) => (
                <li key={j}>{o}</li>
              ))}
            </ul>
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
  const sender = (
    <span className="spine-sender">{plan ? `${group.sender}’s plan` : group.sender}</span>
  );
  if (side === 'brief') {
    return (
      <li className={classes} data-key={group.key}>
        <details className="spine-brief" open={open}>
          <summary
            className="spine-who"
            onClick={(e: MouseEvent) => {
              e.preventDefault();
              onToggle(group.key);
            }}
          >
            {sender}
            <When at={group.start} />
            <span className="spine-heading">
              {lexer && group.summary ? markdownLine(lexed(lexer, group.summary)) : group.summary}
            </span>
            <ChevronIcon open={open} />
          </summary>
          {open && <Words text={group.text ?? ''} lexer={lexer} />}
        </details>
      </li>
    );
  }
  return (
    <li className={classes} data-key={group.key}>
      <div className="spine-who">
        {sender}
        <When at={group.start} />
        {waiting && (
          <StatusLabel tone="you" className="spine-status">
            Waiting for you
          </StatusLabel>
        )}
        {group.tokens && (
          <span className="spine-tokens">
            {tokensText(group.tokens)}
            {group.took !== undefined && `, ${durationText(group.took)}`}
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
  const ms = row.start && row.end ? Date.parse(row.end) - Date.parse(row.start) : 0;
  return (
    <li
      className={`spine-fold${open ? ' open' : ''}${row.running ? ' running' : ''}${fresh ? ' fresh' : ''}`}
      data-key={row.key}
    >
      <button
        type="button"
        className="activity-line spine-fold-line"
        aria-expanded={open}
        onClick={() => onToggle(row.key)}
      >
        {row.running ? <SpinIcon /> : <ActivityIcon />}
        <span className="spine-fold-words">
          {row.parts.map((part, i) => (
            <span key={i} className={part.tone ? `tone-${part.tone}` : undefined}>
              {part.joined ? ' (' : i > 0 && ', '}
              {part.text}
              {part.joined && ')'}
            </span>
          ))}
        </span>
        {ms > 0 && <span className="activity-took">{durationText(ms)}</span>}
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
    <li className="spine-notice" data-key={group.key}>
      <ol className="activity-events" aria-label={group.title}>
        <NoticeRow event={event} />
      </ol>
    </li>
  );
}
