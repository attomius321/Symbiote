// HV13a (decisions 1027, 1028, 1100–1105): the label watch on the fake forge — an issue labelled
// by someone with write access let in within one read, an outsider's left out and recorded once, a
// bot's left out, read every `every` seconds and only while on, GitLab without a token and GitHub
// without push access off with why; Hive's runner reads nothing while Hive is off. Nothing leaves
// the machine.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { GitHubForge, GitLabForge, type Forge } from '@symbiote/forge';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { fakeForge, type FakeForge, type FakeIssue } from '../../forge/test/fake-forge.js';
import { clearConditional } from '../../forge/src/http.js';
import { repositoryHive } from '../src/hive.js';
import type { HiveLander, HiveRunnerOptions } from '../src/hive-context.js';
import { hiveRunner } from '../src/hive-runner.js';
import { readIssueEvents, type IssueEvent } from '../src/issue-record.js';
import { reviewPlace } from '../src/reviews.js';
import { symbioteFolder } from '../src/workspace-record.js';
import {
  issueWatch,
  issueWatchService,
  readWatchConfig,
  readWatchVerdicts,
} from '../src/issue-watch.js';

const GITHUB = { kind: 'github' as const, host: 'github.com', project: 'acme/app' };
const GITLAB = { kind: 'gitlab' as const, host: 'gitlab.com', project: 'acme/app' };
const ON = { hive: { issues: { watch: { on: true } } } };

let fake: FakeForge | undefined;
afterEach(async () => {
  await fake?.close_();
  fake = undefined;
  clearConditional();
});

const issue = (number: number, more: Partial<FakeIssue> = {}): FakeIssue => ({
  number,
  title: `Issue ${number}`,
  body: 'It breaks.',
  state: 'open',
  author: 'outsider',
  updated: '2026-11-15T09:00:00Z',
  labels: [{ name: 'symbiote', color: 'ededed' }],
  ...more,
});

async function setup({
  kind = 'github',
  config = ON,
  token = true,
  issues = [issue(7)],
}: {
  kind?: 'github' | 'gitlab';
  config?: unknown;
  token?: boolean;
  issues?: FakeIssue[];
} = {}) {
  const root = tempDir();
  mkdirSync(join(root, 'symbiote'), { recursive: true });
  writeFileSync(join(root, 'symbiote', 'config.json'), JSON.stringify(config));
  const folder = join(root, 'symbiote');
  const made = await fakeForge(kind);
  fake = made;
  made.issues.push(...issues);
  made.access = { ada: 'admin', maintainer: 'write', reader: 'read' };
  const forge: Forge =
    kind === 'github'
      ? new GitHubForge(
          'github.com',
          'acme/app',
          { GITHUB_API_URL: made.url, ...(token ? { GITHUB_TOKEN: 'ghp_x' } : {}) },
          () => undefined,
        )
      : new GitLabForge('gitlab.com', 'acme/app', {
          GITLAB_API_URL: made.url,
          ...(token ? { GITLAB_TOKEN: 'glpat-x' } : {}),
        });
  const clock = { at: Date.parse('2026-11-15T10:00:00Z') };
  const watch = issueWatch({
    folder: () => Promise.resolve(folder),
    root,
    forge: () => Promise.resolve({ forge }),
    now: () => new Date(clock.at),
  });
  const watched = async (n = 7) =>
    (await readIssueEvents(folder, n)).filter(
      (e): e is Extract<IssueEvent, { event: 'let-in' | 'left-out' }> =>
        e.event === 'let-in' || e.event === 'left-out',
    );
  return {
    root,
    folder,
    fake: made,
    forge,
    clock,
    watch,
    watched,
    /** The forge's calls since `from`, as paths without their query. */
    calls: (from = 0) => made.calls.slice(from).map((c) => c.path.split('?')[0] ?? ''),
    state: () =>
      JSON.parse(readFileSync(join(folder, 'issues', 'watch.json'), 'utf8')) as Record<
        string,
        unknown
      >,
  };
}

describe('who set the label (decisions 1027, 1100)', () => {
  for (const kind of ['github', 'gitlab'] as const) {
    it(`${kind}: a label set by someone with write access is let in within one read`, async () => {
      const s = await setup({
        kind,
        issues: [
          issue(7, {
            labelledBy: { symbiote: { login: 'maintainer', at: '2026-11-15T08:00:00Z' } },
          }),
        ],
      });
      await s.watch.tick();
      expect(await s.watched()).toEqual([
        expect.objectContaining({
          event: 'let-in',
          at: '2026-11-15T10:00:00.000Z',
          forge: kind === 'github' ? GITHUB : GITLAB,
          label: 'symbiote',
          by: 'maintainer',
          access: kind === 'github' ? 'write' : 'developer',
          labelledAt: '2026-11-15T08:00:00Z',
          updated: '2026-11-15T09:00:00Z',
        }),
      ]);
      expect((await s.watched())[0]).not.toHaveProperty('why');
    });

    it(`${kind}: an author's form label is left out, recorded once`, async () => {
      const s = await setup({ kind });
      await s.watch.tick();
      s.clock.at += 60_000;
      await s.watch.tick();
      // Updated since (a comment): its events read again, the same label event: nothing new.
      s.fake.issues[0]!.updated = '2026-11-15T10:00:30Z';
      s.clock.at += 60_000;
      await s.watch.tick();
      s.clock.at += 60_000;
      await s.watch.tick();
      const left = await s.watched();
      expect(left).toEqual([
        expect.objectContaining({
          event: 'left-out',
          by: 'outsider',
          access: 'none',
          why: 'no-write',
        }),
      ]);
      expect(s.calls().filter((p) => /events$/.test(p))).toHaveLength(2);
    });
  }

  it('a maintainer who sets the label again after an outsider lets it in', async () => {
    const s = await setup();
    await s.watch.tick();
    const issue7 = s.fake.issues[0]!;
    issue7.labelledBy = { symbiote: { login: 'ada', at: '2026-11-15T10:00:40Z' } };
    issue7.updated = '2026-11-15T10:00:40Z';
    s.clock.at += 60_000;
    await s.watch.tick();
    expect((await s.watched()).map((e) => [e.event, e.by])).toEqual([
      ['left-out', 'outsider'],
      ['let-in', 'ada'],
    ]);
  });

  it('a label set by a bot is left out, its access never read', async () => {
    const s = await setup({
      issues: [
        issue(7, {
          labelledBy: { symbiote: { login: 'labeler[bot]', at: '2026-11-15T08:00:00Z' } },
        }),
      ],
    });
    await s.watch.tick();
    expect(await s.watched()).toEqual([
      expect.objectContaining({ event: 'left-out', by: 'labeler[bot]', access: 'bot', why: 'bot' }),
    ]);
    expect(s.calls().some((p) => p.includes('/permission'))).toBe(false);
  });

  it('an issue let in is not read again; nothing new reads only the list', async () => {
    const s = await setup({
      issues: [
        issue(7, { labelledBy: { symbiote: { login: 'ada', at: '2026-11-15T08:00:00Z' } } }),
      ],
    });
    await s.watch.tick();
    const after = s.fake.calls.length;
    s.fake.issues[0]!.updated = '2026-11-15T10:00:30Z';
    s.clock.at += 60_000;
    await s.watch.tick();
    expect(s.calls(after)).toEqual(['/repos/acme/app/issues']);
    expect(await s.watched()).toHaveLength(1);
  });

  it('only issues with the label set are read, and the verdicts are listed for the page', async () => {
    const s = await setup({
      config: { hive: { issues: { watch: { on: true, label: 'Hive' } } } },
      issues: [
        issue(7),
        issue(8, {
          labels: [{ name: 'hive', color: 'ededed' }],
          labelledBy: { hive: { login: 'ada', at: '2026-11-15T08:00:00Z' } },
        }),
      ],
    });
    await s.watch.tick();
    expect(await s.watched(7)).toEqual([]);
    expect(await readWatchVerdicts(s.folder, GITHUB, 'Hive')).toEqual([
      expect.objectContaining({ number: 8, verdict: 'let-in', label: 'Hive', by: 'ada' }),
    ]);
    expect(await readWatchVerdicts(s.folder, GITLAB, 'Hive')).toEqual([]);
    expect(s.state()).toMatchObject({ label: 'Hive', issues: 1, letIn: 1, leftOut: 0 });
  });
});

describe('how often, and when it reads nothing (decisions 1101, 1104)', () => {
  it('reads every `every` seconds: a tick sooner reads nothing', async () => {
    const s = await setup({ config: { hive: { issues: { watch: { on: true, every: 120 } } } } });
    await s.watch.tick();
    const after = s.fake.calls.length;
    s.clock.at += 119_000;
    await s.watch.tick();
    expect(s.fake.calls.length).toBe(after);
    s.clock.at += 1_000;
    await s.watch.tick();
    expect(s.fake.calls.length).toBeGreaterThan(after);
  });

  it('off by default: no read', async () => {
    const s = await setup({ config: {} });
    await s.watch.tick();
    expect(s.fake.calls).toHaveLength(0);
    expect(readWatchConfig(s.root)).toEqual({ on: false, label: 'symbiote', every: 60 });
  });

  it('GitLab without a token: nothing read, and why', async () => {
    const s = await setup({ kind: 'gitlab', token: false });
    await s.watch.tick();
    expect(s.fake.calls).toHaveLength(0);
    expect(s.state().blocked).toBe('no-token');
    expect(String(s.state().problem)).toContain('GitLab says who set a label only with a token');
  });

  it('GitHub to a token without push access: nothing left out, and why', async () => {
    const s = await setup();
    s.fake.permissionsFail = 403;
    await s.watch.tick();
    expect(await s.watched()).toEqual([]);
    expect(s.state()).toMatchObject({
      blocked: 'no-push',
      problem: 'GitHub says who may write to acme/app only to a token that may push to it',
    });
    // Once it may push, the next read lets it in or leaves it out.
    delete s.fake.permissionsFail;
    s.clock.at += 60_000;
    await s.watch.tick();
    expect((await s.watched()).map((e) => e.event)).toEqual(['left-out']);
    expect(s.state()).not.toHaveProperty('blocked');
  });

  it('a forge that cannot be read: the tick resolves, and the problem is kept', async () => {
    const s = await setup();
    s.fake.issuesFail = 500;
    // No list for the queue (HV13b): the read failed.
    await expect(s.watch.tick()).resolves.toBeNull();
    expect(String(s.state().problem)).toContain('500');
  });
});

describe('Settings and the Issues page (decisions 1101, 1105)', () => {
  async function service(kind: 'github' | 'gitlab', token = true, hiveOn = true) {
    const s = await setup({ kind, config: {}, token });
    const repo = createRepo();
    repo.git(
      'remote',
      'add',
      'origin',
      kind === 'github' ? 'https://github.com/acme/app.git' : 'https://gitlab.com/acme/app.git',
    );
    const watching = issueWatchService(
      await openRepo(repo.root),
      s.root,
      {},
      {
        hive: () => Promise.resolve(hiveOn),
        folder: () => Promise.resolve(s.folder),
        make: () => s.forge,
      },
    );
    return { s, watching, cleanup: () => repo.cleanup() };
  }

  it('sets on, the label and how often; refuses one of Hive’s own labels and a bad interval', async () => {
    const { s, watching, cleanup } = await service('github');
    try {
      expect(await watching.read()).toMatchObject({
        on: false,
        label: 'symbiote',
        every: 60,
        hive: true,
        forge: GITHUB,
      });
      expect(await watching.set({ on: true, label: ' hive ', every: 300 })).toMatchObject({
        on: true,
        label: 'hive',
        every: 300,
      });
      expect(readWatchConfig(s.root)).toEqual({ on: true, label: 'hive', every: 300 });
      await expect(watching.set({ label: 'symbiote: working' })).rejects.toThrow(
        'is one of the labels Hive sets itself',
      );
      await expect(watching.set({ label: 'a,b' })).rejects.toThrow('no comma');
      await expect(watching.set({ label: '' })).rejects.toThrow('1 to 50 characters');
      await expect(watching.set({ every: 5 })).rejects.toThrow('30 to 3,600 seconds');
      // Off keeps the label and the interval.
      await watching.set({ on: false });
      expect(readWatchConfig(s.root)).toEqual({ on: false, label: 'hive', every: 300 });
    } finally {
      cleanup();
    }
  });

  it('GitLab without a token: Settings says why the watch stays off', async () => {
    const { watching, cleanup } = await service('gitlab', false);
    try {
      expect((await watching.read()).blocked).toEqual({
        kind: 'no-token',
        why: 'GitLab says who set a label only with a token: set GITLAB_TOKEN (a personal or project access token with api scope). The watch stays off until one is set.',
      });
    } finally {
      cleanup();
    }
  });

  it('the page’s verdicts: the label watched, each issue let in or left out', async () => {
    const { s, watching, cleanup } = await service('github');
    try {
      await watching.set({ on: true });
      await s.watch.tick();
      expect(await watching.answer()).toEqual({
        on: true,
        label: 'symbiote',
        verdicts: [
          expect.objectContaining({
            number: 7,
            verdict: 'left-out',
            why: 'no-write',
            by: 'outsider',
          }),
        ],
      });
    } finally {
      cleanup();
    }
  });
});

describe("Hive's runner: Hive off pauses the watch (decisions 1032, 1104)", () => {
  it('reads nothing while Hive is off, reads once it is on, pauses again when off', async () => {
    const s = await setup({ config: {} });
    const repo = createRepo();
    repo.git('remote', 'add', 'origin', 'https://github.com/acme/app.git');
    mkdirSync(join(repo.root, 'symbiote'), { recursive: true });
    writeFileSync(join(repo.root, 'symbiote', 'config.json'), JSON.stringify(ON));
    const git = await openRepo(repo.root);
    const cache = tempDir();
    const clock = { at: Date.parse('2026-11-15T10:00:00Z') };
    const now = () => new Date(clock.at);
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
    });
    try {
      const lists = () => s.calls().filter((p) => p === '/repos/acme/app/issues').length;
      await runner.tick();
      expect(s.fake.calls).toHaveLength(0);
      await hive.set(true);
      await runner.tick();
      expect(lists()).toBe(1);
      const folder = symbioteFolder(await reviewPlace(git, cache));
      expect((await readIssueEvents(folder, 7)).map((e) => e.event)).toEqual(['left-out']);
      await hive.set(false);
      clock.at += 120_000;
      await runner.tick();
      await runner.tick();
      expect(lists()).toBe(1);
      await hive.set(true);
      clock.at += 1_000;
      await runner.tick();
      expect(lists()).toBe(2);
    } finally {
      await runner.close();
      repo.cleanup();
    }
  });
});
