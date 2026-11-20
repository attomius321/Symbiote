// A line of what was said (V112d, decision 1174; its own file since V117a): the details card's and
// the hover card's, so Live's hover card draws it without importing Hive's details card.
import type { ReactNode } from 'react';
import { FEED_ICONS } from '../overview/parts.js';
import { DoneIcon, FailedIcon, IdleIcon, SpinIcon, StoppedIcon, WaitingIcon } from '../ui/icons.js';
import type { LiveSaid } from './live-card.js';
import type { LiveTone } from './live-words.js';

/** A row's mark: the tone's icon, as a status draws it. */
export const MARKS: Record<LiveTone, () => ReactNode> = {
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
