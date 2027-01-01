// A stopped Claude Code session continued (fix/hive-night-problems, decisions 1362, 1363): its
// words when it started a copy instead, a copy without the session's options ended, and the
// conversation gone on in one that has them. Measured on Claude Code 2.1.358: a resume up to
// 150 ms after `claude stop` answered started a copy 6 of 6 times, one 200 ms after or later none
// of 12.
import { describe, expect, it, vi } from 'vitest';
import { claudeCode, type ClaudeCode, type SessionOptions } from '../src/claude-code.js';
import { writerTranscripts } from '../src/hive-pacing.js';
import type { Run } from '../src/programs.js';
import { wakeSession } from '../src/session-wake.js';
import type { ThreadEntry } from '@symbiote/core';

const OPTIONS: SessionOptions = {
  name: 'feature/x',
  permissionMode: 'auto',
  addDir: '/repo/symbiote',
  settings: '/repo/symbiote/claude-settings.json',
  model: 'opus',
  effort: 'high',
};

/** What Claude Code 2.1.358 writes, as measured. */
const WOKE = {
  stdout: 'backgrounded · 3c1713e0 · feature/x\n',
  stderr: 'note: woke session 3c1713e0 with its saved options (--name, --settings, --model).\n',
};
const COPIED = {
  stdout: 'backgrounded · 409659e3 · feature/x\n',
  stderr:
    'note: session 3c1713e0 is already running in the background, so this started a copy as 409659e3. `claude attach 3c1713e0` opens the original.\n',
};
const FLAGGED = {
  stdout: 'backgrounded · 219d4a40 · feature/x\n',
  stderr:
    'note: background session 03232aaf keeps its own saved options, so the flags you passed started a copy as 219d4a40. Without flags, the same command continues 03232aaf itself.\n',
};

describe('Claude Code’s answer to a resume', () => {
  const resumed = async (
    said: { stdout: string; stderr: string },
    request: Partial<Parameters<ClaudeCode['resume']>[0]> = {},
  ) => {
    const calls: string[][] = [];
    const run: Run = (_command, args) => {
      calls.push(args);
      return Promise.resolve({ code: 0, ...said });
    };
    const claude = claudeCode('/usr/bin/claude', { run, cwd: '/repo' });
    const answer = await claude.resume({
      sessionId: '3c1713e0-aaaa',
      cwd: '/w',
      text: 'OK',
      ...request,
    });
    return { answer, args: calls.at(-1) };
  };

  it('says the copy it started, and none when it woke the session', async () => {
    expect((await resumed(WOKE)).answer).toEqual({ ok: true });
    expect((await resumed(COPIED)).answer).toEqual({ ok: true, copy: '409659e3' });
    expect((await resumed({ stdout: '', stderr: '' })).answer).toEqual({ ok: true });
  });

  it('gives a workspace’s options as its start does, before the text', async () => {
    const { answer, args } = await resumed(FLAGGED, { as: OPTIONS });
    expect(answer).toEqual({ ok: true, copy: '219d4a40' });
    expect(args).toEqual([
      '--bg',
      '--resume',
      '3c1713e0-aaaa',
      '--name',
      'feature/x',
      '--add-dir',
      '/repo/symbiote',
      '--settings',
      '/repo/symbiote/claude-settings.json',
      '--permission-mode',
      'auto',
      '--model',
      'opus',
      '--effort',
      'high',
      '--',
      'OK',
    ]);
  });

  it('gives a page agent’s options as its start does: its tools, its gate, no server of the person’s', async () => {
    const { args } = await resumed(FLAGGED, {
      as: {
        name: 'Nucleus',
        settings: '/s.json',
        tools: ['Read', 'Bash'],
        permissionMode: 'dontAsk',
        mcpConfig: '/mcp.json',
        instructions: 'Be Nucleus.',
      },
    });
    expect(args).toEqual([
      '--bg',
      '--resume',
      '3c1713e0-aaaa',
      '--name',
      'Nucleus',
      '--tools',
      'Read,Bash',
      '--permission-mode',
      'dontAsk',
      '--strict-mcp-config',
      '--mcp-config',
      '/mcp.json',
      '--settings',
      '/s.json',
      '--append-system-prompt',
      'Be Nucleus.',
      '--',
      'OK',
    ]);
  });
});

describe('wakeSession (decision 1362)', () => {
  const to = { sessionId: 'session-1', cwd: '/w', text: 'OK' };
  function fake(answers: Awaited<ReturnType<ClaudeCode['resume']>>[]) {
    const order: string[] = [];
    const resume = vi.fn<ClaudeCode['resume']>((request) => {
      order.push(request.as ? 'resume with options' : 'resume');
      return Promise.resolve(answers.shift() ?? { ok: true });
    });
    const stop = vi.fn<ClaudeCode['stop']>((id) => {
      order.push(`stop ${id}`);
      return Promise.resolve({ ok: true });
    });
    const remove = vi.fn<ClaudeCode['remove']>((id) => {
      order.push(`rm ${id}`);
      return Promise.resolve({ ok: true });
    });
    return { agent: { resume, stop, remove }, order };
  }

  it('wakes the session: nothing else', async () => {
    const { agent, order } = fake([{ ok: true }]);
    expect(await wakeSession(agent, { ...to, options: OPTIONS })).toEqual({ ok: true });
    expect(order).toEqual(['resume']);
    expect(agent.resume).toHaveBeenCalledWith(to);
  });

  it('waits first where the session was just stopped', async () => {
    const { agent } = fake([{ ok: true }]);
    const began = Date.now();
    let at = 0;
    agent.resume.mockImplementationOnce(() => {
      at = Date.now();
      return Promise.resolve({ ok: true });
    });
    await wakeSession(agent, { ...to, options: OPTIONS, settleMs: 120 });
    expect(at - began).toBeGreaterThanOrEqual(110);
  });

  it('ends a copy without the options, and goes on in one that has them', async () => {
    const { agent, order } = fake([
      { ok: true, copy: 's2' },
      { ok: true, copy: 's3' },
    ]);
    expect(await wakeSession(agent, { ...to, options: OPTIONS })).toEqual({
      ok: true,
      adopted: 's3',
    });
    expect(order).toEqual(['resume', 'stop s2', 'rm s2', 'resume with options']);
    expect(agent.resume).toHaveBeenLastCalledWith({ ...to, as: OPTIONS });
  });

  it('goes on in one with the options at once, where the session is known to have none', async () => {
    const { agent, order } = fake([{ ok: true, copy: 's3' }]);
    expect(await wakeSession(agent, { ...to, options: OPTIONS, adopt: true })).toEqual({
      ok: true,
      adopted: 's3',
    });
    expect(order).toEqual(['resume with options']);
  });

  it('leaves a copy it cannot end: never two at work in one folder', async () => {
    const { agent, order } = fake([{ ok: true, copy: 's2' }]);
    agent.stop.mockImplementationOnce((id) => {
      order.push(`stop ${id}`);
      return Promise.resolve({ ok: false, error: 'no' });
    });
    expect(await wakeSession(agent, { ...to, options: OPTIONS })).toEqual({ ok: true, copy: 's2' });
    expect(order).toEqual(['resume', 'stop s2']);
  });

  it('says a copy where there are no options to give, and passes a refusal on', async () => {
    const copied = fake([{ ok: true, copy: 's2' }]);
    expect(await wakeSession(copied.agent, to)).toEqual({ ok: true, copy: 's2' });
    expect(copied.order).toEqual(['resume']);
    const refused = fake([{ ok: false, error: 'No conversation found' }]);
    expect(await wakeSession(refused.agent, { ...to, options: OPTIONS })).toEqual({
      ok: false,
      error: 'No conversation found',
    });
    const second = fake([
      { ok: true, copy: 's2' },
      { ok: false, error: 'Not started' },
    ]);
    expect(await wakeSession(second.agent, { ...to, options: OPTIONS })).toEqual({
      ok: false,
      error: 'Not started',
    });
  });
});

describe('the spend of a conversation gone on in a copy (decision 1363)', () => {
  const start = (session: string, source: string): ThreadEntry => ({
    at: '2026-12-31T10:00:00.000Z',
    session,
    kind: 'start',
    source,
    transcript: `/t/${session}.jsonl`,
  });
  const prompt = (session: string): ThreadEntry => ({
    at: '2026-12-31T10:00:01.000Z',
    session,
    kind: 'prompt',
    text: 'Go on',
    transcript: `/t/${session}.jsonl`,
  });

  it('counts the copy alone: its transcript holds what it was copied from, its cost too', () => {
    const thread = [
      start('one', 'startup'),
      prompt('one'),
      start('two', 'fork'),
      prompt('two'),
      start('two', 'resume'),
      prompt('two'),
      start('three', 'fork'),
      prompt('three'),
    ];
    expect(writerTranscripts(thread)).toEqual(['/t/three.jsonl']);
  });

  it('counts a new session beside the last, and an original that went on after its copy', () => {
    expect(
      writerTranscripts([
        start('one', 'startup'),
        prompt('one'),
        start('new', 'startup'),
        prompt('new'),
        start('copy', 'fork'),
        prompt('copy'),
      ]),
    ).toEqual(['/t/one.jsonl', '/t/copy.jsonl']);
    expect(
      writerTranscripts([
        start('one', 'startup'),
        start('copy', 'fork'),
        prompt('copy'),
        prompt('one'),
      ]),
    ).toEqual(['/t/copy.jsonl', '/t/one.jsonl']);
    // A copy whose original the thread does not have.
    expect(writerTranscripts([start('copy', 'fork')])).toEqual(['/t/copy.jsonl']);
  });
});
