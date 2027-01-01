// V92 (decisions 861–866; V119): a Hive workspace's Run tab — each round's steps (Write, Check, Review,
// Land), an older round as the one step it came to, a stop or a landing in words. Pure.
import type {
  HiveCheck,
  HiveLanding,
  HiveRequest,
  HiveReview,
  WorkspaceCommit,
  WorkspaceHiveDetail,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  checkRows,
  landSteps,
  mergeWords,
  requestRow,
  reviewStep,
  runRounds,
  runTimeline,
  stopWords,
} from '../src/workspaces/run-timeline.js';

const sha = (c: string) => c.repeat(40);
const commit = (c: string, added: number, removed: number): WorkspaceCommit => ({
  sha: sha(c),
  subject: `Commit ${c}`,
  author: 'A',
  date: '2026-11-03T12:00:00+00:00',
  added,
  removed,
});
// Newest first, as the changes read lists them: round 1 wrote a and b, round 2 c, round 3 d.
const COMMITS = [commit('d', 22, 14), commit('c', 12, 1), commit('b', 30, 0), commit('a', 5, 1)];
const CREATED = '2026-11-03T12:34:00.000Z';
const check = (over: Partial<HiveCheck>): HiveCheck => ({
  round: 1,
  at: sha('b'),
  ok: true,
  ms: 41_000,
  ...over,
});
const review = (over: Partial<HiveReview>): HiveReview => ({
  round: 1,
  at: sha('b'),
  verdict: 'approved',
  ms: 91_000,
  cost: 0.42,
  findings: [],
  ...over,
});
const detail = (over: Partial<WorkspaceHiveDetail>): WorkspaceHiveDetail => ({
  branch: 'feature/discount',
  step: 'writing',
  round: 1,
  rounds: 3,
  on: true,
  checks: [],
  reviews: [],
  tests: '/s/hive/feature/discount',
  ...over,
});
const finding = (defect: string, kept = true) => ({
  defect,
  test: 'spaces',
  command: 'node --test test/review-spaces.test.ts',
  files: ['test/review-spaces.test.ts'],
  kept,
  code: 1,
});
const unproven = (defect: string) => ({
  ...finding(defect, false),
  ...{ unproven: true as const, why: 'its command could not run (exit 127)', code: 127 },
});

describe('the rounds on a timeline (decision 861)', () => {
  // Round 1: written 12:34–12:37, checked 41 s, reviewed 1:31 with a defect proven; round 2:
  // written until 12:40, checked 38 s, approved.
  const landed = detail({
    step: 'landed',
    round: 2,
    checks: [
      check({ round: 1, at: sha('b'), started: '2026-11-03T12:37:00.000Z', ms: 41_000 }),
      check({ round: 2, at: sha('c'), started: '2026-11-03T12:40:00.000Z', ms: 38_000 }),
    ],
    reviews: [
      review({
        round: 1,
        at: sha('b'),
        verdict: 'changes',
        findings: [finding('applyCode refuses " save10 "'), finding('a guess', false)],
      }),
      review({ round: 2, at: sha('c'), cost: 0.42, summary: 'Codes are trimmed.' }),
    ],
  });

  it('lists the rounds newest first, the newest open and the others folded', () => {
    const rounds = runRounds(landed, COMMITS.slice(1), CREATED);
    expect(rounds.map((r) => [r.round, r.current])).toEqual([
      [2, true],
      [1, false],
    ]);
  });

  it("gives each round's writer its commits, their lines, its time and what it did", () => {
    const [two, one] = runRounds(landed, COMMITS.slice(1), CREATED);
    expect(one?.writer.commits.map((c) => c.subject)).toEqual(['Commit b', 'Commit a']);
    expect([one?.writer.added, one?.writer.removed]).toEqual([35, 1]);
    // From the workspace's start to its check's.
    expect(one?.writer.ms).toBe(3 * 60_000);
    expect(one?.writer.words).toBe('Worked on the brief');
    expect(two?.writer.commits.map((c) => c.subject)).toEqual(['Commit c']);
    expect([two?.writer.added, two?.writer.removed]).toEqual([12, 1]);
    // From round 1's end (its check's start, 41 s, the review's 1:31) to its check's start.
    expect(two?.writer.ms).toBe(3 * 60_000 - 41_000 - 91_000);
    expect(two?.writer.words).toBe('Fixed the proven defect');
  });

  it('says what each round came to, as one step', () => {
    const [two, one] = runRounds(landed, COMMITS.slice(1), CREATED);
    expect(two?.came).toEqual({
      name: 'Review approved it',
      state: 'ok',
      words: 'No defect proven',
      end: '$0.42',
    });
    expect(one?.came).toEqual({
      name: 'Review found a defect',
      state: 'fail',
      words: 'Proven by a failing test',
      end: '$0.42',
      says: 'applyCode refuses " save10 "',
    });
    // The round's span: its writer's start to its review's end.
    expect(one?.from).toBe(Date.parse(CREATED));
    expect(one?.to).toBe(Date.parse('2026-11-03T12:37:00.000Z') + 41_000 + 91_000);
    // Two proven: the first is said, the rest counted.
    const twice = {
      ...landed,
      reviews: [
        review({
          round: 1,
          verdict: 'changes',
          findings: [finding('one is lost'), finding('two is wrong')],
        }),
      ],
    };
    expect(runRounds(twice, COMMITS.slice(1), CREATED)[1]?.came).toMatchObject({
      name: 'Review found 2 defects',
      words: 'Proven by failing tests',
      says: 'one is lost',
    });
  });

  it('says what was reported and not proven, and what its writer did about it', () => {
    const with_ = (...findings: HiveReview['findings']) =>
      runRounds(
        { ...landed, reviews: [review({ round: 1, verdict: 'changes', findings })] },
        COMMITS.slice(1),
        CREATED,
      );
    const [two, one] = with_(finding('dropped', false), unproven('the size is wrong'));
    expect(one?.came).toEqual({
      name: 'Review reported a defect',
      state: 'warning',
      words: 'Not proven, its test gave no answer',
      end: '$0.42',
      says: 'the size is wrong',
    });
    expect(two?.writer.words).toBe('Checked the reported defect');
    expect(with_(unproven('a'), unproven('b'))[1]?.came).toMatchObject({
      name: 'Review reported 2 defects',
      words: 'Not proven, their tests gave no answer',
      says: 'a',
    });
    // With one proven, that comes first.
    const [next, both] = with_(unproven('a'), finding('one is lost'));
    expect(both?.came).toMatchObject({
      name: 'Review found a defect',
      state: 'fail',
      words: 'Proven by a failing test, 1 more not proven',
      says: 'one is lost',
    });
    expect(next?.writer.words).toBe('Fixed the proven defect');
  });

  it('says a round nobody answered, or that was not reviewed', () => {
    const with_ = (over: Partial<HiveReview>) =>
      runRounds({ ...landed, reviews: [review({ round: 1, ...over })] }, COMMITS, CREATED)[1]?.came;
    expect(with_({ verdict: 'failed', error: 'it timed out' })).toEqual({
      name: 'Review gave no answer',
      state: 'warning',
      end: '$0.42',
      says: 'it timed out',
    });
    expect(runRounds({ ...landed, reviews: [] }, COMMITS, CREATED)[1]?.came).toEqual({
      name: 'Check passed',
      state: 'ok',
      end: '0:41',
    });
  });

  it('opens the round in progress with no check yet, its commits those after the last checked', () => {
    const writing = detail({
      step: 'writing',
      round: 3,
      checks: [
        check({ round: 1, at: sha('b'), ok: false, failed: 'pnpm check', ms: 121_000 }),
        check({ round: 2, at: sha('c'), started: '2026-11-03T12:45:00.000Z' }),
      ],
      reviews: [
        review({ round: 2, at: sha('c'), verdict: 'changes', findings: [finding('quoted comma')] }),
      ],
    });
    const rounds = runRounds(writing, COMMITS, CREATED);
    expect(rounds.map((r) => r.round)).toEqual([3, 2, 1]);
    expect(rounds[0]?.came).toEqual({ name: 'In progress', state: 'run' });
    expect(rounds[0]?.writer.commits.map((c) => c.subject)).toEqual(['Commit d']);
    expect(rounds[0]?.check).toBeUndefined();
    expect(rounds[2]?.came).toEqual({
      name: 'Check failed',
      state: 'fail',
      words: 'pnpm check',
      end: '2:01',
    });
    expect(rounds[1]?.writer.words).toBe('Fixed the failing check');
    // At it now.
    expect(rounds[0]?.writer.words).toBe('Fixes the proven defect');
  });

  it("ends the writer's time at the start of the check running now", () => {
    const checking = detail({
      step: 'checking',
      round: 1,
      live: {
        kind: 'check',
        started: '2026-11-03T12:40:00.000Z',
        commands: ['npm test'],
        step: 0,
        since: '2026-11-03T12:40:00.000Z',
        done: [],
      },
    });
    expect(runRounds(checking, COMMITS, CREATED)[0]?.writer.ms).toBe(6 * 60_000);
  });

  it('opens round 1 before anything ran, with no commit', () => {
    const rounds = runRounds(detail({}), [], CREATED);
    expect(rounds).toHaveLength(1);
    expect(rounds[0]?.round).toBe(1);
    expect(rounds[0]?.writer.commits).toEqual([]);
    expect(rounds[0]?.came.name).toBe('In progress');
    expect(rounds[0]?.writer.words).toBe('Works on the brief');
  });
});

describe('a run started again: its rounds clean, the earlier runs folded (decisions 1141–1144)', () => {
  // Run 1: three rounds whose checks failed, stopped at 12:31; the person's message at 12:45
  // starts run 2. Newest first: e is run 2's, d round 3's, c round 2's, b and a round 1's.
  const RUN = [commit('e', 4, 2), ...COMMITS];
  const failed = (round: number, c: string, started: string) =>
    check({ round, run: 1, at: sha(c), ok: false, failed: 'npm test', started, ms: 60_000 });
  const stopped = {
    round: 1,
    rounds: 3,
    checks: [
      failed(1, 'b', '2026-11-03T12:37:00.000Z'),
      failed(2, 'c', '2026-11-03T12:40:00.000Z'),
      failed(3, 'd', '2026-11-03T12:44:00.000Z'),
    ],
    run: 2,
    runs: [
      {
        run: 1,
        at: '2026-11-03T12:55:00.000Z',
        by: 'message' as const,
        after: 'stuck' as const,
        note: 'the check failed 3 times: npm test',
      },
    ],
  };

  it("after a restart, the newest row is the new run's round 1, not the old run's round 3", () => {
    const rounds = runRounds(detail({ ...stopped, step: 'writing' }), RUN, CREATED);
    expect(rounds.map((r) => [r.round, r.current, r.came.name])).toEqual([
      [1, true, 'In progress'],
    ]);
  });

  it("draws the new run's round 1 alone, in progress, from the person's message", () => {
    const writing = detail({ ...stopped, step: 'writing' });
    const { current, earlier } = runTimeline(writing, RUN, CREATED);
    expect(current.map((r) => [r.round, r.current, r.came.name])).toEqual([
      [1, true, 'In progress'],
    ]);
    expect(current[0]?.from).toBe(Date.parse('2026-11-03T12:55:00.000Z'));
    expect(current[0]?.writer.commits.map((c) => c.subject)).toEqual(['Commit e']);
    expect(current[0]?.writer.words).toBe('Works on your message');
    // runRounds is the current run's.
    expect(runRounds(writing, RUN, CREATED).map((r) => r.round)).toEqual([1]);
    // The earlier run folds to a line, its rounds kept to open.
    expect(earlier).toHaveLength(1);
    expect(earlier[0]).toMatchObject({
      run: 1,
      came: { name: 'Stopped after 3 rounds', state: 'stop', words: 'Check failed' },
      at: Date.parse('2026-11-03T12:45:00.000Z'),
      landings: [],
    });
    expect(earlier[0]?.rounds.map((r) => [r.round, r.current, r.came.name])).toEqual([
      [3, false, 'Check failed'],
      [2, false, 'Check failed'],
      [1, false, 'Check failed'],
    ]);
    expect(earlier[0]?.rounds[2]?.writer.commits.map((c) => c.subject)).toEqual([
      'Commit b',
      'Commit a',
    ]);
  });

  it("puts the new run's check on its round 1, the newest row, never the old round 3", () => {
    const checking = detail({
      ...stopped,
      step: 'reviewing',
      checks: [
        ...stopped.checks,
        check({ round: 1, run: 2, at: sha('e'), started: '2026-11-03T13:01:00.000Z' }),
      ],
    });
    const { current, earlier } = runTimeline(checking, RUN, CREATED);
    expect(current.map((r) => [r.round, r.came.name])).toEqual([[1, 'In progress']]);
    expect(current[0]?.check?.at).toBe(sha('e'));
    expect(current[0]?.writer.commits.map((c) => c.subject)).toEqual(['Commit e']);
    expect(current[0]?.writer.ms).toBe(6 * 60_000);
    expect(earlier[0]?.rounds[0]?.check?.at).toBe(sha('d'));
  });

  it("says a run sent back by a landing, and its writer's merge of main as one line", () => {
    // Run 1: round 1 proved a defect, round 2 approved; its landing conflicted at 12:50 and
    // went back. The writer merged main in (m), which brought main's commit s along.
    const merge: WorkspaceCommit = {
      ...commit('m', 0, 0),
      subject: "Merge branch 'main' into feature/discount",
      merge: true,
    };
    const side: WorkspaceCommit = {
      ...commit('s', 40, 3),
      subject: 'Merge feature/other: its landing',
      side: true,
    };
    const conflicted: HiveLanding = {
      round: 2,
      at: sha('c'),
      into: 'main',
      entry: 'm1',
      queued: '2026-11-03T12:49:00.000Z',
      ended: '2026-11-03T12:49:30.000Z',
      outcome: 'conflict',
    };
    const back = detail({
      step: 'reviewing',
      round: 1,
      checks: [
        check({ round: 1, run: 1, at: sha('b'), started: '2026-11-03T12:37:00.000Z' }),
        check({ round: 2, run: 1, at: sha('c'), started: '2026-11-03T12:40:00.000Z' }),
        check({
          round: 1,
          run: 2,
          at: sha('m'),
          wrote: '2026-11-03T13:00:00.000Z',
          started: '2026-11-03T13:00:40.000Z',
        }),
      ],
      reviews: [
        review({ round: 1, run: 1, at: sha('b'), verdict: 'changes', findings: [finding('x')] }),
        review({ round: 2, run: 1, at: sha('c') }),
      ],
      run: 2,
      runs: [{ run: 1, at: '2026-11-03T12:50:00.000Z', by: 'landing', outcome: 'conflict' }],
    });
    const { current, earlier } = runTimeline(back, [merge, side, ...COMMITS.slice(1)], CREATED);
    expect(current.map((r) => [r.round, r.current])).toEqual([[1, true]]);
    const writer = current[0]?.writer;
    expect(writer?.words).toBe('Went back to land');
    // Its own commits only: the merge is a line, main's commit is not the writer's.
    expect(writer?.commits).toEqual([]);
    expect(writer?.merges.map((c) => c.sha)).toEqual([sha('m')]);
    expect(writer?.brought).toBe(1);
    expect([writer?.added, writer?.removed]).toEqual([0, 0]);
    expect(mergeWords('main', writer!)).toBe('Merged main in, with 1 of its commits');
    // The wait for the merge queue and the send-back is not the writer's: from its message on.
    expect(writer?.ms).toBe(40_000);
    expect(current[0]?.from).toBe(Date.parse('2026-11-03T13:00:00.000Z'));
    expect(earlier[0]).toMatchObject({
      run: 1,
      came: {
        name: 'Sent back after 2 rounds',
        state: 'warning',
        words: 'It conflicted with the start branch',
      },
    });
    // The landing that sent it back goes with run 1, not above the new run's rounds.
    const timeline = runTimeline(
      { ...back, landings: [conflicted, { ...conflicted, queued: '2026-11-03T13:02:00.000Z' }] },
      [merge, side, ...COMMITS.slice(1)],
      CREATED,
    );
    expect(timeline.earlier[0]?.landings.map((l) => l.queued)).toEqual([conflicted.queued]);
    expect(timeline.landings.map((l) => l.queued)).toEqual(['2026-11-03T13:02:00.000Z']);
    expect(earlier[0]?.rounds.map((r) => [r.round, r.came.name])).toEqual([
      [2, 'Review approved it'],
      [1, 'Review found a defect'],
    ]);
  });

  it('says a run the person started again with a message', () => {
    const again = detail({
      ...stopped,
      runs: [{ run: 1, at: '2026-11-03T12:55:00.000Z', by: 'message' }],
    });
    expect(runTimeline(again, RUN, CREATED).earlier[0]?.came).toEqual({
      name: 'Started again after 3 rounds',
      state: 'paused',
      words: 'By your message, its last round: check failed',
    });
  });

  it("leaves a pause out of the writer's time: from when its message was taken", () => {
    const paused = detail({
      step: 'reviewing',
      round: 2,
      checks: [
        check({ round: 1, at: sha('b'), started: '2026-11-03T12:37:00.000Z', ms: 60_000 }),
        check({
          round: 2,
          at: sha('c'),
          wrote: '2026-11-03T13:30:00.000Z',
          started: '2026-11-03T13:32:00.000Z',
        }),
      ],
    });
    const [two] = runTimeline(paused, COMMITS.slice(1), CREATED).current;
    expect(two?.writer.ms).toBe(2 * 60_000);
  });

  it("says a merge's other commits as one line, with how many it brought", () => {
    const writer = { commits: [], merges: [commit('m', 0, 0)], brought: 3 };
    expect(mergeWords('main', writer)).toBe('Merged main in, with 3 of its commits');
    expect(mergeWords('main', { ...writer, brought: 0 })).toBe('Merged main in');
    expect(mergeWords('main', { ...writer, merges: [] })).toBeNull();
  });

  it('draws an old record, with no run, as one run', () => {
    const old = detail({
      step: 'stuck',
      round: 2,
      checks: [check({ round: 1, at: sha('b') }), check({ round: 2, at: sha('c'), ok: false })],
    });
    const { current, earlier } = runTimeline(old, COMMITS.slice(1), CREATED);
    expect(current.map((r) => r.round)).toEqual([2, 1]);
    expect(earlier).toEqual([]);
  });
});

describe("a finished check's commands (decision 862)", () => {
  it('marks each command passed or failed with its time, and those after a failure not run', () => {
    expect(
      checkRows(
        check({
          ok: false,
          commands: ['pnpm install', 'pnpm check', 'pnpm test:e2e', 'pnpm build'],
          steps: [
            { command: 'pnpm install', ok: true, ms: 20_000 },
            { command: 'pnpm check', ok: true, ms: 111_000 },
            { command: 'pnpm test:e2e', ok: false, ms: 408_000 },
          ],
        }),
      ),
    ).toEqual([
      { command: 'pnpm install', mark: 'passed', time: '0:20' },
      { command: 'pnpm check', mark: 'passed', time: '1:51' },
      { command: 'pnpm test:e2e', mark: 'failed', time: '6:48' },
      { command: 'pnpm build', mark: 'skipped' },
    ]);
  });

  it('says which command ran a second time (decision 1360)', () => {
    expect(
      checkRows(
        check({
          commands: ['pnpm check', 'pnpm test:e2e'],
          steps: [
            { command: 'pnpm check', ok: true, ms: 111_000, first: 90_000 },
            { command: 'pnpm test:e2e', ok: false, ms: 408_000, first: 400_000 },
          ],
        }),
      ),
    ).toEqual([
      { command: 'pnpm check', mark: 'passed', time: 'Second try, 1:51' },
      { command: 'pnpm test:e2e', mark: 'failed', time: 'Second try, 6:48' },
    ]);
  });

  it('reads a check recorded before its steps (decision 693) as one row', () => {
    expect(checkRows(check({ ok: false, failed: 'npm test', ms: 12_000 }))).toEqual([
      { command: 'npm test', mark: 'failed', time: '0:12' },
    ]);
    expect(checkRows(check({ ok: true, ms: 12_000 }))).toEqual([]);
  });
});

describe("a round's review as its step (decision 864, V119)", () => {
  it('to come, not run, or what it came to', () => {
    expect(reviewStep(undefined, undefined)).toEqual({
      state: 'todo',
      words: 'Starts when the check passes',
    });
    expect(reviewStep(undefined, check({ ok: false }))).toEqual({
      state: 'todo',
      words: 'Not run, the check failed',
    });
    expect(
      reviewStep(review({ model: 'claude-opus-5-5', effort: 'high', ms: 192_000 }), check({})),
    ).toEqual({ state: 'ok', words: 'No defect proven', end: 'Opus 5.5, high, 3:12, $0.42' });
    // The small defects it named and did not send (decision 1393).
    const left = review({ minor: ['a', 'b'] });
    expect(reviewStep(left, check({})).words).toBe('No defect proven, 2 small ones left');
    expect(reviewStep(review({ minor: ['a'] }), check({})).words).toBe(
      'No defect proven, 1 small one left',
    );
    expect(
      reviewStep(
        review({ verdict: 'changes', findings: [finding('a'), finding('b', false)] }),
        check({}),
      ),
    ).toMatchObject({ state: 'fail', words: 'Proved a defect with a failing test' });
    expect(
      reviewStep(review({ verdict: 'changes', findings: [finding('a'), finding('b')] }), check({}))
        .words,
    ).toBe('Proved 2 defects with failing tests');
    const changes = (...findings: HiveReview['findings']) =>
      reviewStep(review({ verdict: 'changes', findings }), check({}));
    expect(changes(unproven('a'))).toMatchObject({
      state: 'warning',
      words: 'Reported a defect, its test gave no answer',
    });
    expect(changes(unproven('a'), unproven('b')).words).toBe(
      'Reported 2 defects, their tests gave no answer',
    );
    expect(changes(finding('a'), unproven('b'))).toMatchObject({
      state: 'fail',
      words: 'Proved a defect with a failing test, 1 more not proven',
    });
    expect(reviewStep(review({ verdict: 'failed' }), check({}))).toMatchObject({
      state: 'warning',
      words: 'Gave no answer',
    });
    expect(reviewStep(review({ verdict: 'unavailable' }), check({})).words).toBe('Not run');
  });
});

describe('a stop and a landing in words (decisions 865, 866)', () => {
  it('says Hive stopped at the round cap, at the budget, or for its note', () => {
    expect(
      stopWords(
        detail({ step: 'stuck', round: 3, note: 'the check failed 3 times: pnpm test:e2e' }),
      ),
    ).toEqual({
      title: 'Hive stopped after 3 rounds',
      why: 'The check failed 3 times: pnpm test:e2e. Each earlier failure went back to the writer, and nothing landed.',
    });
    expect(
      stopWords(
        detail({
          step: 'stuck',
          note: 'its spend reached its budget: $5.02 of $5.00 (writer $4.10, reviews $0.92). Raise the budget in Settings, then send it a message to go on',
        }),
      )?.title,
    ).toBe('Hive stopped at its budget');
    // The kind of stop says it (decision 1361), whatever the round.
    expect(
      stopWords(
        detail({
          step: 'stuck',
          round: 3,
          stop: 'check',
          note: 'the check failed 5 times on the same commit, with nothing changed: npm test',
        }),
      ),
    ).toEqual({
      title: 'Hive stopped: its check keeps failing',
      why: 'The check failed 5 times on the same commit, with nothing changed: npm test. Look at what it needs on this machine, then message the writer.',
    });
    expect(
      stopWords(detail({ step: 'stuck', round: 3, stop: 'failed', note: 'its agent failed twice' }))
        ?.title,
    ).toBe('Hive stopped');
    expect(stopWords(detail({ step: 'stuck', note: 'its agent failed twice: exit 1' }))).toEqual({
      title: 'Hive stopped',
      why: 'Its agent failed twice: exit 1.',
    });
    expect(stopWords(detail({ step: 'writing' }))).toBeNull();
  });

  const ENDED = '2026-11-03T12:44:00.000Z';
  const landing = (over: Partial<HiveLanding> = {}): HiveLanding => ({
    round: 2,
    at: sha('c'),
    into: 'main',
    entry: 'm1',
    queued: ENDED,
    ...over,
  });
  const request = (over: Partial<HiveRequest> = {}): HiveRequest => ({
    forge: 'github',
    number: 12,
    url: 'https://github.com/acme/app/pull/12',
    into: 'main',
    at: sha('c'),
    opened: ENDED,
    state: 'open',
    ...over,
  });
  const lands = (over: Partial<WorkspaceHiveDetail>) => landSteps(detail(over));

  it('says what it will do, then where it is', () => {
    expect(lands({})).toEqual([
      { state: 'todo', words: 'After an approval: the merge queue, then push' },
    ]);
    expect(lands({ request: request() })).toEqual([
      { state: 'todo', words: 'After an approval: the pull request into main' },
    ]);
    expect(lands({ step: 'stuck' })).toEqual([{ state: 'todo', words: 'Nothing landed' }]);
    expect(lands({ step: 'landing', landings: [landing()] })).toMatchObject([
      { state: 'run', words: 'In the merge queue, into main' },
    ]);
    expect(lands({ step: 'landing', landings: [landing({ state: 'checking' })] })).toMatchObject([
      { state: 'run', words: 'Checks the merge into main' },
    ]);
    expect(lands({ step: 'landing', landings: [landing({ state: 'ready' })] })).toMatchObject([
      { state: 'you', words: 'main waits for your checkout' },
    ]);
    expect(
      lands({
        step: 'landing',
        request: request(),
        landings: [landing({ via: 'request', entry: '#12' })],
      }),
    ).toMatchObject([{ state: 'you', words: 'Waits for your merge on GitHub' }]);
  });

  it('says where it landed, what was pushed and when', () => {
    const landed = landing({
      ended: ENDED,
      outcome: 'landed',
      merge: '20c37bc' + '0'.repeat(33),
      pushed: { ok: true, remote: 'origin' },
    });
    expect(lands({ step: 'landed', landings: [landed] })).toEqual([
      {
        state: 'ok',
        words: 'main is at 20c37bc, pushed to origin with its branch',
        at: ENDED,
        landing: landed,
      },
    ]);
    const kept = { ...landed, pushed: { ok: false, remote: 'origin', error: 'no route' } };
    expect(lands({ step: 'landed', landings: [kept] })).toMatchObject([
      { state: 'warning', words: 'main is at 20c37bc, not pushed to origin', says: 'no route' },
    ]);
    const merged = landing({ via: 'request', entry: '#12', outcome: 'landed', ended: ENDED });
    expect(
      lands({
        step: 'landed',
        landings: [merged],
        request: request({ state: 'merged', pulled: { at: ENDED, ok: false, error: 'diverged' } }),
      }),
    ).toMatchObject([
      { state: 'warning', words: 'Merged on GitHub', says: 'main was not brought up: diverged' },
    ]);
  });

  it("each landing that failed in this run is a step; one of the run before is not this run's", () => {
    const conflict = landing({ outcome: 'conflict', files: ['a.ts'], ended: ENDED });
    expect(lands({ step: 'stuck', landings: [conflict, conflict] })).toMatchObject([
      { state: 'fail', words: 'Conflicts with main: a.ts' },
      { state: 'fail', words: 'Conflicts with main: a.ts' },
    ]);
    expect(
      lands({
        run: 2,
        runs: [{ run: 1, at: '2026-11-03T12:50:00.000Z', by: 'landing', outcome: 'conflict' }],
        landings: [conflict],
      }),
    ).toEqual([{ state: 'todo', words: 'After an approval: the merge queue, then push' }]);
  });

  it('its pull request as a row: its name, its state, what Symbiote posted on it', () => {
    expect(requestRow(request())).toEqual({
      name: '#12 on GitHub',
      state: 'you',
      words: 'Open, waiting for your merge',
      about: 'At ccccccc. Symbiote’s review: not posted yet',
    });
    expect(requestRow(request({ state: 'merged' }))).toMatchObject({
      state: 'ok',
      words: 'Merged',
    });
    expect(requestRow(request({ conflict: true }))).toMatchObject({
      state: 'fail',
      words: 'Cannot be merged, a conflict with main',
    });
  });
});
