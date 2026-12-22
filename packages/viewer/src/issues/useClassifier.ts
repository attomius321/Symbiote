// The classifier's part of the Issues page (HV9c, HV10b, HV13): the rows' decisions, Classify, Start
// in Hive and the person's marks; the label watch's verdicts. Read on opening and on Refresh.
import { useCallback, useEffect, useState } from 'react';
import type {
  IssueDecision,
  IssueDecisions,
  IssueRecord,
  IssueWatchAnswer,
  IssueWatchVerdict,
  WorkspaceStart,
  WorkspaceSummary,
} from '@symbiote/core';
import { getJson, postJson } from '../ui/http.js';
import {
  DECISIONS_ADDRESS,
  classificationAddress,
  classifyAddress,
  startAddress,
} from './classification.js';
import { markAddress } from './queue.js';
import { WATCH_ADDRESS } from './watch.js';

/** The classifier's part of the page (HV9c): the rows' decisions, Classify and its answers. */
export interface ClassifierState {
  /** What `/api/issues/classifications` said: null until read, or when it could not be. */
  read: IssueDecisions | null;
  decided: ReadonlyMap<number, IssueDecision>;
  running: ReadonlySet<number>;
  /** Records this page's Classify got, newer than any read. */
  fresh: Readonly<Record<number, IssueRecord>>;
  /** A Classify the server refused: its words. */
  refused: Readonly<Record<number, string>>;
  classify: (number: number) => void;
  /** Start in Hive (HV10b): the issues being started, those this page started, its refusals. */
  starting: ReadonlySet<number>;
  started: Readonly<Record<number, WorkspaceSummary>>;
  startRefused: Readonly<Record<number, string>>;
  start: (number: number) => void;
  /** HV13b: the person's marks this page made (the record with its mark), and their refusals. */
  marked: Readonly<Record<number, IssueRecord>>;
  marking: ReadonlySet<number>;
  markRefused: Readonly<Record<number, string>>;
  mark: (number: number, right: boolean | null) => void;
  /** How many of this page's Classify, Start in Hive and marks have ended: the queue reads again. */
  changes: number;
}

/**
 * The rows' decisions, read on opening and on Refresh (nothing is polled, decision 950), and
 * Classify: one POST an issue, its record then the row's chip and the card's.
 */
export function useClassifier(round: number): ClassifierState {
  const [read, setRead] = useState<IssueDecisions | null>(null);
  const [running, setRunning] = useState<ReadonlySet<number>>(new Set());
  const [fresh, setFresh] = useState<Record<number, IssueRecord>>({});
  const [refused, setRefused] = useState<Record<number, string>>({});
  const [starting, setStarting] = useState<ReadonlySet<number>>(new Set());
  const [started, setStarted] = useState<Record<number, WorkspaceSummary>>({});
  const [startRefused, setStartRefused] = useState<Record<number, string>>({});
  const [marked, setMarked] = useState<Record<number, IssueRecord>>({});
  const [marking, setMarking] = useState<ReadonlySet<number>>(new Set());
  const [markRefused, setMarkRefused] = useState<Record<number, string>>({});
  const [changes, setChanges] = useState(0);
  const changed = useCallback(() => setChanges((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    getJson<IssueDecisions>(DECISIONS_ADDRESS)
      .then((answer) => live && setRead(answer))
      .catch(() => live && setRead(null));
    return () => {
      live = false;
    };
  }, [round]);

  const classify = useCallback(
    (number: number) => {
      const without = (all: Record<number, string>) => {
        const rest = { ...all };
        delete rest[number];
        return rest;
      };
      setRunning((was) => new Set([...was, number]));
      setRefused(without);
      postJson<IssueRecord>(classifyAddress(number), {})
        .then((record) => {
          setFresh((was) => ({ ...was, [number]: record }));
          // A new classification has no mark: the one made here was of the last.
          setMarked((was) => {
            const rest = { ...was };
            delete rest[number];
            return rest;
          });
        })
        .catch((failed: unknown) =>
          setRefused((was) => ({ ...was, [number]: (failed as Error).message })),
        )
        .finally(() => {
          setRunning((was) => new Set([...was].filter((n) => n !== number)));
          changed();
        });
    },
    [changed],
  );

  // Start in Hive (HV10b): the person's click; the server classifies a changed issue first.
  const start = useCallback(
    (number: number) => {
      setStarting((was) => new Set([...was, number]));
      setStartRefused((was) => {
        const rest = { ...was };
        delete rest[number];
        return rest;
      });
      postJson<WorkspaceStart>(startAddress(number), {})
        .then(({ workspace }) => setStarted((was) => ({ ...was, [number]: workspace })))
        .catch((failed: unknown) =>
          setStartRefused((was) => ({ ...was, [number]: (failed as Error).message })),
        )
        .finally(() => {
          setStarting((was) => new Set([...was].filter((n) => n !== number)));
          changed();
        });
    },
    [changed],
  );

  // HV13b: the person's mark of a decision (decision 1113); its record answers with the mark.
  const mark = useCallback(
    (number: number, right: boolean | null) => {
      setMarking((was) => new Set([...was, number]));
      setMarkRefused((was) => {
        const rest = { ...was };
        delete rest[number];
        return rest;
      });
      postJson<IssueRecord>(markAddress(number), { right })
        .then((record) => setMarked((was) => ({ ...was, [number]: record })))
        .catch((failed: unknown) =>
          setMarkRefused((was) => ({ ...was, [number]: (failed as Error).message })),
        )
        .finally(() => {
          setMarking((was) => new Set([...was].filter((n) => n !== number)));
          changed();
        });
    },
    [changed],
  );

  const decided = new Map((read?.decisions ?? []).map((d) => [d.number, d]));
  for (const record of Object.values(fresh)) {
    decided.set(record.number, {
      number: record.number,
      decision: record.decision,
      ...(record.held?.length ? { held: record.held } : {}),
      ...(record.refusal ? { refusal: record.refusal } : {}),
      at: record.run.at,
    });
  }
  return {
    read,
    decided,
    running,
    fresh,
    refused,
    classify,
    starting,
    started,
    startRefused,
    start,
    marked,
    marking,
    markRefused,
    mark,
    changes,
  };
}

/**
 * The label watch's verdicts (HV13a, decision 1105), by number: read on opening and on Refresh,
 * as the rows are (decision 950); none where the server has no watch.
 */
export function useWatched(round: number): ReadonlyMap<number, IssueWatchVerdict> {
  const [read, setRead] = useState<IssueWatchAnswer | null>(null);
  useEffect(() => {
    let live = true;
    getJson<IssueWatchAnswer>(WATCH_ADDRESS)
      .then((answer) => live && setRead(answer))
      .catch(() => live && setRead(null));
    return () => {
      live = false;
    };
  }, [round]);
  return new Map((read?.verdicts ?? []).map((v) => [v.number, v]));
}

/** The issue's record (HV9b), or null when it was never classified (404). */
export async function readClassification(number: number): Promise<IssueRecord | null> {
  const response = await fetch(classificationAddress(number));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as IssueRecord;
}
