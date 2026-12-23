// Normal mode's Live wires (V117b): the `normal` part at the design's five real moments
// (`spikes/normal-live-design/`, proofs a-1 to a-5), read by the part's own read from the records
// as they were at that second (`fixtures/normal-live/README.md`); and the five traps the spike's
// replay had to learn, each a test.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type {
  MergeEntry,
  NormalLive,
  NucleusActivityLine,
  PromptFrom,
  ThreadEntry,
  Verdict,
} from '@symbiote/core';
import { normalLiveService } from '../src/normal-live-read.js';
import { normalWires, type NormalGroupInput } from '../src/normal-live-wires.js';

const MOMENTS = {
  several: '2026-10-31T09:42:00Z',
  day: '2026-11-03T18:30:30Z',
  nucleus: '2026-11-19T09:37:05Z',
  merge: '2026-11-19T09:41:00Z',
  queue: '2026-11-19T12:36:00Z',
} as const;

const copies: string[] = [];
afterAll(() => {
  for (const dir of copies) rmSync(dir, { recursive: true, force: true });
});

/**
 * A moment's records in a folder of their own, each activity file's time its one line's: the read
 * takes an activity file's time, never its lines (decision 1234).
 */
function recordsOf(name: keyof typeof MOMENTS): string {
  const dir = mkdtempSync(join(tmpdir(), 'normal-live-'));
  copies.push(dir);
  cpSync(fileURLToPath(new URL(`./fixtures/normal-live/${name}/`, import.meta.url)), dir, {
    recursive: true,
  });
  const activity = join(dir, 'symbiote', 'activity');
  for (const file of readdirSync(activity, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.jsonl')) continue;
    const path = join(activity, file);
    const at = new Date((JSON.parse(readFileSync(path, 'utf8')) as { at: string }).at);
    utimesSync(path, at, at);
  }
  return dir;
}

/** The part at a moment, from its records. */
async function partAt(name: keyof typeof MOMENTS): Promise<NormalLive> {
  const dir = recordsOf(name);
  return normalLiveService({
    folder: () => Promise.resolve(join(dir, 'symbiote')),
    merges: () =>
      Promise.resolve(
        (
          JSON.parse(readFileSync(join(dir, 'state', 'merges.json'), 'utf8')) as {
            merges: MergeEntry[];
          }
        ).merges,
      ),
    now: () => Date.parse(MOMENTS[name]),
  }).read();
}

/** Each wire: when (the time of day), its group, its ends, its kind, whether it holds. */
const rows = (part: NormalLive) =>
  part.wires.map((w) =>
    [
      w.at.slice(11, 19),
      w.group ?? '-',
      `${w.from} → ${w.to}`,
      w.kind,
      ...(w.holds ? ['holds'] : []),
      ...(w.place ? [`#${w.place}`] : []),
    ].join(' '),
  );
const turnRows = (part: NormalLive) => part.turns.map((t) => `${t.branch} ${t.by} ${t.since}`);

describe("the normal part at the design's five moments (proofs a-1 to a-5)", () => {
  it('a-1, 31 October 09:42: five agents in a turn, no wire; the merge queue not kept', async () => {
    const part = await partAt('several');
    expect(rows(part)).toEqual([]);
    expect(turnRows(part)).toEqual([
      'chore/check-timeout-comment start 2026-10-31T09:41:48.618Z',
      'feature/hive-mode-dialog-prompt start 2026-10-31T09:25:11.264Z',
      // Two turns started by a background task's end, not by you (decision 1222).
      'feature/hv2-hive-runner task 2026-10-31T09:39:11.707Z',
      'feature/workspace-running-agent-model-and you 2026-10-31T09:22:21.785Z',
      'fix/git-right-click-on-commit task 2026-10-31T09:41:59.981Z',
    ]);
    expect(part.merges).toEqual({});
  });

  it('a-2, 3 November 18:30:30: a report to review and a plan wait for you; three at work', async () => {
    const part = await partAt('day');
    expect(rows(part)).toEqual([
      '18:24:22 fix/failed-merge-hides-workspace review → you report holds',
      '18:30:06 fix/overview-fits-the-page plan → you plan holds',
    ]);
    expect(part.turns.map((t) => t.branch)).toEqual([
      'fix/fix-nexus-top-left',
      'fix/settings-page',
      'fix/static-loadings',
    ]);
    expect(part.merges).toEqual({});
  });

  it('a-3, 19 November 09:37:05: your message to Nucleus, and Nucleus starting a workspace', async () => {
    const part = await partAt('nucleus');
    expect(rows(part)).toEqual([
      // "Yes" at 09:36:04 was answered at 09:36:28: no longer a wire.
      '09:36:35 - you → nucleus said',
      // The call's end; the proof drew the record's start, 09:37:02.
      '09:37:03 feature/hive-reviewer-words nucleus → plan started',
    ]);
    expect(part.turns.map((t) => `${t.branch} ${t.by}`)).toEqual([
      'feature/history-hive-cost task',
      'feature/hive-reviewer-words start',
      'fix/card-moves-hidden-frame start',
    ]);
    expect(part.merges).toEqual({ keptFrom: '2026-11-19T08:43:38.222Z' });
  });

  it('a-4, 19 November 09:41: a merge checking into main, a plan waiting for you', async () => {
    const part = await partAt('merge');
    // Your message to Nucleus at 09:39:30 was answered at 09:40:08.
    expect(rows(part)).toEqual([
      '09:39:50 feature/history-hive-cost merge → merge-queue checking holds',
      '09:39:50 feature/history-hive-cost merge-queue → main landing holds',
      '09:40:33 feature/hive-reviewer-words plan → you plan holds',
    ]);
    expect(part.turns.map((t) => t.branch)).toEqual(['fix/card-moves-hidden-frame']);
  });

  it("a-5, 19 November 12:36: two merges queued, the merger's agent's resolution", async () => {
    const part = await partAt('queue');
    expect(rows(part)).toEqual([
      '12:35:45 fix/card-moves-hidden-frame merge → merge-queue checking holds',
      '12:35:45 fix/card-moves-hidden-frame merge-queue → main landing holds',
      '12:35:45 fix/card-moves-hidden-frame merger → merge-queue resolved',
      '12:35:53 feature/hive-reviewer-words merge → merge-queue queued holds #2',
    ]);
    expect(part.turns).toEqual([]);
  });
});

// The traps, on records made for each.
const NOW = Date.parse('2026-11-20T10:00:00.000Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const S = 1_000;
const MIN = 60_000;

/** A workspace that started 30 minutes ago, with its thread's entries after its brief. */
function group(
  entries: ThreadEntry[],
  more: Partial<Omit<NormalGroupInput, 'thread'>> = {},
): NormalGroupInput {
  return {
    record: { branch: 'feature/x', created: ago(30 * MIN), planFirst: false },
    thread: [
      { at: ago(30 * MIN), session: 's', kind: 'start', source: 'startup' },
      { at: ago(30 * MIN), session: 's', kind: 'prompt', text: 'You are starting…', from: 'start' },
      ...entries,
    ],
    verdicts: [],
    ...more,
  };
}
const prompt = (at: string, text: string, from: PromptFrom) =>
  ({ at, session: 's', kind: 'prompt', text, from }) as ThreadEntry;
const report = (at: string): ThreadEntry => ({ at, session: 's', kind: 'report', text: 'Done.' });
const wiresOf = (input: Partial<Parameters<typeof normalWires>[0]>) =>
  normalWires({ groups: [], nucleus: [], merges: [], ...input }, NOW);

describe('the five traps of the replay', () => {
  it('a background task and an agent message are never you (decision 1222)', () => {
    const part = wiresOf({
      groups: [
        group([
          report(ago(5 * MIN)),
          prompt(ago(90 * S), '<task-notification>\n<task-id>b1</task-id>', 'task'),
          report(ago(80 * S)),
          prompt(ago(60 * S), '<agent-message from="a">done</agent-message>', 'subagent'),
        ]),
      ],
      nucleus: [
        { at: ago(30 * S), kind: 'prompt', text: '<task-notification>\n<task-id>b2</task-id>' },
        { at: ago(20 * S), kind: 'prompt', text: '<agent-message from="b">hi</agent-message>' },
      ] as NucleusActivityLine[],
    });
    expect(part.wires).toEqual([]);
    expect(part.turns).toEqual([{ branch: 'feature/x', since: ago(60 * S), by: 'subagent' }]);
    // Typed by you: a wire, to the workspace and to Nucleus.
    const typed = wiresOf({
      groups: [group([report(ago(5 * MIN)), prompt(ago(60 * S), 'Go on', 'person')])],
      nucleus: [{ at: ago(20 * S), kind: 'prompt', text: 'Start a fix' }] as NucleusActivityLine[],
    });
    expect(typed.wires.map((w) => `${w.from} → ${w.to} ${w.kind}`)).toEqual([
      'you → work said',
      'you → nucleus said',
    ]);
  });

  it("counts Nucleus's Symbiote calls once: the server's copy, not the hook's", () => {
    const output = JSON.stringify({ workspace: { branch: 'feature/x' } });
    const part = wiresOf({
      groups: [
        group([], { record: { branch: 'feature/x', created: ago(40 * S), planFirst: true } }),
      ],
      nucleus: [
        {
          at: ago(40 * S),
          session: 'c',
          id: 'toolu_1',
          tool: 'mcp__symbiote__start_workspace',
          phase: 'end',
          ms: 7562,
          output,
        },
        {
          at: ago(40 * S),
          session: 'symbiote',
          id: 'm11-x',
          tool: 'start_workspace',
          source: 'symbiote',
          phase: 'end',
          ms: 7549,
          output,
        },
      ] as unknown as NucleusActivityLine[],
    });
    expect(part.wires.map((w) => `${w.group} ${w.from} → ${w.to} ${w.kind}`)).toEqual([
      'feature/x nucleus → plan started',
    ]);
  });

  it('a turn with no prompt or call for 20 minutes is quiet: its session ended unrecorded', () => {
    const turn = [prompt(ago(25 * MIN), 'Go on', 'person')];
    expect(wiresOf({ groups: [group(turn, { lastCall: ago(21 * MIN) })] }).turns).toEqual([]);
    expect(wiresOf({ groups: [group(turn)] }).turns).toEqual([]);
    expect(wiresOf({ groups: [group(turn, { lastCall: ago(5 * MIN) })] }).turns).toEqual([
      { branch: 'feature/x', since: ago(25 * MIN), by: 'you' },
    ]);
  });

  it('pairs a Confirm asked with its answer, by its ask', () => {
    const words = 'Start feature/y, "Y", with Claude Code on opus at high';
    const asked = (ask: string, at: string) => ({
      at,
      kind: 'confirm',
      ask,
      tool: 'start_workspace',
      words,
      stage: 'asked',
      until: ago(-9 * MIN),
    });
    const ended = (ask: string, at: string, answer: string) => ({
      at,
      kind: 'confirm',
      ask,
      tool: 'start_workspace',
      words,
      stage: 'ended',
      answer,
      ms: 1,
    });
    // 19 November 09:36: declined, then asked again 33 s later.
    const lines = [
      asked('a1', ago(60 * S)),
      ended('a1', ago(50 * S), 'declined'),
      asked('a2', ago(17 * S)),
    ];
    const part = wiresOf({ nucleus: lines as unknown as NucleusActivityLine[] });
    expect(part.wires.map((w) => `${w.at} ${w.from} → ${w.to} ${w.kind} ${w.tool}`)).toEqual([
      `${ago(17 * S)} nucleus → you confirm start_workspace`,
    ]);
    const answered = [...lines, ended('a2', ago(5 * S), 'confirmed')];
    expect(wiresOf({ nucleus: answered as unknown as NucleusActivityLine[] }).wires).toEqual([]);
    // Past its time, nothing waits, even before the line that says it expired.
    const lapsed = [{ ...asked('a3', ago(11 * MIN)), until: ago(1 * MIN) }];
    expect(wiresOf({ nucleus: lapsed as unknown as NucleusActivityLine[] }).wires).toEqual([]);
  });

  it("does not know merges from before the queue's first kept one (decision 1225)", () => {
    const entry = (id: string, queued: string): MergeEntry => ({
      id,
      branch: `fix/${id}`,
      head: 'h',
      into: 'main',
      title: id,
      state: 'landed',
      queued,
      updated: queued,
      landed: queued,
    });
    // The queue's file keeps its last merges only, not in queueing order.
    const merges = [entry('b', ago(3 * MIN)), entry('a', ago(50 * MIN)), entry('later', ago(-MIN))];
    expect(wiresOf({ merges }).merges).toEqual({ keptFrom: ago(50 * MIN) });
    expect(wiresOf({ merges: [] }).merges).toEqual({});
    // A merge queued after now is not there yet.
    expect(wiresOf({ merges: [entry('later', ago(-MIN))] }).merges).toEqual({});
  });
});

describe('the wires', () => {
  it('waits for you: a question until a call follows it, a permission, a plan, a report', () => {
    const question: ThreadEntry = {
      at: ago(3 * MIN),
      session: 's',
      kind: 'asks',
      tool: 'AskUserQuestion',
      questions: [{ question: 'Which?', options: [] }],
    };
    const asking = [prompt(ago(10 * MIN), 'Go on', 'person'), question];
    // The question's own call starts as it is asked: within a second it is not an answer.
    expect(
      wiresOf({ groups: [group(asking, { lastCall: ago(3 * MIN - 500) })] }).wires.map(
        (w) => `${w.from} → ${w.to} ${w.kind}`,
      ),
    ).toEqual(['work → you question']);
    expect(wiresOf({ groups: [group(asking, { lastCall: ago(2 * MIN) })] }).wires).toEqual([]);
    const permission: ThreadEntry = {
      at: ago(3 * MIN),
      session: 's',
      kind: 'asks',
      tool: 'Bash',
      input: 'rm -rf x',
    };
    expect(
      wiresOf({ groups: [group([prompt(ago(10 * MIN), 'Go', 'person'), permission])] }).wires.map(
        (w) => w.kind,
      ),
    ).toEqual(['permission']);
    const notice: ThreadEntry = {
      at: ago(3 * MIN),
      session: 's',
      kind: 'notice',
      type: 'permission_prompt',
    };
    expect(
      wiresOf({ groups: [group([prompt(ago(10 * MIN), 'Go', 'person'), notice])] }).wires.map(
        (w) => w.kind,
      ),
    ).toEqual(['permission']);
    // A plan-first workspace's report before any message of yours is its plan.
    const plan = { record: { branch: 'feature/x', created: ago(30 * MIN), planFirst: true } };
    expect(
      wiresOf({ groups: [group([report(ago(5 * MIN))], plan)] }).wires.map(
        (w) => `${w.from} → ${w.to} ${w.kind}`,
      ),
    ).toEqual(['plan → you plan']);
    // A background task's turn after it does not make it a report.
    const later = [
      report(ago(9 * MIN)),
      prompt(ago(8 * MIN), '<task-notification>', 'task'),
      report(ago(5 * MIN)),
    ];
    expect(wiresOf({ groups: [group(later, plan)] }).wires.map((w) => w.kind)).toEqual(['plan']);
    // Nor what Symbiote says after a check of its commits (V120): its report is of work.
    const checked = [
      report(ago(9 * MIN)),
      prompt(ago(8 * MIN), 'Symbiote broke the code', 'check'),
      report(ago(5 * MIN)),
    ];
    expect(wiresOf({ groups: [group(checked, plan)] }).wires.map((w) => w.kind)).toEqual([
      'report',
    ]);
    // After your OK, a report waits for your review; a verdict after it ends the wait.
    const ok = [report(ago(20 * MIN)), prompt(ago(19 * MIN), 'OK', 'person'), report(ago(5 * MIN))];
    expect(
      wiresOf({ groups: [group(ok, plan)] }).wires.map((w) => `${w.from} → ${w.to} ${w.kind}`),
    ).toEqual(['review → you report']);
    const verdict: Verdict = {
      at: ago(4 * MIN),
      comments: [],
      event: 'comment',
      head: 'h',
      summary: '',
    };
    expect(
      wiresOf({ groups: [group(ok, { ...plan, verdicts: [verdict] })] }).wires.map((w) => w.kind),
    ).toEqual([]);
  });

  it('your OK on a plan, and your message after it; each for two minutes', () => {
    const plan = { record: { branch: 'feature/x', created: ago(30 * MIN), planFirst: true } };
    const ok = [report(ago(10 * MIN)), prompt(ago(100 * S), 'OK', 'person')];
    expect(
      wiresOf({ groups: [group(ok, { ...plan, lastCall: ago(S) })] }).wires.map(
        (w) => `${w.from} → ${w.to} ${w.kind}`,
      ),
    ).toEqual(['you → work ok']);
    const again = [...ok, report(ago(90 * S)), prompt(ago(80 * S), 'More', 'person')];
    // The OK was answered by the report after it: only the newer message stays (decision 1236).
    expect(wiresOf({ groups: [group(again, plan)] }).wires.map((w) => w.kind)).toEqual(['said']);
    expect(wiresOf({ groups: [group([prompt(ago(121 * S), 'Go', 'person')])] }).wires).toEqual([]);
  });

  it('an Approve is the merge it queued; any other verdict is a message', () => {
    const approve: Verdict = {
      at: ago(30 * S),
      comments: [],
      event: 'approve',
      head: 'h',
      into: 'main',
      summary: '',
    };
    const queued: MergeEntry = {
      id: 'q',
      branch: 'feature/x',
      head: 'h',
      into: 'main',
      title: 't',
      state: 'queued',
      queued: ago(29 * S),
      updated: ago(29 * S),
    };
    const running: MergeEntry = {
      ...queued,
      id: 'r',
      branch: 'fix/y',
      state: 'merging',
      queued: ago(MIN),
      updated: ago(MIN),
    };
    const g = group([report(ago(5 * MIN))], { verdicts: [approve] });
    expect(
      wiresOf({ groups: [g], merges: [running, queued] }).wires.map(
        (w) => `${w.group} ${w.from} → ${w.to} ${w.kind}${w.place ? ` #${w.place}` : ''}`,
      ),
    ).toEqual([
      'fix/y merge → merge-queue merging',
      'fix/y merge-queue → main landing',
      'feature/x merge → merge-queue queued #2',
    ]);
    // Nothing queued (no target to merge into): the Approve is a message of its own.
    expect(wiresOf({ groups: [g] }).wires.map((w) => `${w.from} → ${w.to} ${w.kind}`)).toEqual([
      'you → review approve',
    ]);
    const viaNucleus = group([report(ago(5 * MIN))], {
      verdicts: [{ ...approve, event: 'request-changes', via: 'nucleus' }],
    });
    expect(
      wiresOf({ groups: [viaNucleus] }).wires.map((w) => `${w.from} → ${w.to} ${w.kind}`),
    ).toEqual(['nucleus → review request-changes']);
  });

  it("the merge queue: Hive's merges left out, the merger's agent while it acts, a landing for two minutes", () => {
    const base = { head: 'h', into: 'main', title: 't', queued: ago(5 * MIN) };
    const merges: MergeEntry[] = [
      { ...base, id: 'h1', branch: 'hive/a', state: 'checking', updated: ago(MIN), by: 'hive' },
      {
        ...base,
        id: 'r',
        branch: 'fix/r',
        state: 'resolving',
        updated: ago(MIN),
        conflicts: ['a.ts'],
      },
      { ...base, id: 'n', branch: 'fix/n', state: 'needs-you', updated: ago(2 * MIN) },
      {
        ...base,
        id: 'l',
        branch: 'fix/l',
        state: 'landed',
        updated: ago(100 * S),
        landed: ago(110 * S),
      },
      {
        ...base,
        id: 'o',
        branch: 'fix/o',
        state: 'landed',
        updated: ago(3 * MIN),
        landed: ago(3 * MIN),
      },
    ];
    expect(
      wiresOf({ merges }).wires.map(
        (w) => `${w.group} ${w.from} → ${w.to} ${w.kind}${w.holds ? ' holds' : ''}`,
      ),
    ).toEqual([
      'fix/n merge → you needs-you holds',
      'fix/l merge-queue → main landed',
      'fix/r merge → merge-queue resolving holds',
      'fix/r merge-queue → main landing holds',
      'fix/r merge-queue → merger conflict holds',
    ]);
  });

  it('leaves out finished and Hive workspaces, and anything said after now', () => {
    const said = [prompt(ago(30 * S), 'Go', 'person'), prompt(ago(-30 * S), 'Later', 'person')];
    const finished = group(said, {
      record: { branch: 'f', created: ago(MIN), planFirst: false, finished: ago(10 * S) },
    });
    const hive = group(said, {
      record: { branch: 'h', created: ago(MIN), planFirst: false, hive: true },
    });
    expect(wiresOf({ groups: [finished, hive] })).toEqual({ wires: [], turns: [], merges: {} });
    expect(wiresOf({ groups: [group(said)] }).wires.map((w) => w.at)).toEqual([ago(30 * S)]);
  });
});
