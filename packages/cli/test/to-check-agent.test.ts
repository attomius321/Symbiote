import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type {
  AskedTest,
  CheckPlace,
  TestRun,
  ThreadEntry,
  ToCheckAnswer,
  ToCheckResult,
  Verdict,
  WorkspaceReply,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { agentFirst } from '../src/to-check-agent.js';

const HEAD = 'a'.repeat(40);
const NEXT = 'b'.repeat(40);

const place = (id: string, more: Partial<CheckPlace> = {}): CheckPlace => ({
  id,
  path: 'src/cart.ts',
  name: `fn${id}`,
  from: 4,
  to: 4,
  around: [1, 9],
  lines: 1,
  gist: 'x > 1',
  tries: [{ code: `x > ${id}`, said: 'left out', tests: 2 }],
  marks: [],
  hash: `hash-${id}`,
  ...more,
});

const checked = (places: CheckPlace[], head = HEAD, unit: Partial<TestRun> = {}) =>
  ({
    base: '1'.repeat(40),
    head,
    places,
    expectations: [],
    facts: { unit: { tests: 9, failed: [], ...unit } },
  }) as unknown as ToCheckResult;

const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 10, minute)).toISOString();

/** A branch whose agent is told what is sent to it, and answers when the test says so. */
function made({ on = true, folder = join(tempDir(), 'asked') } = {}) {
  const sent: WorkspaceReply[] = [];
  const entries: ThreadEntry[] = [
    { at: at(0), session: 's', kind: 'prompt', from: 'start', text: 'Add a cart' },
    { at: at(1), session: 's', kind: 'report', text: 'Added.' },
  ];
  const branch = {
    tip: HEAD,
    agent: { state: 'checking' } as WorkspaceSummary['agent'],
    merged: false,
    hive: undefined as unknown,
    verdicts: [] as { at: string; head: string; tests?: AskedTest[] }[],
    marks: {} as Record<string, string>,
  };
  let minute = 1;
  const reply = vi.fn((request: WorkspaceReply) => {
    sent.push(request);
    entries.push({
      at: at(++minute),
      session: 's',
      kind: 'prompt',
      text: request.text,
      ...(request.by ? { from: request.by } : {}),
    });
    return Promise.resolve({ workspace: {} as WorkspaceSummary });
  });
  const thread = vi.fn(() => Promise.resolve({ entries: [...entries], recorded: true }));
  const log = { info: vi.fn(), warn: vi.fn() };
  const service = agentFirst({
    folder,
    on: () => on,
    prompt: () => 'Look at {branch} at {at}:\n{places}',
    workspaces: () => ({
      summaryOf: () => Promise.resolve(branch as unknown as WorkspaceSummary),
      thread,
      reply,
    }),
    review: () =>
      Promise.resolve({ verdicts: branch.verdicts as unknown as Verdict[], marks: branch.marks }),
    now: () => new Date(at(++minute)),
    log,
  });
  return {
    service,
    sent,
    branch,
    reply,
    thread,
    log,
    folder,
    /** The agent ends its turn with these words. */
    says: (text: string) => {
      entries.push({ at: at(++minute), session: 's', kind: 'report', text });
    },
    /** Somebody else's message to it. */
    told: (text: string, from: 'person' | 'verdict' | 'task') => {
      entries.push({ at: at(++minute), session: 's', kind: 'prompt', from, text });
    },
    now: () => at(++minute),
  };
}

const done = (result: ToCheckResult): ToCheckAnswer => ({ state: 'done', result });

describe('the agent before the person (V120f, decision 1308)', () => {
  it('sends what no test holds to the change’s agent, as Symbiote’s own message', async () => {
    const { service, sent } = made();
    await service.checked('agent/cart', checked([place('1'), place('2', { path: 'src/tax.ts' })]));
    expect(sent).toEqual([
      {
        branch: 'agent/cart',
        by: 'check',
        key: 'check.tests',
        text: [
          'Look at agent/cart at aaaaaaa:',
          'src/cart.ts',
          '- line 4, fn1: `x > 1` left out',
          '',
          'src/tax.ts',
          '- line 4, fn2: `x > 2` left out',
        ].join('\n'),
      },
    ]);
  });

  it('says which tests did not run: one of those may hold a place already', async () => {
    const { service, sent } = made();
    const unit = {
      unloaded: [{ path: 'src/cart.spec.ts', why: 'Error: No "zone.js"\n  Plugin: vite' }],
      why: 'packages/a: The project’s Vitest did not start:\nError: No configuration',
    };
    await service.checked('agent/cart', checked([place('1')], HEAD, unit));
    expect(sent[0]?.text).toBe(
      [
        'Look at agent/cart at aaaaaaa:',
        'src/cart.ts',
        '- line 4, fn1: `x > 1` left out',
        '',
        'Not all unit tests ran, and one of these may hold some of it:',
        '- src/cart.spec.ts: Error: No "zone.js"',
        '- packages/a: The project’s Vitest did not start: Error: No configuration',
      ].join('\n'),
    );
  });

  it('sends nothing where nothing is left, or where the project turned it off', async () => {
    const nothing = made();
    await nothing.service.checked('agent/cart', checked([]));
    expect(nothing.sent).toEqual([]);
    const off = made({ on: false });
    await off.service.checked('agent/cart', checked([place('1')]));
    expect(off.sent).toEqual([]);
  });

  it('leaves its answer to the person, whatever that holds', async () => {
    const { service, sent, branch, says, told } = made();
    await service.checked('agent/cart', checked([place('1')]));
    // A subagent or a background job of its own is no one's word.
    told('<task-notification>', 'task');
    says('Two tests more.');
    branch.tip = NEXT;
    await service.checked('agent/cart', checked([place('1'), place('2')], NEXT));
    expect(sent).toHaveLength(1);
  });

  it('asks once for a place, and again for new ones after the person’s next word', async () => {
    const { service, sent, branch, says, told } = made();
    await service.checked('agent/cart', checked([place('1')]));
    says('src/cart.ts:4: Only words.');
    told('And the tax, please.', 'person');
    says('Added.');
    branch.tip = NEXT;
    await service.checked('agent/cart', checked([place('1'), place('2')], NEXT));
    expect(sent).toHaveLength(2);
    expect(sent[1]?.text).toContain('fn2');
    expect(sent[1]?.text).not.toContain('fn1');
    says('Done.');
    told('Thanks.', 'person');
    says('You are welcome.');
    await service.checked('agent/cart', checked([place('1'), place('2')], NEXT));
    expect(sent).toHaveLength(2);
  });

  it('keeps what it asked over a restart', async () => {
    const first = made();
    await first.service.checked('agent/cart', checked([place('1')]));
    const again = made({ folder: first.folder });
    await again.service.checked('agent/cart', checked([place('1')]));
    expect(again.sent).toEqual([]);
  });

  it('does not ask for what the person called right, or asked for themselves', async () => {
    const { service, sent, branch, now } = made();
    branch.marks = { 'place:1': 'right:hash-1', 'place:3': 'right:before-it-changed' };
    branch.verdicts = [
      {
        at: now(),
        head: 'c'.repeat(40),
        tests: [{ id: '2', path: 'src/cart.ts', line: 4, breaks: [] }],
      },
    ];
    await service.checked('agent/cart', checked([place('1'), place('2'), place('3')]));
    expect(sent.map(({ text }) => text.match(/fn\d/g))).toEqual([['fn3']]);
  });

  it.each([
    ['its agent works again', { agent: { state: 'working' } }],
    ['it has other commits', { tip: NEXT }],
    ['it is merged', { merged: true }],
    ['Hive drives it', { hive: { step: 'writing' } }],
    ['the person judged it', { verdicts: [{ at: at(0), head: HEAD }] }],
  ])('sends nothing when %s meanwhile', async (_, meanwhile) => {
    const { service, sent, branch } = made();
    Object.assign(branch, meanwhile);
    await service.checked('agent/cart', checked([place('1')]));
    expect(sent).toEqual([]);
  });

  it('leaves the list to the person when its agent cannot be reached', async () => {
    const { service, reply, log, folder } = made();
    reply.mockRejectedValueOnce(new Error('its agent has no session to continue'));
    await service.checked('agent/cart', checked([place('1')]));
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(existsSync(folder)).toBe(false);
    // Nobody was asked: it says so of no place.
    expect(await service.told('agent/cart', done(checked([place('1')])))).toEqual(
      done(checked([place('1')])),
    );
  });

  it('sends as many places as one message holds, and does not say of the rest that it did', async () => {
    const { service, sent, says } = made();
    const long = 'x'.repeat(900);
    const places = Array.from({ length: 40 }, (_, i) =>
      place(String(i), { tries: [{ code: long, said: 'left out', tests: 1 }] }),
    );
    await service.checked('agent/cart', checked(places));
    const text = sent[0]?.text ?? '';
    expect(text.length).toBeLessThanOrEqual(20_000);
    const asked = text.match(/fn\d+/g)?.length ?? 0;
    expect(asked).toBeGreaterThan(15);
    says('Done.');
    const { result } = await service.told('agent/cart', done(checked(places)));
    expect(result?.places.filter((p) => p.asked)).toHaveLength(asked);
  });
});

describe('what the agent said of a place (V120f, decision 1310)', () => {
  it('stands at the place, in the same commit and in the next', async () => {
    const { service, says } = made();
    const places = [place('1'), place('2', { from: 8, to: 8 }), place('3', { from: 12, to: 12 })];
    await service.checked('agent/cart', checked(places));
    says('I added one test.\n\n- `src/cart.ts:8`: Only words, no rule in them.\n');
    for (const head of [HEAD, NEXT]) {
      const moved = places.map((p) => ({ ...p, from: p.from + 20 }));
      const { result, agent } = await service.told('agent/cart', done(checked(moved, head)));
      expect(agent).toBeUndefined();
      expect(result?.places.map(({ id, asked, reason }) => [id, asked, reason])).toEqual([
        ['1', true, undefined],
        ['2', true, 'Only words, no rule in them.'],
        ['3', true, undefined],
      ]);
    }
    // A place nobody was asked about has nothing.
    const { result } = await service.told('agent/cart', done(checked([place('9')])));
    expect(result?.places[0]).toEqual(place('9'));
  });

  it('says that the agent is at the list, then that it has other commits', async () => {
    const { service, branch, says } = made();
    await service.checked('agent/cart', checked([place('1')]));
    const answer = done(checked([place('1')]));
    const agentOf = async (state: string) => {
      branch.agent = { state } as WorkspaceSummary['agent'];
      return (await service.told('agent/cart', answer)).agent;
    };
    expect(await agentOf('working')).toBe('working');
    expect(await agentOf('needs-you')).toBe('working');
    // Stopped by the person, it says no more of it.
    expect(await agentOf('ready')).toBeUndefined();
    // Committed, its turn not ended.
    branch.tip = NEXT;
    expect(await agentOf('working')).toBe('working');
    says('Done.');
    expect(await agentOf('checking')).toBe('moved');
    branch.tip = HEAD;
    expect(await agentOf('ready')).toBeUndefined();
    // The next commit's own check has nothing to say of the one before.
    expect((await service.told('agent/cart', done(checked([place('1')], NEXT)))).agent).toBe(
      undefined,
    );
  });

  it('is read in its answer to a verdict too, once the verdict reached it', async () => {
    const { service, branch, says, told, now } = made();
    const tests = [{ id: '1', path: 'src/cart.ts', line: 4, breaks: ['`x > 1` left out'] }];
    branch.verdicts = [{ at: now(), head: HEAD, tests }];
    // The end of a turn that knew nothing of it.
    says('Done with the rest.');
    const answer = done(checked([place('1')], NEXT));
    expect((await service.told('agent/cart', answer)).result?.places[0]?.asked).toBeUndefined();
    told('Address this review of the branch agent/cart…', 'verdict');
    says('src/cart.ts:4: The bank says so.');
    expect((await service.told('agent/cart', answer)).result?.places[0]).toMatchObject({
      asked: true,
      reason: 'The bank says so.',
    });
  });

  it('is nothing where no workspace holds the branch', async () => {
    const { service, branch, thread, now } = made();
    branch.verdicts = [
      { at: now(), head: HEAD, tests: [{ id: '1', path: 'src/cart.ts', line: 4, breaks: [] }] },
    ];
    thread.mockRejectedValue(new Error('no workspace for agent/cart'));
    const answer = done(checked([place('1')]));
    expect(await service.told('agent/cart', answer)).toEqual(answer);
  });

  it('is its last word where it gave two', async () => {
    const { service, says, told } = made();
    await service.checked('agent/cart', checked([place('1')]));
    says('src/cart.ts:4: Only words.');
    told('Are you sure?', 'person');
    says('src/cart.ts:4: It is checked by the bank.');
    told('Fine.', 'person');
    says('Good.');
    const { result } = await service.told('agent/cart', done(checked([place('1')])));
    expect(result?.places[0]?.reason).toBe('It is checked by the bank.');
  });

  it('is forgotten with the workspace; a check under way has none', async () => {
    const { service, says } = made();
    await service.checked('agent/cart', checked([place('1')]));
    says('src/cart.ts:4: Only words.');
    expect(await service.told('agent/cart', { state: 'running' })).toEqual({ state: 'running' });
    await service.forget('agent/cart');
    const answer = done(checked([place('1')]));
    expect(await service.told('agent/cart', answer)).toEqual(answer);
  });
});
