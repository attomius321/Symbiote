// What both Overviews share (V91): the feed of today's events; and Hive's icons, which Live draws too.
import type { ReactNode } from 'react';
import {
  AnsweredIcon,
  BellIcon,
  BugIcon,
  ClockIcon,
  CoinsIcon,
  FlaskIcon,
  FolderIcon,
  GlobeIcon,
  IssuesIcon,
  MergeIcon,
  ModelIcon,
  PausedIcon,
  PermissionIcon,
  PlanIcon,
  PlusIcon,
  PushIcon,
  QuestionIcon,
  ReviewIcon,
  RunningIcon,
  SendIcon,
  StoppedIcon,
  WaitingIcon,
} from '../ui/icons.js';
import type { FeedIcon, FeedItem } from './feed.js';
import { SideLine } from './SideLine.js';
import { timeOfDay } from '../ui/clock-words.js';
import { Loading } from '../ui/Loading.js';

/** Hive's icons by name (decision 1147): the feed's, and Live's chips' (V112c). */
export const FEED_ICONS: Record<FeedIcon, () => ReactNode> = {
  question: QuestionIcon,
  permission: PermissionIcon,
  plan: BellIcon,
  review: ReviewIcon,
  answered: AnsweredIcon,
  start: PlusIcon,
  merge: MergeIcon,
  check: FlaskIcon,
  bug: BugIcon,
  stopped: StoppedIcon,
  pause: PausedIcon,
  request: PlanIcon,
  run: RunningIcon,
  // Hive's words for what Live draws (decision 1147); of these the feed shows a trust pause.
  tag: IssuesIcon,
  classify: ModelIcon,
  queued: ClockIcon,
  spend: CoinsIcon,
  push: PushIcon,
  send: SendIcon,
  trust: FolderIcon,
  sandbox: GlobeIcon,
  held: WaitingIcon,
};

/** Today's events, the newest first: when, what and about whom. */
export function Feed({
  items,
  read,
}: {
  items: readonly FeedItem[];
  /** The day is read. */
  read: boolean;
}) {
  if (!read) return <Loading inline>Reading the day…</Loading>;
  if (items.length === 0) return <p className="muted">Nothing yet today.</p>;
  return (
    <ol className="side-lines" aria-label="Today’s events">
      {items.map((item) => (
        <SideLine
          key={item.key}
          sign={
            <time className="side-when clock" dateTime={item.at}>
              {timeOfDay(item.at)}
            </time>
          }
          title={item.what}
          words={item.about}
        />
      ))}
    </ol>
  );
}
