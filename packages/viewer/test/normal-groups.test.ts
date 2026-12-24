// Normal mode's Live (V117c, V119): which workspaces are groups and on which side of the spine, each
// step's sign, what a card says at its foot and its last steps, the participants' words, the
// toolbar's line and the You disc (decisions 1241–1243), at the design's five real moments
// (`test/fixtures/normal-live/`, made by its `make.mjs` from V117b's reader over V117b's records).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type {
  BranchReviewSummary,
  MergeEntry,
  NormalLive,
  PageAgentState,
  WorkspaceSummary,
} from '@symbiote/core';
import {
  normalGroups,
  normalGroupWords,
  normalLine,
  normalParticipants,
  normalWiresDrawn,
  type NormalLiveIn,
} from '../src/normal-live/normal-groups.js';
import { routeHover } from '../src/live/live-hand-offs.js';
import { callLines } from '../src/live/live-last.js';
import { normalCard, reportWords } from '../src/normal-live/normal-card.js';
import { END_NAMES, endNames, stationHover, wireIn } from '../src/normal-live/normal-live-words.js';
import type { ActivityEntry } from '@symbiote/core';

type Moment = 'several' | 'day' | 'nucleus' | 'merge' | 'queue';
interface Fixture {
  at: string;
  normal: NormalLive;
  workspaces: WorkspaceSummary[];
  merges: MergeEntry[];
  reviews: BranchReviewSummary[];
  nucleus: { state: 'working' | 'answered' };
  texts: Record<string, { at: string; text: string }>;
  tools: Record<string, { tool: string; subject?: string; at: string; ms?: number }[]>;
}

const read = (name: Moment): Fixture =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/normal-live/${name}.json`, import.meta.url), 'utf8'),
  ) as Fixture;

const nucleusOf = (state: 'working' | 'answered'): PageAgentState => ({
  checkout: '/work/Symbiote',
  agents: [],
  conversation: { kind: 'claude', started: '2026-11-19T08:00:00.000Z', state },
});

/** A moment as the page reads it; `over` changes one part. */
function at(name: Moment, over: Partial<NormalLiveIn> = {}): NormalLiveIn {
  const f = read(name);
  const now = Date.parse(f.at);
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  return {
    workspaces: f.workspaces,
    reviews: f.reviews,
    merges: f.merges,
    normal: f.normal,
    nucleus: nucleusOf(f.nucleus.state),
    now,
    today: day.getTime(),
    ...over,
  };
}

/** Each station as `<state> <fact>`, `+` where it says since when. */
const stations = (input: NormalLiveIn, branch: string) => {
  const words = normalGroupWords(input, branch);
  return (['plan', 'work', 'review', 'merge'] as const).map((s) => {
    const st = words.stations[s]!;
    return `${st.state} ${st.fact ?? ''}${st.since ? ' +' : ''}`.trim();
  });
};
/** What each card says at its foot, by branch. */
const feet = (input: NormalLiveIn) =>
  Object.fromEntries(
    normalGroups(input).map((g) => [g.key, normalGroupWords(input, g.key).live?.words]),
  );
/** `input` with one workspace changed. */
const changed = (
  input: NormalLiveIn,
  branch: string,
  over: (w: WorkspaceSummary) => Partial<WorkspaceSummary>,
): NormalLiveIn => ({
  ...input,
  workspaces: input.workspaces.map((w) => (w.branch === branch ? { ...w, ...over(w) } : w)),
});
/** A time of day, as the page writes one. */
const clock = (iso: string) => {
  const d = new Date(iso);
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
};

describe('the groups (decision 1241)', () => {
  it('every open workspace, in the order they started; merged ones are gone', () => {
    expect(normalGroups(at('several')).map((g) => g.key)).toEqual([
      'feature/hv2-hive-runner',
      'feature/workspace-running-agent-model-and',
      'fix/git-right-click-on-commit',
      'feature/hive-mode-dialog-prompt',
      'chore/check-timeout-comment',
    ]);
    expect(normalGroups(at('merge')).map((g) => g.key)).toEqual([
      'feature/history-hive-cost',
      'fix/card-moves-hidden-frame',
      'feature/hive-reviewer-words',
    ]);
    // feature/history-hive-cost landed at 09:45: gone by 12:36.
    expect(normalGroups(at('queue')).map((g) => g.key)).toEqual([
      'fix/card-moves-hidden-frame',
      'feature/hive-reviewer-words',
    ]);
    expect(normalGroups(at('merge')).every((g) => g.branch === g.key && !g.tether)).toBe(true);
  });

  it('a merged one stays 30 s after its landing, then leaves', () => {
    const f = read('queue');
    const landed = Date.parse(
      f.merges.find((m) => m.branch === 'feature/history-hive-cost')!.landed!,
    );
    const ten = normalGroups(at('queue', { now: landed + 10_000 }));
    expect(ten.find((g) => g.key === 'feature/history-hive-cost')).toEqual({
      key: 'feature/history-hive-cost',
      branch: 'feature/history-hive-cost',
      landed: true,
      leaves: new Date(landed + 30_000).toISOString(),
    });
    const later = normalGroups(at('queue', { now: landed + 31_000 }));
    expect(later.map((g) => g.key)).not.toContain('feature/history-hive-cost');
  });

  it("Hive's workspaces are never normal mode's groups", () => {
    const f = read('merge');
    const hive = f.workspaces.map((w, i) =>
      i === 0 ? { ...w, hive: { step: 'writing' } as WorkspaceSummary['hive'] } : w,
    );
    expect(normalGroups(at('merge', { workspaces: hive })).map((g) => g.key)).toEqual([
      'fix/card-moves-hidden-frame',
      'feature/hive-reviewer-words',
    ]);
  });
});

describe('which side of the spine (V119)', () => {
  const under = (input: NormalLiveIn) =>
    normalGroups(input)
      .filter((g) => g.waits)
      .map((g) => g.key);

  it('what waits for you under it, all else over it', () => {
    expect(under(at('several'))).toEqual([]);
    expect(under(at('day'))).toEqual([
      'fix/failed-merge-hides-workspace',
      'fix/overview-fits-the-page',
    ]);
    // Merging and queued stand over it: they are the queue's.
    expect(under(at('merge'))).toEqual(['feature/hive-reviewer-words']);
    expect(under(at('queue'))).toEqual([]);
  });

  it('a merge that needs you, or is ready to land, waits for you too', () => {
    const q = at('queue');
    for (const state of ['needs-you', 'ready'] as const) {
      const merges = q.merges.map((m) =>
        m.branch === 'fix/card-moves-hidden-frame' ? { ...m, state } : m,
      );
      expect(under({ ...q, merges })).toEqual(['fix/card-moves-hidden-frame']);
    }
  });
});

describe('a change being checked (V120)', () => {
  // The day's moment: this one's report waits for you.
  const branch = 'fix/failed-merge-hides-workspace';
  const since = '2026-11-03T18:25:00.000Z';
  const checking = (state: 'running' | 'waiting') =>
    changed(at('day'), branch, (w) => ({
      agent: { ...w.agent, state: 'checking' },
      check: { state, since },
    }));

  it('is at work, over the spine, and says no report to you yet', () => {
    const before = at('day');
    expect(normalGroups(before).find((g) => g.key === branch)?.waits).toBe(true);
    expect(normalWiresDrawn(before).some((w) => w.group === branch && w.to === 'you')).toBe(true);
    const m = checking('running');
    expect(normalGroups(m).find((g) => g.key === branch)).not.toHaveProperty('waits');
    expect(normalWiresDrawn(m).some((w) => w.group === branch && w.to === 'you')).toBe(false);
    expect(normalGroupWords(m, branch)).toMatchObject({
      status: { word: 'Checking', tone: 'run' },
      live: { words: 'Symbiote checks the change', tone: 'run', since },
      stations: { review: { state: 'now', fact: 'Checking', since } },
    });
    expect(normalGroupWords(checking('waiting'), branch)).toMatchObject({
      status: { word: 'Check queued', tone: 'run' },
    });
  });

  it('is done with its review once you approved it, before its merge begins', () => {
    const day = at('day');
    const review = { branch, verdict: { event: 'approve' } } as NormalLiveIn['reviews'][number];
    const m = {
      ...day,
      normal: null,
      reviews: [...day.reviews.filter((r) => r.branch !== branch), review],
    };
    expect(normalGroupWords(m, branch)).toMatchObject({
      status: { word: 'Approved', tone: 'ok' },
      stations: { review: { state: 'done', fact: 'Approved' }, merge: { state: 'todo' } },
    });
  });

  it('keeps every other wire: its own, the other groups’, and those of no group', () => {
    const drawn = (input: NormalLiveIn) =>
      normalWiresDrawn(input).map((w) => `${w.kind} ${w.group ?? '-'}`);
    expect(drawn(at('day'))).toEqual([
      'report fix/failed-merge-hides-workspace',
      'plan fix/overview-fits-the-page',
    ]);
    expect(drawn(checking('running'))).toEqual(['plan fix/overview-fits-the-page']);
    const other = 'fix/overview-fits-the-page';
    const planned = changed(at('day'), other, (w) => ({
      agent: { ...w.agent, state: 'checking' },
    }));
    expect(drawn(planned)).toEqual(drawn(at('day')));
    expect(drawn(at('nucleus'))).toEqual(['said -', 'started feature/hive-reviewer-words']);
  });
});

describe('the steps and the foot', () => {
  it('at 09:41: merging, at work, a plan waiting (proof a-4)', () => {
    const m = at('merge');
    expect(stations(m, 'feature/history-hive-cost')).toEqual([
      'done OK',
      'done 2 commits',
      'done Approved',
      'now Checking +',
    ]);
    expect(stations(m, 'fix/card-moves-hidden-frame')).toEqual([
      'off Not asked for',
      'now 45 calls +',
      'todo',
      'todo',
    ]);
    expect(stations(m, 'feature/hive-reviewer-words')).toEqual([
      'you Ready +',
      'todo',
      'todo',
      'todo',
    ]);
    const plan = normalGroupWords(m, 'feature/hive-reviewer-words');
    expect(plan.status).toEqual({ word: 'Plan ready', tone: 'you' });
    expect(plan.look).toBe('you');
    expect(plan.acting).toBe('plan');
    expect(plan.live).toEqual({
      words: 'Read its plan',
      tone: 'you',
      since: '2026-11-19T09:40:33.041Z',
    });
    const merging = normalGroupWords(m, 'feature/history-hive-cost');
    expect(merging.status).toEqual({ word: 'Merging', tone: 'run' });
    expect(merging.acting).toBe('merge');
    expect(merging.live).toEqual({
      words: 'Checking the merge',
      tone: 'run',
      since: '2026-11-19T09:39:50.829Z',
    });
    const work = normalGroupWords(m, 'fix/card-moves-hidden-frame');
    expect(work.status).toEqual({ word: 'Working', tone: 'run' });
    expect(work.acting).toBe('work');
    expect(work.live).toMatchObject({ words: 'Thinking', tone: 'run' });
    expect(work.look).toBeUndefined();
  });

  it('Plan is left out (off) without plan first; written while its brief turns', () => {
    const n = at('nucleus');
    // Plan first, its brief's turn: the plan is being written.
    expect(stations(n, 'feature/hive-reviewer-words')[0]).toBe('now Writing it +');
    expect(normalGroupWords(n, 'feature/hive-reviewer-words').acting).toBe('plan');
    // Not plan first: Plan has nothing, whatever the turn.
    expect(stations(n, 'fix/card-moves-hidden-frame')[0]).toBe('off Not asked for');
    expect(stations(n, 'fix/card-moves-hidden-frame')[1]).toMatch(/^now \d+ calls \+$/);
  });

  it('at 12:36: one checking after its conflict, one queued 2nd (proof a-5)', () => {
    const q = at('queue');
    expect(stations(q, 'fix/card-moves-hidden-frame')).toEqual([
      'off Not asked for',
      'done 3 commits',
      'done Approved',
      'now Checking +',
    ]);
    expect(stations(q, 'feature/hive-reviewer-words')[3]).toBe('now 2nd in the queue +');
    const queued = normalGroupWords(q, 'feature/hive-reviewer-words');
    expect(queued.status).toEqual({ word: 'In the merge queue', tone: 'run' });
    expect(queued.live).toMatchObject({ words: 'Waiting in the queue, 2nd' });
  });

  it('on 3 November: a report to review, a plan to read (proof a-2)', () => {
    const d = at('day');
    expect(stations(d, 'fix/failed-merge-hides-workspace')).toEqual([
      'done OK',
      'done 2 commits',
      'you Waits for you +',
      'todo',
    ]);
    const report = normalGroupWords(d, 'fix/failed-merge-hides-workspace');
    expect(report.status).toEqual({ word: 'To review', tone: 'you' });
    expect(stations(d, 'fix/overview-fits-the-page')[0]).toBe('you Ready +');
    expect(feet(d)).toMatchObject({
      'fix/failed-merge-hides-workspace': 'Review 2 commits',
      'fix/overview-fits-the-page': 'Read its plan',
    });
  });

  it('says what the agent does as the sidebar does, its command without the folder it runs in', () => {
    const several = at('several');
    const doing = (tool: string, subject?: string) =>
      feet(
        changed(several, 'feature/hv2-hive-runner', (w) => ({
          activity: { ...w.activity!, doing: { tool, ...(subject ? { subject } : {}) } },
        })),
      )['feature/hv2-hive-runner'];
    const { path } = several.workspaces.find(
      (w) => w.branch === 'feature/hv2-hive-runner',
    )!.worktree;
    expect(doing('Edit', 'src/orders/list.ts')).toBe('Editing src/orders/list.ts');
    expect(doing('Bash', `cd ${path} && npm test`)).toBe('Running npm test');
    expect(doing('Bash')).toBe('Running a command');
  });

  it('a report with no commit is read, a question answered, a request allowed or not', () => {
    const d = at('day');
    const spike = changed(d, 'fix/failed-merge-hides-workspace', () => ({ ahead: 0 }));
    expect(feet(spike)['fix/failed-merge-hides-workspace']).toBe('Read its report');
    const [report, plan] = d.normal!.wires;
    const asks = (kind: 'question' | 'permission') =>
      feet({ ...d, normal: { ...d.normal!, wires: [{ ...report!, kind, from: 'work' }, plan!] } })[
        'fix/failed-merge-hides-workspace'
      ];
    expect(asks('question')).toBe('Answer its question');
    expect(asks('permission')).toBe('Allow what it asks, or not');
  });

  it('merged, it says into what and when it leaves', () => {
    const f = read('queue');
    const landed = f.merges.find((m) => m.branch === 'feature/history-hive-cost')!.landed!;
    const words = normalGroupWords(
      at('queue', { now: Date.parse(landed) + 10_000 }),
      'feature/history-hive-cost',
    );
    expect(words.look).toBe('landed');
    expect(words.stations.review).toEqual({ state: 'done', fact: 'Approved' });
    expect(words.live).toEqual({
      words: 'Merged into main',
      tone: 'ok',
      since: landed,
      leaves: new Date(Date.parse(landed) + 30_000).toISOString(),
    });
  });
});

describe('its last steps (V119)', () => {
  const steps = (input: NormalLiveIn, branch: string) =>
    normalGroupWords(input, branch).last!.map((s) => `${clock(s.at)} ${s.words}`);

  it('from the records: how it started, what it said, what you did, its merge', () => {
    const m = at('merge');
    expect(steps(m, 'feature/hive-reviewer-words')).toEqual([
      `${clock('2026-11-19T09:37:02.005Z')} Started by Nucleus, plan first`,
      `${clock('2026-11-19T09:40:33.041Z')} Wrote its plan`,
    ]);
    const merging = steps(m, 'feature/history-hive-cost');
    expect(merging.slice(-1)).toEqual([`${clock('2026-11-19T09:39:49.598Z')} You approved it`]);
    const d = at('day');
    expect(steps(d, 'fix/failed-merge-hides-workspace').at(-1)).toBe(
      `${clock('2026-11-03T18:24:22.620Z')} Ended its turn with 2 commits`,
    );
  });

  it('while it works, its last calls too, three lines in all, the newest last', () => {
    const recent = [
      { at: '2026-11-19T09:38:00.000Z', tool: 'Read', subject: 'src/orders/list.ts' },
      {
        at: '2026-11-19T09:39:00.000Z',
        tool: 'Edit',
        subject: 'src/orders/list.ts',
        added: 18,
        removed: 2,
      },
      { at: '2026-11-19T09:40:00.000Z', tool: 'Bash', subject: 'npm test', failed: true as const },
    ];
    const m = changed(at('merge'), 'fix/card-moves-hidden-frame', (w) => ({
      activity: { ...w.activity!, recent: recent.slice(0, 2) },
    }));
    expect(steps(m, 'fix/card-moves-hidden-frame')).toEqual([
      `${clock('2026-11-19T09:32:55.000Z')} Started by Nucleus`,
      `${clock(recent[0]!.at)} Read src/orders/list.ts`,
      `${clock(recent[1]!.at)} Edited src/orders/list.ts, +18 −2`,
    ]);
    const all = changed(m, 'fix/card-moves-hidden-frame', (w) => ({
      activity: { ...w.activity!, recent },
    }));
    expect(steps(all, 'fix/card-moves-hidden-frame').at(-1)).toBe(
      `${clock(recent[2]!.at)} npm test failed`,
    );
    expect(steps(all, 'fix/card-moves-hidden-frame')).toHaveLength(3);
  });
});

describe('an agent at work (decision 1233)', () => {
  it('is at work while Claude Code’s list says so, its turn quiet for 20 minutes or not', () => {
    // A call that runs for longer writes nothing: the part leaves its turn out, the sidebar does
    // not (V119).
    const m = at('merge');
    const quiet = { ...m, normal: { ...m.normal!, turns: [] } };
    expect(normalLine(quiet)).toBe('1 agent at work, 1 thing waits for you');
    expect(normalGroupWords(quiet, 'fix/card-moves-hidden-frame').status).toEqual({
      word: 'Working',
      tone: 'run',
    });
    const stopped = changed(quiet, 'fix/card-moves-hidden-frame', (w) => ({
      agent: { ...w.agent, state: 'stopped' },
    }));
    expect(normalLine(stopped)).toBe('No agent at work, 1 thing waits for you');
    expect(normalGroupWords(stopped, 'fix/card-moves-hidden-frame').status.word).toBe('Idle');
  });
});

describe('a report without commits (V119, in place of decision 1243)', () => {
  // Its agent is `done`: the sidebar and the Overview list it as "Answered", the person's to read.
  const done = (over: Partial<NormalLiveIn> = {}) =>
    changed(at('day', over), 'fix/failed-merge-hides-workspace', (w) => ({
      ahead: 0,
      agent: { ...w.agent, state: 'done' },
    }));

  it('waits for you like any other: its wire, its side, its words, the count', () => {
    const answered = done();
    expect(normalWiresDrawn(answered).map((w) => `${w.group} ${w.kind}`)).toEqual([
      'fix/failed-merge-hides-workspace report',
      'fix/overview-fits-the-page plan',
    ]);
    expect(
      normalGroups(answered).find((g) => g.key === 'fix/failed-merge-hides-workspace')?.waits,
    ).toBe(true);
    const words = normalGroupWords(answered, 'fix/failed-merge-hides-workspace');
    expect(words.status).toEqual({ word: 'Answered', tone: 'you' });
    expect(words.live).toMatchObject({ words: 'Read its report', tone: 'you' });
    expect(words.stations).toMatchObject({
      work: { state: 'done' },
      review: { state: 'you', fact: 'Waits for you' },
    });
    expect(words.stations.work).not.toHaveProperty('fact');
    expect(normalLine(answered)).toBe('3 agents at work, 2 things wait for you');
  });

  it('is told from the list too, before the stream sent its part', () => {
    const answered = done({ normal: null });
    expect(normalGroupWords(answered, 'fix/failed-merge-hides-workspace').status).toEqual({
      word: 'Answered',
      tone: 'you',
    });
  });

  it('is read from its details: no Review without a commit', () => {
    const live = done();
    const card = normalCard({
      live,
      wires: normalWiresDrawn(live).map((w) => wireIn(w, live.merges)),
      groupWords: Object.fromEntries(
        normalGroups(live).map((g) => [g.key, normalGroupWords(live, g.key)]),
      ),
      participants: normalParticipants(live),
      pick: { kind: 'group', key: 'fix/failed-merge-hides-workspace' },
      thread: null,
      tools: null,
    });
    expect(card.jumps.map((j) => `${j.label}${j.next ? ' *' : ''}`)).toEqual([
      'Read Its Report *',
      'Open Terminal',
    ]);
  });
});

describe('the toolbar’s line and the participants (decision 1242)', () => {
  it('each moment: who works, and what waits for you', () => {
    const lines = (['several', 'day', 'nucleus', 'merge', 'queue'] as const).map((n) =>
      normalLine(at(n)),
    );
    expect(lines).toEqual([
      '5 agents at work, nothing waits for you',
      '3 agents at work, 2 things wait for you',
      '3 agents at work, nothing waits for you',
      '1 agent at work, 1 thing waits for you',
      'No agent at work, nothing waits for you',
    ]);
  });

  it('You: what waits for you, lit while anything does', () => {
    expect(normalParticipants(at('merge')).you).toEqual({
      name: 'You',
      line: '1 waits for you',
      lit: true,
    });
    expect(normalParticipants(at('day')).you.line).toBe('2 wait for you');
    expect(normalParticipants(at('queue')).you).toEqual({ name: 'You', line: 'Nothing waits' });
  });

  it('a Confirm Nucleus asks counts as yours', () => {
    const m = at('merge');
    const confirm = {
      id: 'confirm-1',
      kind: 'confirm' as const,
      from: 'nucleus' as const,
      to: 'you' as const,
      at: '2026-11-19T09:40:50.000Z',
      holds: true as const,
      tool: 'start_workspace',
    };
    const asked = at('merge', { normal: { ...m.normal!, wires: [...m.normal!.wires, confirm] } });
    expect(normalLine(asked)).toBe('1 agent at work, 2 things wait for you');
    expect(normalParticipants(asked).nucleus.line).toBe('Asks you to confirm');
  });

  it('the merge queue, main and the merger’s agent', () => {
    const several = normalParticipants(at('several'));
    // Nothing kept from that day: never "empty", which it may not have been (decision 1225); the
    // spine says nothing, the details why.
    expect(several['merge-queue']).toEqual({ name: 'Merge queue' });
    expect(several.main).toEqual({ name: 'main' });
    const merge = normalParticipants(at('merge'));
    expect(merge['merge-queue'].line).toBe('1 merging');
    expect(merge.main).toEqual({ name: 'main', line: '2 merged today' });
    const queue = normalParticipants(at('queue'));
    expect(queue['merge-queue'].line).toBe('2 merging');
    expect(queue.merger).toEqual({ name: 'Merger', line: 'Resolved' });
    expect(normalParticipants(at('nucleus')).nucleus.line).toBe('Working');
    expect(normalParticipants(at('merge')).nucleus.line).toBe('Answered');
    expect(normalParticipants(at('merge', { nucleus: null })).nucleus).toEqual({
      name: 'Nucleus',
      line: 'Not started',
      quiet: true,
    });
  });
});

describe("the wires' words", () => {
  it('each wire says what it is, in the tone of whose turn it is', () => {
    const m = at('merge');
    const words = m.normal!.wires.map((w) => {
      const x = wireIn(w, m.merges);
      return `${x.from} → ${x.to}: ${x.words} (${x.tone}, ${x.icon})`;
    });
    expect(words).toEqual([
      'merge → merge-queue: Runs pnpm install --frozen-lockfile (run, check)',
      'merge-queue → main: Merging into main (run, merge)',
      'plan → you: Its plan is ready (you, plan)',
    ]);
    expect(wireIn(m.normal!.wires[2]!, m.merges).group).toEqual({
      branch: 'feature/hive-reviewer-words',
    });
    const q = at('queue');
    expect(q.normal!.wires.map((w) => wireIn(w, q.merges).words)).toEqual([
      'Runs pnpm install --frozen-lockfile',
      'Merging into main',
      'Conflict resolved',
      '2nd in the queue',
    ]);
  });
});

describe('the hover card (decision 1176)', () => {
  it('a step: its sign and name, what it says, and a clock while it runs', () => {
    const m = at('merge');
    const hover = (branch: string, station: 'plan' | 'work' | 'review' | 'merge') =>
      stationHover(normalGroupWords(m, branch), station);
    expect(hover('fix/card-moves-hidden-frame', 'work')).toEqual({
      head: 'Work',
      state: 'now',
      since: '2026-11-19T09:32:56.699Z',
      sub: 'Thinking, 45 calls this turn',
      lines: [],
    });
    expect(hover('fix/card-moves-hidden-frame', 'plan')).toEqual({
      head: 'Plan',
      state: 'off',
      sub: 'Not asked for',
      lines: [],
    });
    expect(hover('feature/hive-reviewer-words', 'plan').sub).toBe('Read its plan');
    expect(hover('feature/history-hive-cost', 'merge').sub).toBe('Checking the merge');
    expect(hover('feature/hive-reviewer-words', 'review').sub).toBe('To come');
  });

  it('a wire: its ends, its workspace, each hand-off it carries', () => {
    const m = at('merge');
    const wires = m.normal!.wires.map((w) => wireIn(w, m.merges));
    expect(routeHover([wires[2]!.id], wires, END_NAMES)).toEqual({
      head: 'Plan to You',
      since: '2026-11-19T09:40:33.041Z',
      sub: 'feature/hive-reviewer-words',
      lines: [{ at: '2026-11-19T09:40:33.041Z', icon: 'plan', words: 'Its plan is ready' }],
    });
    expect(routeHover(['gone'], wires, END_NAMES)).toBeNull();
    const merging = wires.find((w) => w.kind === 'checking')!;
    expect(routeHover([merging.id], wires, END_NAMES)?.head).toBe('Merge to the merge queue');
    // The branch it lands in by its own name.
    const landing = wires.find((w) => w.to === 'main')!;
    const names = endNames({ main: { name: 'develop' } });
    expect(routeHover([landing.id], wires, names)?.head).toBe('The merge queue to develop');
  });
});

describe('the details (decision 1245)', () => {
  const card = (name: Moment, pick: Parameters<typeof normalCard>[0]['pick'], over = {}) => {
    const live = at(name);
    const groupWords = Object.fromEntries(
      normalGroups(live).map((g) => [g.key, normalGroupWords(live, g.key)]),
    );
    return normalCard({
      pick,
      live,
      groupWords,
      participants: normalParticipants(live),
      wires: normalWiresDrawn(live).map((w) => wireIn(w, live.merges)),
      thread: null,
      tools: null,
      ...over,
    });
  };

  it("a plan's first paragraph and its sections' names", () => {
    const f = read('merge');
    const said = reportWords(f.texts['feature/hive-reviewer-words']!.text);
    expect(said.lead).toMatch(/^The plan for V114: the running reviewer's words/);
    expect(said.lead).toMatch(/I'm waiting for your OK\.$/);
    expect(said.sections).toBe('What I measured');
    expect(reportWords('Lead.\n\n## A\n\n## B\n\n## C\n\n## D\n\n## E').sections).toBe(
      'A, B, C and 2 more sections',
    );
  });

  it('a plan waiting: its steps, its plan, its hand-offs, its agent; no Review before a commit', () => {
    const f = read('merge');
    const c = card(
      'merge',
      { kind: 'group', key: 'feature/hive-reviewer-words' },
      {
        thread: [
          {
            at: f.texts['feature/hive-reviewer-words']!.at,
            session: 's',
            kind: 'report',
            text: f.texts['feature/hive-reviewer-words']!.text,
          },
        ],
      },
    );
    expect(c.state).toEqual({
      word: 'Plan ready',
      tone: 'you',
      since: '2026-11-19T09:40:33.041Z',
    });
    expect(c.branch).toBe('feature/hive-reviewer-words');
    // What waits is the filled button; each key is its tooltip's.
    expect(c.jumps.map((j) => `${j.label} ${j.keys}${j.next ? ' next' : ''}`)).toEqual([
      'Read Its Plan o next',
      'Open Terminal ↵',
    ]);
    expect(c.sections.map((s) => s.label)).toEqual(['Progress', 'Its plan', 'Hand-offs', 'Agent']);
    const steps = c.sections[0]!;
    expect(
      steps.kind === 'steps' && steps.steps.map((r) => `${r.name} ${r.state} ${r.shown}`),
    ).toEqual(['Plan you true', 'Work todo false', 'Review todo false', 'Merge todo false']);
    const wires = c.sections[2]!;
    expect(wires.kind === 'said' && wires.lines.map((l) => `${l.words}: ${l.about}`)).toEqual([
      'Its plan is ready: Plan to You',
    ]);
    const agent = c.sections[3]!;
    expect(agent.kind === 'facts' && agent.facts.map((x) => x.name)).toEqual([
      'Agent',
      'Model',
      'Effort',
      'Started',
    ]);
  });

  it("an agent at work: its turn's last calls, newest first, with how long each took", () => {
    const f = read('merge');
    const tools: ActivityEntry[] = f.tools['fix/card-moves-hidden-frame']!.flatMap((c, i) => [
      { ...c, session: 's', id: `c${i}`, phase: 'start' as const },
      ...(c.ms !== undefined
        ? [
            {
              tool: c.tool,
              session: 's',
              id: `c${i}`,
              phase: 'end' as const,
              at: new Date(Date.parse(c.at) + c.ms).toISOString(),
            },
          ]
        : []),
    ]);
    const lines = callLines(tools, { worktree: '/work/none' });
    expect(lines).toHaveLength(7);
    expect(lines[0]!.words).toMatch(/^(Ran|Running) /);
    expect(lines[0]!.at! >= lines[1]!.at!).toBe(true);
    const c = card('merge', { kind: 'group', key: 'fix/card-moves-hidden-frame' }, { tools });
    expect(c.sections.map((s) => s.label)).toEqual(['Progress', 'This turn', 'Hand-offs', 'Agent']);
    const steps = c.sections[0]!;
    // Since when is the head's, how many calls the step's: each said once (V119).
    expect(steps.kind === 'steps' && steps.steps.map((s) => s.end)).toEqual([
      'Not asked for',
      '45 calls',
      undefined,
      undefined,
    ]);
    expect(steps.kind === 'steps' && steps.steps.some((s) => 'since' in s)).toBe(false);
    expect(c.sections[1]).not.toHaveProperty('end');
    expect(c.jumps.map((j) => j.label)).toEqual(['Open Terminal', 'Thread']);
  });

  it('a report to review has its Review', () => {
    const c = card('day', { kind: 'group', key: 'fix/failed-merge-hides-workspace' });
    expect(c.jumps.map((j) => `${j.label} ${j.href}`)).toEqual([
      'Review /review/fix%2Ffailed-merge-hides-workspace/',
      'Open Terminal /?branch=fix%2Ffailed-merge-hides-workspace&terminal&from=live',
      'Thread /?branch=fix%2Ffailed-merge-hides-workspace&thread&from=live',
    ]);
    expect(c.jumps[0]!.next).toBe(true);
  });

  it('You: what waits, what is in progress, the hand-offs that reach you', () => {
    const c = card('merge', { kind: 'core' });
    // What waits is a section's, not the head's too (V119).
    expect(c.state).toBeUndefined();
    expect(c.sections.map((s) => s.label)).toEqual(['Waits for you', 'In progress', 'Hand-offs']);
    const [waits, work, wires] = c.sections;
    expect(
      waits?.kind === 'rows' && waits.rows.map((r) => `${r.words}: ${r.end ?? 'since'}`),
    ).toEqual([
      "The Hive running reviewer's words, thinking and calls in a workspace's Run and Thread tabs: since",
    ]);
    expect(work?.kind === 'rows' && work.rows.map((r) => r.words)).toEqual([
      "A Hive workspace's total cost in History",
      'Sidenav cards slide oddly a few seconds after switching Symbiotes in the nexus',
    ]);
    expect(wires?.kind === 'said' && wires.lines.map((l) => l.words)).toEqual([
      'Its plan is ready',
    ]);
    // What is not there is not listed: the head says that nothing waits.
    const nothing = card('several', { kind: 'core' });
    expect(nothing.state).toEqual({ word: 'Nothing waits for you', tone: 'ok' });
    expect(nothing.sections.map((s) => s.label)).toEqual(['In progress', 'Hand-offs']);
  });

  it('the merge queue: what is in it, each row picking its group', () => {
    const c = card('queue', { kind: 'participant', name: 'merge-queue' });
    expect(c.state).toBeUndefined();
    const rows = c.sections[0]!;
    expect(
      rows.kind === 'rows' &&
        rows.rows.map((r) => `${r.words}: ${r.end} ${(r.pick as { kind: string }).kind}`),
    ).toEqual([
      'fix/card-moves-hidden-frame: Checking group',
      'feature/hive-reviewer-words: Queued group',
    ]);
  });

  it('the queue and main with nothing in them: a state, and no empty section (V119)', () => {
    const head = (name: Moment, participant: 'merge-queue' | 'main') => {
      const c = card(name, { kind: 'participant', name: participant });
      return [c.state?.word, ...c.sections.map((s) => s.label)];
    };
    expect(head('several', 'merge-queue')).toEqual(['No merge on record', 'Hand-offs']);
    expect(head('several', 'main')).toEqual(['No merge on record', 'Hand-offs']);
    expect(head('merge', 'main')).toEqual([undefined, 'Merged today', 'Hand-offs']);
  });
});
