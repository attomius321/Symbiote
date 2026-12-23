// A row of the commits' table (V10; V119: a Mac's table): its lanes, its refs as chips before its
// subject, then its SHA, author and date in columns.
import type { ReactNode } from 'react';
import type { Commit } from '@symbiote/core';
import { reviewTip, type ReviewMark } from './branchReviews.js';
import { restBadge, rowBadges, shortSha, tableDate } from './commits.js';
import { longDate } from '../ui/when-words.js';
import { ROW_HEIGHT } from './GraphCell.js';
import type { AgentChip } from '../workspaces/workspace-next.js';
import { WorkspaceMark } from '../workspaces/WorkspaceMark.js';
import { MoreIcon, TagIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';

/** A branch's or a tag's name this short stands whole in its row: `main`, `develop`, `v2.14.0`. */
const SHORT_NAME = 12;

export function CommitRow({
  row,
  commit,
  now,
  comparing,
  picked,
  cursor,
  flash,
  matched = false,
  onClick,
  onMenu,
  graph,
  branch,
  reviewed,
  agents,
  added,
}: {
  row: number;
  /** Not loaded yet: the graph alone, and grey bars. */
  commit: Commit | undefined;
  now: number;
  /** Compare mode: the row shows whether it is picked, its first mark. */
  comparing: boolean;
  picked: boolean;
  cursor: boolean;
  /** Just gone to from the branches panel. */
  flash: boolean;
  /** Found by Git's search (V66f). */
  matched?: boolean;
  onClick: () => void;
  /** Opens the row's checkout menu at a point of the window. */
  onMenu: (x: number, y: number) => void;
  graph: ReactNode;
  /** The branch checked out (null when HEAD is detached), for HEAD's chip. */
  branch: string | null;
  /** Each reviewed branch's mark, by ref name (V15, V16). */
  reviewed: ReadonlyMap<string, ReviewMark>;
  /** Each workspace's mark by ref name, a link to the workspace (V18b). */
  agents: ReadonlyMap<string, AgentChip & { href: string }>;
  /** The reviewed branches this commit was added to since their review. */
  added?: string[];
}) {
  const style = { top: row * ROW_HEIGHT, height: ROW_HEIGHT };
  // In the accent: the commit whose details show; while comparing, the ones picked.
  const on = comparing ? picked : cursor;
  if (!commit) {
    return (
      <li className={classes('commit loading', { cursor, on, flash })} style={style}>
        {graph}
        <span className="commit-about">
          <span className="loading-bar subject-bar" />
        </span>
        <span className="loading-bar sha-bar" />
      </li>
    );
  }
  const head = commit.refs.some((ref) => ref.kind === 'head');
  const badges = rowBadges(commit.refs, branch, reviewed, agents);
  const rest = restBadge(commit.refs, branch, reviewed, agents);
  return (
    <li
      className={classes('commit', { head, picked, cursor, on, flash, matched })}
      style={style}
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(event.clientX, event.clientY);
      }}
    >
      {graph}
      <span className="commit-about">
        {comparing && (
          <span className="commit-pick" role="img" aria-label={picked ? 'picked' : 'not picked'} />
        )}
        {added && (
          <span
            className="review-new"
            role="img"
            aria-label={`new since your review of ${added.join(', ')}`}
            {...tip(`New since your review of ${added.join(', ')}`, { tone: 'info' })}
          />
        )}
        {badges.length > 0 && (
          <span className="commit-refs">
            {badges.map((badge) => (
              <span
                key={`${badge.kind}:${badge.label}`}
                // A short name (`main`) is never cut: the long ones beside it give way.
                className={`ref ref-${badge.kind}${badge.label.length <= SHORT_NAME ? ' ref-short' : ''}`}
                // A chip cut short (a narrow window, a long name) is named in full on hover.
                {...tip(badge.title ?? badge.label)}
              >
                {badge.kind === 'tag' && <TagIcon />}
                {badge.agent && <WorkspaceMark chip={badge.agent} />}
                <span className="ref-name">{badge.label}</span>
                {badge.review && (
                  <span
                    className={`ref-review ref-review-${badge.review.tone}`}
                    {...reviewTip(badge.review)}
                  >
                    {badge.review.mark}
                  </span>
                )}
              </span>
            ))}
            {rest && (
              <span className="ref-rest" {...tip(rest.title)}>
                {rest.agent && <WorkspaceMark chip={rest.agent} />}
                {rest.label}
              </span>
            )}
          </span>
        )}
        <span className="commit-subject" {...tip(commit.subject)}>
          {commit.subject}
        </span>
      </span>
      <code className="commit-sha">{shortSha(commit.sha)}</code>
      <span className="commit-author" {...tip(commit.author)}>
        {commit.author}
      </span>
      <time className="commit-date" dateTime={commit.date} {...tip(longDate(commit.date))}>
        {tableDate(commit.date, now)}
      </time>
      <button
        type="button"
        className="icon-button commit-menu"
        {...tip('Check out, branch, compare: what this commit offers', { keys: 'c' })}
        aria-label="Check Out…"
        onClick={(event) => {
          event.stopPropagation();
          const box = event.currentTarget.getBoundingClientRect();
          onMenu(box.right - 8, box.bottom);
        }}
      >
        <MoreIcon />
      </button>
    </li>
  );
}

/** `base` and the names whose state holds. */
const classes = (base: string, states: Record<string, boolean>): string =>
  [base, ...Object.keys(states).filter((name) => states[name])].join(' ');
