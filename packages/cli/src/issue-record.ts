// An issue's record (HV9b, decision 1007): `symbiote/issues/<number>.json`, the classifier's last
// decision on it, and each step an event in `<number>.jsonl` (`classified`, `failed`,
// `classified-again`; HV10's `started` and `judged`; HV11's `due`, `answered`, `labelled`, `closed`,
// `write-failed`, `not-written`; HV13a's `let-in`, `left-out`; HV13b's `out`, `paused`, `goes-on`,
// `marked`). Kept beside Hive's switch (`repositorySwitch`):
// the main checkout's `symbiote/`, which git ignores, or Symbiote's cache. A record of another
// origin is never read.
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileWhole } from './file-write.js';
import type { HivePause, IssueForge, IssueMark, IssueRecord } from '@symbiote/core';
import type { AnswerStep } from './issue-answer.js';

/** Every issue record's first key: where an agent that opens one learns what it is. */
export const ISSUE_RECORD_ABOUT =
  "Symbiote's record of a forge issue: its classifier's last decision (HV9). Agents: do not start work from it yourself.";

export type IssueEventName = 'classified' | 'classified-again' | 'failed';

/** A classification's line of `<number>.jsonl`. */
export interface ClassifiedEvent {
  event: IssueEventName;
  at: string;
  decision: IssueRecord['decision'];
  /** The snapshot's hash: which text was classified. */
  hash?: string;
  cost?: number;
}

/**
 * How a take ended (decisions 1040, 1059), written from HV10 on: `right` when the person started
 * it and it did not end badly; wrong when declined, its request closed without a merge or its
 * workspace stopped by the person. A stop by Hive's limits is no judgement: no line. `identity`
 * is the classifier's that took it, counted only under that one.
 */
export interface JudgedEvent {
  event: 'judged';
  at: string;
  identity: string;
  right: boolean;
  /** How it ended, in a word: `landed`, `declined`, `closed`, `stopped`. */
  why: string;
  /** The workspace judged (HV10, decision 1066): each is judged once. */
  branch?: string;
}

/**
 * A workspace started from the take (HV10, decision 1013): its branch, and the identity of the
 * classifier that took it, for the take to be judged under it (1066).
 */
export interface StartedEvent {
  event: 'started';
  at: string;
  branch: string;
  identity?: string;
}

/**
 * A step to answer on the forge (HV11, decision 1071): its key, its values. Symbiote's own values
 * only: a branch, a commit, a link, a refusal's word, the question cleaned.
 */
export interface DueEvent {
  event: 'due';
  at: string;
  key: string;
  step: AnswerStep;
  /** The forge the issue is on: an answer never goes to another. */
  forge: IssueForge;
}

/** What of a step's answer is written: its comment, its labels, its closing. */
export type AnswerPart = 'comment' | 'labels' | 'close';

/** The step's comment, posted (HV11). */
export interface AnsweredEvent {
  event: 'answered';
  at: string;
  key: string;
  url: string;
}

/** The step's labels, set (HV11). */
export interface LabelledEvent {
  event: 'labelled';
  at: string;
  key: string;
  add: string[];
  remove: string[];
}

/** The issue closed (HV11, decisions 1021, 1074): by Symbiote, or found closed by the forge. */
export interface ClosedEvent {
  event: 'closed';
  at: string;
  key: string;
  by: 'symbiote' | 'forge';
}

/** A write the forge refused or did not answer (HV11, decision 1023): tried again, 3 times at most. */
export interface WriteFailedEvent {
  event: 'write-failed';
  at: string;
  key: string;
  part: AnswerPart | 'state';
  /** Which try of the step this was, from 1. */
  try: number;
  /** The forge's HTTP status; 0 when it was not reached. */
  status: number;
  /** The forge's answer, cut. */
  answer: string;
}

/**
 * Why part of a step is not written (HV11, decisions 1022, 1023, 1076): the issue closed or
 * locked, `hive.issues.answer` off, the 6 comments reached, the question held, no token, the
 * issue on another forge than origin's, or 3 tries spent.
 */
export interface NotWrittenEvent {
  event: 'not-written';
  at: string;
  key: string;
  parts: AnswerPart[];
  why:
    | 'closed'
    | 'locked'
    | 'off'
    | 'limit'
    | 'personal'
    | 'empty'
    | 'no-token'
    | 'other-forge'
    | 'gave-up';
}

/**
 * A labelled issue let in or left out by the watch (HV13a, decisions 1100, 1103): the label event
 * it judged, who set the label and their access, the issue's `updated` then (a left-out issue
 * changed since is read again, 1102). HV13b's queue reads the `let-in` ones.
 */
export interface WatchedEvent {
  event: 'let-in' | 'left-out';
  at: string;
  forge: IssueForge;
  label: string;
  /** The forge's id of the label event judged. */
  labelEvent: string;
  labelledAt: string;
  by: string;
  access: string;
  /** Why it was left out: no write access, or a bot's label. */
  why?: 'no-write' | 'bot';
  /** The issue's `updated` when judged. */
  updated: string;
  /** Its title then (HV13b): the queue's rows name it before any classification. */
  title?: string;
}

/** HV11's events: a step due and what was written of it. */
export type AnswerEvent =
  DueEvent | AnsweredEvent | LabelledEvent | ClosedEvent | WriteFailedEvent | NotWrittenEvent;

/**
 * An issue out of the queue (HV13b, decisions 1109, 1110): refused, its label removed, or closed.
 * A new label event lets it in again.
 */
export interface OutEvent {
  event: 'out';
  at: string;
  why: 'refused' | 'unlabelled' | 'closed';
  /** The watched label it was let in by. */
  label: string;
}

/** HV5's gate holding the queue at this issue (HV13b, decision 1108): once a pause. */
export interface QueuePausedEvent {
  event: 'paused';
  at: string;
  /** What waits: its classification or its start. */
  step: 'classify' | 'start';
  pause: Omit<HivePause, 'since'>;
}

/** The gate let the queue go on at this issue (decision 1108). */
export interface GoesOnEvent {
  event: 'goes-on';
  at: string;
  step: 'classify' | 'start';
}

/**
 * The person's mark of a classification (HV13b, decision 1113): of the identity, text and
 * decision it was given on; `right: null` clears it.
 */
export interface MarkedEvent {
  event: 'marked';
  at: string;
  identity: string;
  hash: string;
  decision: IssueRecord['decision'];
  right: boolean | null;
}

/** HV13b's events: the queue's and the person's marks. */
export type QueueEvent = OutEvent | QueuePausedEvent | GoesOnEvent | MarkedEvent;

/** A line of `<number>.jsonl`. */
export type IssueEvent =
  ClassifiedEvent | JudgedEvent | StartedEvent | AnswerEvent | WatchedEvent | QueueEvent;

/** Appends one of HV10's, HV11's, HV13a's or HV13b's events to issue `number`'s `<number>.jsonl`. */
export async function appendIssueEvent(
  folder: string,
  number: number,
  event: StartedEvent | JudgedEvent | AnswerEvent | WatchedEvent | QueueEvent,
): Promise<void> {
  await mkdir(join(folder, 'issues'), { recursive: true });
  await appendFile(fileOf(folder, number, 'jsonl'), `${JSON.stringify(event)}\n`);
}

const fileOf = (folder: string, number: number, ext: 'json' | 'jsonl') =>
  join(folder, 'issues', `${number}.${ext}`);

const sameForge = (a: IssueForge | undefined, b: IssueForge) =>
  a?.kind === b.kind && a.host === b.host && a.project === b.project;

/** The record of issue `number` on `forge` in `folder` (a `symbiote/`); null when there is none. */
export async function readIssueRecord(
  folder: string,
  number: number,
  forge: IssueForge,
): Promise<IssueRecord | null> {
  const text = await readFile(fileOf(folder, number, 'json'), 'utf8').catch(() => null);
  if (text === null) return null;
  let record: IssueRecord;
  try {
    record = JSON.parse(text) as IssueRecord;
  } catch {
    return null;
  }
  return record.number === number && sameForge(record.forge, forge) ? record : null;
}

/**
 * Writes `record` whole, its `about` first, and its event: `failed`, else `classified-again`
 * when the issue had a record, else `classified`.
 */
export async function writeIssueRecord(
  folder: string,
  record: IssueRecord,
): Promise<ClassifiedEvent> {
  const before = await readIssueRecord(folder, record.number, record.forge);
  const event: ClassifiedEvent = {
    event: record.decision === 'failed' ? 'failed' : before ? 'classified-again' : 'classified',
    at: record.run?.at ?? new Date().toISOString(),
    decision: record.decision,
    ...(record.snapshot?.hash ? { hash: record.snapshot.hash } : {}),
    ...(record.run ? { cost: record.run.cost } : {}),
  };
  // `about` first, Symbiote's words whatever the record held; the person's mark is its events'.
  const written: IssueRecord = { about: ISSUE_RECORD_ABOUT, ...record };
  written.about = ISSUE_RECORD_ABOUT;
  delete written.mark;
  await writeFileWhole(
    fileOf(folder, record.number, 'json'),
    `${JSON.stringify(written, null, 2)}\n`,
  );
  await mkdir(join(folder, 'issues'), { recursive: true });
  await appendFile(fileOf(folder, record.number, 'jsonl'), `${JSON.stringify(event)}\n`);
  return event;
}

/** Every record on `forge` in `folder`, by number; a file that is not one is skipped. */
export async function readIssueRecords(folder: string, forge: IssueForge): Promise<IssueRecord[]> {
  const names = await readdir(join(folder, 'issues')).catch(() => [] as string[]);
  const numbers = names
    .map((name) => /^([1-9]\d{0,9})\.json$/.exec(name)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  const records = await Promise.all(numbers.map((n) => readIssueRecord(folder, n, forge)));
  return records.filter((r): r is IssueRecord => r !== null);
}

/** The events of issue `number`, oldest first; a line that is not JSON is skipped. */
export async function readIssueEvents(folder: string, number: number): Promise<IssueEvent[]> {
  const text = await readFile(fileOf(folder, number, 'jsonl'), 'utf8').catch(() => '');
  return text
    .split('\n')
    .filter((line) => line.trim())
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as IssueEvent];
      } catch {
        return [];
      }
    });
}

/**
 * Symbiote's own answers on issue `number` (HV11), from its events: the `answered` comments'
 * addresses and the labels `labelled` added (decisions 1086, 1087).
 */
export async function ownAnswers(
  folder: string,
  number: number,
): Promise<{ own: string[]; ownLabels: string[] }> {
  const own: string[] = [];
  const ownLabels = new Set<string>();
  for (const event of await readIssueEvents(folder, number)) {
    if (event.event === 'answered' && typeof event.url === 'string') own.push(event.url);
    if (event.event === 'labelled' && Array.isArray(event.add)) {
      for (const name of event.add) if (typeof name === 'string') ownLabels.add(name);
    }
  }
  return { own, ownLabels: [...ownLabels] };
}

/**
 * Judges the take behind `branch`'s workspace (HV10, decision 1066): under the identity its
 * `started` event recorded, once per workspace; nothing for a workspace no start recorded.
 */
export async function judgeTake(
  folder: string,
  number: number,
  branch: string,
  { right, why, at }: { right: boolean; why: string; at: string },
): Promise<void> {
  const events = await readIssueEvents(folder, number);
  if (events.some((e) => e.event === 'judged' && e.branch === branch)) return;
  const started = events.findLast(
    (e): e is StartedEvent => e.event === 'started' && e.branch === branch,
  );
  if (!started?.identity) return;
  await appendIssueEvent(folder, number, {
    event: 'judged',
    at,
    identity: started.identity,
    right,
    why,
    branch,
  });
}

/**
 * The person's mark of `record`'s classification (HV13b, decision 1113): the last `marked` of its
 * identity and text; none when there is none, or the last cleared it.
 */
export function markOf(events: readonly IssueEvent[], record: IssueRecord): IssueMark | undefined {
  const last = events.findLast(
    (e): e is MarkedEvent =>
      e.event === 'marked' &&
      e.identity === record.classifier?.identity &&
      e.hash === record.snapshot?.hash,
  );
  return last && typeof last.right === 'boolean' ? { right: last.right, at: last.at } : undefined;
}

/**
 * Whether an issue let in at `at` (an index of its events) has left the queue since (HV13b,
 * decisions 1106, 1110): started, or out.
 */
export function leftQueue(events: readonly IssueEvent[], at: number): boolean {
  return events.slice(at + 1).some((e) => e.event === 'started' || e.event === 'out');
}
