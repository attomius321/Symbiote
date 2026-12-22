// A log's lines as they are written (V46a, decision 314; Hive's runs since decision 700): server-sent,
// read on from where a broken stream was.
import { useEffect, useState } from 'react';
import type { LogLine, LogRead } from '@symbiote/core';
import { lastLines, NO_TAIL, tailText } from './merge-log.js';
import { enc } from './run-words.js';

/** A broken stream is opened again after this, from where it was. */
const RECONNECT_MS = 2_000;

/** Where a log is read from: its stream's address from byte `from`. */
export type LogSource = (from: number) => string;

/** A merge's log, whichever Symbiote merges. */
export const mergeLog =
  (id: string): LogSource =>
  (from) =>
    `/api/merges/log?id=${enc(id)}&from=${from}`;

/** A Hive run's: a check's, a review's, a landing's. */
export const hiveLog =
  (branch: string, log: string): LogSource =>
  (from) =>
    `/api/workspaces/hive/log?branch=${enc(branch)}&log=${enc(log)}&from=${from}`;

/**
 * Follows a log until the function it returns is called: `onLines` with what was written before, then
 * with each part as it comes.
 */
export function followLog(
  source: LogSource,
  onLines: (lines: LogLine<string>[]) => void,
): () => void {
  let stopped = false;
  let events: EventSource | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let next = 0;
  const connect = () => {
    events = new EventSource(source(next));
    events.addEventListener('lines', (event) => {
      const read = JSON.parse((event as MessageEvent<string>).data) as LogRead<string>;
      next = read.next;
      onLines(read.lines);
    });
    events.addEventListener('gone', () => events?.close());
    events.onerror = () => {
      events?.close();
      if (!stopped) retry = setTimeout(connect, RECONNECT_MS);
    };
  };
  connect();
  return () => {
    stopped = true;
    events?.close();
    clearTimeout(retry);
  };
}

/** The last `count` lines the running step of a log wrote (decision 863), as it streams. */
export function useLogTail(
  /** The log's identity: a new one is read from its start; none, nothing is read. */
  id: string | undefined,
  source: LogSource,
  count = 6,
): string[] {
  const [tail, setTail] = useState<string[]>([]);
  useEffect(() => {
    setTail([]);
    if (id === undefined) return;
    let text = NO_TAIL;
    return followLog(source, (lines) => {
      text = lines.reduce(tailText, text);
      setTail(lastLines(text.text, count));
    });
    // Its address is the id's.
  }, [id, count]);
  return tail;
}
