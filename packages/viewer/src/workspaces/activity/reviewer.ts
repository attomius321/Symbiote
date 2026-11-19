// Hive's running reviewer in the Thread and the Run tab (V114, decisions 1203–1210): its review's
// log (decision 696) turned into Activity's events — what it said as messages, each tool call with
// its result, its thinking on the call after it, the install and the reruns as Symbiote's own
// calls, the review's start and end — merged in time order with the writer's; and its live strip
// while it runs. Pure: derived from the log's lines as recorded, nothing guessed.
import type {
  ActivityEntry,
  HiveLive,
  HiveLogLine,
  HiveReview,
  WorkspaceHiveDetail,
} from '@symbiote/core';
import { activityText } from '../workspace-next.js';
import { COMMAND_TOOLS, shownCommand } from './classify.js';
import type { ActivityEvent, RawLine, ReviewerOf, ToolCall } from './events.js';
import type { ActivityGroup } from './group-parts.js';
import type { LiveActivity } from './live.js';

/** A review's log as the Thread draws it: which review, and its lines read so far. */
export interface ReviewerLog {
  log: string;
  round: number;
  run?: number;
  /** The record has more than one run: the run is named. */
  runs?: boolean;
  /** As recorded once it ended; absent while it runs. */
  review?: HiveReview;
  /** It runs now: its calls without a result run. */
  live: boolean;
  lines: readonly HiveLogLine[];
  /** Older lines were left out (decision 1203). */
  cut?: boolean;
  /** Its messages' sender, where its round goes without saying (the Run tab's item). */
  sender?: string;
}

/** A log's lines as read: `/said`'s answer, or the stream's so far. */
export interface ReviewerRead {
  lines: readonly HiveLogLine[];
  cut?: boolean;
}

/** Who sends the reviewer's messages (decision 1205): its round, its run once there are several. */
export const reviewerSender = ({ round, run, runs }: Pick<ReviewerLog, 'round' | 'run' | 'runs'>) =>
  `Running review · ${runs && run ? `run ${run}, ` : ''}round ${round}`;

/**
 * The reviews whose logs were read, oldest first, the running one last: one source each. A review
 * whose log is not read yet has none (it comes with its read).
 */
export function reviewerLogs(
  detail: Pick<WorkspaceHiveDetail, 'reviews' | 'live' | 'round' | 'run' | 'runs'>,
  read: ReadonlyMap<string, ReviewerRead>,
): ReviewerLog[] {
  const runs = (detail.runs?.length ?? 0) > 0;
  const out: ReviewerLog[] = [];
  const add = (log: string, round: number, run: number | undefined, review?: HiveReview) => {
    const lines = read.get(log);
    if (!lines) return;
    out.push({
      log,
      round,
      ...(run !== undefined ? { run } : {}),
      ...(runs ? { runs } : {}),
      ...(review ? { review } : {}),
      live: !review,
      lines: lines.lines,
      ...(lines.cut ? { cut: true } : {}),
    });
  };
  for (const review of detail.reviews) {
    if (review.log) add(review.log, review.round, review.run, review);
  }
  const live = liveReview(detail.live);
  if (live?.log && !detail.reviews.some((r) => r.log === live.log)) {
    add(live.log, detail.round, detail.run);
  }
  return out;
}

/** Hive's running review now, from its detail's live part. */
export const liveReview = (live: HiveLive | undefined) =>
  live?.kind === 'review' ? live : undefined;

const iso = (ms: number) => new Date(ms).toISOString();

/** A read's place in its log ("(from line 10, 20 lines)"), off its file. */
const READ_PLACE = / \(from line \d+(?:, \d+ lines?)?\)$/;

/** The calls a refusal's words name an exit code: "refused: Exit code 1". */
const EXIT = /^refused: Exit code (\d+)/;

/** Claude Code's call for its answer, which the log says in words (decision 696). */
const ANSWER = 'Writing its answer';

/**
 * A review's events, oldest first; keys stay as its log grows (each by its line's time). Results
 * are paired with calls first in, first out (decision 1207); a result with none open is dropped.
 * Its thinking rides on the call after it, else the one before (decision 1206).
 */
export function reviewerEvents(source: ReviewerLog): ActivityEvent[] {
  const reviewer: ReviewerOf = {
    log: source.log,
    round: source.round,
    sender: source.sender ?? reviewerSender(source),
  };
  const events: ActivityEvent[] = [];
  const seen = new Map<number, number>();
  const keyOf = (at: number) => {
    const n = seen.get(at) ?? 0;
    seen.set(at, n + 1);
    return `reviewer:${source.log}:${at}:${n}`;
  };
  const open: ToolCall[] = [];
  let step: ToolCall | null = null;
  let thought = '';
  let last: ToolCall | null = null;
  // Its start, once a line came: set in `begin`.
  const head: { start?: Extract<ActivityEvent, { kind: 'reviewer' }> } = {};

  const entry = (call: ToolCall, at: number, phase: 'start' | 'end'): ActivityEntry => ({
    at: iso(at),
    session: source.log,
    id: call.id,
    tool: call.tool,
    phase,
  });
  const addCall = (at: number, call: Omit<ToolCall, 'id' | 'session' | 'failed'>): ToolCall => {
    const key = keyOf(at);
    const made: ToolCall = {
      id: key,
      session: source.log,
      failed: false,
      reviewer: source.log,
      startedAt: iso(at),
      ...call,
    };
    made.start = entry(made, at, 'start');
    if (thought) {
      made.thought = thought.trimEnd();
      thought = '';
    }
    events.push({ key: `call:${key}`, at: iso(at), kind: 'call', call: made });
    last = made;
    return made;
  };
  const endCall = (call: ToolCall, at: number, failed: boolean, more: Partial<ToolCall> = {}) => {
    call.end = { ...entry(call, at, 'end'), ...(failed ? { failed: true as const } : {}) };
    call.endedAt = iso(at);
    call.ms = Math.max(0, at - Date.parse(call.startedAt ?? iso(at)));
    call.failed = failed;
    Object.assign(call, more);
  };
  const begin = (at: number) => {
    if (head.start) return;
    head.start = { key: keyOf(at), at: iso(at), kind: 'reviewer', stage: 'start', reviewer };
    if (source.review?.model) head.start.model = source.review.model;
    events.push(head.start);
  };

  for (const line of source.lines) {
    begin(line.at);
    if ('step' in line) {
      if (line.step === 'install') {
        step = addCall(line.at, {
          tool: 'Bash',
          input: line.title,
          about: 'Symbiote installed its dependencies',
          source: 'symbiote',
          kind: null,
        });
      } else if (line.step === 'rerun') {
        step = addCall(line.at, {
          tool: 'Rerun',
          subject: line.title,
          source: 'symbiote',
          kind: 'test',
        });
      } else step = null;
      continue;
    }
    if ('end' in line) {
      if (step) endCall(step, line.at, !line.end.ok, { ms: line.end.ms });
      step = null;
      continue;
    }
    if (!('agent' in line)) continue;
    const agent = line.agent;
    if ('start' in agent) {
      if (head.start) head.start.model = agent.start;
    } else if ('say' in agent) {
      const text = agent.say.trim();
      if (text)
        events.push({ key: keyOf(line.at), at: iso(line.at), kind: 'said', text, reviewer });
    } else if ('think' in agent) {
      thought += agent.think;
    } else if ('tool' in agent) {
      const subject = agent.input.replace(READ_PLACE, '');
      open.push(
        addCall(line.at, {
          tool: agent.tool,
          ...(agent.input ? { input: agent.input } : {}),
          ...(subject ? { subject } : {}),
        }),
      );
    } else if ('note' in agent) {
      if (agent.note === ANSWER) {
        open.push(addCall(line.at, { tool: 'StructuredOutput', subject: ANSWER }));
      } else thought += `${agent.note}\n`;
    } else if ('result' in agent) {
      const call = open.shift();
      if (!call) continue;
      const failed = agent.result.startsWith('refused:');
      const exit = EXIT.exec(agent.result)?.[1];
      endCall(call, line.at, failed, {
        output: agent.result,
        ...(exit !== undefined ? { exit: Number(exit) } : {}),
      });
    }
  }
  // Thinking with no call after it: on the call before.
  const before = last as ToolCall | null;
  if (thought && before)
    before.thought = [before.thought, thought.trimEnd()].filter(Boolean).join('\n');
  const end = source.lines.at(-1);
  if (source.review && end) {
    events.push({
      key: keyOf(end.at),
      at: iso(end.at),
      kind: 'reviewer',
      stage: 'end',
      reviewer,
      review: source.review,
    });
  }
  return events;
}

const timeOf = (event: { at?: string }, previous: number) =>
  event.at ? Date.parse(event.at) || previous : previous;

/**
 * The writer's events with each review's (decision 1204), in time order: at one time the writer's
 * first; an untimed event keeps its place after the one before it.
 */
export function withReviewers(
  events: readonly ActivityEvent[],
  logs: readonly ReviewerLog[],
): ActivityEvent[] {
  if (logs.length === 0) return [...events];
  return merged(
    events,
    logs.flatMap((log) => reviewerEvents(log)),
  );
}

/** Two lists each in time order, merged; at one time `a`'s first. */
function merged<T extends { at?: string }>(a: readonly T[], b: readonly T[]): T[] {
  const sortedB = b
    .map((item, index) => ({ item, index, time: timeOf(item, 0) }))
    .sort((x, y) => x.time - y.time || x.index - y.index);
  const out: T[] = [];
  let j = 0;
  let time = 0;
  for (const item of a) {
    time = timeOf(item, time);
    while (j < sortedB.length && (sortedB[j]?.time ?? 0) < time) {
      out.push((sortedB[j] as { item: T }).item);
      j += 1;
    }
    out.push(item);
  }
  for (; j < sortedB.length; j += 1) out.push((sortedB[j] as { item: T }).item);
  return out;
}

/** The raw stream with each review's log's lines, as recorded (`source: 'reviewer'`). */
export function withReviewerLines(
  lines: readonly RawLine[],
  logs: readonly ReviewerLog[],
): RawLine[] {
  if (logs.length === 0) return [...lines];
  const ours = logs.flatMap((log) =>
    log.lines.map((line, i): RawLine => ({
      key: `reviewer:${log.log}:${i}`,
      at: iso(line.at),
      source: 'reviewer',
      what: rawWhat(line),
      value: line,
    })),
  );
  return merged(lines, ours);
}

/** A log line's kind in a word: "say", "tool Bash", "step review", "end". */
function rawWhat(line: HiveLogLine): string {
  if ('step' in line) return `step ${line.step}`;
  if ('end' in line) return 'end';
  if ('out' in line) return 'out';
  if ('run' in line) return 'run';
  const agent = line.agent;
  if ('tool' in agent) return `tool ${agent.tool}`;
  return Object.keys(agent)[0] ?? 'agent';
}

const firstLine = (text: string) =>
  (text.split('\n').find((line) => line.trim() !== '') ?? '').trim();

/**
 * What the running reviewer does now (decision 1210), for the live strip: its newest call without a
 * result and that call's phase, else thinking since its last result. Null with no review running.
 */
export function reviewerLive(
  events: readonly ActivityEvent[],
  groups: readonly ActivityGroup[],
  worktree: string,
  log: string,
): LiveActivity | null {
  const start = events.find(
    (e): e is Extract<ActivityEvent, { kind: 'reviewer' }> =>
      e.kind === 'reviewer' && e.stage === 'start' && e.reviewer.log === log,
  );
  if (!start) return null;
  const who = start.reviewer;
  const ours = (e: ActivityEvent) => e.kind === 'call' && e.call.reviewer === log;
  const calls = events.flatMap((e) => (e.kind === 'call' && ours(e) ? [e.call] : []));
  const running = groups.findLast((g) => g.status === 'running' && g.events.some(ours));
  const open = running?.events
    .flatMap((e) => (e.kind === 'call' && ours(e) && !e.call.end ? [e.call] : []))
    .at(-1);
  if (open && running) {
    const command = COMMAND_TOOLS.has(open.tool)
      ? firstLine(shownCommand(open.input ?? open.subject ?? '', worktree))
      : undefined;
    const text =
      open.about ??
      (command
        ? `Running ${command}`
        : activityText({ tool: open.tool, ...(open.subject ? { subject: open.subject } : {}) }));
    return {
      state: 'working',
      who: who.sender,
      ...(!running.milestone ? { phase: running.title, kind: running.kind } : {}),
      text,
      ...(command ? { command } : {}),
      ...(open.startedAt ? { since: open.startedAt } : {}),
    };
  }
  const since = calls
    .flatMap((c) => (c.endedAt ? [c.endedAt] : []))
    .sort()
    .at(-1);
  const from = since ?? start.at;
  return { state: 'thinking', who: who.sender, text: 'Thinking', ...(from ? { since: from } : {}) };
}
