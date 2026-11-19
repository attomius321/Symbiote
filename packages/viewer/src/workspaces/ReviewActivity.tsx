// A running review's activity in the Run tab (V114, decision 1210): what the reviewer said, its
// thinking and its calls, drawn with the Thread's rows — streaming under the running review, and
// folded under an ended one as "What it did", read when first opened.
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import type { HiveReview } from '@symbiote/core';
import { useMarkdown } from '../ui/markdown.js';
import { Loading } from '../ui/Loading.js';
import { activityGroups } from './activity/groups.js';
import { reviewerEvents, type ReviewerLog } from './activity/reviewer.js';
import { spineRows } from './activity/spine.js';
import { SpineList } from './activity/SpineList.js';
import { useReviewLines } from './RunLog.js';
import { useSaid } from './useReviewerLogs.js';

/** How near the end counts as at it: the list follows new rows only from there. */
const END_PX = 24;

/** A review's rows: its messages, its work folded, its thinking inside; its start and end left to its item. */
function ReviewRows({ source, label }: { source: ReviewerLog; label: string }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const onToggle = useCallback(
    (key: string) =>
      setOpen((before) => {
        const next = new Set(before);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    [],
  );
  const lexer = useMarkdown();
  const events = useMemo(() => reviewerEvents(source), [source]);
  const groups = useMemo(
    () =>
      activityGroups(events, {
        agent: { state: 'done' },
        worktree: '',
        ...(source.live ? { reviewing: source.log } : {}),
      }).filter((g) => g.kind !== 'reviewer'),
    [events, source.live, source.log],
  );
  const spine = useMemo(() => spineRows(groups), [groups]);
  const calls = useMemo(
    () => new Map(events.flatMap((e) => (e.kind === 'call' ? [[e.call.id, e.call] as const] : []))),
    [events],
  );
  // While it streams, the list follows its end while it is there.
  const box = useRef<HTMLElement | null>(null);
  const atEnd = useRef(true);
  const setBox = useCallback((element: HTMLElement | null) => {
    box.current = element;
  }, []);
  useLayoutEffect(() => {
    const shown = box.current;
    if (shown && source.live && atEnd.current) shown.scrollTop = shown.scrollHeight;
  }, [spine.length, groups.length, lexer, source.live]);
  const onScroll = (event: UIEvent<HTMLElement>) => {
    const shown = event.currentTarget;
    atEnd.current = shown.scrollHeight - shown.scrollTop - shown.clientHeight < END_PX;
  };
  const fresh = useCallback(() => false, []);
  if (spine.length === 0) {
    return (
      <p className="run-why">
        {source.live
          ? 'Nothing said yet: its words and calls show here.'
          : 'Its log holds none of its words.'}
      </p>
    );
  }
  return (
    <div className="run-review">
      <SpineList
        spine={spine}
        groups={groups}
        calls={calls}
        open={open}
        onToggle={onToggle}
        lexer={lexer}
        worktree=""
        fresh={fresh}
        label={label}
        cut={false}
        {...(source.cut
          ? {
              after: (
                <li className="activity-note-row hint">
                  Older lines are not shown: Symbiote reads its newest 400.
                </li>
              ),
            }
          : {})}
        boxRef={setBox}
        onScroll={onScroll}
        className="activity run-review-list"
      />
    </div>
  );
}

/** The running review's activity as it streams (its log's lines, Live's read). */
export function LiveReviewActivity({
  branch,
  log,
  round,
}: {
  branch: string;
  log: string;
  round: number;
}) {
  const lines = useReviewLines(branch, log);
  const source = useMemo(
    (): ReviewerLog | null =>
      lines ? { log, round, live: true, lines, sender: 'Reviewer' } : null,
    [lines, log, round],
  );
  if (!source) return <Loading inline>Reading its log…</Loading>;
  return <ReviewRows source={source} label={`The running review of round ${round}, now`} />;
}

/** An ended review's activity, read once its section first opens. */
function EndedRows({ branch, review }: { branch: string; review: HiveReview & { log: string } }) {
  const said = useSaid(branch, [review.log]).get(review.log);
  const source = useMemo(
    (): ReviewerLog | null =>
      said
        ? {
            log: review.log,
            round: review.round,
            review,
            live: false,
            lines: said.lines,
            sender: 'Reviewer',
            ...(said.cut ? { cut: true } : {}),
          }
        : null,
    [said, review],
  );
  if (!source) return <Loading inline>Reading its log…</Loading>;
  return <ReviewRows source={source} label={`The running review of round ${review.round}`} />;
}

/** "What it did": an ended review's activity, closed, read when first opened. */
export function EndedReviewActivity({
  branch,
  review,
}: {
  branch: string;
  review: HiveReview & { log: string };
}) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="hive-more run-review-more"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>What it did</summary>
      {opened && <EndedRows branch={branch} review={review} />}
    </details>
  );
}
