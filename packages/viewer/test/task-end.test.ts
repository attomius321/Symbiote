// A background task's end (V111, decision 1135): Claude Code's `<task-notification>` read into
// its call, how it ended and its subject, every value with its HTML entities decoded; said in
// words: the command's own description first, never the raw summary.
import { describe, expect, it } from 'vitest';
import {
  decodeEntities,
  taskEnd,
  taskOutcome,
  taskWords,
} from '../src/workspaces/activity/task-end.js';

/** A notification as Claude Code gives it, its summary written as it writes it (entities kept). */
const notification = (summary: string, more: Record<string, string> = {}) =>
  [
    '<task-notification>',
    '<task-id>b1</task-id>',
    ...Object.entries(more).map(([tag, value]) => `<${tag}>${value}</${tag}>`),
    `<summary>${summary}</summary>`,
    '</task-notification>',
  ].join('\n');

describe('decodeEntities', () => {
  it('decodes named and numeric entities, and leaves what is not one', () => {
    expect(
      decodeEntities('a &gt; b &amp;&amp; c &lt; d &quot;e&quot; &#39;f&#39; &apos;g&apos;'),
    ).toBe("a > b && c < d \"e\" 'f' 'g'");
    expect(decodeEntities('&#x2014; &#8212; &nbsp-ish &unknown; & alone')).toBe(
      '— — &nbsp-ish &unknown; & alone',
    );
    // Decoded once: an escaped entity stays an entity.
    expect(decodeEntities('&amp;gt;')).toBe('&gt;');
  });
});

describe('taskEnd', () => {
  it('reads a background command that completed: its call, status, exit code, the command decoded', () => {
    const text = notification(
      'Background command "pnpm format &gt;/dev/null 2&gt;&amp;1; pnpm check" completed (exit code 0)',
      {
        'tool-use-id': 'toolu_1',
        'output-file': '/tmp/claude-1000/x/tasks/b1.output',
        status: 'completed',
      },
    );
    expect(taskEnd(text)).toEqual({
      what: 'command',
      call: 'toolu_1',
      status: 'completed',
      exit: 0,
      subject: 'pnpm format >/dev/null 2>&1; pnpm check',
      said: 'Background command "pnpm format >/dev/null 2>&1; pnpm check" completed (exit code 0)',
      output: '/tmp/claude-1000/x/tasks/b1.output',
    });
  });

  it('reads one that failed, one that completed with a word after its code, a multi-line command', () => {
    expect(
      taskEnd(
        notification('Background command "Run e2e" failed with exit code 1', { status: 'failed' }),
      ),
    ).toMatchObject({ what: 'command', status: 'failed', exit: 1, subject: 'Run e2e' });
    expect(
      taskEnd(notification('Background command "rg x" completed (exit code 1: No matches found)')),
    ).toMatchObject({ what: 'command', exit: 1, subject: 'rg x', status: 'completed' });
    expect(
      taskEnd(
        notification(
          'Background command "git commit -F - &lt;&lt;\'EOF\'\nFix: a\n\nWhy.\nEOF" completed (exit code 0)',
        ),
      ),
    ).toMatchObject({ subject: "git commit -F - <<'EOF'\nFix: a\n\nWhy.\nEOF", exit: 0 });
  });

  it("reads a monitor's event with its text, a monitor's end, a subagent, an MCP task", () => {
    expect(
      taskEnd(
        notification('Monitor event: "CI run 42 on fix/x: job results"', {
          event: 'ubuntu-latest: success &amp; macos: failure',
        }),
      ),
    ).toMatchObject({
      what: 'monitor',
      subject: 'CI run 42 on fix/x: job results',
      event: 'ubuntu-latest: success & macos: failure',
    });
    expect(taskEnd(notification('Monitor "CI watcher" stream ended'))).toMatchObject({
      what: 'monitor-end',
      subject: 'CI watcher',
    });
    expect(
      taskEnd(notification('Agent "Write plans P14–P26" finished', { status: 'completed' })),
    ).toMatchObject({ what: 'agent', subject: 'Write plans P14–P26', status: 'completed' });
    expect(taskEnd(notification('Agent "Look around" was stopped by Claude'))).toMatchObject({
      what: 'agent',
      status: 'killed',
    });
    expect(
      taskEnd(notification('MCP task k1 (symbiote/start_workspace) failed.', { status: 'failed' })),
    ).toMatchObject({ what: 'mcp', subject: 'symbiote · start_workspace', status: 'failed' });
  });

  it('keeps any other summary whole, and reads no other text', () => {
    expect(taskEnd(notification('Something new &amp; strange'))).toMatchObject({
      what: 'other',
      said: 'Something new & strange',
    });
    expect(taskEnd('<task-notification> <task-id>b2</task-id> </task-notification>')).toMatchObject(
      { what: 'other', said: '' },
    );
    expect(taskEnd('Fix it')).toBeNull();
  });
});

describe('taskOutcome', () => {
  it('passed on a completed exit 0, failed on a failure or another exit, stopped when killed', () => {
    const of = (summary: string, status?: string) =>
      taskOutcome(taskEnd(notification(summary, status ? { status } : {}))!);
    expect(of('Background command "a" completed (exit code 0)', 'completed')).toBe('ok');
    expect(of('Background command "a" completed (exit code 2)', 'completed')).toBe('failed');
    expect(of('Background command "a" failed with exit code 1', 'failed')).toBe('failed');
    expect(of('Background command "a" completed (exit code 137)', 'killed')).toBe('stopped');
    expect(of('Monitor event: "x"')).toBeNull();
  });
});

describe('taskWords', () => {
  const command = (subject: string) =>
    taskEnd(notification(`Background command "${subject}" completed (exit code 0)`))!;

  it("says the command's own description first: the agent's words for its call", () => {
    const task = command('cd /w &amp;&amp; pnpm test:e2e &gt; e2e.log 2&gt;&amp;1');
    expect(taskWords(task, 'Run the full e2e suite')).toEqual({ text: 'Run the full e2e suite' });
  });

  it("else Claude Code's quote when it reads as words, else the command's first line as code", () => {
    expect(taskWords(command('Run pnpm check and build'))).toEqual({
      text: 'Run pnpm check and build',
    });
    expect(taskWords(command('cd /w &amp;&amp; pnpm test:e2e &gt; e2e.log 2&gt;&amp;1'))).toEqual({
      text: 'Background command',
      code: 'cd /w && pnpm test:e2e > e2e.log 2>&1',
    });
    expect(taskWords(command("git commit -F - &lt;&lt;'EOF'\nFix: a\nEOF"))).toEqual({
      text: 'Background command',
      code: "git commit -F - <<'EOF'",
    });
  });

  it('says a monitor, a subagent, an MCP task and anything else by their own words', () => {
    expect(taskWords(taskEnd(notification('Monitor event: "CI run 42: job results"'))!)).toEqual({
      text: 'Monitor: CI run 42: job results',
    });
    expect(taskWords(taskEnd(notification('Monitor "CI watcher" stream ended'))!)).toEqual({
      text: 'Monitor ended: CI watcher',
    });
    expect(taskWords(taskEnd(notification('Agent "Write plans" finished'))!)).toEqual({
      text: 'Subagent: Write plans',
    });
    expect(
      taskWords(taskEnd(notification('MCP task k1 (symbiote/start_workspace) completed.'))!),
    ).toEqual({ text: 'MCP: symbiote · start_workspace' });
    expect(taskWords(taskEnd('<task-notification></task-notification>')!)).toEqual({
      text: 'A background task ended',
    });
  });
});
