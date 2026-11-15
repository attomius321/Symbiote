import { useEffect, useState } from 'react';
import type { IssueQueueAnswer } from '@symbiote/core';
import { longDate } from '../history/commits.js';
import { dayStart } from '../overview/day.js';
import { getJson } from '../ui/http.js';
import { Loading } from '../ui/Loading.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import {
  emptyQueueWords,
  labelledWords,
  queueAddress,
  queueChip,
  queueNote,
  spentWords,
  todayWords,
  waitWords,
} from './queue.js';

/**
 * The issue queue (HV13b, decisions 1106, 1115): read on opening, on Refresh and after this
 * page's Classify, Start in Hive or mark (nothing is polled, decision 950); today's spend from the
 * browser's local midnight. Null until read, or where the server has no queue.
 */
export function useQueue(round: number, changes: number): IssueQueueAnswer | null {
  const [read, setRead] = useState<IssueQueueAnswer | null>(null);
  useEffect(() => {
    let live = true;
    getJson<IssueQueueAnswer>(queueAddress(new Date(dayStart(Date.now())).toISOString()))
      .then((answer) => live && setRead(answer))
      .catch(() => live && setRead(null));
    return () => {
      live = false;
    };
  }, [round, changes]);
  return read;
}

/**
 * The Queue tab's rows (decision 1115): each issue in the order of its label, its place, its
 * state and why it waits, when it was labelled and by whom, what the classifier spent on it;
 * today's spend at its end. A row picks the issue, as the list's do.
 */
export function QueueRows({
  queue,
  picked,
  now,
  onPick,
}: {
  queue: IssueQueueAnswer | null;
  picked: number | undefined;
  now: number;
  onPick: (number: number) => void;
}) {
  if (!queue) return <Loading className="issues-state">Reading the queue…</Loading>;
  return (
    <div className="issues-scroll">
      <p className="issues-note issues-queue-note" role="note">
        {queueNote(queue)}
      </p>
      {queue.problem && <p className="error issues-queue-problem">{queue.problem}</p>}
      {queue.entries.length === 0 ? (
        <p className="issues-state issues-muted">{emptyQueueWords(queue)}</p>
      ) : (
        <ol className="issues-rows issues-queue-rows" aria-label="The queue">
          {queue.entries.map((entry) => {
            const chip = queueChip(entry);
            const spent = spentWords(entry);
            return (
              <li key={entry.number}>
                <button
                  type="button"
                  className="issues-row"
                  aria-current={entry.number === picked ? 'true' : undefined}
                  onClick={() => onPick(entry.number)}
                >
                  <span className="count issues-queue-place" aria-label={`Place ${entry.place}`}>
                    {entry.place}
                  </span>
                  <span className="issues-row-text">
                    <span className="issues-row-line">
                      <span className="issues-row-number">#{entry.number}</span>
                      <span className="issues-row-title">
                        {entry.title ?? `Issue ${entry.number}`}
                      </span>
                      <StatusLabel tone={chip.tone} className="issues-queue-state">
                        {chip.word}
                      </StatusLabel>
                    </span>
                    <span className="issues-queue-why">{waitWords(entry, now)}</span>
                    <span className="issues-row-meta">
                      <span {...tip(longDate(entry.labelledAt))}>{labelledWords(entry, now)}</span>
                      {spent && ` · ${spent}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="issues-end">
        <span className="issues-muted issues-queue-today">{todayWords(queue.today)}</span>
      </div>
    </div>
  );
}
