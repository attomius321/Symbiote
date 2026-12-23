import type { WorkspaceSummary } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { moves, NOTICE_LENGTH, transitionNotice } from '../src/workspaces/transitions.js';
import { allRows, workspaceGroups } from '../src/workspaces/workspace-groups.js';

// What the status bar says when an agent moves on while the person is elsewhere (V48), and how
// a card moves to its new place.
const summary = (
  branch: string,
  agent: WorkspaceSummary['agent'],
  over = {},
): WorkspaceSummary => ({
  branch,
  title: branch.split('/')[1],
  base: 'a'.repeat(40),
  created: '2026-10-25T10:00:00.000Z',
  planFirst: false,
  brief: 'B',
  worktree: { path: `/w/${branch}`, exists: true },
  tip: 'b'.repeat(40),
  ahead: 0,
  merged: false,
  agent,
  ...over,
});
const rows = (...workspaces: WorkspaceSummary[]) => allRows(workspaceGroups(workspaces, null));
const working = { state: 'working' as const, kind: 'claude' as const };

describe('transitionNotice (V48)', () => {
  it('says once that an agent now waits, what it asks, with a link to it', () => {
    const before = rows(summary('feature/store', working));
    const after = rows(
      summary(
        'feature/store',
        { state: 'needs-you', kind: 'claude', waitingFor: 'question' },
        {
          activity: {
            asks: {
              at: '2026-10-25T10:05:00.000Z',
              session: 's',
              kind: 'asks',
              tool: 'AskUserQuestion',
              questions: [{ question: 'Which store?', options: [] }],
            },
          },
        },
      ),
    );
    expect(transitionNotice(before, after, null)).toEqual({
      text: 'store waits for you: Asks: Which store?',
      href: '/?branch=feature%2Fstore',
    });
    // The same read again: nothing new to say.
    expect(transitionNotice(after, after, null)).toBeNull();
  });

  it('says that an agent finished once its change is checked, not before (V120)', () => {
    const checking = rows(
      summary('feature/store', { state: 'checking', kind: 'claude' }, { ahead: 2 }),
    );
    expect(transitionNotice(rows(summary('feature/store', working)), checking, null)).toBeNull();
    const ready = rows(summary('feature/store', { state: 'ready', kind: 'claude' }, { ahead: 2 }));
    expect(transitionNotice(checking, ready, null)?.text).toBe('store finished: Ready for review');
  });

  it('says a long, many-line ask on one short line: the bar stays one line high', () => {
    // The screenshot of 2026-11-15: a permission to run a 2 KB heredoc made the bar 11 lines.
    const command = `cat > $CLAUDE_JOB_DIR/tmp/gen.mjs <<'EOF'\n${"import { x } from 'node:fs';\n".repeat(60)}EOF`;
    const before = rows(summary('feature/store', working));
    const after = rows(
      summary(
        'feature/store',
        { state: 'needs-you', kind: 'claude', waitingFor: 'permission' },
        {
          activity: {
            asks: {
              at: '2026-10-25T10:05:00.000Z',
              session: 's',
              kind: 'asks',
              tool: 'Bash',
              input: JSON.stringify({ command }),
            },
          },
        },
      ),
    );
    const notice = transitionNotice(before, after, null);
    expect(notice?.href).toBe('/?branch=feature%2Fstore');
    expect(notice?.text).toBe(
      "store waits for you: Permission to run cat > $CLAUDE_JOB_DIR/tmp/gen.mjs <<'EOF'…",
    );
    // A failure's long error too: one line, at most NOTICE_LENGTH characters.
    const failed = rows(
      summary('feature/a', { state: 'failed', kind: 'codex', error: 'x '.repeat(300) }),
    );
    const said = transitionNotice(rows(summary('feature/a', working)), failed, null)?.text ?? '';
    expect(said).not.toContain('\n');
    expect(said.length).toBeLessThanOrEqual(NOTICE_LENGTH);
    expect(said.endsWith('…')).toBe(true);
  });

  it('says an agent finished, or failed', () => {
    const before = rows(summary('feature/a', working), summary('feature/b', working));
    const after = rows(
      summary('feature/a', { state: 'ready', kind: 'claude' }, { ahead: 2 }),
      summary('feature/b', working),
    );
    expect(transitionNotice(before, after, null)?.text).toBe('a finished: Ready for review');
    const failed = rows(summary('feature/a', { state: 'failed', kind: 'codex', error: '401' }));
    expect(transitionNotice(rows(summary('feature/a', working)), failed, null)).toEqual({
      text: 'a stopped: Its agent failed: 401',
      href: '/?branch=feature%2Fa',
    });
  });

  it('says Hive landed a workspace, or stopped it; nothing between (HV4)', () => {
    const ready = { state: 'ready' as const, kind: 'claude' as const };
    const hive = { round: 1, rounds: 3 };
    const checking = rows(
      summary('feature/h', ready, { ahead: 2, hive: { ...hive, step: 'checking' } }),
    );
    expect(checking[0]?.next.group).toBe('hive');
    const landing = rows(
      summary('feature/h', ready, { ahead: 2, hive: { ...hive, step: 'landing' } }),
    );
    expect(transitionNotice(checking, landing, null)).toBeNull();
    const landed = rows(
      summary('feature/h', ready, {
        ahead: 2,
        merged: true,
        hive: {
          ...hive,
          step: 'landed',
          landing: {
            round: 1,
            at: 'a'.repeat(40),
            into: 'main',
            entry: 'm1',
            queued: '',
            outcome: 'landed',
            pushed: { ok: true, remote: 'origin' },
          },
        },
      }),
    );
    expect(transitionNotice(landing, landed, null)?.text).toBe('h: Landed in main, pushed');
    const stuck = rows(
      summary('feature/h', ready, {
        ahead: 2,
        hive: { ...hive, step: 'stuck', note: 'could not land in main 3 times: a.ts' },
      }),
    );
    expect(transitionNotice(landing, stuck, null)?.text).toBe(
      'h stopped: could not land in main 3 times: a.ts',
    );
  });

  it('nothing on the first read, for the workspace on screen, for a new one, or a stop asked', () => {
    const after = rows(summary('feature/a', { state: 'needs-you', kind: 'claude' }));
    expect(transitionNotice(null, after, null)).toBeNull();
    expect(transitionNotice(rows(summary('feature/a', working)), after, 'feature/a')).toBeNull();
    expect(transitionNotice([], after, null)).toBeNull();
    // Stopped by the person: they know.
    const stopped = rows(summary('feature/a', { state: 'stopped', kind: 'claude' }));
    expect(transitionNotice(rows(summary('feature/a', working)), stopped, null)).toBeNull();
  });

  it('several at once: the first, and how many more', () => {
    const before = rows(summary('feature/a', working), summary('feature/b', working));
    const after = rows(
      summary('feature/a', { state: 'needs-you', kind: 'claude', waitingFor: 'permission prompt' }),
      summary('feature/b', { state: 'needs-you', kind: 'claude', interrupted: true }),
    );
    expect(transitionNotice(before, after, null)?.text).toBe(
      'a waits for you: Waiting: permission prompt (and 1 more)',
    );
  });
});

describe('moves (V48)', () => {
  /** Places by key: each `[key, top, group]`, in the cards' order. */
  const places = (...cards: [string, number, string?][]) =>
    new Map(cards.map(([key, top, group = 'working']) => [key, { top, group }]));

  it('how far each card that stayed moved; a new card enters; one that did not move, nothing', () => {
    const before = places(['a', 0], ['b', 64], ['c', 128]);
    const after = places(['b', 0], ['a', 64], ['c', 128], ['d', 192]);
    expect(moves(before, after)).toEqual([
      { key: 'b', dy: 64 },
      { key: 'a', dy: -64 },
      { key: 'd', enter: true },
    ]);
    // The first layout: nothing moves, nothing enters.
    expect(moves(null, after)).toEqual([]);
  });

  it('the same cards in the same groups and order: nothing slides, whatever their tops (fix/card-moves-hidden-frame)', () => {
    const before = places(['a', 0], ['b', 64, 'you'], ['c', 128, 'you']);
    // A wider or narrower sidenav, another text size, a card a line longer: tops only.
    expect(moves(before, places(['a', 0], ['b', 88, 'you'], ['c', 152, 'you']))).toEqual([]);
    expect(moves(before, places(['a', 0], ['b', 0, 'you'], ['c', 0, 'you']))).toEqual([]);
  });

  it("a card that changed group slides, though the cards' order is the same", () => {
    // The last Working card is the first waiting for you: same order, another group.
    const before = places(['a', 0], ['b', 64], ['c', 160, 'you']);
    const after = places(['a', 0], ['b', 96, 'you'], ['c', 160, 'you']);
    expect(moves(before, after)).toEqual([{ key: 'b', dy: -32 }]);
  });

  it('a card that went: the ones under it slide up', () => {
    const before = places(['a', 0], ['b', 64], ['c', 128]);
    expect(moves(before, places(['a', 0], ['c', 64]))).toEqual([{ key: 'c', dy: 64 }]);
  });
});
