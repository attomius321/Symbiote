// HV10b: the start from an issue (decisions 1011–1014, 1061, 1062). Only a take on the issue's
// current text, with Hive on, one open workspace an issue; the request built from the decision,
// with the branch and the record's issue; the `started` event.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  openRepo,
  type ClassifierAnswer,
  type IssueRecord,
  type WorkspaceRequest,
  type WorkspaceSummary,
} from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { IssueRefused } from '../src/issue-classifier.js';
import { appendIssueEvent, judgeTake, readIssueEvents } from '../src/issue-record.js';
import {
  issueBranch,
  issueSlug,
  issueStarter,
  openWorkspaceOf,
  viewIssueStarter,
  type IssueStartContext,
} from '../src/issue-start.js';
import { parseWorkspaceRequest } from '../src/server-requests.js';
import { issueRead } from '../src/workspace-record.js';
import { MAX_BRIEF, partsOf } from '../src/workspace-brief.js';
import { workOf } from '../src/workspace-start.js';

const ANSWERS = JSON.parse(
  readFileSync(new URL('./fixtures/classifier/opus-p2-answers.json', import.meta.url), 'utf8'),
) as Record<string, { answer: ClassifierAnswer }>;
const TAKE = ANSWERS.a01!.answer;

const FORGE = { kind: 'github' as const, host: 'github.com', project: 'acme/app' };
const HASH = 'a'.repeat(64);

function recordOf(over: Partial<IssueRecord> = {}): IssueRecord {
  return {
    forge: FORGE,
    number: 3,
    url: 'https://github.com/acme/app/issues/3',
    title: 'Forge errors log the Authorization header',
    state: 'open',
    snapshot: {
      hash: HASH,
      at: '2026-11-13T18:00:00.000Z',
      text: '<issue>…</issue>',
      read: { members: 0, author: 0 },
      outside: 0,
      flags: [],
    },
    decision: 'take',
    answer: TAKE,
    brief: 'From issue #3 …',
    classifier: {
      agent: 'claude',
      model: 'opus',
      effort: 'high',
      prompt: 'p',
      card: 'c',
      rules: 1,
      identity: 'id-1',
    },
    run: { at: '2026-11-13T18:00:00.000Z', ms: 9000, cost: 0.03, tries: 1 },
    ...over,
  };
}

const summary = (over: Partial<WorkspaceSummary>): WorkspaceSummary => ({
  branch: 'fix/3-forge-errors-log-the-authorization',
  base: 'b'.repeat(40),
  created: '2026-11-13T19:00:00.000Z',
  planFirst: false,
  brief: '',
  worktree: { path: '/w', exists: true },
  tip: null,
  ahead: 0,
  merged: false,
  agent: { state: 'working' },
  ...over,
});

const ISSUE = {
  forge: 'github' as const,
  host: 'github.com',
  project: 'acme/app',
  number: 3,
  url: 'https://github.com/acme/app/issues/3',
  title: 'Forge errors log the Authorization header',
  hash: HASH,
};

const dirs: string[] = [];
afterEach(() => void dirs.splice(0));

function starter(
  over: {
    hive?: boolean;
    record?: IssueRecord | null;
    again?: IssueRecord;
    hash?: string;
    workspaces?: WorkspaceSummary[];
    taken?: string[];
    /** The issue's state as the forge says it now (fix closed-issue-not-startable). */
    state?: 'open' | 'closed';
    why?: string;
    /** In the label watch's queue (decision 1153). */
    queued?: boolean;
  } = {},
) {
  const folder = tempDir();
  dirs.push(folder);
  const started: WorkspaceRequest[] = [];
  const classified: number[] = [];
  const dues: unknown[] = [];
  const ctx: IssueStartContext = {
    hive: () => Promise.resolve(over.hive ?? true),
    classifier: {
      record: () => Promise.resolve(over.record === undefined ? recordOf() : over.record),
      classify: (n) => {
        classified.push(n);
        return Promise.resolve(over.again ?? recordOf());
      },
    },
    now: () =>
      Promise.resolve(
        over.why
          ? { why: over.why }
          : { hash: over.hash ?? HASH, forge: FORGE, ...(over.state ? { state: over.state } : {}) },
      ),
    folder: () => Promise.resolve(folder),
    queued: () => Promise.resolve(over.queued ? { label: 'symbiote' } : null),
    workspaces: () => Promise.resolve(over.workspaces ?? []),
    taken: (branch) => Promise.resolve((over.taken ?? []).includes(branch)),
    due: (number, step, forge, at) => {
      dues.push({ number, step, forge, at });
      return Promise.resolve();
    },
    start: (request) => {
      started.push(request);
      return Promise.resolve({
        workspace: summary({ branch: request.branch, issue: request.issue }),
        prompt: '',
      });
    },
  };
  return { service: issueStarter(ctx), started, classified, folder, dues };
}

const refusal = async (task: Promise<unknown>) => {
  try {
    await task;
  } catch (error) {
    if (error instanceof IssueRefused) return { status: error.status, message: error.message };
    throw error;
  }
  throw new Error('not refused');
};

describe('startFromIssue (HV10b)', () => {
  it('builds the request from the decision: kind, title, parts, model, effort, the branch and the issue', async () => {
    const { service, started, folder } = starter();
    await service.start(3, { by: 'page' });
    expect(started).toHaveLength(1);
    const request = started[0]!;
    expect(request).toMatchObject({
      kind: 'fix',
      title: TAKE.title,
      branch: 'fix/3-forge-errors-log-the-authorization',
      planFirst: false,
      agent: 'claude',
      model: TAKE.model,
      effort: TAKE.effort,
      issue: ISSUE,
    });
    expect(request.via).toBeUndefined();
    // Only the kind's own parts with text: a fix's, none of a feature's empty "goal".
    expect(Object.keys(request.parts ?? {}).sort()).toEqual(
      Object.entries(TAKE.parts)
        .filter(([part, text]) => text.trim() !== '' && partsOf('fix').includes(part as never))
        .map(([part]) => part)
        .sort(),
    );
    expect(await readIssueEvents(folder, 3)).toEqual([
      {
        event: 'started',
        at: '2026-11-13T19:00:00.000Z',
        branch: 'fix/3-forge-errors-log-the-authorization',
        identity: 'id-1',
      },
    ]);
  });

  it('its author is due to hear it was taken, in the branch (HV11)', async () => {
    const { service, dues } = starter();
    await service.start(3, { by: 'page' });
    expect(dues).toEqual([
      {
        number: 3,
        step: { step: 'taken', branch: 'fix/3-forge-errors-log-the-authorization' },
        forge: FORGE,
        at: '2026-11-13T19:00:00.000Z',
      },
    ]);
  });

  it("records Nucleus's start as Nucleus's, and its start branch", async () => {
    const { service, started } = starter();
    await service.start(3, { by: 'nucleus', from: 'release' });
    expect(started[0]).toMatchObject({ via: 'nucleus', from: 'release' });
  });

  it('refuses with Hive off, an issue never classified, asked, refused or failed', async () => {
    expect(await refusal(starter({ hive: false }).service.start(3, { by: 'page' }))).toEqual({
      status: 409,
      message: 'Hive mode is off: work starts from an issue only while it is on',
    });
    expect(await refusal(starter({ record: null }).service.start(3, { by: 'page' }))).toEqual({
      status: 409,
      message: 'Issue #3 is not classified: classify it first',
    });
    for (const [decision, words] of [
      ['ask', 'asked its author a question'],
      ['refuse', 'refused it'],
      ['failed', 'did not answer'],
    ] as const) {
      const { service, started } = starter({ record: recordOf({ decision }) });
      expect(await refusal(service.start(3, { by: 'page' }))).toEqual({
        status: 409,
        message: `Issue #3 is not taken: the classifier ${words}`,
      });
      expect(started).toEqual([]);
    }
  });

  it('classifies a changed issue again first, and the new decision holds', async () => {
    const refused = starter({ hash: 'c'.repeat(64), again: recordOf({ decision: 'refuse' }) });
    expect(await refusal(refused.service.start(3, { by: 'page' }))).toMatchObject({
      message: 'Issue #3 is not taken: the classifier refused it',
    });
    expect(refused.classified).toEqual([3]);
    expect(refused.started).toEqual([]);

    const newer = recordOf({ snapshot: { ...recordOf().snapshot, hash: 'c'.repeat(64) } });
    const taken = starter({ hash: 'c'.repeat(64), again: newer });
    await taken.service.start(3, { by: 'page' });
    expect(taken.classified).toEqual([3]);
    expect(taken.started[0]?.issue?.hash).toBe('c'.repeat(64));

    const same = starter();
    await same.service.start(3, { by: 'page' });
    expect(same.classified).toEqual([]);
  });

  it("starts a held take only from the page: the person's click (decision 1061)", async () => {
    const held = recordOf({ held: ['new-dependency'] });
    for (const by of ['nucleus', 'mcp'] as const) {
      const { service, started } = starter({ record: held });
      expect(await refusal(service.start(3, { by }))).toEqual({
        status: 409,
        message:
          'Issue #3 is held for the person: it adds or replaces a dependency. They start it with Start in Hive on the Issues page',
      });
      expect(started).toEqual([]);
    }
    const { service, started } = starter({ record: held });
    await service.start(3, { by: 'page' });
    expect(started).toHaveLength(1);
  });

  it('refuses an issue whose workspace is open; one landed, merged or of another forge does not count', async () => {
    const open = summary({ issue: ISSUE, hive: { step: 'checking' } as WorkspaceSummary['hive'] });
    expect(await refusal(starter({ workspaces: [open] }).service.start(3, { by: 'page' }))).toEqual(
      {
        status: 409,
        message:
          'Issue #3 has a workspace already: fix/3-forge-errors-log-the-authorization, checking',
      },
    );
    const ended = [
      summary({ issue: ISSUE, merged: true }),
      summary({ issue: ISSUE, hive: { step: 'landed' } as WorkspaceSummary['hive'] }),
      summary({ issue: { ...ISSUE, project: 'other/app' } }),
      summary({ issue: { ...ISSUE, number: 4 } }),
    ];
    const { service, started } = starter({
      workspaces: ended,
      taken: ['fix/3-forge-errors-log-the-authorization'],
    });
    await service.start(3, { by: 'page' });
    // The branch an earlier workspace left: -2 after it (decision 1062).
    expect(started[0]?.branch).toBe('fix/3-forge-errors-log-the-authorization-2');
    expect(openWorkspaceOf(ended, 3, FORGE)).toBeUndefined();
  });

  it('starts one workspace for two clicks at once', async () => {
    const { service, started } = starter();
    const [a, b] = await Promise.allSettled([
      service.start(3, { by: 'page' }),
      service.start(3, { by: 'page' }),
    ]);
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect(started).toHaveLength(1);
  });
});

describe('startFromIssue: a closed issue (fix closed-issue-not-startable)', () => {
  const CLOSED = 'Issue #3 is closed: reopen it to start work on it';

  it('refuses a closed issue with words, whoever asks, before it is classified again', async () => {
    for (const by of ['page', 'nucleus', 'mcp', 'hive'] as const) {
      // Its text changed too: a closed issue is not classified again on the way to a refusal.
      const { service, started, classified, folder } = starter({
        state: 'closed',
        hash: 'c'.repeat(64),
      });
      expect(await refusal(service.start(3, { by }))).toEqual({ status: 409, message: CLOSED });
      expect(started).toEqual([]);
      expect(classified).toEqual([]);
      expect(await readIssueEvents(folder, 3)).toEqual([]);
    }
  });

  it('refuses it though its earlier workspace landed; starts it again once reopened', async () => {
    const landed = summary({ issue: ISSUE, hive: { step: 'landed' } as WorkspaceSummary['hive'] });
    const closed = starter({ state: 'closed', workspaces: [landed] });
    expect(await refusal(closed.service.start(3, { by: 'page' }))).toEqual({
      status: 409,
      message: CLOSED,
    });
    expect(closed.started).toEqual([]);
    // Reopened (HV12's runs reverted and reopened issues 1 and 2): only its state decides.
    const reopened = starter({
      state: 'open',
      workspaces: [landed],
      taken: ['fix/3-forge-errors-log-the-authorization'],
    });
    await reopened.service.start(3, { by: 'page' });
    expect(reopened.started[0]?.branch).toBe('fix/3-forge-errors-log-the-authorization-2');
  });

  it("refuses with the forge's words when the issue cannot be read, never a guess at its state", async () => {
    const { service, started } = starter({ why: 'GitHub answered 502: Bad Gateway' });
    expect(await refusal(service.start(3, { by: 'page' }))).toEqual({
      status: 409,
      message: 'GitHub answered 502: Bad Gateway',
    });
    expect(started).toEqual([]);
  });

  it("reads the state from the forge when the start is asked: symbiote view's starter", async () => {
    const state = 'closed';
    const reads: number[] = [];
    const started: WorkspaceRequest[] = [];
    const folder = tempDir();
    const service = viewIssueStarter({ root: folder } as never, {
      hive: () => Promise.resolve(true),
      classifier: {
        record: () => Promise.resolve(recordOf()),
        classify: () => Promise.reject(new Error('not classified again')),
      },
      issues: {
        one: (number) => {
          reads.push(number);
          return Promise.resolve({
            token: true,
            forge: FORGE,
            issue: { state } as never,
            snapshot: HASH,
          });
        },
      },
      workspaces: {
        list: () => Promise.resolve({ workspaces: [] } as never),
        start: (request) => {
          started.push(request);
          return Promise.resolve({
            workspace: summary({ branch: request.branch, issue: request.issue }),
            prompt: '',
          });
        },
      },
      folder: () => Promise.resolve(folder),
    });
    expect(await refusal(service.start(3, { by: 'page' }))).toEqual({
      status: 409,
      message: CLOSED,
    });
    expect(reads).toEqual([3]);
    expect(started).toEqual([]);
  });
});

describe('startFromIssue: an issue in the queue (fix/alpha-ceph-follows-hive, decision 1153)', () => {
  const QUEUED =
    "Issue #3 is in Hive's issue queue (labelled symbiote): the queue classifies and starts it, " +
    "one at a time, within hive.issues.atOnce and Hive's usage gate. Do not start it yourself; " +
    'the person can, with Start in Hive on the Issues page';

  it.each(['nucleus', 'mcp'] as const)(
    "refuses %s's start of a queued issue with words, before reading or classifying it",
    async (by) => {
      const { service, started, classified } = starter({ queued: true, hash: 'b'.repeat(64) });
      expect(await refusal(service.start(3, { by }))).toEqual({ status: 409, message: QUEUED });
      expect(started).toEqual([]);
      expect(classified).toEqual([]);
    },
  );

  it("starts it from the page (the person's click, decision 1107) and from the queue itself", async () => {
    for (const by of ['page', 'hive'] as const) {
      const { service, started } = starter({ queued: true });
      await service.start(3, { by });
      expect(started).toHaveLength(1);
    }
  });

  it('lets an agent past the queue and a hold it was told of, never one it was not (NU12, decision 1400)', async () => {
    const held = recordOf({ held: ['new-dependency'] });
    const { service, started } = starter({ queued: true, record: held });
    const past = await service.kept(3);
    expect(past).toEqual([
      QUEUED.split('. Do not')[0],
      'Issue #3 is held for the person: it adds or replaces a dependency',
    ]);
    // The queue alone known: the hold still refuses it.
    expect(
      (await refusal(service.start(3, { by: 'nucleus', past: past.slice(0, 1) }))).message,
    ).toContain('is held for the person');
    expect(started).toEqual([]);
    await service.start(3, { by: 'nucleus', past });
    expect(started).toHaveLength(1);
    expect(started[0]).toMatchObject({ via: 'nucleus' });
    // Changed since and held only now: refused, for it did not know.
    const changed = starter({ hash: 'b'.repeat(64), again: held });
    const known = await changed.service.kept(3);
    expect(known).toEqual([]);
    expect(
      (await refusal(changed.service.start(3, { by: 'nucleus', past: known }))).message,
    ).toContain('is held for the person');
    // An issue nobody classified has nothing that keeps it but that.
    expect(await starter({ record: null }).service.kept(3)).toEqual([]);
  });

  it('records a start by the queue on its issue: queue: true; never one by the page or Nucleus', async () => {
    const byQueue = starter();
    await byQueue.service.start(3, { by: 'hive' });
    expect(byQueue.started[0]?.issue).toEqual({ ...ISSUE, queue: true });
    expect(byQueue.started[0]?.via).toBeUndefined();
    for (const by of ['page', 'nucleus'] as const) {
      const other = starter();
      await other.service.start(3, { by });
      expect(other.started[0]?.issue).toEqual(ISSUE);
    }
  });

  it("keeps queue: true in the workspace's record, and nothing else for it", () => {
    expect(issueRead({ ...ISSUE, queue: true })).toEqual({ issue: { ...ISSUE, queue: true } });
    expect(issueRead({ ...ISSUE, queue: 'yes' })).toEqual({ issue: ISSUE });
    expect(issueRead(ISSUE)).toEqual({ issue: ISSUE });
  });

  it("reads the queue from the issue's events, while the label watch is on: symbiote view's starter", async () => {
    const made = createRepo();
    dirs.push(made.root);
    const root = made.root;
    const folder = join(root, 'symbiote');
    const write = (watch: boolean) => {
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        join(folder, 'config.json'),
        JSON.stringify({ hive: { issues: { watch: { on: watch, label: 'ready' } } } }),
      );
    };
    const started: WorkspaceRequest[] = [];
    const service = viewIssueStarter(await openRepo(root), {
      hive: () => Promise.resolve(true),
      classifier: {
        record: () => Promise.resolve(recordOf()),
        classify: () => Promise.reject(new Error('not classified again')),
      },
      issues: {
        one: () =>
          Promise.resolve({
            token: true,
            forge: FORGE,
            issue: { state: 'open' } as never,
            snapshot: HASH,
          }),
      },
      workspaces: {
        list: () => Promise.resolve({ workspaces: [] } as never),
        start: (request) => {
          started.push(request);
          return Promise.resolve({
            workspace: summary({ branch: request.branch, issue: request.issue }),
            prompt: '',
          });
        },
      },
      folder: () => Promise.resolve(folder),
      forge: () => Promise.resolve(FORGE),
    });
    const letIn = {
      event: 'let-in' as const,
      at: '2026-11-16T09:00:00.000Z',
      forge: FORGE,
      label: 'ready',
      labelEvent: 'e1',
      labelledAt: '2026-11-16T08:59:00.000Z',
      by: 'ada',
      access: 'write',
      updated: '2026-11-16T08:59:00.000Z',
    };
    write(true);
    await appendIssueEvent(folder, 3, letIn);
    expect(await refusal(service.start(3, { by: 'nucleus' }))).toEqual({
      status: 409,
      message: QUEUED.replace('labelled symbiote', 'labelled ready'),
    });
    // The watch off: the queue starts nothing, and the issue is anyone's to start.
    write(false);
    await service.start(3, { by: 'nucleus' });
    expect(started).toHaveLength(1);
    // Out of the queue (its label removed): started.
    write(true);
    await appendIssueEvent(folder, 4, letIn);
    await appendIssueEvent(folder, 4, {
      event: 'out',
      at: '2026-11-16T09:10:00.000Z',
      why: 'unlabelled',
      label: 'ready',
    });
    await service.start(4, { by: 'nucleus' });
    expect(started).toHaveLength(2);
  });
});

describe('startFromIssue: a take with parts of other kinds (HV12)', () => {
  const REAL = {
    ...TAKE,
    kind: 'fix' as const,
    parts: {
      ...TAKE.parts,
      happens: "`parse('1h 30m')` throws a TypeError when units are separated by a space.",
      known: "Expected result: `5400000`, the same as `parse('1h30m')`.",
      outOfScope: 'No new dependencies and no CI or release changes.',
    },
  };

  it("starts it: only the kind's parts reach the start, the others' text kept in Notes", async () => {
    const { service, started } = starter({ record: recordOf({ answer: REAL }) });
    await service.start(3, { by: 'page' });
    const request = started[0]!;
    expect(() => workOf(request)).not.toThrow();
    expect(Object.keys(request.parts ?? {}).every((p) => partsOf('fix').includes(p as never))).toBe(
      true,
    );
    expect(request.parts?.notes).toContain(
      "Expected result: `5400000`, the same as `parse('1h30m')`.",
    );
    expect(request.parts?.notes).toContain('No new dependencies and no CI or release changes.');
  });

  it("keeps each other part under its heading, after the classifier's own notes (decision 1080)", async () => {
    const { service, started } = starter({ record: recordOf({ answer: REAL }) });
    await service.start(3, { by: 'page' });
    expect(started[0]!.parts?.notes).toBe(
      `${TAKE.parts.notes}\n\n` +
        "What is known: Expected result: `5400000`, the same as `parse('1h30m')`.\n\n" +
        'Out of scope: No new dependencies and no CI or release changes.',
    );
    // A feature keeps its own Out of scope; a fix's How to reproduce goes to its Notes.
    const feature = {
      ...REAL,
      kind: 'feature' as const,
      parts: { ...REAL.parts, goal: 'Parse spaced units.', notes: '' },
    };
    const other = starter({ record: recordOf({ answer: feature }) });
    await other.service.start(3, { by: 'page' });
    const parts = other.started[0]!.parts!;
    expect(parts.outOfScope).toBe('No new dependencies and no CI or release changes.');
    expect(parts.notes).toMatch(/^What happens: `parse/);
    expect(parts.notes).toContain('\n\nHow to reproduce: 1. Set GITHUB_TOKEN.');
    expect(() => workOf(other.started[0]!)).not.toThrow();
  });

  it("refuses with words a take whose Notes, with the other parts, pass the brief's limit", async () => {
    const long = { ...REAL, parts: { ...REAL.parts, known: 'k'.repeat(MAX_BRIEF) } };
    const { service, started } = starter({ record: recordOf({ answer: long }) });
    const refused = await refusal(service.start(3, { by: 'page' }));
    expect(refused.status).toBe(409);
    expect(refused.message).toMatch(
      /^Issue #3's brief is \d[\d,]* characters with the parts a fix has no place for kept in its Notes: a brief is at most 20,000/,
    );
    expect(started).toEqual([]);
  });
});

describe("the issue's branch (decisions 1013, 1062)", () => {
  it('is <kind>/<number>-<slug>, numbered when taken', async () => {
    expect(issueSlug("Config isn't read: null crash on Ünïcode paths")).toBe(
      'config-isnt-read-null-crash',
    );
    expect(issueSlug('!!!')).toBe('issue');
    const taken = (names: string[]) => (b: string) => Promise.resolve(names.includes(b));
    expect(await issueBranch('fix', 412, 'Config null', taken([]))).toBe('fix/412-config-null');
    expect(
      await issueBranch(
        'feature',
        9,
        'Dark mode',
        taken(['feature/9-dark-mode', 'feature/9-dark-mode-2']),
      ),
    ).toBe('feature/9-dark-mode-3');
  });
});

describe("a start's request (decision 1061)", () => {
  it('drops an issue sent to POST /api/workspaces: only the start from an issue sets it', () => {
    const request = parseWorkspaceRequest(
      JSON.stringify({
        kind: 'fix',
        title: 'T',
        parts: { happens: 'x' },
        branch: 'fix/t',
        planFirst: false,
        issue: ISSUE,
      }),
    );
    expect(request.issue).toBeUndefined();
  });
});

describe('a take judged (decision 1066)', () => {
  it('once per workspace, under the identity its start recorded; never a workspace with no start', async () => {
    const folder = tempDir();
    await judgeTake(folder, 3, 'fix/3-x', { right: true, why: 'landed', at: 'T1' });
    expect(await readIssueEvents(folder, 3)).toEqual([]);
    await appendIssueEvent(folder, 3, {
      event: 'started',
      at: 'T0',
      branch: 'fix/3-x',
      identity: 'id-1',
    });
    await judgeTake(folder, 3, 'fix/3-x', { right: false, why: 'closed', at: 'T1' });
    await judgeTake(folder, 3, 'fix/3-x', { right: true, why: 'landed', at: 'T2' });
    expect((await readIssueEvents(folder, 3)).filter((e) => e.event === 'judged')).toEqual([
      {
        event: 'judged',
        at: 'T1',
        identity: 'id-1',
        right: false,
        why: 'closed',
        branch: 'fix/3-x',
      },
    ]);
  });
});
