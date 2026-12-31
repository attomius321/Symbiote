import type { PageAgentConversation } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  nextNucleusMark,
  nucleusMay,
  pageAgentCapsule,
  runsOn,
} from '../src/nucleus/page-agent.js';

describe("the sidenav's mark for Nucleus (V35, decision 238)", () => {
  it('says working while Nucleus answers, wherever the person is', () => {
    expect(nextNucleusMark(null, 'working', false)).toBe('working');
    expect(nextNucleusMark(null, 'working', true)).toBe('working');
  });

  it('says answered when an answer came while the person was on another page, until Nucleus is opened', () => {
    let mark = nextNucleusMark(null, 'working', false);
    mark = nextNucleusMark(mark, 'answered', false);
    expect(mark).toBe('answered');
    expect(nextNucleusMark(mark, 'answered', false)).toBe('answered');
    expect(nextNucleusMark(mark, 'answered', true)).toBeNull();
    // Seen on Nucleus as it ended: nothing to say after.
    expect(nextNucleusMark(nextNucleusMark(null, 'working', true), 'answered', true)).toBeNull();
    // An answer that was there before: no mark.
    expect(nextNucleusMark(null, 'answered', false)).toBeNull();
  });

  it('counts a turn that waits on the person as an answer, and forgets a conversation that ended', () => {
    expect(nextNucleusMark('working', 'needs-you', false)).toBe('answered');
    expect(nextNucleusMark('working', 'interrupted', false)).toBe('answered');
    expect(nextNucleusMark('answered', undefined, false)).toBeNull();
    expect(nextNucleusMark('working', 'gone', false)).toBeNull();
  });
});

// V119 (decision 1263): what goes on stands in the toolbar's middle; nothing does while it is ready.
describe("a page agent in the toolbar's middle", () => {
  const conversation = (
    state: PageAgentConversation['state'],
    more: Partial<PageAgentConversation> = {},
  ): PageAgentConversation => ({
    kind: 'claude',
    started: '2026-10-22T09:00:00.000Z',
    state,
    id: 's9',
    ...more,
  });
  const said = (
    state: PageAgentConversation['state'],
    more?: Partial<PageAgentConversation>,
    live?: Parameters<typeof pageAgentCapsule>[2],
  ) => pageAgentCapsule(conversation(state, more), 'Nucleus', live);

  it('says nothing while it is ready or has answered: its terminal takes the next question', () => {
    expect(said('ready')).toBeNull();
    expect(said('answered')).toBeNull();
    expect(pageAgentCapsule(null, 'Nucleus')).toBeNull();
    // Its page opens the next conversation by itself.
    expect(said('gone')).toBeNull();
  });

  it('says it answers, and what it does now where its activity is read', () => {
    expect(said('working')).toEqual({ tone: 'run', word: 'Nucleus is answering' });
    expect(said('working', {}, { text: 'Reading src/a.ts', since: '2026-10-22T09:01' })).toEqual({
      tone: 'run',
      word: 'Nucleus is answering',
      detail: 'Reading src/a.ts',
      since: '2026-10-22T09:01',
    });
  });

  it('says it waits for the person, and where it is answered', () => {
    expect(said('needs-you')).toEqual({
      tone: 'you',
      word: 'Nucleus waits for you',
      says: 'Answer it in its terminal.',
      terminal: true,
    });
    expect(
      said('needs-you', {}, { text: 'run npm test', since: '2026-10-22T09:01' }),
    ).toMatchObject({ detail: 'run npm test', since: '2026-10-22T09:01' });
    expect(said('interrupted')).toEqual({
      tone: 'you',
      word: 'Nucleus was interrupted',
      says: 'It waits at its prompt, in its terminal.',
      terminal: true,
    });
  });

  it('says why nothing goes on, and what starts it again', () => {
    expect(said('stopped')).toEqual({
      tone: 'idle',
      word: 'Nucleus is stopped',
      says: 'Opening its terminal continues the conversation.',
      terminal: true,
    });
    expect(said('failed')).toEqual({
      tone: 'error',
      word: 'Nucleus failed',
      says: 'A new conversation starts it again.',
      renew: true,
    });
    expect(said('unknown', { error: 'claude agents failed\nno such file' })).toEqual({
      tone: 'error',
      word: 'What Nucleus does is not known',
      detail: 'claude agents failed',
      says: 'claude agents failed\nno such file',
    });
    expect(said('unknown')).toEqual({ tone: 'error', word: 'What Nucleus does is not known' });
  });

  it('says a conversation was started under a former name, without the web, once nothing is more urgent', () => {
    const scout = { startedAs: 'Scout' };
    expect(said('answered', scout)).toEqual({
      tone: 'note',
      word: 'Started as Scout',
      detail: 'without the web',
      says: 'A new conversation starts Nucleus.',
      renew: true,
    });
    expect(said('stopped', scout)?.word).toBe('Started as Scout');
    expect(said('needs-you', scout)?.word).toBe('Nucleus waits for you');
    expect(said('working', scout)?.word).toBe('Nucleus is answering');
  });

  // NU12 (decision 1397): a conversation keeps the tools it started with.
  it('says Alpha Ceph’s conversation started with limits it no longer has, once nothing is more urgent', () => {
    const capsule = (
      state: PageAgentConversation['state'],
      more: Partial<PageAgentConversation> = {},
      limits: boolean | null = false,
    ) =>
      pageAgentCapsule(
        conversation(state, { name: 'Alpha Ceph', ...more }),
        'Alpha Ceph',
        null,
        limits,
      );
    expect(capsule('answered')).toEqual({
      tone: 'note',
      word: 'Started with limits',
      says: 'Its session still has only the tools that read. A new conversation has every tool.',
      renew: true,
    });
    expect(capsule('stopped')?.word).toBe('Started with limits');
    expect(capsule('working')?.word).toBe('Alpha Ceph is answering');
    // Started without; the limits kept, or not known yet; Codex, which always keeps them.
    expect(capsule('answered', { free: true })).toBeNull();
    expect(capsule('answered', {}, true)).toBeNull();
    expect(capsule('answered', {}, null)).toBeNull();
    expect(capsule('answered', { kind: 'codex' })).toBeNull();
    // Another name says more: the next conversation has both.
    expect(pageAgentCapsule(conversation('answered'), 'Alpha Ceph', null, false)?.word).toBe(
      'Started as Nucleus',
    );
    // Nucleus's own, with Hive off: its limits are not a choice.
    expect(pageAgentCapsule(conversation('answered'), 'Nucleus', null, false)).toBeNull();
  });
});

// NU12: the "?" of its page says what holds for this conversation, not for some other mode's.
describe('what Nucleus may do, on its page', () => {
  it('reads and asks, with Hive off', () => {
    expect(nucleusMay('Nucleus', { hive: false, free: false })).toBe(
      'Nucleus reads this checkout’s files and history, searches the web and reads pages, and changes no file; it acts through Symbiote, and asks you to confirm a start, a verdict, a merge or a clean-up first.',
    );
  });

  it('as Alpha Ceph does what Settings lets it with limits, and what the person can without', () => {
    expect(nucleusMay('Alpha Ceph', { hive: true, free: false })).toBe(
      'Alpha Ceph reads this checkout’s files and history, searches the web and reads pages, and changes no file; it acts through Symbiote, and asks you to confirm what Settings → Hive Mode does not let it do at once.',
    );
    expect(nucleusMay('Alpha Ceph', { hive: true, free: true })).toBe(
      'Alpha Ceph stands in for you while Hive mode is on: it can do on this machine what you can, and nothing it does waits for your Confirm. It is told to go outside Hive’s way only when you ask or in an emergency. Its Activity shows every call.',
    );
  });
});

// V78 (decision 569): the page shows what the conversation runs on; Settings sets it.
describe('what a page agent runs on, in its line', () => {
  const MODELS = [
    { id: 'sonnet', name: 'Sonnet 5.5' },
    { id: 'claude-opus-4-6', name: 'Opus 4.6' },
  ];

  it('names the agent, the model by its name in the list, and the level', () => {
    expect(runsOn('claude', { model: 'sonnet', effort: 'high' }, MODELS)).toBe(
      'with Claude Code on Sonnet 5.5 at high effort',
    );
    expect(runsOn('codex', { effort: 'low' }, undefined)).toBe('with Codex at low effort');
  });

  it("says a model by its ID when the list has none, and leaves the agent's own unsaid", () => {
    expect(runsOn('claude', { model: 'claude-sonnet-4-5-20250929' }, MODELS)).toBe(
      'with Claude Code on claude-sonnet-4-5-20250929',
    );
    expect(runsOn('claude', { model: 'sonnet' }, undefined)).toBe('with Claude Code on sonnet');
    expect(runsOn('claude', {}, MODELS)).toBe('with Claude Code');
    // Before a conversation: the agent that will run it.
    expect(runsOn('claude', null, MODELS)).toBe('with Claude Code');
  });
});
