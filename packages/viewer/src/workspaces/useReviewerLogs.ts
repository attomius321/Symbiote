// Hive's running reviewer's logs as the Thread and the Run tab read them (V114, decision 1203): an
// ended review's log read once (`/api/workspaces/hive/said`) and kept by the page — an ended log
// never changes — the running one streamed (`useReviewLines`). No timer of its own: new logs come
// with Hive's record's reads.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HiveSaid, WorkspaceHiveDetail } from '@symbiote/core';
import { getJson } from '../ui/http.js';
import { useReviewLines } from './RunLog.js';
import { enc } from './run-words.js';
import {
  liveReview,
  reviewerLogs,
  type ReviewerLog,
  type ReviewerRead,
} from './activity/reviewer.js';

/** Ended logs read, by branch and log: kept while the page lives. */
const kept = new Map<string, ReviewerRead>();
/** Reads under way, so two asking at once read once. */
const reading = new Map<string, Promise<ReviewerRead | null>>();

const keyOf = (branch: string, log: string) => `${branch}\n${log}`;

/** An ended review's log, read once; null when it could not be read. */
function readSaid(branch: string, log: string): Promise<ReviewerRead | null> {
  const key = keyOf(branch, log);
  const known = kept.get(key);
  if (known) return Promise.resolve(known);
  const under = reading.get(key);
  if (under) return under;
  const read = getJson<HiveSaid>(`/api/workspaces/hive/said?branch=${enc(branch)}&log=${enc(log)}`)
    .then((said): ReviewerRead => {
      const lines = { lines: said.lines, ...(said.cut ? { cut: true } : {}) };
      kept.set(key, lines);
      return lines;
    })
    .catch(() => null)
    .finally(() => reading.delete(key));
  reading.set(key, read);
  return read;
}

/**
 * Ended logs, each read once: those in `logs`, as their reads come. A log read before (by the
 * Thread or the Run tab) is there at once.
 */
export function useSaid(
  branch: string,
  logs: readonly string[],
): ReadonlyMap<string, ReviewerRead> {
  const [, setRead] = useState(0);
  const wanted = logs.join('\n');
  useEffect(() => {
    let live = true;
    for (const log of wanted ? wanted.split('\n') : []) {
      if (kept.has(keyOf(branch, log))) continue;
      void readSaid(branch, log).then((read) => {
        if (live && read) setRead((n) => n + 1);
      });
    }
    return () => {
      live = false;
    };
  }, [branch, wanted]);
  const out = new Map<string, ReviewerRead>();
  for (const log of logs) {
    const read = kept.get(keyOf(branch, log));
    if (read) out.set(log, read);
  }
  return out;
}

/**
 * Every review's log of a Hive workspace as the Thread draws them: the ended ones read once, the
 * running one as it streams. A review that just ended keeps its streamed lines until its read
 * comes. None without a detail (not a Hive workspace).
 */
export function useReviewerLogs(
  branch: string,
  detail: WorkspaceHiveDetail | null | undefined,
): { logs: ReviewerLog[]; reviewing?: string } {
  const ended = useMemo(
    () => (detail?.reviews ?? []).flatMap((r) => (r.log ? [r.log] : [])),
    [detail],
  );
  const live = liveReview(detail?.live)?.log;
  const streamed = useReviewLines(branch, live);
  // The running review's lines, kept past its end until its read comes.
  const last = useRef<{ log: string; lines: ReviewerRead } | null>(null);
  if (live && streamed) last.current = { log: live, lines: { lines: streamed } };
  const said = useSaid(branch, ended);
  const saidKey = [...said.keys()].join('\n');
  return useMemo(() => {
    if (!detail) return { logs: [] };
    const reads = new Map(said);
    const held = last.current;
    if (held && !reads.has(held.log)) reads.set(held.log, held.lines);
    if (live && !reads.has(live)) reads.set(live, { lines: [] });
    return { logs: reviewerLogs(detail, reads), ...(live ? { reviewing: live } : {}) };
    // `said` is new each render: its logs (`saidKey`) say when it changed.
  }, [detail, saidKey, live, streamed]);
}
