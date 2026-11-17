import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { WorkspaceSummary } from '@symbiote/core';
import { moment, type LiveMoment } from '../e2e/live-data.js';
import { routeHover, stationHover } from '../src/live/live-hover.js';
import { liveGroups } from '../src/live/live-groups.js';
import { groupWords } from '../src/live/live-words.js';

// Live's hover card (V112d, decision 1176): a station's last output from what the parts carry, read
// for nothing; a route's wires, newest first, with their ends — what a chip folded to its icon or
// moved along its row away from its wire says.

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

describe('a station', () => {
  it('the reviewer at work: its round, its clock, what it runs (HV13b, 15:17:24)', () => {
    const m = moment('hv13b-151724');
    const workspace = workspaceOf(m, I13);
    const card = stationHover({
      workspace,
      words: wordsOf(m, workspace),
      station: 'review',
      now: Date.parse(m.at),
    });
    expect(card).toEqual({
      head: 'Reviewer · round 1',
      station: 'review',
      tone: 'run',
      since: '2026-11-15T15:17:14.002Z',
      lines: [{ words: 'The reviewer reads the change', end: { words: 'running', tone: 'run' } }],
    });
    // Its last call, once the log said one (decision 697).
    const doing = {
      ...workspace,
      hive: { ...workspace.hive!, live: { ...workspace.hive!.live!, doing: 'Bash: npm test' } },
    } as WorkspaceSummary;
    const said = stationHover({
      workspace: doing,
      words: wordsOf(m, doing),
      station: 'review',
      now: Date.parse(m.at),
    });
    expect(said.lines).toEqual([
      { words: 'Bash: npm test', end: { words: 'running', tone: 'run' } },
    ]);
  });

  it('the check: its commands while it runs, each with its time; once ended, how it ended', () => {
    const m = moment('hv13b-151724');
    const workspace = workspaceOf(m, I13);
    const ended = stationHover({
      workspace,
      words: wordsOf(m, workspace),
      station: 'check',
      now: Date.parse(m.at),
    });
    expect(ended).toMatchObject({ head: 'Check · on 97ea058', tone: 'ok' });
    expect(ended.lines).toEqual([
      { mark: 'passed', words: 'passed', end: { words: '0.16 s', tone: 'ok' } },
    ]);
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
    const running = stationHover({
      workspace: checking,
      words: wordsOf(m, checking, now),
      station: 'check',
      now,
    });
    expect(running).toMatchObject({
      head: 'Check · on 97ea058',
      tone: 'run',
      since: '2026-11-02T19:46:55Z',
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
    const card = stationHover({
      workspace,
      words: wordsOf(m, workspace),
      station: 'write',
      now: Date.parse(m.at),
    });
    expect(card).toMatchObject({
      head: 'Writer · Claude Code',
      station: 'write',
      sub: 'Sonnet · medium',
      since: '2026-11-14T13:11:45.3Z',
    });
    expect(card.lines).toEqual([
      { words: 'Running git merge main', end: { words: 'running', tone: 'run' } },
    ]);
    const reported = {
      ...workspace,
      activity: {
        report: { at: '2026-11-14T13:11:14Z', text: 'Committed 1a34b71: parse() accepts spaces' },
      },
    } as WorkspaceSummary;
    const after = stationHover({
      workspace: reported,
      words: wordsOf(m, reported),
      station: 'write',
      now: Date.parse(m.at),
    });
    expect(after.lines).toEqual([
      { at: '13:11:14', words: 'Committed 1a34b71: parse() accepts spaces', quote: true },
    ]);
  });

  it('the landing and the request say their state', () => {
    const conflict = moment('hv12-131145');
    const fix = workspaceOf(conflict, FIX1);
    const land = stationHover({
      workspace: fix,
      words: wordsOf(conflict, fix),
      station: 'land',
      now: Date.parse(conflict.at),
    });
    expect(land).toMatchObject({ head: 'Land · main', tone: 'fail' });
    expect(land.lines).toEqual([
      {
        at: '13:11:43',
        words: 'Conflicts with main: src/index.js, test/durations.test.js',
        end: { words: 'conflict', tone: 'fail' },
      },
    ]);
    const waits = moment('hv12-130240');
    const one = workspaceOf(waits, 'fix/1-parse-1h-30m-throws-a');
    const request = stationHover({
      workspace: one,
      words: wordsOf(waits, one),
      station: 'request',
      now: Date.parse(waits.at),
    });
    expect(request).toMatchObject({ head: '#9 on GitHub', tone: 'you' });
    expect(request.lines[0]).toEqual({ words: 'Open: waiting for your merge' });
  });
});

describe('a route', () => {
  it('its wires newest first, with their ends; its group', () => {
    const m = moment('hv12-131145');
    const wires = m.hive.wires.filter(
      (w) => w.group?.branch === FIX1 && (w.from === 'check' || w.to === 'check'),
    );
    const card = routeHover(
      {
        kind: 'station',
        group: FIX1,
        station: 'check',
        ends: ['check', 'hive'],
        wires: wires.map((w) => w.id),
      },
      wires,
    );
    expect(card).toEqual({
      head: 'Check — Hive',
      sub: FIX1,
      icon: wires[1]!.icon,
      tone: 'ok',
      lines: [
        {
          at: '13:11:17',
          words: 'Check passed',
          icon: wires[1]!.icon,
          tone: 'ok',
          ends: 'Check → Hive',
        },
        {
          at: '13:11:17',
          words: 'Check started · 1a34b71',
          icon: wires[0]!.icon,
          tone: 'run',
          ends: 'Hive → Check',
        },
      ],
    });
  });

  it('on the spine, between two participants; a relation that holds says so', () => {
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
    expect(
      routeHover({ kind: 'spine', ends: ['merge-queue', 'main'], wires: ['q'] }, [wire]),
    ).toEqual({
      head: 'Merge queue — main',
      icon: 'merge',
      tone: 'run',
      lines: [
        {
          at: '19:47:00',
          words: 'Merging into main',
          icon: 'merge',
          tone: 'run',
          ends: 'Merge queue → main',
          end: { words: 'holds', tone: 'run' },
        },
      ],
    });
  });
});
