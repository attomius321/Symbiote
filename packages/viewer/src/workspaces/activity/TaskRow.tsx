// A background task's end and a subagent's hand-back among a phase's events (V111, decision
// 1135): a small row — its mark, its words, how long, its time — opening to all of it, the command
// whole and decoded; never Claude Code's raw summary as the line.
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from 'react';
import { AgentIcon, BellIcon, CheckIcon, CloseIcon, StoppedIcon } from '../../ui/icons.js';
import { markdownNodes, useMarkdown } from '../../ui/markdown.js';
import { tip } from '../../ui/tip.js';
import { longDate } from '../../history/commits.js';
import type { ActivityEvent, ToolCall } from './events.js';
import { CopyButton, Fact, timeOf } from './EventFacts.js';
import { taskEnd, taskOutcome, taskWords } from './task-end.js';
import { durationText } from './words.js';

/** The calls by their IDs, for a task's end: its call's description and start. */
export const CallsContext = createContext<ReadonlyMap<string, ToolCall>>(new Map());

type PromptEvent = Extract<ActivityEvent, { kind: 'prompt' }>;

const MARKS = { ok: CheckIcon, failed: CloseIcon, stopped: StoppedIcon } as const;

const WHAT: Record<string, string> = {
  command: 'background task ended',
  monitor: 'monitor event',
  'monitor-end': 'monitor ended',
  agent: 'subagent finished',
  mcp: 'MCP task ended',
  other: 'background task ended',
};

const when = (at: string) => (
  <time dateTime={at} {...tip(longDate(at))}>
    {timeOf(at, true)}
  </time>
);

/** A row of a phase that opens to what it holds: its summary line and, opened, its facts. */
function OpenRow({
  className,
  line,
  children,
}: {
  className: string;
  line: ReactNode;
  children: () => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className={`activity-event ${className}`}>
      <details open={open}>
        <summary
          onClick={(e: MouseEvent) => {
            e.preventDefault();
            setOpen(!open);
          }}
        >
          {line}
        </summary>
        {open && <div className="activity-event-details">{children()}</div>}
      </details>
    </li>
  );
}

/** A background task's end: ✓, ✗ or stopped, the command's own words, how long, when. */
function TaskEndRow({ event }: { event: PromptEvent }) {
  const calls = useContext(CallsContext);
  const task = taskEnd(event.entry.text);
  if (!task) return null;
  const call = task.call ? calls.get(task.call) : undefined;
  const words = taskWords(task, call?.about);
  const end = taskOutcome(task);
  const Mark = end ? MARKS[end] : BellIcon;
  const started = call?.startedAt;
  const took =
    started && event.at ? Math.max(0, Date.parse(event.at) - Date.parse(started)) : undefined;
  return (
    <OpenRow
      className={`task-end${end ? ` task-${end}` : ''}`}
      line={
        <>
          <span className="activity-event-icon task-mark">
            <Mark />
          </span>
          <span className="activity-event-words">
            <span className="activity-event-text">{words.text}</span>
            {words.code && <code>{words.code}</code>}
          </span>
          <span className="task-what">{WHAT[task.what]}</span>
          {task.exit !== undefined && task.exit !== 0 && (
            <span className="badge badge-error activity-exit">exit {task.exit}</span>
          )}
          {took !== undefined && <span className="activity-event-took">{durationText(took)}</span>}
          {event.at && (
            <time className="activity-event-time" dateTime={event.at}>
              {timeOf(event.at, true)}
            </time>
          )}
        </>
      }
    >
      {() => (
        <dl className="activity-facts">
          {task.subject !== undefined && task.what === 'command' && (
            <Fact label="Command">
              <div className="activity-code">
                <pre>{task.subject}</pre>
                <CopyButton text={task.subject} what="the command" />
              </div>
            </Fact>
          )}
          {task.subject !== undefined && task.what !== 'command' && (
            <Fact label={task.what === 'agent' ? 'Its task' : 'On'}>{task.subject}</Fact>
          )}
          {call?.about && task.what === 'command' && (
            <Fact label="The agent's words">{call.about}</Fact>
          )}
          {task.event !== undefined && (
            <Fact label="Event">
              <pre className="activity-output">{task.event}</pre>
            </Fact>
          )}
          {task.what === 'other' && <Fact label="Claude Code said">{task.said}</Fact>}
          {task.status && <Fact label="Status">{task.status}</Fact>}
          {task.exit !== undefined && <Fact label="Exit code">{task.exit}</Fact>}
          {task.output && (
            <Fact label="Output">
              <code>{task.output}</code>
            </Fact>
          )}
          {started && <Fact label="Started">{when(started)}</Fact>}
          {event.at && <Fact label="Ended">{when(event.at)}</Fact>}
          {took !== undefined && <Fact label="Took">{durationText(took)}</Fact>}
        </dl>
      )}
    </OpenRow>
  );
}

/** A subagent's hand-back: its report, as Markdown, when opened. */
function HandBackRow({ event }: { event: PromptEvent }) {
  const lexer = useMarkdown();
  const text = event.entry.text.replace(/<\/?agent-message[^>]*>/g, '').trim();
  return (
    <OpenRow
      className="task-end hand-back"
      line={
        <>
          <span className="activity-event-icon task-mark">
            <AgentIcon />
          </span>
          <span className="activity-event-words">
            <span className="activity-event-text">A subagent handed back its report</span>
          </span>
          {event.at && (
            <time className="activity-event-time" dateTime={event.at}>
              {timeOf(event.at, true)}
            </time>
          )}
        </>
      }
    >
      {() =>
        lexer ? (
          <div className="activity-detail markdown">{markdownNodes(lexer(text))}</div>
        ) : (
          <div className="activity-detail plain">{text}</div>
        )
      }
    </OpenRow>
  );
}

/** A prompt among a phase's events: a task's end, else a subagent's hand-back. */
export function NoticeRow({ event }: { event: PromptEvent }) {
  return event.entry.text.trimStart().startsWith('<task-notification>') ? (
    <TaskEndRow event={event} />
  ) : (
    <HandBackRow event={event} />
  );
}
