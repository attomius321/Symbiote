// V91 (decisions 854, 855) and V119 (decision 1268): normal mode's Overview from what the list and the
// day read record — what waits for the person, each with what it takes to decide it, and merged today.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  BranchReviewList,
  BranchReviewSummary,
  MergeEntry,
  WorkspaceDay,
  WorkspaceSummary,
} from '@symbiote/core';
import { modelOf } from '../src/workspaces/run-choices.js';
import { workspaceGroups } from '../src/workspaces/workspace-groups.js';
import {
  atWork,
  findingsOf,
  inbox,
  mergedRows,
  type InboxRow,
  type MergedRow,
} from '../src/overview/normal-overview.js';

const zone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Bucharest';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

/** 3 November at `hh:mm` local. */
const today = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2026, 10, 3, (h ?? 0) - 2, m ?? 0)).toISOString();
};
const TIP = 'b'.repeat(40);

const summary = (branch: string, over: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  branch,
  title: branch,
  base: 'a'.repeat(40),
  from: 'main',
  created: '2026-11-03T06:00:00.000Z',
  planFirst: false,
  brief: 'A brief',
  worktree: { path: `/work/${branch}`, exists: true, changed: 0 },
  tip: TIP,
  ahead: 0,
  merged: false,
  agent: { state: 'done', kind: 'claude' },
  ...over,
});

const review = (branch: string, over: Partial<BranchReviewSummary> = {}): BranchReviewSummary => ({
  branch,
  base: 'a'.repeat(40),
  head: TIP,
  updated: today('12:00'),
  marks: 0,
  refs: [{ name: branch, since: 0 }] as BranchReviewSummary['refs'],
  added: [],
  ...over,
});

const reviews = (list: BranchReviewSummary[]): BranchReviewList => ({
  defaultBranch: 'main',
  reviewer: 'ada',
  place: 'repository',
  reviews: list,
});

const entry = (branch: string, over: Partial<MergeEntry> = {}): MergeEntry => ({
  id: `m-${branch}`,
  branch,
  head: TIP,
  into: 'main',
  title: `Merge ${branch}: ${branch}`,
  state: 'queued',
  queued: today('12:50'),
  updated: today('12:50'),
  ...over,
});

const plan = summary('feature/saved-carts', {
  title: 'Save a cart for later',
  planFirst: true,
  agent: { state: 'plan-ready', kind: 'claude' },
  activity: {
    since: today('12:49'),
    report: { at: today('12:49'), text: '# Plan', about: 'One saved cart an account.' },
  },
});
const asks = summary('fix/shipping-tax', {
  title: 'Charge tax on shipping',
  agent: { state: 'needs-you', kind: 'claude' },
  activity: {
    since: today('12:52'),
    asks: {
      at: today('12:52'),
      session: 's',
      kind: 'asks',
      tool: 'AskUserQuestion',
      questions: [
        { question: 'Tax shipping for EU orders only?', options: ['EU only', 'Everywhere'] },
      ],
    },
  },
});
const permission = (branch: string, tool: string, input: unknown) =>
  summary(branch, {
    agent: { state: 'needs-you', kind: 'claude', waitingFor: 'permission prompt' },
    activity: {
      since: today('12:53'),
      asks: {
        at: today('12:53'),
        session: 's',
        kind: 'asks',
        tool,
        input: JSON.stringify(input),
      },
    },
  });
const toReview = summary('feature/discount-code', {
  title: 'Add a discount code',
  ahead: 3,
  agent: { state: 'ready', kind: 'claude' },
  activity: {
    since: today('12:46'),
    report: { at: today('12:46'), text: 'A code takes a percentage off.' },
  },
});
const again = summary('feature/again', {
  title: 'Reviewed once',
  ahead: 5,
  agent: { state: 'ready', kind: 'codex' },
  activity: { since: today('12:40') },
});
const approved = summary('feature/approved', {
  title: 'Approved one',
  ahead: 2,
  agent: { state: 'ready', kind: 'claude' },
  activity: { since: today('12:30') },
});
const answered = summary('spike/catalog-search', {
  title: 'Which search library fits the catalog?',
  agent: { state: 'done', kind: 'claude' },
  activity: {
    since: today('12:47'),
    report: { at: today('12:47'), text: '**Meilisearch** fits.' },
  },
});
const working = summary('feature/stock-levels', {
  agent: { state: 'working', kind: 'claude' },
  activity: { since: today('12:55') },
});
const codexWorking = summary('feature/order-pages', {
  agent: { state: 'working', kind: 'codex' },
  activity: { since: today('12:53') },
});

const list = [plan, asks, toReview, again, approved, answered, working, codexWorking];
const reviewList = reviews([
  review('feature/again', {
    refs: [{ name: 'feature/again', since: 2 }] as BranchReviewSummary['refs'],
  }),
  review('feature/approved', {
    verdict: { event: 'approve', head: TIP, at: today('12:31'), comments: 0, merged: false },
  }),
]);
const waitingMerge = entry('feature/conflicted', {
  state: 'needs-you',
  conflicts: ['src/a.ts'],
  updated: today('12:20'),
});
const queued = entry('fix/order-total-rounding', { state: 'checking' });

describe('the inbox', () => {
  let rows: InboxRow[] = [];
  beforeAll(() => {
    rows = inbox(workspaceGroups(list, reviewList), [waitingMerge, queued], reviewList);
  });

  it('lists what waits for the person, the oldest first, and nothing at work', () => {
    expect(rows.map((r) => r.branch)).toEqual([
      'feature/conflicted',
      'feature/approved',
      'feature/again',
      'feature/discount-code',
      'spike/catalog-search',
      'feature/saved-carts',
      'fix/shipping-tax',
    ]);
  });

  it('gives each row its one action, the one the workspace page or the card already has', () => {
    const by = Object.fromEntries(rows.map((r) => [r.branch, [r.kind, r.action]]));
    expect(by).toEqual({
      'feature/saved-carts': ['plan', 'respond'],
      'fix/shipping-tax': ['asks', 'respond'],
      'feature/discount-code': ['review', 'review'],
      'feature/again': ['review', 'review'],
      'feature/approved': ['approved', 'merge'],
      'spike/catalog-search': ['answered', 'read'],
      'feature/conflicted': ['merge', 'open'],
    });
  });

  const of = (branch: string) => rows.find((r) => r.branch === branch);

  it('says what a checked change leaves to look at (V120)', () => {
    const checked = (workspace: typeof toReview, left: number) => ({
      ...workspace,
      check: { state: 'done' as const, left },
    });
    const found = inbox(
      workspaceGroups([checked(toReview, 5), checked(again, 0)], reviewList),
      [],
      reviewList,
    );
    expect(found.map((row) => [row.words, row.detail])).toEqual([
      ['Review again', '2 commits since your review, nothing to check'],
      ['Ready to review', '5 to check'],
    ]);
    // Its row says of the graph's findings the errors alone; one that was not checked says all.
    expect(found.map((row) => row.checked)).toEqual([true, true]);
    expect(rows.filter((row) => 'checked' in row)).toEqual([]);
  });

  it("says what each waits on in the sidebar's words, and how much there is", () => {
    const said = Object.fromEntries(rows.map((r) => [r.branch, [r.words, r.detail]]));
    expect(said).toEqual({
      'feature/saved-carts': ['Plan ready', undefined],
      'fix/shipping-tax': ['Asks a question', undefined],
      'feature/discount-code': ['Ready to review', '3 commits'],
      'feature/again': ['Review again', '5 commits, 2 since your review'],
      'feature/approved': ['Approved', '2 commits'],
      'spike/catalog-search': ['Answered', 'no commits'],
      'feature/conflicted': ['Its merge needs you', 'into main'],
    });
  });

  it("gives what it takes to decide it there: the report's first words, the question whole", () => {
    expect(of('feature/saved-carts')).toMatchObject({
      title: 'Save a cart for later',
      says: 'One saved cart an account.',
      since: today('12:49'),
    });
    expect(of('feature/discount-code')?.says).toBe('A code takes a percentage off.');
    expect(of('spike/catalog-search')?.says).toBe('**Meilisearch** fits.');
    expect(of('fix/shipping-tax')).toMatchObject({
      questions: [
        { question: 'Tax shipping for EU orders only?', options: ['EU only', 'Everywhere'] },
      ],
    });
    expect(of('fix/shipping-tax')?.says).toBeUndefined();
    expect(of('feature/conflicted')).toMatchObject({
      key: 'merge:m-feature/conflicted',
      says: 'Conflicts with main in 1 file',
      entry: waitingMerge,
    });
  });

  it("says a permission's command as code, another tool's in words", () => {
    const [run, edit] = inbox(
      workspaceGroups(
        [
          permission('fix/a', 'Bash', { command: 'npm install pg' }),
          permission('fix/b', 'Edit', { file_path: '/work/fix/b/src/a.ts' }),
        ],
        null,
      ),
      [],
      null,
    );
    expect(run).toMatchObject({ words: 'Asks permission', says: 'npm install pg', code: true });
    expect(edit).toMatchObject({ words: 'Asks permission', says: 'Edit src/a.ts' });
    expect(edit?.code).toBeUndefined();
  });

  it('says an interrupted turn, and why Hive stopped', () => {
    const [interrupted, stopped] = inbox(
      workspaceGroups(
        [
          summary('fix/a', {
            agent: { state: 'needs-you', kind: 'claude', interrupted: true },
            activity: { since: today('12:00') },
          }),
          summary('fix/b', {
            agent: { state: 'done', kind: 'claude' },
            activity: { since: today('12:10') },
            hive: { off: true, step: 'stuck', note: 'the check failed 3 times' } as Partial<
              NonNullable<WorkspaceSummary['hive']>
            > as NonNullable<WorkspaceSummary['hive']>,
          }),
        ],
        null,
      ),
      [],
      null,
    );
    expect(interrupted).toMatchObject({
      words: 'Interrupted',
      says: 'Its turn was stopped. It waits at its prompt.',
    });
    expect(stopped).toMatchObject({ words: 'Hive stopped', says: 'The check failed 3 times' });
  });

  it('has a merge that waits for the person in place of its workspace, never both', () => {
    const state = (over: Partial<MergeEntry>) =>
      inbox(workspaceGroups([approved], reviewList), [entry('feature/approved', over)], reviewList);
    // Under way: nothing to do, it is under Merging.
    expect(state({ state: 'checking' })).toEqual([]);
    expect(state({ state: 'ready' })).toMatchObject([
      { kind: 'merge', words: 'Ready to land', action: 'open' },
    ]);
    expect(
      state({
        state: 'failed',
        check: { commands: ['npm test'], ok: false, failed: 'npm test' } as MergeEntry['check'],
      }),
    ).toMatchObject([
      { kind: 'merge', words: 'Its merge failed', says: 'The check failed: npm test' },
    ]);
    // Landed and then committed to: the workspace's again.
    expect(state({ state: 'landed' })).toMatchObject([{ kind: 'approved' }]);
  });

  it('is empty without workspaces', () => {
    expect(inbox(workspaceGroups([], null), [], null)).toEqual([]);
  });
});

describe('merged today and this week', () => {
  const day: WorkspaceDay = {
    since: '2026-10-27T22:00:00.000Z',
    into: 'main',
    events: [],
    merges: [
      {
        sha: '0e44b7d'.padEnd(40, '0'),
        at: '2026-10-31T09:00:00.000Z',
        subject: "Merge branch 'old'",
        into: 'main',
        pushed: true,
      },
      {
        sha: '3c1e0f2'.padEnd(40, '0'),
        at: today('11:20'),
        subject: 'Merge feature/receipt: Email a receipt after checkout',
        into: 'main',
        branch: 'feature/receipt',
        pushed: true,
      },
      {
        // A person's merge, "Merge <ID>: <title>": no workspace of that name, its subject whole.
        sha: 'd74b372'.padEnd(40, '0'),
        at: today('06:27'),
        subject: "Merge V90: a review's pages redesigned",
        into: 'main',
        branch: 'V90',
        pushed: true,
      },
      {
        sha: '5a77b31'.padEnd(40, '0'),
        at: today('10:02'),
        subject: 'Merge fix/coupon: Rename the coupon field',
        into: 'main',
        branch: 'fix/coupon',
        pushed: false,
      },
    ],
    started: {
      'feature/receipt': today('09:20'),
      'fix/coupon': today('08:02'),
      old: '2026-10-30T09:00:00.000Z',
    },
    hive: [],
  };
  const fastForward = entry('feature/ff', {
    state: 'landed',
    strategy: 'fast-forward',
    merge: 'ffff'.padEnd(40, 'f'),
    landed: today('12:10'),
    pushed: { ok: true, remote: 'origin' },
    by: 'hive',
  });
  const landedReceipt = entry('feature/receipt', {
    state: 'landed',
    merge: '3c1e0f2'.padEnd(40, '0'),
    landed: today('11:20'),
  });
  let rows: MergedRow[] = [];
  beforeAll(() => {
    rows = mergedRows(
      day,
      [fastForward, landedReceipt],
      [summary('feature/receipt', { title: 'Email a receipt after checkout', merged: true })],
      reviews([
        review('fix/coupon', {
          verdict: { event: 'approve', head: TIP, at: today('10:00'), comments: 0, merged: true },
        }),
      ]),
    );
  });

  it("takes git's merges and the queue's fast-forwards, once each, oldest first", () => {
    expect(rows.map((r) => r.sha.slice(0, 7))).toEqual([
      '0e44b7d',
      'd74b372',
      '5a77b31',
      '3c1e0f2',
      'fffffff',
    ]);
  });

  it('names each by its workspace, else by the merger’s subject, and says who approved it', () => {
    const [old, person, coupon, receipt, ff] = rows;
    expect(old).toMatchObject({ title: "Merge branch 'old'", pushed: true });
    expect(person).toMatchObject({ title: "Merge V90: a review's pages redesigned" });
    expect(old?.by).toBeUndefined();
    expect(coupon).toMatchObject({ title: 'Rename the coupon field', pushed: false, by: 'you' });
    expect(receipt).toMatchObject({ title: 'Email a receipt after checkout', by: 'you' });
    expect(ff).toMatchObject({ branch: 'feature/ff', pushed: true, by: 'hive', into: 'main' });
  });
});

describe('findingsOf (V93, decision 892)', () => {
  it('is the findings of a change that was analyzed, by its tip', () => {
    const graphs = [
      { base: 'a', head: 'tip-1', errors: 1, warnings: 2 },
      { base: 'a', head: 'tip-9', errors: 4, warnings: 0 },
    ];
    expect(findingsOf('tip-9', graphs)).toEqual(graphs[1]);
    expect(findingsOf('tip-2', graphs)).toBeUndefined();
    expect(findingsOf(null, graphs)).toBeUndefined();
  });
});

describe('atWork: what goes on in a workspace of the Working part', () => {
  const one = (over: Partial<WorkspaceSummary>) => {
    const { working } = workspaceGroups([summary('feature/a', { ahead: 1, ...over })], null);
    return working.map(atWork);
  };
  it('is what its agent does, on what, since its turn began', () => {
    const since = today('11:58');
    const doing = { tool: 'Bash', subject: 'npm test' };
    expect(
      one({ agent: { state: 'working', kind: 'claude' }, activity: { since, doing } }),
    ).toEqual([{ words: 'Running npm test. Claude Code', since }]);
    const agent = { state: 'working', kind: 'claude', model: 'opus' } as const;
    expect(one({ agent, activity: { since } })).toEqual([
      { words: `Working. Claude Code, ${modelOf(agent)}`, since },
    ]);
    expect(modelOf(agent)).toBeTruthy();
  });
  it('is Symbiote’s check of what its agent made, which is done (V120)', () => {
    const agent = { state: 'checking', kind: 'codex' } as const;
    const activity = { since: today('11:40') };
    const since = today('11:55');
    expect(one({ agent, activity, check: { state: 'running', since } })).toEqual([
      { words: 'Symbiote checks the change', since },
    ]);
    expect(one({ agent, activity, check: { state: 'waiting' } })).toEqual([
      { words: 'Its check is queued' },
    ]);
  });
});
