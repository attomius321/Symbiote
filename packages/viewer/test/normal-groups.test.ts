// Normal mode's Live (V117c): which workspaces are groups, each station's state and fact, the
// group's line, the participants' words, the head's figures and the You disc (decisions 1241–1243),
// at the design's five real moments (`test/fixtures/normal-live/`, made by its `make.mjs` from
// V117b's reader over V117b's records).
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
  normalFigures,
  normalGroups,
  normalGroupWords,
  normalParticipants,
  normalWiresDrawn,
  startedAt,
  type NormalLiveIn,
} from '../src/normal-live/normal-groups.js';
import { normalCard, reportWords, turnCalls } from '../src/normal-live/normal-card.js';
import { wireIn } from '../src/normal-live/normal-live-words.js';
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

/** Each station as `<state> <fact>`, a running clock as `+`. */
const stations = (input: NormalLiveIn, branch: string) => {
  const words = normalGroupWords(input, branch);
  return (['plan', 'work', 'review', 'merge'] as const).map((s) => {
    const st = words.stations[s]!;
    return `${st.state} ${st.fact ?? ''}${st.since ? ' +' : ''}`.trim();
  });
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

describe('the stations and the line', () => {
  it('at 09:41: merging, at work, a plan waiting (proof a-4)', () => {
    const m = at('merge');
    expect(stations(m, 'feature/history-hive-cost')).toEqual([
      'done OK',
      'done 2 commits',
      'done approved',
      'now install --frozen-lockfile +',
    ]);
    expect(stations(m, 'fix/card-moves-hidden-frame')).toEqual([
      'off none',
      'now 45 calls +',
      'todo later',
      'todo queue',
    ]);
    expect(stations(m, 'feature/hive-reviewer-words')).toEqual([
      'you ready +',
      'todo Opus · High',
      'todo later',
      'todo queue',
    ]);
    const plan = normalGroupWords(m, 'feature/hive-reviewer-words');
    expect(plan.status).toEqual({ word: 'Plan ready', tone: 'you' });
    expect(plan.look).toBe('you');
    expect(plan.acting).toBe('plan');
    expect(plan.live).toEqual({
      who: 'You',
      words: 'read its plan, then OK or say what to change',
      tone: 'you',
      since: '2026-11-19T09:40:33.041Z',
    });
    expect(plan.sub).toBe(
      `started ${startedAt('2026-11-19T09:37:02.005Z')} by Nucleus · Opus · High`,
    );
    const merging = normalGroupWords(m, 'feature/history-hive-cost');
    expect(merging.status).toEqual({ word: 'Merging', tone: 'run' });
    expect(merging.acting).toBe('merge');
    expect(merging.live).toMatchObject({
      who: 'Merge queue',
      words: 'pnpm install --frozen-lockfile · step 1 of 4',
      tone: 'run',
    });
    const work = normalGroupWords(m, 'fix/card-moves-hidden-frame');
    expect(work.status).toEqual({ word: 'Working', tone: 'run' });
    expect(work.acting).toBe('work');
    expect(work.live).toMatchObject({ who: 'Agent', tone: 'run' });
    expect(work.look).toBeUndefined();
  });

  it('Plan is dashed (off) when the workspace did not plan first; written while its brief turns', () => {
    const n = at('nucleus');
    // Plan first, its brief's turn: the plan is being written.
    expect(stations(n, 'feature/hive-reviewer-words')[0]).toBe('now writing it +');
    expect(normalGroupWords(n, 'feature/hive-reviewer-words').acting).toBe('plan');
    // Not plan first: Plan has nothing, whatever the turn.
    expect(stations(n, 'fix/card-moves-hidden-frame')[0]).toBe('off none');
    expect(stations(n, 'fix/card-moves-hidden-frame')[1]).toMatch(/^now \d+ calls \+$/);
  });

  it('at 12:36: one checking after its conflict, one queued 2nd (proof a-5)', () => {
    const q = at('queue');
    expect(stations(q, 'fix/card-moves-hidden-frame')).toEqual([
      'off none',
      'done 3 commits',
      'done approved',
      'now install --frozen-lockfile +',
    ]);
    expect(stations(q, 'feature/hive-reviewer-words')[3]).toBe('now queued 2nd +');
    const queued = normalGroupWords(q, 'feature/hive-reviewer-words');
    expect(queued.status).toEqual({ word: 'Queued 2nd', tone: 'run' });
    expect(queued.live).toMatchObject({
      who: 'Merge queue',
      words: 'waits for fix/card-moves-hidden-frame',
    });
  });

  it('on 3 November: a report to review, a plan to read (proof a-2)', () => {
    const d = at('day');
    expect(stations(d, 'fix/failed-merge-hides-workspace')).toEqual([
      'done OK',
      'done 2 commits',
      'you yours +',
      'todo queue',
    ]);
    const report = normalGroupWords(d, 'fix/failed-merge-hides-workspace');
    expect(report.status).toEqual({ word: 'To review', tone: 'you' });
    expect(report.live).toMatchObject({ who: 'You', words: 'review its commits' });
    expect(stations(d, 'fix/overview-fits-the-page')[0]).toBe('you ready +');
  });
});

describe('the report-or-done gap (decision 1243)', () => {
  it('a report whose agent is done is not a wait: no wire, no Review for you', () => {
    const d = at('day');
    expect(normalWiresDrawn(d).map((w) => `${w.group} ${w.kind}`)).toEqual([
      'fix/failed-merge-hides-workspace report',
      'fix/overview-fits-the-page plan',
    ]);
    const done = at('day', {
      workspaces: d.workspaces.map((w) =>
        w.branch === 'fix/failed-merge-hides-workspace'
          ? { ...w, agent: { ...w.agent, state: 'done' } }
          : w,
      ),
    });
    expect(normalWiresDrawn(done).map((w) => `${w.group} ${w.kind}`)).toEqual([
      'fix/overview-fits-the-page plan',
    ]);
    const words = normalGroupWords(done, 'fix/failed-merge-hides-workspace');
    expect(words.stations.review?.state).toBe('todo');
    expect(words.status).toEqual({ word: 'Idle', tone: 'idle' });
    expect(normalFigures(done).yourTurn).toBe(1);
  });
});

describe('the participants and the figures (decision 1242)', () => {
  it('each moment: Working, Your turn, Merging', () => {
    const figures = (['several', 'day', 'nucleus', 'merge', 'queue'] as const).map((n) =>
      normalFigures(at(n)),
    );
    expect(figures).toEqual([
      { working: 5, yourTurn: 0, merging: 0 },
      { working: 3, yourTurn: 2, merging: 0 },
      { working: 3, yourTurn: 0, merging: 0 },
      { working: 1, yourTurn: 1, merging: 1 },
      { working: 0, yourTurn: 0, merging: 2 },
    ]);
  });

  it('You: what waits for you, lit while anything does', () => {
    expect(normalParticipants(at('merge')).you).toEqual({
      name: 'You',
      lines: ['1 waits for you'],
    });
    expect(normalParticipants(at('day')).you).toEqual({ name: 'You', lines: ['2 wait for you'] });
    expect(normalParticipants(at('queue')).you).toEqual({ name: 'You', lines: ['nothing waits'] });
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
    expect(normalFigures(asked).yourTurn).toBe(2);
    expect(normalParticipants(asked).nucleus.lines).toEqual(['asks you to confirm']);
  });

  it("the merge queue, main and the merger's agent", () => {
    const several = normalParticipants(at('several'));
    expect(several['merge-queue'].lines).toEqual(['not kept for this day']);
    expect(several.main.lines).toEqual(['merges not kept']);
    const merge = normalParticipants(at('merge'));
    expect(merge['merge-queue'].lines).toEqual(['1 merging']);
    expect(merge.main).toMatchObject({ name: 'main', lines: ['2 landed today'], stars: 2 });
    const queue = normalParticipants(at('queue'));
    expect(queue['merge-queue'].lines).toEqual(['2 merging']);
    expect(queue.merger.lines).toEqual(['resolved docs/PLAN.md']);
    expect(normalParticipants(at('nucleus')).nucleus.lines).toEqual(['in a turn']);
    expect(normalParticipants(at('merge')).nucleus.lines).toEqual(['answered']);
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
      'merge → merge-queue: pnpm install --frozen-lockfile (run, check)',
      'merge-queue → main: merging (run, merge)',
      'plan → you: plan ready (you, plan)',
    ]);
    expect(wireIn(m.normal!.wires[2]!, m.merges).group).toEqual({
      branch: 'feature/hive-reviewer-words',
    });
    const q = at('queue');
    expect(q.normal!.wires.map((w) => wireIn(w, q.merges).words)).toEqual([
      'pnpm install --frozen-lockfile',
      'merging',
      'conflict resolved',
      'queued 2nd',
    ]);
  });
});

describe('the details card (decision 1245, option A)', () => {
  const card = (name: Moment, pick: Parameters<typeof normalCard>[0]['pick'], over = {}) => {
    const live = at(name);
    const groupWords = Object.fromEntries(
      normalGroups(live).map((g) => [g.key, normalGroupWords(live, g.key)]),
    );
    return normalCard({
      pick,
      live,
      groupWords,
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
    expect(said.sections).toMatch(/^What I measured/);
    expect(reportWords('Lead.\n\n## A\n\n## B\n\n## C\n\n## D\n\n## E').sections).toBe(
      'A · B · C · 2 more sections',
    );
  });

  it('a plan waiting: its loop, its plan, its wires; no Review before a commit', () => {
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
    expect(c.head).toEqual({
      word: 'Plan ready',
      tone: 'you',
      more: 'waits',
      since: '2026-11-19T09:40:33.041Z',
    });
    expect(c.branch).toBe('feature/hive-reviewer-words');
    expect(c.facts.at(-1)).toBe('plan first');
    expect(c.jumps.map((j) => `${j.label} ${j.key}`)).toEqual(['Terminal ↵', 'Its plan o']);
    expect(c.sections.map((s) => s.label)).toEqual(['Its loop', 'Its plan', 'On the wires']);
    const loop = c.sections[0]!;
    expect(loop.kind === 'loop' && loop.rows.map((r) => `${r.name} ${r.state} ${r.shown}`)).toEqual(
      ['Plan you true', 'Work todo false', 'Review todo false', 'Merge todo false'],
    );
    const wires = c.sections[2]!;
    expect(wires.kind === 'said' && wires.lines.map((l) => `${l.words} ${l.ends}`)).toEqual([
      'plan ready Plan → You',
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
    const lines = turnCalls(tools);
    expect(lines).toHaveLength(7);
    expect(lines[0]!.tool).toBe('Bash');
    expect(lines[0]!.at! >= lines[1]!.at!).toBe(true);
    const c = card('merge', { kind: 'group', key: 'fix/card-moves-hidden-frame' }, { tools });
    expect(c.sections.map((s) => s.label)).toEqual(['Its loop', 'Its turn', 'On the wires']);
    const loop = c.sections[0]!;
    expect(loop.kind === 'loop' && loop.rows[0]!.fact).toBe('none: it did not plan first');
    expect(c.jumps.map((j) => j.label)).toEqual(['Terminal', 'Thread']);
  });

  it('a report to review has its Review jump', () => {
    const c = card('day', { kind: 'group', key: 'fix/failed-merge-hides-workspace' });
    expect(c.jumps.map((j) => `${j.label} ${j.href}`)).toEqual([
      'Terminal /?branch=fix%2Ffailed-merge-hides-workspace&terminal&from=live',
      'Review /review/fix%2Ffailed-merge-hides-workspace/',
      'Thread /?branch=fix%2Ffailed-merge-hides-workspace&thread&from=live',
    ]);
  });

  it('You: what waits, who works, the wires that reach you', () => {
    const c = card('merge', { kind: 'core' });
    expect(c.head).toMatchObject({ word: 'Your turn', tone: 'you', more: '1 waits for you' });
    const [waits, work, wires] = c.sections;
    expect(waits?.kind === 'rows' && waits.rows.map((r) => r.words)).toEqual([
      "Plan ready: The Hive running reviewer's words, thinking and calls in a workspace's Run and Thread tabs",
    ]);
    expect(work?.kind === 'rows' && work.rows.map((r) => r.words)).toEqual([
      "Merging: A Hive workspace's total cost in History",
      'Working: Sidenav cards slide oddly a few seconds after switching Symbiotes in the nexus',
    ]);
    expect(wires?.kind === 'said' && wires.lines.map((l) => l.words)).toEqual(['plan ready']);
  });

  it('the merge queue: what is in it, each row picking its group', () => {
    const c = card('queue', { kind: 'participant', name: 'merge-queue' });
    const rows = c.sections[0]!;
    expect(rows.kind === 'rows' && rows.rows.map((r) => `${r.words} ${r.pick?.kind}`)).toEqual([
      'fix/card-moves-hidden-frame: checking group',
      'feature/hive-reviewer-words: queued group',
    ]);
  });
});
