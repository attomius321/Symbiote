// V119: an issue's row and the toolbar's line in words, the workspace an issue has, and the brief a
// workspace started from an issue begins with.
import type { Issue, IssueSummary, MergeEntry, WorkspaceSummary } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { issueWorkspaces } from '../src/issues/classification.js';
import { shownMarkdown } from '../src/issues/issue-text.js';
import {
  begunDraft,
  briefOrigin,
  draftIsFrom,
  issueDraft,
  issueOrigin,
  workspaceWords,
} from '../src/issues/issue-workspace.js';
import { afterName, commentCount, listTime, pageLine, whenWords } from '../src/issues/issues.js';
import { workspaceNext } from '../src/workspaces/workspace-next.js';

const NOW = new Date('2026-12-22T14:30:00').getTime();
/** A local time as the forge says it. */
const at = (local: string) => new Date(local).toISOString();

const issue: Issue = {
  forge: 'github',
  number: 44,
  title: 'Let support refund a single line',
  url: 'https://github.com/acme/storefront/issues/44',
  state: 'open',
  labels: [],
  author: { login: 'noor' },
  comments: 3,
  created: at('2026-12-21T09:00:00'),
  updated: at('2026-12-21T16:00:00'),
  body: 'Support can refund a whole order or nothing.',
  thread: [],
  moreComments: 0,
};

describe("a row's time (V119)", () => {
  it('says the time today, then yesterday, the day of the week, the date', () => {
    const said = (local: string) => listTime(at(local), NOW);
    expect(said('2026-12-22T10:12:00')).toBe('10:12');
    expect(said('2026-12-22T00:00:00')).toBe('00:00');
    expect(said('2026-12-21T23:59:00')).toBe('Yesterday');
    expect(said('2026-12-20T08:00:00')).toBe('Sunday');
    expect(said('2026-12-16T08:00:00')).toBe('Wednesday');
    // A week ago has today's name: its date.
    expect(said('2026-12-15T23:00:00')).toBe('15 Dec');
    expect(said('2025-12-12T08:00:00')).toBe('12 Dec 2025');
  });

  it('says it inside a sentence', () => {
    const said = (local: string) => `opened ${whenWords(at(local), NOW)}`;
    expect(said('2026-12-22T10:12:00')).toBe('opened today at 10:12');
    expect(said('2026-12-21T10:12:00')).toBe('opened yesterday');
    expect(said('2026-12-18T10:12:00')).toBe('opened on Friday');
    expect(said('2026-12-12T10:12:00')).toBe('opened on 12 Dec');
  });

  it('says it after a name, as a comment’s', () => {
    const said = (local: string) => afterName(at(local), NOW);
    expect(said('2026-12-22T09:05:00')).toBe('09:05');
    expect(said('2026-12-21T10:12:00')).toBe('yesterday');
    expect(said('2026-12-18T10:12:00')).toBe('Friday');
  });
});

describe("the toolbar's line (V119)", () => {
  const source = {
    forge: { kind: 'github', host: 'github.com', project: 'acme/storefront' },
    token: true,
  } as const;
  const line = (over: Partial<Parameters<typeof pageLine>[0]> = {}) =>
    pageLine({ source, shown: 7, more: false, state: 'open', search: '', queue: null, ...over });

  it('says how many there are and where they are from', () => {
    expect(line()).toBe('7 open, from GitHub');
    expect(line({ state: 'closed', shown: 1 })).toBe('1 closed, from GitHub');
    expect(line({ state: 'all', shown: 1 })).toBe('1 issue, from GitHub');
    expect(line({ state: 'all', shown: 12 })).toBe('12 issues, from GitHub');
    expect(line({ source: { ...source, forge: { ...source.forge, kind: 'gitlab' } } })).toBe(
      '7 open, from GitLab',
    );
  });

  it('never says a page is all of them', () => {
    expect(line({ shown: 30, more: true })).toBe('More than 30 open, from GitHub');
  });

  it('says what a search found, and the queue', () => {
    expect(line({ shown: 3, search: ' cart ' })).toBe(
      '3 open with “cart” in the title, from GitHub',
    );
    expect(line({ shown: 3, search: 'cart', state: 'all' })).toBe(
      '3 issues with “cart” in the title, from GitHub',
    );
    expect(line({ queue: 2 })).toBe('2 in the queue, from GitHub');
  });

  it('names the project when there is no count, and nothing before it is known', () => {
    expect(line({ shown: null })).toBe('acme/storefront on GitHub');
    expect(line({ source: null })).toBeUndefined();
    expect(line({ source: { token: false } })).toBeUndefined();
  });

  it('counts comments', () => {
    expect([0, 1, 3].map(commentCount)).toEqual(['No comments', '1 comment', '3 comments']);
  });
});

const workspace = (over: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  branch: 'feature/refund-a-line',
  title: 'Refund a single line',
  base: 'a'.repeat(40),
  from: 'main',
  created: at('2026-12-22T09:00:00'),
  planFirst: true,
  brief: '# Feature: Refund a single line\n',
  worktree: { path: '/work/refund', exists: true },
  tip: 'b'.repeat(40),
  ahead: 0,
  merged: false,
  agent: { state: 'working', kind: 'claude', id: 'x' },
  ...over,
});

describe("an issue's workspace in words (V119)", () => {
  const words = (over: Partial<WorkspaceSummary> = {}, merge?: Partial<MergeEntry>) => {
    const one = workspace(over);
    const said = workspaceWords(
      { workspace: one, next: workspaceNext(one, undefined) },
      merge as MergeEntry | undefined,
    );
    return `${said.tone}: ${said.words}`;
  };

  it('says whose turn it is', () => {
    expect(words()).toBe('run: is at work');
    expect(words({ agent: { state: 'plan-ready', kind: 'claude' } })).toBe('you: has a plan');
    expect(words({ agent: { state: 'needs-you', kind: 'claude' } })).toBe('you: waits for you');
    expect(
      words({
        agent: { state: 'needs-you', kind: 'claude' },
        activity: {
          since: at('2026-12-22T09:30:00'),
          asks: { questions: [{ question: 'Taxed?', options: [] }] },
        } as unknown as NonNullable<WorkspaceSummary['activity']>,
      }),
    ).toBe('you: asks a question');
    expect(words({ agent: { state: 'done', kind: 'claude' }, ahead: 3 })).toBe(
      'you: is ready to review',
    );
    expect(words({ agent: { state: 'stopped', kind: 'claude' } })).toBe('idle: stopped');
    expect(words({ agent: { state: 'failed', kind: 'claude' } })).toBe('error: failed');
    expect(words({ merged: true })).toBe('ok: is merged');
  });

  it('says its merge first', () => {
    const done = { agent: { state: 'done', kind: 'claude' } as const, ahead: 1 };
    expect(words(done, { state: 'checking' })).toBe('run: is merging');
    expect(words(done, { state: 'queued' })).toBe('run: waits to merge');
    expect(words(done, { state: 'needs-you' })).toBe('you: needs you to merge');
    expect(words(done, { state: 'ready' })).toBe('you: is ready to land');
    expect(words(done, { state: 'failed' })).toBe('error: did not merge');
  });

  it('leaves out a merge its agent has gone past', () => {
    const more = { agent: { state: 'working', kind: 'claude' } as const, ahead: 1 };
    expect(words(more, { state: 'landed' })).toBe('run: is at work');
    expect(words(more, { state: 'failed' })).toBe('run: is at work');
    expect(words({ ...more, agent: { state: 'done', kind: 'claude' } }, { state: 'landed' })).toBe(
      'you: is ready to review',
    );
  });

  it("says Hive's step", () => {
    const hive = (step: string) =>
      words({
        hive: { step, round: 1, rounds: 3 } as unknown as NonNullable<WorkspaceSummary['hive']>,
      });
    expect(hive('writing')).toBe('run: is at work');
    expect(hive('checking')).toBe('run: is being checked');
    expect(hive('reviewing')).toBe('run: is being reviewed');
    expect(hive('landing')).toBe('run: is landing');
    expect(hive('stuck')).toBe('error: stopped');
    expect(hive('landed')).toBe('ok: landed');
    expect(hive('answered')).toBe('ok: has its answer');
  });
});

describe('a workspace started from an issue (V119)', () => {
  const forge = { kind: 'github', host: 'github.com', project: 'acme/storefront' } as const;

  it('names the issue in its brief, which links the two', () => {
    expect(issueOrigin(issue)).toBe(
      'From issue #44 (https://github.com/acme/storefront/issues/44).',
    );
    const brief = `# Feature: Refund a line\n\n## Goal\nText.\n\n## Notes\n${issueOrigin(issue)}\n`;
    expect(briefOrigin(brief)).toEqual({ number: 44, url: issue.url });
    expect(briefOrigin('See issue #44 (https://github.com/acme/storefront/issues/44).')).toBeNull();
    const started = workspace({ brief });
    expect(issueWorkspaces([started], forge).get(44)).toBe(started);
    // Another project's, and one that only mentions it, are not this one's.
    expect(issueWorkspaces([started], { ...forge, project: 'acme/shop' }).size).toBe(0);
    expect(issueWorkspaces([started], { ...forge, host: 'git.example' }).size).toBe(0);
    expect(issueWorkspaces([workspace()], forge).size).toBe(0);
  });

  it('begins the brief with the issue: its title, its text, where it came from', () => {
    expect(issueDraft(issue, null)).toEqual({
      kind: 'feature',
      title: 'Let support refund a single line',
      main: 'Support can refund a whole order or nothing.',
      more: { notes: 'From issue #44 (https://github.com/acme/storefront/issues/44).' },
      branch: null,
      documents: [],
    });
    const bug = { ...issue, labels: [{ name: 'Bug: cart' }] };
    expect(issueDraft(bug, null).kind).toBe('fix');
    expect(issueDraft({ ...issue, labels: [{ name: 'debugger' }] }, null).kind).toBe('feature');
  });

  it("keeps the last start's choices of agent and model", () => {
    const run = { agent: 'codex', planFirst: false };
    expect(issueDraft(issue, { kind: 'chore', run }).run).toEqual(run);
  });

  it('says when a brief is begun already, and when it is this issue’s', () => {
    expect(begunDraft(null)).toBeNull();
    expect(begunDraft({ kind: 'fix' })).toBeNull();
    expect(begunDraft({ kind: 'fix', title: ' ', main: '', more: {}, documents: [] })).toBeNull();
    expect(begunDraft({ kind: 'fix', title: 'Save a cart for later' })).toBe(
      'Save a cart for later',
    );
    expect(begunDraft({ kind: 'fix', title: '', main: 'Something.' })).toBe('');
    expect(begunDraft({ kind: 'fix', documents: [{ id: 'x', name: 'a.png' }] })).toBe('');
    const draft = issueDraft(issue, null);
    expect(draftIsFrom(draft, issue)).toBe(true);
    expect(draftIsFrom(draft, { ...issue, number: 4, url: issue.url.replace('44', '4') })).toBe(
      false,
    );
    expect(draftIsFrom({ kind: 'fix', title: 'x' }, issue)).toBe(false);
  });
});

describe("an issue's text in a brief (V119)", () => {
  it('leaves out what the forge does not show, and keeps code as written', () => {
    expect(
      shownMarkdown(
        [
          '<!-- Please fill in the template -->',
          'Steps<!-- hidden -->: run\u200b it.',
          '<script>steal()</script>',
          '',
          '```html',
          '<!-- kept -->',
          '```',
          '',
          '',
          'And `<!-- this -->` too.',
        ].join('\n'),
      ),
    ).toBe(
      [
        'Steps: run it.',
        '',
        '```html',
        '<!-- kept -->',
        '```',
        '',
        'And `<!-- this -->` too.',
      ].join('\n'),
    );
  });

  it('has its images as links and no tags, as the page shows it', () => {
    expect(
      shownMarkdown(
        [
          'One<br>two <b onclick="steal()">bold</b> <img src="https://x.example/p.png" alt="the cart">',
          '',
          '<details><summary>Logs</summary>',
          '',
          '```',
          'Error: <b>boom</b>',
          '```',
          '</details>',
          '',
          'See <https://example.com/a?b=1> or `Array<string>`.',
        ].join('\n'),
      ),
    ).toBe(
      [
        'One',
        'two bold [the cart](https://x.example/p.png)',
        '',
        'Logs',
        '',
        '```',
        'Error: <b>boom</b>',
        '```',
        '',
        'See https://example.com/a?b=1 or `Array<string>`.',
      ].join('\n'),
    );
  });
});

const summary: IssueSummary = issue;
it('reads a row as it reads an issue', () => {
  expect(listTime(summary.updated, NOW)).toBe('Yesterday');
});
