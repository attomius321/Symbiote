import { useEffect, useState } from 'react';
import type { IssueQueueAnswer } from '@symbiote/core';
import { longDate } from '../history/commits.js';
import { dayStart } from '../overview/day.js';
import { getJson } from '../ui/http.js';
import { Nothing } from '../ui/Nothing.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import {
  emptyQueueWords,
  labelledWords,
  queueAddress,
  queueChip,
  queueNote,
  spentWords,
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
 * The queue's rows (decision 1115): each issue in the order of its label, its place, its state and
 * why it waits, when it was labelled and by whom, what the classifier spent on it. A row picks the
 * issue, as the list's do. Under them what holds the queue, or how work starts from it.
 */
export function QueueRows({
  queue,
  picked,
  now,
  onPick,
}: {
  queue: IssueQueueAnswer;
  picked: number | undefined;
  now: number;
  onPick: (number: number) => void;
}) {
  return (
    <>
      {queue.entries.length === 0 ? (
        <Nothing title="The queue is empty">
          <p>{emptyQueueWords(queue)}</p>
        </Nothing>
      ) : (
        <div className="list-rows issues-scroll">
          <ol className="issues-rows issues-queue-rows" aria-label="The queue">
            {queue.entries.map((entry) => {
              const chip = queueChip(entry);
              const spent = spentWords(entry);
              return (
                <li key={entry.number}>
                  <button
                    type="button"
                    className="list-row tall issues-row"
                    aria-current={entry.number === picked ? 'true' : undefined}
                    onClick={() => onPick(entry.number)}
                  >
                    <span className="issues-queue-place" aria-label={`Place ${entry.place}`}>
                      {entry.place}
                    </span>
                    <span className="issues-queue-text">
                      <span className="list-line">
                        <span className="list-name issues-row-title" {...tip(entry.title)}>
                          {entry.title ?? `Issue ${entry.number}`}
                        </span>
                        <StatusLabel tone={chip.tone} className="issues-queue-state">
                          {chip.word}
                        </StatusLabel>
                      </span>
                      <span className="list-more">
                        <span className="issues-row-by">
                          <span className="issues-row-number">#{entry.number}</span>
                          {', '}
                          <span className="issues-row-meta">
                            <span {...tip(longDate(entry.labelledAt))}>
                              {labelledWords(entry, now)}
                            </span>
                            {spent && `, ${spent}`}
                          </span>
                        </span>
                      </span>
                      <span className="issues-queue-why">{waitWords(entry, now)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div className="issues-note issues-queue-note" role="note">
        {queueNote(queue)}
      </div>
      {queue.problem && <p className="issues-note error">{queue.problem}</p>}
    </>
  );
}
