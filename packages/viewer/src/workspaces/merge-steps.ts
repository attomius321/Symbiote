// A merge's page in words (V119, as drawn; V93's decisions 880, 881): its steps (Approved, Merge, the
// merger agent's answer, Check, Land), where it is in the queue or how it landed, its check's commands
// against the newest passing check's, and what a failed check does. Pure: tested in
// `test/merge-steps.test.ts`; the page is `Merge.tsx`.
import type { MergeEntry } from '@symbiote/core';
import { clockWords } from '../ui/clock-words.js';
import { tryWords } from './hive-live.js';
import { plural } from '../ui/plural.js';
import { whenAt } from '../ui/when-words.js';
import { fastForwardOr, mergeTitle, toReview } from './merges.js';
import { modelName } from './run-choices.js';
import type { ItemState, RunCommand } from './RunItem.js';

export interface MergeStep {
  name: 'Approved' | 'Merge' | 'Merger agent' | 'Check' | 'Land';
  state: ItemState;
  /** What it did, after its name. */
  words: string;
  /** When it was, or how long it took. */
  at?: string;
  /** Under it: the approval's words, what the merger agent asks, why it failed. */
  says?: string;
}

/** A name and its value, in the inspector. */
export interface MergeFact {
  name: string;
  value: string;
  /** What its tooltip says more. */
  about?: string;
}

export interface MergePageWords {
  title: string;
  steps: MergeStep[];
  commands: RunCommand[];
  /** Where it is in the queue; once it landed, when and how. */
  facts: { title: 'Queue' | 'Landed'; rows: MergeFact[] };
}

/** The approving verdict, as the review list serves it (decision 882). */
export interface MergeVerdict {
  at: string;
  number?: number | undefined;
  summary?: string | undefined;
}

const short = (sha: string) => sha.slice(0, 7);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/** "first" to "eighth", then "9th", "21st". */
export function ordinal(n: number): string {
  const word = ORDINALS[n - 1];
  if (word) return word;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

/** A step's time: "0.4 s" under ten seconds, else a clock. */
const took = (ms: number) =>
  ms < 10_000 ? `${Math.max(0.1, ms / 1000).toFixed(1)} s` : clockWords(ms);

/** Tokens, short: "950", "3.1K". */
const tokens = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}K`);

/** The merge's title: its workspace's, else the subject after "Merge <branch>: ", else its branch. */
export function mergeName(entry: MergeEntry, title?: string): string {
  if (title) return title;
  const prefix = `Merge ${entry.branch}: `;
  return entry.title.startsWith(prefix) ? entry.title.slice(prefix.length) : entry.branch;
}

/**
 * The newest passing check's command times with the same commands, from the queue's entries
 * (decision 881); none before a check that recorded them.
 */
export function expectedCheck(
  entries: readonly MergeEntry[],
  commands: readonly string[],
): number[] | undefined {
  const same = (a: readonly string[]) =>
    a.length === commands.length && a.every((c, i) => c === commands[i]);
  const passed = entries
    .filter(
      (e) =>
        e.check?.ok === true && same(e.check.commands) && e.check.steps?.length === commands.length,
    )
    .sort((a, b) => Date.parse(b.landed ?? b.updated) - Date.parse(a.landed ?? a.updated));
  return passed[0]?.check?.steps?.map((step) => step.ms);
}

/**
 * How far a merge's running check is, 0–1 (V119), against the newest one with the same commands that
 * passed (`expectedCheck`); none without one, or when no check runs.
 */
export function checkProgress(
  { state, check }: MergeEntry,
  entries: readonly MergeEntry[],
  now: number,
): number | undefined {
  if (state !== 'checking' || !check?.started) return undefined;
  const total = expectedCheck(entries, check.commands)?.reduce((sum, ms) => sum + ms, 0);
  if (!total) return undefined;
  return Math.min(1, Math.max(0, (now - Date.parse(check.started)) / total));
}

/** The check's commands: done with their times, the one running, the rest. */
function commandsOf({ state, check }: MergeEntry, now: number): RunCommand[] {
  if (!check) return [];
  const steps = check.steps ?? [];
  const failed = steps.length > 0 ? -1 : check.commands.indexOf(check.failed ?? '');
  return check.commands.map((command, i): RunCommand => {
    const step = steps[i];
    if (step) {
      const time = tryWords(step, clockWords(step.ms));
      return { command, mark: step.ok ? 'passed' : 'failed', time };
    }
    if (state === 'checking' && check.started && i === steps.length) {
      const before = steps.reduce((sum, { ms, first = 0 }) => sum + ms + first, 0);
      return {
        command,
        mark: 'running',
        time: clockWords(now - Date.parse(check.started) - before),
      };
    }
    // A check from before V93 recorded no steps: which command failed, or that all passed.
    if (check.ok === false) {
      return { command, mark: i < failed ? 'passed' : i === failed ? 'failed' : 'skipped' };
    }
    if (check.ok === true) return { command, mark: 'passed' };
    return { command, mark: 'waiting' };
  });
}

/** Whether a merge stopped for good, nothing of it landed. */
const stopped = (entry: MergeEntry) =>
  entry.state === 'failed' ||
  (entry.state === 'needs-you' && !toReview(entry) && !entry.resolution?.needsYou);

/** The step that merges: to come, at work, done, or stopped on conflicts or on git's refusal. */
function mergeStep(entry: MergeEntry): MergeStep {
  const { state, into, base, merge, conflicts = [], resolution } = entry;
  const step = (state: ItemState, words: string, says?: string): MergeStep => ({
    name: 'Merge',
    state,
    words,
    ...(entry.mergeMs !== undefined ? { at: took(entry.mergeMs) } : {}),
    ...(says ? { says } : {}),
  });
  const forward = entry.strategy === 'fast-forward';
  const at = `Into ${into}${base ? ` at ${short(base)}` : ''}`;
  if (forward && entry.behind) {
    return step(
      'fail',
      `${into} has ${plural(entry.behind, 'commit')} the branch does not`,
      `${fastForwardOr(into)}.`,
    );
  }
  if (forward) {
    const words = `Into ${into}, by fast-forward`;
    if (state === 'failed' && !merge) return step('fail', words, entry.message);
    return step(state === 'merging' ? 'run' : merge ? 'ok' : 'todo', words);
  }
  const files = (verb: string, verbs = verb) =>
    `${plural(conflicts.length, 'file')} ${conflicts.length === 1 ? verb : verbs}`;
  if (merge) {
    if (conflicts.length > 0) return step('ok', `${at}, ${files('conflicted')}`);
    return step('ok', state === 'queued' ? at : `${at}, no conflicts`);
  }
  if (state === 'resolving' || resolution?.needsYou) {
    return step('warning', `${at}, ${files('conflicts', 'conflict')}`);
  }
  if (conflicts.length > 0 && state === 'needs-you') {
    return step('fail', `${at}, ${files('conflicts', 'conflict')}`, entry.message);
  }
  if (state === 'failed' || state === 'needs-you') return step('fail', at, entry.message);
  return step(state === 'merging' ? 'run' : 'todo', at);
}

/** The merger agent's step, when it was asked: at work, what it wrote, what it asks. */
function agentStep(entry: MergeEntry, now: number): MergeStep | undefined {
  const { state, resolution } = entry;
  const name = 'Merger agent';
  if (state === 'resolving') {
    return {
      name,
      state: 'run',
      words: 'Answers each region that conflicts',
      at: clockWords(now - Date.parse(entry.updated)),
    };
  }
  if (!resolution) return undefined;
  const at = took(resolution.ms);
  if (resolution.needsYou) {
    // Answered, it is asked again: the question is no longer the person's.
    const asks = state === 'needs-you';
    return {
      name,
      state: asks ? 'you' : 'todo',
      words: asks ? 'Asks you' : 'Asked again, with your answer',
      ...(asks ? { at, says: resolution.needsYou } : {}),
    };
  }
  const { usage } = resolution;
  const who = resolution.model ? modelName(resolution.model) : 'It';
  return {
    name,
    state: 'ok',
    words: `${who} wrote ${plural(resolution.regions.length, 'region')}${usage ? `, with ${tokens(usage.input + usage.output)} tokens` : ''}`,
    at,
  };
}

/** "0:12 of ~0:20": the running check's time, of its last pass; its whole time once it ended. */
export function checkTime(
  { state, check }: MergeEntry,
  expected: readonly number[] | undefined,
  now: number,
): string | undefined {
  if (state === 'checking' && check?.started) {
    const total = expected?.reduce((sum, ms) => sum + ms, 0);
    const of = total ? ` of ~${clockWords(Math.round(total / 1000) * 1000)}` : '';
    return `${clockWords(now - Date.parse(check.started))}${of}`;
  }
  return check?.ms === undefined ? undefined : clockWords(check.ms);
}

function checkStep(entry: MergeEntry, time: string | undefined): MergeStep {
  const { state, check, merge } = entry;
  const step = (state: ItemState, words: string): MergeStep => ({
    name: 'Check',
    state,
    words,
    ...(time ? { at: time } : {}),
  });
  if (stopped(entry) && !check) return step('todo', 'Not run');
  if (state === 'queued' && entry.recheck && merge) {
    return step('todo', `Runs again on ${short(merge)}`);
  }
  const where = 'In a worktree of its own';
  if (check?.ok === false) return step('fail', `${check.failed ?? 'A command'} failed`);
  if (check?.ok === true) return step('ok', where);
  if (state === 'checking') return step('run', where);
  if (state === 'ready' || state === 'landed' || toReview(entry))
    return step('todo', 'None is set');
  return step('todo', where);
}

function landStep(entry: MergeEntry, push: boolean, now: number): MergeStep {
  const { state, into, merge, pushed } = entry;
  const name = 'Land';
  // Hive's own are always pushed.
  const then = push || entry.by === 'hive' ? ', then it is pushed' : '';
  if (state === 'landed') {
    const at = merge ? `${into} is at ${short(merge)}` : (entry.message ?? `In ${into}`);
    return {
      name,
      state: pushed?.ok === false ? 'warning' : 'ok',
      words: !pushed ? at : `${at}, ${pushed.ok ? 'pushed' : 'not pushed'} to ${pushed.remote}`,
      ...(entry.landed ? { at: dayAndClock(entry.landed, now) } : {}),
      ...(pushed?.ok === false ? { says: pushed.error } : {}),
    };
  }
  if (stopped(entry)) return { name, state: 'todo', words: `${into} did not move` };
  const moves = merge ? `${into} moves to ${short(merge)}` : `${into} moves`;
  if (state === 'ready') return { name, state: 'you', words: `${moves} when you land it${then}` };
  if (toReview(entry)) return { name, state: 'you', words: `${moves} once you approve${then}` };
  if (state === 'resolving' || entry.resolution) {
    return { name, state: 'todo', words: `${into} moves once you approve what it wrote${then}` };
  }
  return {
    name,
    state: 'todo',
    words: merge ? `${moves}${then}` : `${moves} once the check passes${then}`,
  };
}

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** When it landed, at its step's end: "14:15"; another day's with its date. */
const dayAndClock = (at: string, now: number) => capital(whenAt(at, now).replace(/^(on|at) /, ''));

/** What a merge's page says of it at `now`. */
export function mergePage(
  entry: MergeEntry,
  {
    queue,
    verdict,
    title,
    expected,
    push = false,
    now,
  }: {
    /** The queue's entries, in its order. */
    queue: readonly MergeEntry[];
    verdict?: MergeVerdict | undefined;
    /** Its workspace's title. */
    title?: string | undefined;
    /** The last passing check's command times (`expectedCheck`). */
    expected?: readonly number[] | undefined;
    /** `merge.push` is set (the merge list says it): what lands is pushed. */
    push?: boolean | undefined;
    now: number;
  },
): MergePageWords {
  const approved = verdict?.at ?? entry.queued;
  const agent = agentStep(entry, now);
  return {
    title: mergeName(entry, title),
    steps: [
      {
        name: 'Approved',
        state: 'ok',
        words:
          entry.by === 'hive'
            ? 'By Hive’s reviewer'
            : verdict?.number
              ? `By you, on the ${ordinal(verdict.number)} review`
              : 'By you',
        at: dayAndClock(approved, now),
        ...(verdict?.summary ? { says: verdict.summary } : {}),
      },
      mergeStep(entry),
      ...(agent ? [agent] : []),
      checkStep(entry, checkTime(entry, expected, now)),
      landStep(entry, push, now),
    ],
    commands: commandsOf(entry, now),
    facts:
      entry.state === 'landed'
        ? landedFacts(entry, approved, now)
        : queueFacts(entry, queue, approved, now),
  };
}

function queueFacts(
  entry: MergeEntry,
  queue: readonly MergeEntry[],
  approved: string,
  now: number,
): MergePageWords['facts'] {
  const waiting = queue.filter((e) => e.state !== 'landed');
  const place = waiting.indexOf(entry) + 1;
  const behind = waiting.length - place;
  const since = now - Date.parse(approved);
  return {
    title: 'Queue',
    rows: [
      ...(place > 0
        ? [
            { name: 'Place', value: `${place} of ${waiting.length}` },
            { name: 'Behind it', value: behind === 0 ? 'Nothing' : plural(behind, 'merge') },
          ]
        : []),
      {
        name: 'Approved',
        value:
          since < MINUTE
            ? 'Just now'
            : since < HOUR
              ? `${Math.floor(since / MINUTE)} min ago`
              : dayAndClock(approved, now),
      },
    ],
  };
}

function landedFacts(entry: MergeEntry, approved: string, now: number): MergePageWords['facts'] {
  const { landed, merge, pushed } = entry;
  return {
    title: 'Landed',
    rows: [
      ...(landed
        ? [
            { name: 'At', value: dayAndClock(landed, now) },
            {
              name: 'Took',
              value: `${clockWords(Date.parse(landed) - Date.parse(approved))} from the approval`,
            },
          ]
        : []),
      ...(merge ? [{ name: 'Commit', value: short(merge), about: mergeTitle(entry) }] : []),
      ...(pushed ? [{ name: 'Pushed', value: pushed.ok ? `To ${pushed.remote}` : 'No' }] : []),
    ],
  };
}

/** What a failed check does, while one can still fail; null once it cannot. */
export function ifItFails(entry: MergeEntry, send: boolean): string | null {
  if (!['queued', 'merging', 'resolving', 'checking'].includes(entry.state)) return null;
  const stays = `${entry.into} does not move.`;
  if (entry.by === 'hive') return `It goes back to Hive’s writer, with the output. ${stays}`;
  return `The merge waits here for you, with the output${send ? ', and you can send it to the agent' : ''}. ${stays}`;
}
