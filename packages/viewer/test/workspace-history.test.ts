import type { FinishedWorkspace } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { MergedRow } from '../src/overview/normal-overview.js';
import {
  byDay,
  costWords,
  historyLine,
  historyView,
  kindsOf,
  matching,
  mergedAs,
  mergedWeek,
  outcomeText,
  outcomeWord,
  spanWords,
  withHistoryView,
} from '../src/workspaces/history.js';

const row = (over: Partial<FinishedWorkspace> & { branch: string }): FinishedWorkspace => ({
  brief: `# Feature: ${over.branch}\n\n## Goal\nDo it.\n`,
  created: '2026-10-27T18:00:00.000Z',
  finished: '2026-10-27T20:00:00.000Z',
  planFirst: true,
  outcome: 'merged',
  into: 'main',
  ...over,
});

/** The merges the week's read has, as the Overview lists them. */
const merge = (over: Partial<MergedRow> & { at: string }): MergedRow => ({
  sha: '3c1e0f2aa',
  title: 'Something',
  into: 'main',
  ...over,
});
const local = (time: string) => new Date(time).toISOString();
const NOW = new Date('2026-12-16T15:00:00').getTime();

describe('what became of a finished workspace (V77, V119)', () => {
  const merged = row({ branch: 'a', finished: local('2026-12-16T13:20:00') });
  const kept = row({ ...merged, outcome: 'kept', into: undefined });
  const gone = row({ ...merged, outcome: 'gone', into: undefined });
  const answered = row({ ...merged, outcome: 'answered', into: undefined });

  it('in a row: merged and when, answered, its branch kept, or not merged', () => {
    const at = merge({ branch: 'a', at: local('2026-12-16T13:14:00') });
    expect(outcomeWord(merged, at)).toBe('Merged 13:14');
    // Cleaned up another day, which is the row's day: the merge's own is said.
    expect(outcomeWord(merged, merge({ branch: 'a', at: local('2026-12-14T18:00:00') }))).toBe(
      'Merged 14 Dec',
    );
    expect(outcomeWord(merged, undefined)).toBe('Merged');
    expect(outcomeWord(kept, undefined)).toBe('Branch kept');
    expect(outcomeWord(gone, undefined)).toBe('Not merged');
    expect(outcomeWord(answered, undefined)).toBe('Answered');
  });

  it('in a sentence: into what, when and as which commit, else when it was cleaned up', () => {
    const at = merge({ branch: 'a', at: local('2026-12-16T13:14:00') });
    expect(outcomeText(merged, at, NOW)).toBe('Merged into main at 13:14 as 3c1e0f2');
    expect(outcomeText(merged, undefined, NOW)).toBe('Merged into main. Finished at 13:20');
    expect(outcomeText(row({ ...merged, into: undefined }), undefined, NOW)).toBe(
      'Merged. Finished at 13:20',
    );
    const before = { finished: local('2026-12-15T09:12:00') };
    expect(outcomeText({ ...kept, ...before }, undefined, NOW)).toBe(
      'Its branch is kept. Finished yesterday at 09:12',
    );
    expect(outcomeText({ ...gone, ...before }, undefined, NOW)).toBe(
      'Not merged. Finished yesterday at 09:12',
    );
    // Hive's look-only task (decision 1375): it had nothing to merge.
    expect(outcomeText({ ...answered, ...before }, undefined, NOW)).toBe(
      'Answered, with no commit. Finished yesterday at 09:12',
    );
  });

  it("finds its merge among the week's: into its branch, the last before it was cleaned up", () => {
    const first = merge({ branch: 'a', at: local('2026-12-14T10:00:00'), sha: '1' });
    const last = merge({ branch: 'a', at: local('2026-12-16T13:14:00'), sha: '2' });
    const others = [
      merge({ branch: 'a', at: local('2026-12-16T13:15:00'), sha: '3', into: 'release' }),
      merge({ branch: 'b', at: local('2026-12-16T13:16:00'), sha: '4' }),
      // The same name used again, after this one was cleaned up.
      merge({ branch: 'a', at: local('2026-12-16T14:30:00'), sha: '5' }),
    ];
    expect(mergedAs(merged, [first, last, ...others])).toBe(last);
    expect(mergedAs(merged, others)).toBeUndefined();
    expect(mergedAs(gone, [first, last])).toBeUndefined();
  });
});

describe('spanWords (V119)', () => {
  it('says how long, in words', () => {
    const minutes = (n: number) => spanWords(n * 60_000);
    expect(minutes(0.5)).toBe('under a minute');
    expect(minutes(1)).toBe('1 minute');
    expect(minutes(48)).toBe('48 minutes');
    expect(minutes(60)).toBe('1 hour');
    expect(minutes(130)).toBe('2 hours 10 minutes');
    expect(minutes(26 * 60 + 5)).toBe('1 day 2 hours');
    expect(minutes(24 * 60)).toBe('1 day');
    expect(minutes(3 * 24 * 60 + 300)).toBe('3 days');
  });

  it('says nothing of a time that cannot be read, or of a clean-up before the start', () => {
    expect(spanWords(NaN)).toBe('');
    expect(spanWords(-1)).toBe('');
  });
});

describe("the toolbar's line (V119, decision 1267)", () => {
  const started = { a: local('2026-12-16T12:00:00'), b: local('2026-12-15T10:00:00') };

  it('counts the finished workspaces', () => {
    expect(historyLine(6, null)).toBe('6 finished workspaces');
    expect(historyLine(1, null)).toBe('1 finished workspace');
    expect(historyLine(1200, null)).toBe('1,200 finished workspaces');
    // A week without a merge: nothing to say of it.
    expect(historyLine(6, { count: 0, medianMs: null })).toBe('6 finished workspaces');
  });

  it('says what was merged this week, and how long after its start', () => {
    expect(historyLine(6, { count: 8, medianMs: 42 * 60_000 })).toBe(
      '6 finished workspaces. 8 branches merged this week, typically 42 minutes after their start',
    );
    expect(historyLine(6, { count: 1, medianMs: 42 * 60_000 })).toBe(
      '6 finished workspaces. 1 branch merged this week, 42 minutes after its start',
    );
    expect(historyLine(6, { count: 2, medianMs: null })).toBe(
      '6 finished workspaces. 2 branches merged this week',
    );
  });

  it('counts the week by the calendar, and takes the median of the ones whose start is known', () => {
    const merged = [
      merge({ branch: 'old', at: local('2026-12-09T23:00:00') }),
      merge({ branch: 'a', at: local('2026-12-16T12:40:00') }),
      merge({ branch: 'b', at: local('2026-12-15T12:00:00') }),
      merge({ at: local('2026-12-10T00:10:00') }),
    ];
    expect(mergedWeek(merged, started, NOW)).toEqual({ count: 3, medianMs: 80 * 60_000 });
    expect(mergedWeek([], started, NOW)).toEqual({ count: 0, medianMs: null });
  });
});

describe('matching (V77)', () => {
  const rows = [
    row({ branch: 'feature/done-workspace', title: 'done workspace', kind: 'feature' }),
    row({
      branch: 'fix/scout-effort',
      title: 'Scout effort',
      kind: 'fix',
      brief: '# Fix: Scout effort\n\n## What happens\nScout starts at the wrong LEVEL.\n',
    }),
    row({ branch: 'spike/old' }),
  ];
  const branches = (found: FinishedWorkspace[]) => found.map((w) => w.branch);

  it('keeps every row without a search or a kind', () => {
    expect(branches(matching(rows, '', null))).toEqual(branches(rows));
    expect(branches(matching(rows, '   ', null))).toEqual(branches(rows));
  });

  it('keeps the rows with every word of the search in their title, branch or brief', () => {
    expect(branches(matching(rows, 'Workspace', null))).toEqual(['feature/done-workspace']);
    expect(branches(matching(rows, 'scout level', null))).toEqual(['fix/scout-effort']);
    expect(branches(matching(rows, 'spike/', null))).toEqual(['spike/old']);
    expect(branches(matching(rows, 'scout workspace', null))).toEqual([]);
  });

  it('keeps one kind; a row without a kind is in none', () => {
    expect(branches(matching(rows, '', 'fix'))).toEqual(['fix/scout-effort']);
    expect(branches(matching(rows, 'done', 'fix'))).toEqual([]);
  });

  it('offers the kinds the rows have, in the start page order', () => {
    expect(kindsOf(rows)).toEqual(['feature', 'fix']);
    expect(kindsOf([])).toEqual([]);
  });
});

describe('byDay (V77)', () => {
  const now = new Date('2026-10-29T15:00:00');
  const at = (local: string) => new Date(local).toISOString();

  it('groups the rows by the day they finished, newest first: today, yesterday, then dates', () => {
    const rows = [
      row({ branch: 'c', finished: at('2026-10-29T09:00:00') }),
      row({ branch: 'b', finished: at('2026-10-28T23:30:00') }),
      row({ branch: 'a', finished: at('2026-10-28T08:00:00') }),
      row({ branch: 'z', finished: at('2026-10-20T08:00:00') }),
      row({ branch: 'y', finished: at('2025-12-31T08:00:00') }),
    ];
    const days = byDay(rows, now);
    // In English whatever the browser's language, as every word here is; some ICUs put a comma in.
    expect(days.map((d) => [d.label.replace(',', ''), d.rows.map((r) => r.branch)])).toEqual([
      ['Today', ['c']],
      ['Yesterday', ['b', 'a']],
      ['Tuesday 20 October', ['z']],
      ['Wednesday 31 December 2025', ['y']],
    ]);
    expect(new Set(days.map((d) => d.key)).size).toBe(days.length);
  });
});

describe("History's tab in the address (V77; Thread first since V111)", () => {
  it("reads the tab, Thread without one or for Activity's old address", () => {
    expect(historyView('?branch=x')).toBe('thread');
    expect(historyView('?branch=x&activity')).toBe('thread');
    expect(historyView('?branch=x&brief')).toBe('brief');
    expect(historyView('?branch=x&thread')).toBe('thread');
    expect(historyView('?branch=x&changes')).toBe('changes');
    expect(historyView('?branch=x&terminal')).toBe('thread');
  });

  it('writes the tab after the branch, Thread as none', () => {
    expect(withHistoryView('/workspace-history?branch=feature%2Fx', 'brief')).toBe(
      '/workspace-history?branch=feature%2Fx&brief',
    );
    expect(withHistoryView('/workspace-history?branch=feature%2Fx&brief', 'thread')).toBe(
      '/workspace-history?branch=feature%2Fx',
    );
    expect(withHistoryView('/workspace-history?branch=x&thread', 'changes')).toBe(
      '/workspace-history?branch=x&changes',
    );
  });
});

describe("costWords: a Hive workspace's cost (V113, decision 1200)", () => {
  it('says the total when every part is known, the split in the tooltip', () => {
    expect(
      costWords({ writer: 9.041, reviews: 3.3, reviewed: 3, unpriced: 0 }, 'Claude Code'),
    ).toEqual({
      total: '$12.34',
      tip: 'Cost $12.34\nWriter (Claude Code) $9.04\n3 reviews $3.30\nAt list prices',
    });
    expect(costWords({ writer: 2, reviews: 0, reviewed: 0, unpriced: 0 })).toEqual({
      total: '$2.00',
      tip: 'Cost $2.00\nWriter $2.00\nNo review\nAt list prices',
    });
  });

  it('says a lower bound and names what is not known, never $0', () => {
    expect(
      costWords({ writerUnknown: 'unread', reviews: 3.3, reviewed: 1, unpriced: 0 }, 'Claude Code'),
    ).toEqual({
      total: '≥ $3.30',
      tip: 'Cost ≥ $3.30\nWriter (Claude Code) not known: its transcripts could not be read\n1 review $3.30\nAt list prices',
    });
    expect(
      costWords({ writerUnknown: 'codex', reviews: 0.4, reviewed: 1, unpriced: 0 }, 'Codex'),
    ).toEqual({
      total: '≥ $0.40',
      tip: 'Cost ≥ $0.40\nWriter (Codex) not known: Codex counts no dollars\n1 review $0.40\nAt list prices',
    });
    expect(costWords({ writer: 5, reviews: 1.2, reviewed: 1, unpriced: 2 })).toEqual({
      total: '≥ $6.20',
      tip: 'Cost ≥ $6.20\nWriter $5.00\n1 review $1.20, 2 more not known\nAt list prices',
    });
  });

  it('says the cost is not known when no part is', () => {
    expect(costWords({ writerUnknown: 'unread', reviews: 0, reviewed: 0, unpriced: 1 })).toEqual({
      total: 'cost ?',
      tip: 'Cost not known\nWriter not known: its transcripts could not be read\n1 review not known\nAt list prices',
    });
    expect(costWords({ writerUnknown: 'codex', reviews: 0, reviewed: 0, unpriced: 0 }).total).toBe(
      'cost ?',
    );
  });
});
