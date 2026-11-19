// Hive's running reviewer in the Thread (V114, decisions 1203–1210): its review's log turned into
// Activity's events — what it said, its calls and their results, its thinking on the call after
// it, the install and the reruns as Symbiote's calls, the review's start and end — in time order
// with the writer's, its work in folds of its own; and its live strip while it runs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  ActivityEntry,
  HiveLogLine,
  HiveReview,
  ThreadEntry,
  WorkspaceAgentState,
  WorkspaceSummary,
} from '@symbiote/core';
import { activityEvents, rawLines, type ActivityEvent } from '../src/workspaces/activity/events.js';
import { activityGroups } from '../src/workspaces/activity/groups.js';
import { spineRows } from '../src/workspaces/activity/spine.js';
import {
  reviewerEvents,
  reviewerLive,
  reviewerLogs,
  reviewerSender,
  withReviewerLines,
  withReviewers,
  type ReviewerLog,
} from '../src/workspaces/activity/reviewer.js';

const W = '/home/ada/app.worktrees/feature-x';
const T0 = Date.UTC(2026, 10, 19, 10, 0, 0);
const at = (s: number) => new Date(T0 + s * 1000).toISOString();

const workspace = (agent: WorkspaceAgentState): WorkspaceSummary =>
  ({
    branch: 'feature/x',
    title: 'X',
    kind: 'feature',
    base: 'abcdef1234567',
    from: 'main',
    created: at(0),
    worktree: { path: W, exists: true },
    tip: 'f00',
    ahead: 1,
    merged: false,
    agent,
  }) as WorkspaceSummary;

const RECORDS = '../test/fixtures/live/records/hv4/hive/feature/hive-pull-requests';
const realLog = (id: string): HiveLogLine[] =>
  readFileSync(fileURLToPath(new URL(`${RECORDS}/logs/${id}.jsonl`, import.meta.url)), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as HiveLogLine);
const record = JSON.parse(
  readFileSync(fileURLToPath(new URL(`${RECORDS}.json`, import.meta.url)), 'utf8'),
) as { reviews: HiveReview[] };

const LOG1 = '2026-11-02T08-14-25-087Z-f89be1';
const LOG2 = '2026-11-02T08-31-58-294Z-9df261';

const ended = (id: string, lines: HiveLogLine[]): ReviewerLog => {
  const review = record.reviews.find((r) => r.log === id) as HiveReview;
  return { log: id, round: review.round, review, live: false, lines };
};

const kinds = (events: readonly ActivityEvent[]) => {
  const out: Record<string, number> = {};
  for (const e of events) out[e.kind] = (out[e.kind] ?? 0) + 1;
  return out;
};
const callsOf = (events: readonly ActivityEvent[]) =>
  events.flatMap((e) => (e.kind === 'call' ? [e.call] : []));

/** A log's line `s` seconds in. */
const line = (s: number, rest: Record<string, unknown>) =>
  ({ at: T0 + s * 1000, ...rest }) as HiveLogLine;

describe("the reviewer's events from its log (V114)", () => {
  it('a real review: its messages, every call ended, the install and reruns as calls of its own', () => {
    const events = reviewerEvents(ended(LOG1, realLog(LOG1)));
    // 34 tool calls and its answer, 2 installs, 2 reruns; 3 messages; its start and its end.
    expect(kinds(events)).toEqual({ call: 39, said: 3, reviewer: 2 });
    const calls = callsOf(events);
    expect(calls.every((c) => c.end !== undefined)).toBe(true);
    expect(calls.every((c) => c.reviewer === LOG1)).toBe(true);
    const symbiote = calls.filter((c) => c.source === 'symbiote');
    expect(symbiote.map((c) => c.tool)).toEqual(['Bash', 'Bash', 'Rerun', 'Rerun']);
    expect(symbiote.filter((c) => c.tool === 'Rerun').every((c) => c.kind === 'test')).toBe(true);
    // Its answer is a call, said in words.
    expect(calls.filter((c) => c.tool === 'StructuredOutput')).toHaveLength(1);
    // Oldest first, keys unique.
    const times = events.map((e) => Date.parse(e.at ?? ''));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(events.map((e) => e.key)).size).toBe(events.length);
  });

  it('its thinking rides on the call after it, never an event of its own (decision 1206)', () => {
    const events = reviewerEvents(ended(LOG2, realLog(LOG2)));
    const thought = callsOf(events).filter((c) => c.thought);
    expect(thought).toHaveLength(2);
    expect(thought[0]?.thought).toMatch(/^I've spotted a possible regression/);
    expect(events.some((e) => (e.kind as string) === 'think')).toBe(false);
  });

  it('keys stay as the log grows', () => {
    const lines = realLog(LOG1);
    const live = (n: number) =>
      reviewerEvents({ log: LOG1, round: 1, live: true, lines: lines.slice(0, n) });
    const before = live(30);
    const after = new Set(live(lines.length).map((e) => e.key));
    expect(before.every((e) => after.has(e.key))).toBe(true);
  });

  it('pairs results with calls first in, first out; a result with no call open is dropped (decision 1207)', () => {
    const events = reviewerEvents({
      log: 'L',
      round: 1,
      live: false,
      lines: [
        line(0, { step: 'review', title: 'The reviewer' }),
        line(1, { agent: { result: 'stray' } }),
        line(2, { agent: { tool: 'Read', input: 'src/a.ts (from line 10, 20 lines)' } }),
        line(2, { agent: { tool: 'Grep', input: 'parse in src' } }),
        line(3, { agent: { result: '20 lines' } }),
        line(4, { agent: { result: 'refused: Exit code 1' } }),
        line(5, { end: { ok: true, ms: 5000 } }),
      ],
    });
    const [read, grep] = callsOf(events);
    expect(read).toMatchObject({ tool: 'Read', subject: 'src/a.ts', failed: false, ms: 1000 });
    expect(read?.input).toBe('src/a.ts (from line 10, 20 lines)');
    expect(grep).toMatchObject({ tool: 'Grep', subject: 'parse in src', failed: true, exit: 1 });
    expect(callsOf(events)).toHaveLength(2);
  });

  it('a call without its result runs only while its review is live', () => {
    const lines = [
      line(0, { step: 'review', title: 'The reviewer' }),
      line(1, { agent: { tool: 'Bash', input: 'pnpm vitest run' } }),
    ];
    const live = reviewerEvents({ log: 'L', round: 1, live: true, lines });
    const groups = activityGroups(live, {
      agent: { state: 'done' },
      worktree: W,
      reviewing: 'L',
    });
    expect(groups.some((g) => g.status === 'running')).toBe(true);
    const after = activityGroups(reviewerEvents({ log: 'L', round: 1, live: false, lines }), {
      agent: { state: 'done' },
      worktree: W,
    });
    expect(after.some((g) => g.status === 'running')).toBe(false);
  });

  it('who sends its messages: the running review and its round, the run past one (decision 1205)', () => {
    expect(reviewerSender({ round: 2 })).toBe('Running review · round 2');
    expect(reviewerSender({ round: 1, run: 2, runs: true })).toBe(
      'Running review · run 2, round 1',
    );
  });

  it("the record's reviews and the logs read: one source a review, the live one last", () => {
    const sources = reviewerLogs(
      {
        reviews: record.reviews.slice(0, 2),
        live: { kind: 'review', started: at(0), log: 'LIVE' },
        round: 3,
        run: 1,
      },
      new Map([
        [LOG1, { lines: realLog(LOG1) }],
        ['LIVE', { lines: [] }],
      ]),
    );
    // The second review's log not read yet: none drawn for it.
    expect(sources.map((s) => [s.log, s.round, s.live])).toEqual([
      [LOG1, 1, false],
      ['LIVE', 3, true],
    ]);
  });
});

describe('the reviewer in the Thread, beside the writer', () => {
  const thread = (entries: ThreadEntry[]) => ({ entries, recorded: true });
  const entry = (s: number, rest: Record<string, unknown>) =>
    ({ at: at(s), session: 's1', ...rest }) as ThreadEntry;
  const writerCall = (id: string, s: number): ActivityEntry[] => [
    { at: at(s), session: 's1', id, tool: 'Bash', subject: 'pnpm test', phase: 'start' },
    { at: at(s + 1), session: 's1', id, tool: 'Bash', subject: 'pnpm test', phase: 'end' },
  ];
  const review: ReviewerLog = {
    log: 'L',
    round: 1,
    live: false,
    review: {
      round: 1,
      at: 'a'.repeat(40),
      verdict: 'changes',
      ms: 20_000,
      findings: [{ defect: 'd', files: ['t.test.ts'], kept: true } as HiveReview['findings'][0]],
      log: 'L',
    },
    lines: [
      line(20, { step: 'review', title: 'The reviewer' }),
      line(20, { agent: { start: 'Claude Code 2.1.325 · claude-opus-5-5' } }),
      line(21, { agent: { tool: 'Read', input: 'src/a.ts' } }),
      line(22, { agent: { result: '40 lines' } }),
      line(23, { agent: { think: 'The parse drops days.\n' } }),
      line(24, { agent: { tool: 'Bash', input: 'pnpm vitest run' } }),
      line(26, { agent: { result: '7 lines' } }),
      line(27, { agent: { say: 'The **days** are dropped.\n' } }),
      line(28, { agent: { tool: 'Write', input: 'test/days.test.ts' } }),
      line(29, { agent: { result: '1 line' } }),
      line(30, { end: { ok: true, ms: 10_000 } }),
      line(31, { step: 'rerun', title: 'test/days.test.ts > days' }),
      line(33, { end: { ok: false, ms: 2000 } }),
    ],
  };
  const events = withReviewers(
    activityEvents(
      workspace({ state: 'done' }),
      thread([
        entry(1, { kind: 'prompt', text: 'Build it' }),
        entry(10, { kind: 'report', text: 'Done.' }),
        entry(40, { kind: 'prompt', text: 'Hive: a defect', from: 'hive' }),
      ]),
      [...writerCall('c1', 5), ...writerCall('c2', 45)],
      [],
    ),
    [review],
  );

  it('in time order with the writer’s', () => {
    expect(events.map((e) => e.kind)).toEqual([
      'made',
      'prompt',
      'call',
      'report',
      'reviewer',
      'call',
      'call',
      'said',
      'call',
      'call',
      'reviewer',
      'prompt',
      'call',
    ]);
  });

  it('its messages on the spine, its work folded apart from the writer’s, its end standing', () => {
    const groups = activityGroups(events, { agent: { state: 'done' }, worktree: W });
    const rows = spineRows(groups);
    const shown = rows.map((r) =>
      r.kind === 'work'
        ? `work:${r.groups.flatMap((g) => g.events.flatMap((e) => (e.kind === 'call' ? [e.call.id] : []))).length}`
        : `${r.kind}:${r.group.kind}:${r.group.sender ?? r.group.title}`,
    );
    expect(shown).toEqual([
      'mark:made:Workspace made from main at abcdef1',
      "message:prompt:Symbiote's prompt",
      'work:1',
      'message:report:Claude Code',
      'mark:reviewer:Running review of round 1 started',
      'work:2',
      'message:message:Running review · round 1',
      'work:2',
      'mark:reviewer:Running review of round 1: 1 defect proven',
      'message:message:Hive',
      'work:1',
    ]);
    const said = rows.find((r) => r.kind === 'message' && r.group.side === 'reviewer');
    expect(said?.kind === 'message' && said.group.text).toBe('The **days** are dropped.');
    const end = rows.findLast((r) => r.kind === 'mark' && r.group.kind === 'reviewer');
    expect(end?.kind === 'mark' && end.group.said).toEqual({
      text: '1 defect proven',
      tone: 'error',
    });
  });

  it('nothing changes without a reviewer', () => {
    const args = [
      workspace({ state: 'done' }),
      thread([entry(1, { kind: 'prompt', text: 'Build it' })]),
      writerCall('c1', 5),
      [],
    ] as const;
    expect(withReviewers(activityEvents(...args), [])).toEqual(activityEvents(...args));
    expect(withReviewerLines(rawLines(...args), [])).toEqual(rawLines(...args));
  });

  it("the raw stream lists the log's lines as recorded", () => {
    const raw = withReviewerLines(rawLines(workspace({ state: 'done' }), thread([]), [], []), [
      review,
    ]);
    expect(raw.filter((r) => r.source === 'reviewer')).toHaveLength(review.lines.length);
  });
});

describe("the reviewer's live strip", () => {
  const lines = [
    line(0, { step: 'review', title: 'The reviewer' }),
    line(1, { agent: { tool: 'Read', input: 'src/a.ts' } }),
    line(2, { agent: { result: '40 lines' } }),
    line(3, { agent: { tool: 'Bash', input: 'pnpm vitest run test/a.test.ts' } }),
  ];
  const strip = (shown: HiveLogLine[]) => {
    const events = reviewerEvents({ log: 'L', round: 2, live: true, lines: shown });
    const groups = activityGroups(events, {
      agent: { state: 'done' },
      worktree: W,
      reviewing: 'L',
    });
    return reviewerLive(events, groups, W, 'L');
  };

  it('its open call: its phase, the command, since it started', () => {
    expect(strip(lines)).toMatchObject({
      state: 'working',
      who: 'Running review · round 2',
      // The phase its call is in, as the groups say.
      phase: 'Exploration',
      command: 'pnpm vitest run test/a.test.ts',
      since: at(3),
    });
  });

  it('none open: thinking since its last result', () => {
    expect(strip(lines.slice(0, 3))).toMatchObject({
      state: 'thinking',
      who: 'Running review · round 2',
      since: at(2),
    });
  });
});
