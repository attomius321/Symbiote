// A review's log as it streams (decision 700; V112d): its agent's lines, for the Run view, the Thread and
// Live's card.
import { useEffect, useState } from 'react';
import type { HiveLogLine, HiveLogRead } from '@symbiote/core';
import { hiveLog } from './log-stream.js';

/** A review's log lines past this many are dropped from the front: Live's card shows its last few. */
const REVIEW_LINES = 400;

/**
 * A review's log as it streams (Live's card, V112d): its steps, ends and its agent's lines, the
 * commands' output left out; null until its first lines come, or with no log.
 */
export function useReviewLines(branch: string, log: string | undefined): HiveLogLine[] | null {
  const [lines, setLines] = useState<HiveLogLine[] | null>(null);
  useEffect(() => {
    setLines(null);
    if (!log) return;
    let kept: HiveLogLine[] = [];
    const events = new EventSource(hiveLog(branch, log)(0));
    events.addEventListener('lines', (event) => {
      const read = JSON.parse((event as MessageEvent<string>).data) as HiveLogRead;
      const said = read.lines.filter((line) => !('out' in line));
      kept = [...kept, ...said].slice(-REVIEW_LINES);
      setLines(kept);
    });
    events.addEventListener('gone', () => events.close());
    events.onerror = () => events.close();
    return () => events.close();
  }, [branch, log]);
  return lines;
}
