import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LiveStation, WorkspaceSummary } from '@symbiote/core';
import { moment, type LiveMoment } from '../e2e/live-data.js';
import { routeHover } from '../src/live/live-hand-offs.js';
import { stationHover } from '../src/live/live-hover.js';
import { liveGroups } from '../src/live/live-groups.js';
import { END_NAMES, groupWords } from '../src/live/live-words.js';

// Live's hover card (V112d, decision 1176; V119): a step's sign and name, what it says now or how it
// ended, a check's commands, from what the parts carry, read for nothing; a route's hand-offs,
// newest first, with their ends — what the words on a wire, folded to their icon, say.

const zone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'UTC';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const I13 = 'fix/13-clock-of-a-negative-span';
const FIX1 = 'fix/1-parse-1h-30m-throws-a-2';

const wordsOf = (m: LiveMoment, workspace: WorkspaceSummary, now = Date.parse(m.at)) => {
  const group = liveGroups([workspace], m.reviews, m.hive, now).find(
    (g) => g.key === workspace.branch,
  )!;
  return groupWords({ group, workspace, merges: m.merges, now });
};
const workspaceOf = (m: LiveMoment, branch: string) =>
  m.workspaces.workspaces.find((w) => w.branch === branch)!;

/** The hover card over `station` of `workspace` at `m`. */
const over = (
  m: LiveMoment,
  workspace: WorkspaceSummary,
  station: LiveStation,
  now = Date.parse(m.at),
) => stationHover({ workspace, words: wordsOf(m, workspace, now), station, now });

describe('a step', () => {
  it('the review at work: its clock, what the reviewer does (HV13b, 15:17:24)', () => {
    const m = moment('hv13b-151724');
    const workspace = workspaceOf(m, I13);
    expect(over(m, workspace, 'review')).toEqual({
      head: 'Review',
      state: 'now',
      since: '2026-11-15T15:17:14.002Z',
      sub: 'Reviewing the change',
      lines: [],
    });
    // Its last call, once the log said one (decision 697).
    const doing = {
      ...workspace,
      hive: { ...workspace.hive!, live: { ...workspace.hive!.live!, doing: 'Bash: npm test' } },
    } as WorkspaceSummary;
    expect(over(m, doing, 'review').sub).toBe('Running npm test');
  });

  it('the check: its commands while it runs, each with its time; once ended, how it ended', () => {
    const m = moment('hv13b-151724');
    const workspace = workspaceOf(m, I13);
    expect(over(m, workspace, 'check')).toEqual({
      head: 'Check',
      state: 'done',
      sub: 'Passed in 0.16 s',
      lines: [],
    });
    const now = Date.parse('2026-11-02T19:48:10Z');
    const checking = {
      ...workspace,
      hive: {
        ...workspace.hive!,
        step: 'checking',
        live: {
          kind: 'check',
          started: '2026-11-02T19:46:55Z',
          commands: ['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm build', 'pnpm test:e2e'],
          step: 1,
          since: '2026-11-02T19:46:55.1Z',
          done: [{ ok: true, ms: 100 }],
          expected: { ms: 442_000, steps: [100, 120_000, 60_000, 260_000] },
        },
      },
    } as WorkspaceSummary;
    const running = over(m, checking, 'check', now);
    expect(running).toMatchObject({
      head: 'Check',
      state: 'now',
      since: '2026-11-02T19:46:55Z',
      sub: '2 of 4',
    });
    expect(running.lines.map((l) => [l.mark, l.words, l.end?.words])).toEqual([
      ['passed', 'pnpm install --frozen-lockfile', '0.10 s'],
      ['running', 'pnpm check', '1:14 of ~2 min'],
      ['waiting', 'pnpm build', '~1 min'],
      ['waiting', 'pnpm test:e2e', '~4 min'],
    ]);
  });

  it('the writer: what it runs now, else its last report; its model', () => {
    const m = moment('hv12-131145');
    const workspace = {
      ...workspaceOf(m, FIX1),
      activity: {
        since: '2026-11-14T13:11:45.3Z',
        doing: { tool: 'Bash', subject: 'git merge main' },
      },
    } as WorkspaceSummary;
    expect(over(m, workspace, 'write')).toEqual({
      head: 'Write',
      state: 'now',
      since: '2026-11-14T13:11:45.3Z',
      sub: 'Sonnet, medium effort. Running git merge main',
      lines: [],
    });
    const reported = {
      ...workspace,
      activity: {
        report: { at: '2026-11-14T13:11:14Z', text: 'Committed 1a34b71: parse() accepts spaces' },
      },
    } as WorkspaceSummary;
    expect(over(m, reported, 'write').lines).toEqual([
      {
        at: '2026-11-14T13:11:14Z',
        words: 'Committed 1a34b71: parse() accepts spaces',
        quote: true,
      },
    ]);
  });

  it('the landing and the request say their state', () => {
    const conflict = moment('hv12-131145');
    expect(over(conflict, workspaceOf(conflict, FIX1), 'land')).toEqual({
      head: 'Land',
      state: 'bad',
      sub: 'Conflicts with main: src/index.js, test/durations.test.js',
      lines: [],
    });
    const waits = moment('hv12-130240');
    const one = workspaceOf(waits, 'fix/1-parse-1h-30m-throws-a');
    expect(over(waits, one, 'request')).toEqual({
      head: 'Request',
      state: 'you',
      sub: 'Merge pull request #9',
      lines: [{ words: 'Symbiote’s review: not posted yet' }],
    });
  });

  it('a step to come, and one of a group that forms', () => {
    const m = moment('hv13b-151724');
    expect(over(m, workspaceOf(m, I13), 'land')).toEqual({
      head: 'Land',
      state: 'todo',
      sub: 'To come',
      lines: [],
    });
    expect(stationHover({ station: 'write', now: 0 })).toEqual({
      head: 'Write',
      state: 'todo',
      sub: 'To come',
      lines: [],
    });
  });
});

describe('a route', () => {
  it('its hand-offs newest first, with their ends; its group', () => {
    const m = moment('hv12-131145');
    const wires = m.hive.wires.filter(
      (w) => w.group?.branch === FIX1 && (w.from === 'check' || w.to === 'check'),
    );
    const card = routeHover(
      wires.map((w) => w.id),
      wires,
      END_NAMES,
    );
    // Each line has its sign: the head needs none.
    expect(card).toMatchObject({ head: 'Check to Hive', sub: FIX1 });
    expect(card).not.toHaveProperty('icon');
    expect(card!.lines.map((l) => [l.words, l.about])).toEqual([
      ['Check passed', undefined],
      // The other way than the head's.
      [wires[0]!.words, 'Hive to Check'],
    ]);
  });

  it('on the spine, between two participants; what holds counts since when', () => {
    const wire = {
      id: 'q',
      kind: 'queued',
      from: 'merge-queue' as const,
      to: 'main' as const,
      tone: 'run' as const,
      icon: 'merge' as const,
      words: 'Merging into main',
      at: '2026-11-02T19:47:00Z',
      holds: true as const,
    };
    expect(routeHover(['q'], [wire], END_NAMES)).toEqual({
      head: 'The merge queue to main',
      since: '2026-11-02T19:47:00Z',
      lines: [{ at: '2026-11-02T19:47:00Z', icon: 'merge', words: 'Merging into main' }],
    });
  });
});
