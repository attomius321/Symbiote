// The Thread's spine (V111, decisions 1131–1137), over Activity's groups: the conversation open —
// every message, whoever sent it — the milestones that stand on their own, and the work between
// two messages folded to one line of what it did. Pure: a presentation of the groups, each group
// in one row.
import { COMMAND_TOOLS, IMAGE, editPaths } from './classify.js';
import type { ActivityEvent } from './events.js';
import {
  type ActivityGroup,
  type Context,
  isEdit,
  isTest,
  kindOf,
  outcome,
  plural,
} from './group-parts.js';
import { taskEnd, taskOutcome, type TaskEnd } from './task-end.js';
import { groupPhase, type Phase } from './words.js';

/**
 * What the conversation is made of: words someone wrote. The review's verdict stands on its own
 * line: its words are a message once sent ("Your verdict"), not twice.
 */
const MESSAGES = new Set<ActivityGroup['kind']>(['prompt', 'message', 'report', 'asks']);

/** One part of a fold's line, in its tone. */
export interface FoldPart {
  text: string;
  tone?: 'error';
  /** Said with the part before it, in brackets: "ran tests 4× (1 failed)". */
  joined?: true;
}

export type SpineRow =
  /** A message, open; `plan`: the plan that waits for the person's OK (decision 1137). */
  | { kind: 'message'; key: string; group: ActivityGroup; plan: boolean }
  /** A milestone on its own line: a Confirm, the review's verdict, an error, a failed end; marks
   * with no work beside. */
  | { kind: 'mark'; key: string; group: ActivityGroup }
  /** The work between two of the rows above, folded (decision 1134). */
  | {
      kind: 'work';
      key: string;
      groups: ActivityGroup[];
      parts: FoldPart[];
      /** Its kinds of work, in the order they came. */
      kinds: Phase[];
      start?: string;
      end?: string;
      running: boolean;
    };

const isMessage = (group: ActivityGroup) => MESSAGES.has(group.kind) && group.sender !== undefined;

/** A milestone that stands on the spine: the person acts on it, or something went wrong. */
const stands = (group: ActivityGroup) =>
  group.kind === 'confirm' ||
  group.kind === 'verdict' ||
  group.kind === 'reviewer' ||
  group.kind === 'error' ||
  (group.kind === 'end' && group.status !== 'done');

const isWork = (group: ActivityGroup) =>
  group.events.some((e) => e.kind === 'call' || e.kind === 'commit');

/**
 * The spine's rows, oldest first: each message and standing milestone a row, the groups between
 * two of them one fold when they hold any work, else their own quiet rows. `plan`: the newest
 * report is a plan that waits for the person's OK.
 */
export function spineRows(groups: readonly ActivityGroup[], plan = false): SpineRow[] {
  const rows: SpineRow[] = [];
  const newest = plan ? groups.findLast((g) => g.kind === 'report')?.key : undefined;
  let between: ActivityGroup[] = [];
  const flush = () => {
    const first = between[0];
    if (first && between.some(isWork)) {
      const start = between.find((g) => g.start)?.start;
      const end = between.reduce<string | undefined>((latest, g) => {
        const at = g.end ?? g.start;
        return at && (!latest || at > latest) ? at : latest;
      }, undefined);
      rows.push({
        kind: 'work',
        key: `work:${first.key}`,
        groups: between,
        parts: foldParts(between),
        kinds: foldKinds(between),
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        running: between.some((g) => g.status === 'running'),
      });
    } else for (const group of between) rows.push({ kind: 'mark', key: group.key, group });
    between = [];
  };
  for (const group of groups) {
    if (isMessage(group)) {
      flush();
      rows.push({ kind: 'message', key: group.key, group, plan: group.key === newest });
    } else if (stands(group)) {
      flush();
      rows.push({ kind: 'mark', key: group.key, group });
    } else between.push(group);
  }
  flush();
  return rows;
}

/** A context for a test call's outcome after the fact: none of a fold's calls runs. */
const AFTER: Context = { agent: { state: 'done' }, worktree: '', turn: -Infinity };

/** The task ends among some events. */
export const taskEnds = (events: readonly ActivityEvent[]) =>
  events
    .flatMap((e) => (e.kind === 'prompt' ? [taskEnd(e.entry.text)] : []))
    .filter((t): t is TaskEnd => t !== null);

/**
 * What a stretch of work did, in its line's parts (decision 1134), in a fixed order: explored
 * (files when every look was a file read, else how many times), edited (files when the edits name
 * them, else how many times), tests run and how many failed, screenshots looked at, the web,
 * Symbiote's tools, commits, background tasks that failed; the first part capitalised. Only what
 * was recorded: a command's files are never guessed.
 */
export function foldParts(groups: readonly ActivityGroup[]): FoldPart[] {
  const events = groups.flatMap((g) => g.events);
  const calls = events.flatMap((e) => (e.kind === 'call' ? [e.call] : []));
  const of = (kind: string) => calls.filter((c) => kindOf(c) === kind);
  const parts: FoldPart[] = [];
  const looks = of('explore');
  if (looks.length > 0) {
    const read = new Set(looks.flatMap((c) => (c.tool === 'Read' && c.subject ? [c.subject] : [])));
    parts.push({
      text: looks.every((c) => c.tool === 'Read')
        ? `explored ${plural(read.size, 'file', 'files')}`
        : `explored ${looks.length.toLocaleString('en-US')}×`,
    });
  }
  const edits = calls.filter(isEdit);
  if (edits.length > 0) {
    const named = new Set(
      edits.flatMap((c) => (COMMAND_TOOLS.has(c.tool) ? [] : editPaths(c.tool, c.subject))),
    );
    parts.push({
      text:
        named.size > 0
          ? `edited ${plural(named.size, 'file', 'files')}`
          : `edited ${edits.length.toLocaleString('en-US')}×`,
    });
  }
  const tests = calls.filter(isTest);
  if (tests.length > 0) {
    parts.push({ text: `ran tests ${tests.length.toLocaleString('en-US')}×` });
    const failed = tests.filter((c) => outcome(c, AFTER) === 'failed').length;
    if (failed > 0) parts.push({ text: `${failed} failed`, tone: 'error', joined: true });
  }
  const shots = calls.filter((c) => c.tool === 'Read' && IMAGE.test(c.subject ?? '')).length;
  if (shots > 0) parts.push({ text: `looked at ${plural(shots, 'screenshot', 'screenshots')}` });
  const web = of('web').length;
  if (web > 0) parts.push({ text: `used the web ${web.toLocaleString('en-US')}×` });
  const symbiote = of('symbiote').length;
  if (symbiote > 0) {
    parts.push({ text: `used Symbiote’s tools ${symbiote.toLocaleString('en-US')}×` });
  }
  const commits = events.filter((e) => e.kind === 'commit').length;
  if (commits > 0) parts.push({ text: plural(commits, 'commit', 'commits') });
  const failedTasks = taskEnds(events).filter((t) => taskOutcome(t) === 'failed').length;
  if (failedTasks > 0) {
    parts.push({
      text: `${plural(failedTasks, 'background task', 'background tasks')} failed`,
      tone: 'error',
    });
  }
  if (parts.length === 0) parts.push({ text: `ran ${plural(calls.length, 'tool', 'tools')}` });
  const [head, ...rest] = parts;
  return head
    ? [{ ...head, text: head.text.charAt(0).toUpperCase() + head.text.slice(1) }, ...rest]
    : [];
}

/** The kinds of work in some groups, once each, in the order they first came (V74's colours). */
export function foldKinds(groups: readonly ActivityGroup[]): Phase[] {
  const kinds: Phase[] = [];
  for (const group of groups) {
    const phase = groupPhase(group.kind);
    if (phase && !kinds.includes(phase)) kinds.push(phase);
  }
  return kinds;
}
