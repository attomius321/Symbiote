// HV13b (decisions 1106–1115): the queue on the fake forge — let-in issues in the order of their
// labels, one classification at a time, a take started while fewer than `hive.issues.atOnce`
// workspaces from issues are open, HV5's gate holding classifications and starts until the reset,
// each change of place, the precision bar and its override; Hive's runner pausing it all while
// Hive is off. The classifier and the workspaces' start are fakes; the start from an issue is
// HV10's own. Nothing leaves the machine.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  openRepo,
  type ClassifierAnswer,
  type ClassifierStanding,
  type HivePause,
  type IssueRecord,
  type WorkspaceSummary,
} from '@symbiote/core';
import { GitHubForge, type Forge } from '@symbiote/forge';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { fakeForge, type FakeForge, type FakeIssue } from '../../forge/test/fake-forge.js';
import { clearConditional } from '../../forge/src/http.js';
import { repositoryHive } from '../src/hive.js';
import type { HiveLander, HiveRunnerOptions } from '../src/hive-context.js';
import { hiveRunner } from '../src/hive-runner.js';
import { issueSnapshot } from '../src/issue-snapshot.js';
import { issueStarter } from '../src/issue-start.js';
import { issueWatch } from '../src/issue-watch.js';
import {
  issueQueue,
  readQueue,
  readQueueConfig,
  type IssueQueueOptions,
} from '../src/issue-queue.js';
import {
  ownAnswers,
  readIssueEvents,
  readIssueRecord,
  writeIssueRecord,
  type IssueEvent,
} from '../src/issue-record.js';
import { reviewPlace } from '../src/reviews.js';
import { symbioteFolder } from '../src/workspace-record.js';

const ANSWERS = JSON.parse(
  readFileSync(new URL('./fixtures/classifier/opus-p2-answers.json', import.meta.url), 'utf8'),
) as Record<string, { answer: ClassifierAnswer }>;
const TAKE = ANSWERS.a01!.answer;
const FORGE = { kind: 'github' as const, host: 'github.com', project: 'acme/app' };

let fake: FakeForge | undefined;
const cleanups: (() => void)[] = [];
afterEach(async () => {
  await fake?.close_();
  fake = undefined;
  clearConditional();
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** An issue labelled `symbiote` by a maintainer at `at`. */
const issue = (number: number, at: string, more: Partial<FakeIssue> = {}): FakeIssue => ({
  number,
  title: `Issue ${number}`,
  body: 'It breaks.',
  state: 'open',
  author: 'outsider',
  updated: '2026-11-15T09:00:00Z',
  labels: [{ name: 'symbiote', color: 'ededed' }],
  labelledBy: { symbiote: { login: 'maintainer', at } },
  ...more,
});

/** A decision the fake classifier gives: a take, unless the script says otherwise. */
type Decision = Partial<Pick<IssueRecord, 'decision' | 'held' | 'refusal'>> & {
  identity?: string;
};

function config(more: Record<string, unknown> = {}) {
  return { hive: { issues: { watch: { on: true }, ...more } } };
}

async function setup({
  issues = [issue(7, '2026-11-15T08:00:00Z')],
  settings = {},
  meets = true,
  script = {},
  root = tempDir(),
  folder = join(root, 'symbiote'),
}: {
  issues?: FakeIssue[];
  settings?: Record<string, unknown>;
  meets?: boolean;
  script?: Record<number, Decision[]>;
  /** The repository's root, and its records' folder (a runner's: its review place). */
  root?: string;
  folder?: string;
} = {}) {
  mkdirSync(join(root, 'symbiote'), { recursive: true });
  const configFile = join(root, 'symbiote', 'config.json');
  writeFileSync(configFile, JSON.stringify(config(settings)));
  const made = await fakeForge('github');
  fake = made;
  made.issues.push(...issues);
  made.access = { maintainer: 'write', ada: 'admin' };
  const forge: Forge = new GitHubForge(
    'github.com',
    'acme/app',
    { GITHUB_API_URL: made.url, GITHUB_TOKEN: 'ghp_x' },
    () => undefined,
  );
  const clock = { at: Date.parse('2026-11-15T10:00:00Z') };
  const now = () => new Date(clock.at);
  const found = () => Promise.resolve({ forge });

  /** The issue now, as the classifier would read it (decision 1057). */
  const read: IssueQueueOptions['read'] = async (number) => {
    const now = await forge.getIssue(number);
    const hash = issueSnapshot(now, '', await ownAnswers(folder, number)).hash;
    return { issue: now, hash };
  };

  const state = {
    meets,
    pause: null as HivePause | null,
    hold: null as HivePause | null,
    identity: 'id-1',
    /** Each classification asked, by number. */
    classified: [] as number[],
    /** A classification waits on this while set. */
    wait: null as Promise<void> | null,
    /** The workspaces open (the page's list), and each start's request. */
    open: [] as WorkspaceSummary[],
    started: [] as { number: number; branch: string }[],
  };

  async function classify(number: number): Promise<IssueRecord> {
    state.classified.push(number);
    if (state.wait) await state.wait;
    const next = script[number]?.shift() ?? {};
    const { hash } = (await read(number)) as { hash: string };
    const at = new Date(clock.at).toISOString();
    const decision = next.decision ?? 'take';
    const record: IssueRecord = {
      forge: FORGE,
      number,
      url: `https://github.com/acme/app/issues/${number}`,
      title: `Issue ${number}`,
      state: 'open',
      snapshot: {
        hash,
        at,
        text: '…',
        read: { members: 0, author: 0 },
        outside: 0,
        flags: [],
      },
      decision,
      ...(next.held ? { held: next.held } : {}),
      ...(next.refusal ? { refusal: next.refusal } : {}),
      ...(decision === 'failed'
        ? { failed: 'no answer' }
        : { answer: { ...TAKE, decision: decision === 'take' ? 'take' : decision } }),
      classifier: {
        agent: 'claude',
        model: 'opus',
        effort: 'high',
        prompt: 'p',
        card: 'c',
        rules: 1,
        identity: next.identity ?? state.identity,
      },
      run: { at, ms: 1000, cost: 0.03, tries: 1 },
    };
    await writeIssueRecord(folder, record);
    return record;
  }

  const record = (number: number) => readIssueRecord(folder, number, FORGE);
  const standing = (): ClassifierStanding => ({
    identity: state.identity,
    classified: { take: 0, held: 0, ask: 0, refuse: 0, failed: 0 },
    judged: { right: state.meets ? 20 : 3, wrong: 0 },
    marked: 0,
    others: { ask: { right: 0, wrong: 0 }, refuse: { right: 0, wrong: 0 } },
    needed: state.meets ? 0 : 17,
    bar: { takes: 20, right: 0.95 },
    hostile: null,
    meets: state.meets,
  });
  const classifier = {
    classify,
    record,
    standing: () => Promise.resolve({ standing: standing() }),
  };
  const starter = issueStarter({
    hive: () => Promise.resolve(true),
    classifier,
    async now(number) {
      const now = await read(number);
      return 'why' in now ? now : { hash: now.hash, forge: FORGE };
    },
    folder: () => Promise.resolve(folder),
    workspaces: () => Promise.resolve(state.open),
    taken: () => Promise.resolve(false),
    start(request) {
      const created = new Date(clock.at).toISOString();
      const number = request.issue!.number;
      state.started.push({ number, branch: request.branch });
      const workspace: WorkspaceSummary = {
        branch: request.branch,
        base: 'b'.repeat(40),
        created,
        planFirst: false,
        brief: '',
        worktree: { path: '/w', exists: true },
        tip: null,
        ahead: 0,
        merged: false,
        agent: { state: 'working' },
        issue: request.issue!,
        hive: { step: 'writing' } as WorkspaceSummary['hive'],
      };
      state.open.push(workspace);
      return Promise.resolve({ workspace, prompt: '' });
    },
  });
  const watch = issueWatch({ folder: () => Promise.resolve(folder), root, forge: found, now });
  const options: IssueQueueOptions = {
    folder: () => Promise.resolve(folder),
    root,
    forge: found,
    read,
    classifier,
    starter,
    workspaces: () => Promise.resolve(state.open),
    pacing: {
      usage: () => Promise.resolve(state.pause),
      hold: () => Promise.resolve(state.hold ?? state.pause),
    },
    lookMs: 0,
    now,
  };
  const queue = issueQueue(options);

  /** One look of Hive's runner: the watch, then the queue with what it read; the queue's step done. */
  async function look(advance = 60_000): Promise<void> {
    clock.at += advance;
    const list = await watch.tick();
    await queue.tick(list);
    await queue.idle();
  }

  const events = async (number: number) => readIssueEvents(folder, number);
  const named = async (number: number, ...names: IssueEvent['event'][]) =>
    (await events(number)).filter((e) => names.includes(e.event));
  const queued = async () => (await readQueue(folder, FORGE, 'symbiote')).map((q) => q.number);

  return {
    root,
    configFile,
    folder,
    fake: made,
    forge,
    clock,
    state,
    watch,
    queue,
    options,
    look,
    events,
    named,
    queued,
    record,
    /** An edit on the forge: the issue's body, and its `updated` a minute on. */
    edit(number: number, change: Partial<FakeIssue>) {
      const at = made.issues.find((i) => i.number === number)!;
      Object.assign(at, change, { updated: new Date(clock.at + 1_000).toISOString() });
    },
    /** A workspace of the start's (open) ends as `step`. */
    land(number: number) {
      const w = state.open.find((o) => o.issue?.number === number)!;
      w.hive = { step: 'landed' } as WorkspaceSummary['hive'];
    },
  };
}

const PAUSE: HivePause = {
  reason: 'usage',
  minutes: 300,
  percent: 93,
  pauseAt: 90,
  until: '2026-11-15T15:00:00Z',
  since: '2026-11-15T10:01:00Z',
};

describe('the queue: its order and one classification at a time (decisions 1106, 1107)', () => {
  it('waits in the order the labels were set, not by number or by when they were let in', async () => {
    const s = await setup({
      issues: [
        issue(9, '2026-11-15T08:00:00Z'),
        issue(4, '2026-11-15T07:00:00Z'),
        issue(2, '2026-11-15T09:00:00Z'),
      ],
      meets: false,
    });
    await s.watch.tick();
    expect(await s.queued()).toEqual([4, 9, 2]);
    await s.look();
    await s.look();
    await s.look();
    expect(s.state.classified).toEqual([4, 9, 2]);
  });

  it('classifies one at a time: the second waits until the first is recorded', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
      meets: false,
    });
    let release = () => undefined as void;
    s.state.wait = new Promise<void>((resolve) => (release = resolve));
    const list = await s.watch.tick();
    await s.queue.tick(list);
    await s.queue.tick(null);
    await s.queue.tick(null);
    expect(s.state.classified).toEqual([4]);
    s.state.wait = null;
    release();
    await s.queue.idle();
    await s.queue.tick(null);
    await s.queue.idle();
    expect(s.state.classified).toEqual([4, 9]);
  });

  it('lives in the records: a new queue goes on where the last stopped, nothing classified twice', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
      meets: false,
    });
    await s.look();
    expect(s.state.classified).toEqual([4]);
    const again = issueQueue(s.options);
    await again.tick(await s.watch.tick());
    await again.idle();
    await again.tick(null);
    await again.idle();
    expect(s.state.classified).toEqual([4, 9]);
    expect(await s.queued()).toEqual([4, 9]);
  });

  it('follows the watch: with it off, nothing is classified', async () => {
    const s = await setup();
    await s.watch.tick();
    writeFileSync(s.configFile, JSON.stringify({ hive: { issues: { watch: { on: false } } } }));
    await s.look();
    expect(s.state.classified).toEqual([]);
  });
});

describe('starts, and how many at once (decision 1107)', () => {
  it('a take on its current text starts with no click; the second waits while the first is open', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
    });
    for (let i = 0; i < 6; i++) await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([4]);
    expect(s.state.classified).toEqual([4, 9]);
    expect(await s.queued()).toEqual([9]);
    expect(await s.named(4, 'started')).toHaveLength(1);
    s.land(4);
    await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([4, 9]);
    expect(await s.queued()).toEqual([]);
  });

  it('hive.issues.atOnce 2 starts both', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
      settings: { atOnce: 2 },
    });
    for (let i = 0; i < 6; i++) await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([4, 9]);
  });

  it('a stopped workspace from an issue counts as open, the person’s own too', async () => {
    const s = await setup();
    s.state.open.push({
      branch: 'fix/1-earlier',
      base: 'b'.repeat(40),
      created: '2026-11-15T07:00:00Z',
      planFirst: false,
      brief: '',
      worktree: { path: '/w', exists: true },
      tip: null,
      ahead: 0,
      merged: false,
      agent: { state: 'stopped' },
      issue: {
        forge: 'github',
        host: 'github.com',
        project: 'acme/app',
        number: 1,
        url: '',
        title: '',
        hash: '',
      },
      hive: { step: 'stuck' } as WorkspaceSummary['hive'],
    });
    for (let i = 0; i < 4; i++) await s.look();
    expect(s.state.classified).toEqual([7]);
    expect(s.state.started).toEqual([]);
  });

  it('an ask waits for its author; a refusal leaves the queue', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
      script: { 4: [{ decision: 'ask' }], 9: [{ decision: 'refuse', refusal: 'out-of-scope' }] },
    });
    for (let i = 0; i < 5; i++) await s.look();
    expect(s.state.started).toEqual([]);
    expect(await s.queued()).toEqual([4]);
    expect(await s.named(9, 'out')).toEqual([
      expect.objectContaining({ event: 'out', why: 'refused', label: 'symbiote' }),
    ]);
  });

  it('a held take waits for the person; their Start in Hive starts it', async () => {
    const s = await setup({ script: { 7: [{ decision: 'take', held: ['new-dependency'] }] } });
    for (let i = 0; i < 4; i++) await s.look();
    expect(s.state.started).toEqual([]);
    expect(await s.queued()).toEqual([7]);
  });
});

describe('HV5’s gate holds the queue (decision 1108)', () => {
  it('a pause holds a classification, recorded once; the reset lets it go on with no call', async () => {
    const s = await setup({ meets: false });
    s.state.pause = PAUSE;
    await s.look();
    await s.look();
    await s.look();
    expect(s.state.classified).toEqual([]);
    const held = await s.named(7, 'paused', 'goes-on');
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({
      event: 'paused',
      step: 'classify',
      pause: { until: PAUSE.until },
    });
    s.state.pause = null;
    await s.look();
    expect(s.state.classified).toEqual([7]);
    expect((await s.named(7, 'paused', 'goes-on')).map((e) => e.event)).toEqual([
      'paused',
      'goes-on',
    ]);
  });

  it('a pause holds a start before any workspace is made', async () => {
    const s = await setup();
    await s.look();
    expect(s.state.classified).toEqual([7]);
    s.state.hold = { ...PAUSE, reason: 'trust', folder: '/repo', since: PAUSE.since };
    await s.look();
    await s.look();
    expect(s.state.started).toEqual([]);
    s.state.hold = null;
    await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([7]);
  });
});

describe('what changes an issue’s place (decisions 1031, 1109–1111)', () => {
  it('an edit of a waiting take classifies it again before a start', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
    });
    for (let i = 0; i < 4; i++) await s.look();
    expect(s.state.classified).toEqual([4, 9]);
    s.edit(9, { body: 'It breaks, and here is how.' });
    await s.look();
    await s.look();
    expect(s.state.classified).toEqual([4, 9, 9]);
  });

  it('an ask answered by its author is classified again; an outsider’s comment is not', async () => {
    const s = await setup({
      script: { 7: [{ decision: 'ask' }, { decision: 'ask' }] },
      meets: false,
    });
    await s.look();
    expect(s.state.classified).toEqual([7]);
    s.edit(7, { comments: [{ author: 'someone', body: 'Me too.' }] });
    await s.look();
    await s.look();
    expect(s.state.classified).toEqual([7]);
    s.edit(7, {
      comments: [
        { author: 'someone', body: 'Me too.' },
        { author: 'outsider', body: 'It happens on Linux, every time.' },
      ],
    });
    await s.look();
    expect(s.state.classified).toEqual([7, 7]);
  });

  it('a member’s answer classifies an ask again', async () => {
    const s = await setup({ script: { 7: [{ decision: 'ask' }] }, meets: false });
    await s.look();
    s.edit(7, { comments: [{ author: 'ada', role: 'MEMBER', body: 'The cause is the cache.' }] });
    await s.look();
    expect(s.state.classified).toEqual([7, 7]);
  });

  it('the label removed or the issue closed: out of the queue', async () => {
    const s = await setup({
      issues: [issue(4, '2026-11-15T07:00:00Z'), issue(9, '2026-11-15T08:00:00Z')],
      script: { 4: [{ decision: 'ask' }], 9: [{ decision: 'ask' }] },
    });
    await s.look();
    await s.look();
    s.edit(4, { labels: [] });
    s.edit(9, { state: 'closed' });
    await s.look();
    expect(await s.queued()).toEqual([]);
    expect((await s.named(4, 'out'))[0]).toMatchObject({ why: 'unlabelled' });
    expect((await s.named(9, 'out'))[0]).toMatchObject({ why: 'closed' });
  });

  it('a started workspace goes on: its issue closed writes nothing to it', async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++) await s.look();
    expect(s.state.started).toHaveLength(1);
    s.edit(7, { state: 'closed' });
    await s.look();
    expect(await s.named(7, 'out')).toEqual([]);
    expect(s.state.open[0]?.hive?.step).toBe('writing');
  });

  it('once out, a new label event by a maintainer lets it in again', async () => {
    const s = await setup({
      script: { 7: [{ decision: 'refuse', refusal: 'too-large' }] },
      meets: false,
    });
    await s.look();
    await s.look();
    expect(await s.queued()).toEqual([]);
    // The same label event: nothing new, however often it changes.
    s.edit(7, { body: 'Smaller now.' });
    await s.look();
    expect(await s.queued()).toEqual([]);
    s.edit(7, { labelledBy: { symbiote: { login: 'ada', at: '2026-11-15T11:00:00Z' } } });
    await s.look();
    expect(await s.queued()).toEqual([7]);
    expect((await s.named(7, 'let-in')).map((e) => (e as { by: string }).by)).toEqual([
      'maintainer',
      'ada',
    ]);
    await s.look();
    expect(s.state.classified).toEqual([7, 7]);
  });

  it('classifies an issue at most 5 times a let-in, then it waits for the person', async () => {
    const asks = Array.from({ length: 8 }, () => ({ decision: 'ask' as const }));
    const s = await setup({ script: { 7: asks }, meets: false });
    for (let n = 0; n < 8; n++) {
      s.edit(7, { comments: [{ author: 'outsider', body: `Answer ${n}` }] });
      await s.look();
    }
    expect(s.state.classified).toHaveLength(5);
    expect(await s.queued()).toEqual([7]);
  });

  it('a failed classification waits for the person: never tried again by the queue', async () => {
    const s = await setup({ script: { 7: [{ decision: 'failed' }] } });
    for (let i = 0; i < 4; i++) await s.look();
    expect(s.state.classified).toEqual([7]);
    expect(s.state.started).toEqual([]);
  });

  it('a take under another classifier is classified again before a start', async () => {
    const s = await setup({ script: { 7: [{ decision: 'take', identity: 'old' }] } });
    await s.look();
    await s.look();
    await s.look();
    expect(s.state.classified).toEqual([7, 7]);
    expect(s.state.started.map((w) => w.number)).toEqual([7]);
  });
});

describe('the precision bar and its override (decisions 1010, 1113, 1115)', () => {
  it('below the bar: classified and shown, never started', async () => {
    const s = await setup({ meets: false });
    for (let i = 0; i < 4; i++) await s.look();
    expect(s.state.classified).toEqual([7]);
    expect(s.state.started).toEqual([]);
    expect(await s.queued()).toEqual([7]);
  });

  it('with hive.issues.startBelowBar, a take starts with no click', async () => {
    const s = await setup({ meets: false, settings: { startBelowBar: true } });
    for (let i = 0; i < 3; i++) await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([7]);
  });

  it('the bar met: a take starts with no click', async () => {
    const s = await setup({ meets: true });
    for (let i = 0; i < 3; i++) await s.look();
    expect(s.state.started.map((w) => w.number)).toEqual([7]);
  });
});

describe('the settings (decision 1107)', () => {
  it('reads atOnce (1 to 5, 1 unless set) and startBelowBar (off unless true)', () => {
    const root = tempDir();
    mkdirSync(join(root, 'symbiote'), { recursive: true });
    const write = (value: unknown) =>
      writeFileSync(join(root, 'symbiote', 'config.json'), JSON.stringify(value));
    expect(readQueueConfig(root)).toEqual({ atOnce: 1, startBelowBar: false });
    write({ hive: { issues: { atOnce: 3, startBelowBar: true } } });
    expect(readQueueConfig(root)).toEqual({ atOnce: 3, startBelowBar: true });
    write({ hive: { issues: { atOnce: 9, startBelowBar: 'yes' } } });
    expect(readQueueConfig(root)).toEqual({ atOnce: 1, startBelowBar: false });
  });
});

describe("Hive's runner: labels arrive while Hive works one issue (decisions 1107, 1112)", () => {
  /** Hive's runner of a repository, its queue over the fakes of `setup`, in that repository. */
  async function runnerOf(options: Parameters<typeof setup>[0] = {}) {
    const repo = createRepo();
    cleanups.push(() => repo.cleanup());
    repo.git('remote', 'add', 'origin', 'https://github.com/acme/app.git');
    mkdirSync(join(repo.root, 'symbiote'), { recursive: true });
    writeFileSync(join(repo.root, 'symbiote', 'config.json'), JSON.stringify(config()));
    const git = await openRepo(repo.root);
    const cache = tempDir();
    const folder = symbioteFolder(await reviewPlace(git, cache));
    const s = await setup({ ...options, root: repo.root, folder });
    const now = () => new Date(s.clock.at);
    const hive = repositoryHive(git, cache, { now });
    const runner = hiveRunner(git, cache, {
      hive,
      workspaces: {} as HiveRunnerOptions['workspaces'],
      now,
      interval: 0,
      lander: {
        reviews: {} as HiveLander['reviews'],
        merges: {} as HiveLander['merges'],
        requests: {
          by: () => 'queue',
          forge: () => Promise.resolve({ forge: s.forge }),
          review: () => Promise.reject(new Error('no review here')),
        },
      },
      issues: s.options,
    });
    const tick = async (advance = 60_000) => {
      s.clock.at += advance;
      await runner.tick();
      await runner.idle();
    };
    return { s, runner, hive, folder, tick };
  }

  it('the second waits while the first is worked, then starts once it lands', async () => {
    const r = await runnerOf({ issues: [issue(4, '2026-11-15T07:00:00Z')] });
    const s = r.s;
    try {
      await r.hive.set(true);
      for (let i = 0; i < 3; i++) await r.tick();
      expect(s.state.started.map((w) => w.number)).toEqual([4]);
      // Labelled while #4 is worked.
      s.fake.issues.push(issue(9, '2026-11-15T10:30:00Z', { updated: '2026-11-15T10:30:00Z' }));
      for (let i = 0; i < 3; i++) await r.tick();
      expect(s.state.classified).toEqual([4, 9]);
      expect(s.state.started.map((w) => w.number)).toEqual([4]);
      s.land(4);
      await r.tick();
      expect(s.state.started.map((w) => w.number)).toEqual([4, 9]);
    } finally {
      await r.runner.close();
    }
  });

  it('Hive off: nothing read or started, a classification under way recorded; on: in label order', async () => {
    const r = await runnerOf({ issues: [issue(4, '2026-11-15T07:00:00Z')], meets: false });
    const s = r.s;
    try {
      await r.hive.set(true);
      let release = () => undefined as void;
      s.state.wait = new Promise<void>((resolve) => (release = resolve));
      s.clock.at += 60_000;
      await r.runner.tick();
      expect(s.state.classified).toEqual([4]);
      await r.hive.set(false);
      await r.runner.tick();
      // Labelled while Hive is off: in at Hive on, by their labels' order.
      s.fake.issues.push(issue(9, '2026-11-15T10:10:00Z'), issue(8, '2026-11-15T10:05:00Z'));
      s.state.wait = null;
      release();
      await r.runner.idle();
      expect(await readIssueRecord(r.folder, 4, FORGE)).toMatchObject({ decision: 'take' });
      const calls = s.fake.calls.length;
      await r.tick();
      await r.tick();
      expect(s.fake.calls.length).toBe(calls);
      expect(s.state.classified).toEqual([4]);
      await r.hive.set(true);
      for (let i = 0; i < 4; i++) await r.tick();
      expect(s.state.classified).toEqual([4, 8, 9]);
    } finally {
      await r.runner.close();
    }
  });
});
