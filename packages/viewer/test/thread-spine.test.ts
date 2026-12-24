// The Thread's spine (V111, decisions 1131–1137): the conversation open — every message, whoever
// sent it, drawn as Markdown by the one safe renderer — and the work between two messages folded
// to a line of what it did; a background task's end in the phase at its time.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lexer } from 'marked';
import { describe, expect, it } from 'vitest';
import type {
  ActivityEntry,
  PromptFrom,
  ThreadEntry,
  WorkspaceAgentState,
  WorkspaceCommit,
  WorkspaceSummary,
} from '@symbiote/core';
import { activityEvents } from '../src/workspaces/activity/events.js';
import { activityGroups } from '../src/workspaces/activity/groups.js';
import type { ActivityGroup } from '../src/workspaces/activity/group-parts.js';
import { foldParts, spineRows, type SpineRow } from '../src/workspaces/activity/spine.js';
import { MessageRow } from '../src/workspaces/activity/SpineRows.js';
import { MARKDOWN_OPTIONS } from '../src/ui/markdown.js';
import { viewOfSearch } from '../src/workspaces/tab-address.js';
import { historyView, withHistoryView } from '../src/workspaces/history.js';

const W = '/home/ada/app.worktrees/feature-x';
const at = (s: number) => new Date(Date.UTC(2026, 10, 16, 9, 0, s)).toISOString();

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

const entry = (s: number, rest: Record<string, unknown>): ThreadEntry =>
  ({ at: at(s), session: 's1', ...rest }) as ThreadEntry;
const said = (s: number, text: string, from?: PromptFrom) =>
  entry(s, { kind: 'prompt', text, ...(from ? { from } : {}) });
const report = (s: number, text: string) => entry(s, { kind: 'report', text });

/** A call's two lines: its start at `s`, its end 500 ms later. */
function call(
  id: string,
  s: number,
  tool: string,
  subject: string,
  { end = {}, start = {} }: { end?: Partial<ActivityEntry>; start?: Partial<ActivityEntry> } = {},
): ActivityEntry[] {
  const head = { session: 's1', id, tool, subject };
  return [
    { at: at(s), ...head, phase: 'start', ...start },
    { at: new Date(Date.parse(at(s)) + 500).toISOString(), ...head, phase: 'end', ms: 500, ...end },
  ];
}
const bash = (id: string, s: number, command: string, over: Parameters<typeof call>[4] = {}) =>
  call(id, s, 'Bash', command, { ...over, start: { input: command, ...over.start } });
const commit = (sha: string, s: number, subject: string): WorkspaceCommit => ({
  sha,
  subject,
  author: 'Ada',
  date: at(s),
});

const done: WorkspaceAgentState = { state: 'done', kind: 'claude' };

function groupsOf(
  entries: ThreadEntry[],
  tools: ActivityEntry[] = [],
  commits: WorkspaceCommit[] = [],
  agent: WorkspaceAgentState = done,
): ActivityGroup[] {
  const w = workspace(agent);
  const events = activityEvents(w, { entries, recorded: true }, tools, commits);
  return activityGroups(events, { agent, worktree: W, nucleusName: 'Alpha Ceph' });
}

/** A row in a word: a message by its sender, a fold by its line, a mark by its title. */
const said_ = (row: SpineRow) =>
  row.kind === 'message'
    ? `message ${row.group.sender ?? ''}`
    : row.kind === 'work'
      ? `work ${row.parts.map((p) => (p.joined ? `(${p.text})` : p.text)).join(' · ')}`
      : `mark ${row.group.title}`;

const notification = (summary: string, more: Record<string, string> = {}) =>
  [
    '<task-notification>',
    '<task-id>b1</task-id>',
    ...Object.entries(more).map(([tag, value]) => `<${tag}>${value}</${tag}>`),
    `<summary>${summary}</summary>`,
    '</task-notification>',
  ].join('\n');

describe('the spine: every message, whoever sent it (decision 1133)', () => {
  const entries = [
    entry(1, { kind: 'start', source: 'startup' }),
    said(
      2,
      'You are starting a new feature.\n\n# Feature: Greet in **bold**\n\n## Goal\n- one',
      'start',
    ),
    report(3, '## Plan\n- **a**'),
    said(4, '**Go**, as recommended', 'person'),
    said(5, 'Symbiote ran the check:\n- `pnpm check` **failed**', 'hive'),
    said(6, 'From the person:\n1. merge main', 'nucleus'),
    said(7, 'Symbiote merged **abc1234**', 'merger'),
    said(8, 'Changes requested:\n- rename `x`', 'verdict'),
    entry(9, {
      kind: 'asks',
      tool: 'AskUserQuestion',
      questions: [{ question: 'Use **Redis**?', options: ['Yes', 'No'] }],
    }),
    said(10, '<pasted_content id="p1">\n**FAIL** a.test.ts\n</pasted_content>\nfix it'),
  ];

  it('each is a message with its sender and its whole text', () => {
    const rows = spineRows(groupsOf(entries));
    const messages = rows.flatMap((r) => (r.kind === 'message' ? [r.group] : []));
    expect(messages.map((g) => [g.sender, g.side])).toEqual([
      ['Symbiote’s prompt', 'brief'],
      ['Claude Code', 'agent'],
      ['You', 'person'],
      ['Hive', 'symbiote'],
      ['Alpha Ceph', 'symbiote'],
      ['Symbiote', 'symbiote'],
      ['Your verdict', 'person'],
      ['Claude Code', 'agent'],
      ['You', 'person'],
    ]);
    expect(messages[4]?.text).toBe('From the person:\n1. merge main');
    // Pasted text: its words, not its tags.
    expect(messages[8]?.text).toBe('**FAIL** a.test.ts\n\nfix it');
    // The brief folded to its first heading.
    expect(messages[0]?.summary).toBe('Feature: Greet in **bold**');
  });

  it('each is drawn as Markdown by the one renderer, whoever sent it', () => {
    const lex = (text: string) => lexer(text, MARKDOWN_OPTIONS);
    const groups = spineRows(groupsOf(entries)).flatMap((r) =>
      r.kind === 'message' ? [r.group] : [],
    );
    const html = (group: ActivityGroup, open = false) =>
      renderToStaticMarkup(
        createElement(MessageRow, { group, plan: false, open, onToggle: () => {}, lexer: lex }),
      );
    // The brief: one line, its heading's words drawn too, until opened; then Markdown.
    expect(html(groups[0]!)).not.toContain('<h3>');
    expect(html(groups[0]!)).toContain('Feature: Greet in <strong>bold</strong>');
    expect(html(groups[0]!, true)).toContain('<h3>Feature: Greet in <strong>bold</strong></h3>');
    expect(html(groups[1]!)).toContain('<h4>Plan</h4>');
    expect(html(groups[2]!)).toContain('<strong>Go</strong>, as recommended');
    expect(html(groups[3]!)).toContain('<li><code>pnpm check</code> <strong>failed</strong></li>');
    expect(html(groups[4]!)).toContain('<ol><li>merge main</li></ol>');
    expect(html(groups[5]!)).toContain('<strong>abc1234</strong>');
    expect(html(groups[6]!)).toContain('<li>rename <code>x</code></li>');
    expect(html(groups[7]!)).toContain('Use <strong>Redis</strong>?');
    expect(html(groups[8]!)).toContain('<strong>FAIL</strong> a.test.ts');
    for (const group of groups) expect(html(group, true)).not.toMatch(/\*\*|^#/m);
  });

  it("keeps anyone's Markdown safe: HTML as text, no script link, no image loaded", () => {
    const hostile =
      'Hi <script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[run](javascript:alert(1)) ![x](https://e.com/x.png) [ok](https://e.com)';
    const lex = (text: string) => lexer(text, MARKDOWN_OPTIONS);
    for (const from of ['person', 'hive', 'nucleus', 'merger', 'verdict', 'check'] as const) {
      const group = spineRows(groupsOf([said(2, 'Go', 'start'), said(3, hostile, from)])).flatMap(
        (r) => (r.kind === 'message' ? [r.group] : []),
      )[1]!;
      const html = renderToStaticMarkup(
        createElement(MessageRow, {
          group,
          plan: false,
          open: true,
          onToggle: () => {},
          lexer: lex,
        }),
      );
      expect(html).not.toContain('<script');
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).not.toContain('href="javascript:');
      expect(html).toContain('<p>run <a href="https://e.com/x.png"');
      expect(html).not.toContain('<img');
      expect(html).toContain('<a href="https://e.com/x.png"');
      expect(html).toContain('<a href="https://e.com"');
    }
  });

  it('marks the plan that waits: the newest report, only while it waits', () => {
    const groups = groupsOf([said(2, 'Go', 'start'), report(3, 'A'), report(5, 'The plan')]);
    const plans = (plan: boolean) =>
      spineRows(groups, plan).flatMap((r) =>
        r.kind === 'message' && r.plan ? [r.group.text] : [],
      );
    expect(plans(true)).toEqual(['The plan']);
    expect(plans(false)).toEqual([]);
  });
});

describe('the spine: the work between two messages folds (decision 1134)', () => {
  it('one fold per stretch of work, none between two messages; marks alone stay marks', () => {
    const tools = [
      ...call('r1', 11, 'Read', 'src/a.ts'),
      ...call('r2', 12, 'Read', 'src/b.ts'),
      ...call('r3', 13, 'Read', 'src/a.ts'),
      ...call('e1', 14, 'Edit', 'src/a.ts', { end: { added: 3, removed: 1 } }),
      ...call('e2', 15, 'Write', 'src/c.ts'),
      ...bash('t1', 16, 'pnpm test', { end: { failed: true, exit: 1 } }),
      ...call('e3', 17, 'Edit', 'src/a.ts'),
      ...bash('t2', 18, 'pnpm test'),
      ...bash('c1', 19, 'git commit -m "Greet"'),
    ];
    const rows = spineRows(
      groupsOf(
        [
          entry(1, { kind: 'start', source: 'startup' }),
          said(2, 'Go', 'start'),
          said(3, 'And quickly', 'person'),
          entry(10, { kind: 'start', source: 'resume' }),
          report(30, 'Done'),
          entry(31, { kind: 'start', source: 'resume' }),
          said(32, 'Thanks', 'person'),
          entry(33, { kind: 'end', reason: 'other' }),
        ],
        tools,
        [commit('c0ffee1', 19, 'Greet')],
      ),
    );
    expect(rows.map(said_)).toEqual([
      'mark Workspace made from main at abcdef1',
      'mark Claude Code started',
      'message Symbiote’s prompt',
      'message You',
      'work Explored 2 files · edited 2 files · ran tests 2× · (1 failed) · 1 commit',
      'message Claude Code',
      'mark Continued',
      'message You',
      'mark Its session ended',
    ]);
    const fold = rows[4] as Extract<SpineRow, { kind: 'work' }>;
    // The session's mark inside it, with its phases; its span from first to last.
    expect(fold.groups[0]?.title).toBe('Continued');
    expect(fold.start).toBe(at(10));
  });

  it('counts only what was recorded: times where the record names no files', () => {
    const groups = groupsOf(
      [said(2, 'Go', 'start'), report(30, 'Done')],
      [
        ...bash('b1', 11, 'cat src/a.ts', { start: { about: 'Read a' } }),
        ...bash('b2', 12, 'rg greet src'),
        ...bash('b3', 13, "sed -i 's/a/b/' src/a.ts"),
        ...call('w1', 14, 'WebFetch', 'https://example.com'),
        ...call('i1', 15, 'Read', 'shots/a.png'),
        ...call('x1', 16, 'ToolSearch', 'select:Read'),
      ],
    );
    const fold = spineRows(groups).find((r) => r.kind === 'work') as Extract<
      SpineRow,
      { kind: 'work' }
    >;
    // A page fetched is a look, as Activity classes it for a workspace's agent.
    expect(fold.parts.map((p) => p.text)).toEqual([
      'Explored 3×',
      'edited 1×',
      'looked at 1 screenshot',
    ]);
    expect(foldParts([])).toEqual([{ text: 'Ran 0 tools' }]);
  });

  it("a Confirm, an error or a failed end stands on the spine; Nucleus's answer is a message", () => {
    const groups: ActivityGroup[] = [
      {
        key: 'm',
        kind: 'message',
        milestone: true,
        title: 'You: a',
        status: 'done',
        failures: 0,
        events: [],
        sender: 'You',
        side: 'person',
        text: 'a',
      },
      {
        key: 'c',
        kind: 'confirm',
        milestone: true,
        title: 'Confirm: start x',
        status: 'done',
        failures: 0,
        events: [],
      },
      {
        key: 'e',
        kind: 'error',
        milestone: true,
        title: 'Error: x',
        status: 'failed',
        failures: 0,
        events: [],
      },
      {
        key: 'f',
        kind: 'end',
        milestone: true,
        title: 'Failed: x',
        status: 'failed',
        failures: 0,
        events: [],
      },
      {
        key: 's',
        kind: 'end',
        milestone: false,
        title: 'Its session ended',
        status: 'done',
        failures: 0,
        events: [],
      },
    ];
    expect(spineRows(groups).map((r) => [r.kind, r.key])).toEqual([
      ['message', 'm'],
      ['mark', 'c'],
      ['mark', 'e'],
      ['mark', 'f'],
      ['mark', 's'],
    ]);
  });
});

describe("a background task's end in its phase (decision 1135)", () => {
  const task = (s: number, summary: string, call?: string, status = 'completed') =>
    said(s, notification(summary, { ...(call ? { 'tool-use-id': call } : {}), status }));

  it('joins the phase it starts, never splits a fold, and is said in words', () => {
    const groups = groupsOf(
      [
        said(2, 'Go', 'start'),
        task(
          14,
          'Background command "pnpm test:e2e &gt; e2e.log 2&gt;&amp;1" completed (exit code 0)',
          'b1',
        ),
        report(30, 'Done'),
      ],
      [
        ...bash('b1', 11, 'pnpm test:e2e > e2e.log 2>&1', {
          start: { about: 'Run the e2e suite' },
          end: { background: true },
        }),
        ...call('r1', 15, 'Read', 'src/a.ts'),
        ...call('r2', 16, 'Read', 'src/b.ts'),
        ...call('r3', 17, 'Read', 'src/c.ts'),
        ...call('e1', 18, 'Edit', 'src/a.ts'),
      ],
    );
    const rows = spineRows(groups);
    expect(rows.map((r) => r.kind)).toEqual(['mark', 'message', 'work', 'message']);
    const fold = rows[2] as Extract<SpineRow, { kind: 'work' }>;
    const holding = fold.groups.find((g) => g.events.some((e) => e.kind === 'prompt'));
    // The phase after it: the exploring it started.
    expect(holding?.kind).toBe('explore');
    expect(holding?.events.map((e) => e.kind)).toEqual(['prompt', 'call', 'call', 'call']);
    expect(holding?.start).toBe(at(14));
  });

  it("after the stretch's last call it joins the phase before; a failed one is said in its fold", () => {
    const groups = groupsOf(
      [
        said(2, 'Go', 'start'),
        task(20, 'Background command "Run e2e" failed with exit code 1', 'b1', 'failed'),
        report(30, 'Done'),
      ],
      [...call('r1', 11, 'Read', 'src/a.ts')],
    );
    const fold = spineRows(groups).find((r) => r.kind === 'work') as Extract<
      SpineRow,
      { kind: 'work' }
    >;
    expect(fold.groups.at(-1)?.events.map((e) => e.kind)).toEqual(['call', 'prompt']);
    expect(fold.parts.at(-1)).toEqual({ text: '1 background task failed', tone: 'error' });
  });

  it('with no work beside it, it is a row of its own, titled in words', () => {
    const groups = groupsOf([
      said(2, 'Go', 'start'),
      report(3, 'Waiting for e2e'),
      task(9, 'Background command "cd /w &amp;&amp; pnpm test:e2e" completed (exit code 0)'),
      report(10, 'It passed'),
    ]);
    const rows = spineRows(groups);
    expect(rows.map(said_).slice(2)).toEqual([
      'message Claude Code',
      'mark Background command',
      'message Claude Code',
    ]);
  });

  it("a subagent's hand-back is work too, not the person's message", () => {
    const groups = groupsOf(
      [
        said(2, 'Go', 'start'),
        said(12, '<agent-message from="a1"> Found it.', 'subagent'),
        report(30, 'Done'),
      ],
      [...call('r1', 11, 'Read', 'src/a.ts'), ...call('r2', 13, 'Read', 'src/b.ts')],
    );
    expect(spineRows(groups).map((r) => r.kind)).toEqual(['mark', 'message', 'work', 'message']);
  });
});

describe('one tab: its addresses (decisions 1131–1132)', () => {
  it("opens Thread for today's &thread and &activity", () => {
    expect(viewOfSearch('?branch=x&thread')).toBe('thread');
    expect(viewOfSearch('?branch=x&activity')).toBe('thread');
  });

  it("History's tabs: Thread first, Activity's address opening it", () => {
    expect(historyView('?branch=x')).toBe('thread');
    expect(historyView('?branch=x&activity')).toBe('thread');
    expect(historyView('?branch=x&thread')).toBe('thread');
    expect(historyView('?branch=x&brief')).toBe('brief');
    expect(withHistoryView('/workspace-history?branch=x&activity', 'brief')).toBe(
      '/workspace-history?branch=x&brief',
    );
    expect(withHistoryView('/workspace-history?branch=x&brief', 'thread')).toBe(
      '/workspace-history?branch=x',
    );
  });
});
