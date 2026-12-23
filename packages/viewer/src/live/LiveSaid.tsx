// What was said, a line each (V112d, decision 1174; its own file since V117a): the details' and the
// hover card's, so Live's hover card draws it without importing a mode's details.
import type { ReactNode } from 'react';
import { FEED_ICONS } from '../overview/parts.js';
import { timeOfDay } from '../ui/clock-words.js';
import { DoneIcon, FailedIcon, IdleIcon, SpinIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import type { LiveSaid } from './live-spec.js';

/** A check's command: how it ran. */
const MARKS: Record<NonNullable<LiveSaid['mark']>, () => ReactNode> = {
  passed: DoneIcon,
  failed: FailedIcon,
  running: SpinIcon,
  waiting: IdleIcon,
};

function SaidLine({ line, timed }: { line: LiveSaid; timed: boolean }) {
  const Icon = line.mark ? MARKS[line.mark] : line.icon ? FEED_ICONS[line.icon] : null;
  return (
    <li className="feed-event live-said-line" {...(line.mark ? { 'data-mark': line.mark } : {})}>
      {timed && (
        <time
          className="feed-when"
          dateTime={line.at}
          {...tip(line.at && timeOfDay(line.at, true))}
        >
          {line.at && timeOfDay(line.at)}
        </time>
      )}
      {Icon && <Icon />}
      <span className="feed-what">
        <span className="live-said-words">{line.quote ? `“${line.words}”` : line.words}</span>
        {line.end && (
          <span className="live-said-end" data-tone={line.end.tone}>
            {line.end.words}
          </span>
        )}
        {line.about && (
          <span className="feed-about" {...tip(line.about)}>
            {line.about}
          </span>
        )}
      </span>
    </li>
  );
}

/** The lines, under each other: a column for their times where they have any, one for their icons. */
export function SaidLines({ lines }: { lines: readonly LiveSaid[] }) {
  const timed = lines.some((line) => line.at !== undefined);
  const signed = lines.some((line) => line.icon !== undefined || line.mark !== undefined);
  return (
    <ol
      className="feed live-said"
      {...(timed ? { 'data-timed': '' } : {})}
      {...(signed ? { 'data-signed': '' } : {})}
    >
      {lines.map((line, i) => (
        <SaidLine key={i} line={line} timed={timed} />
      ))}
    </ol>
  );
}
