// What a review reaches (`hive.reviewer.reach`, decisions 1380–1386), from the project's setting to the
// words of its prompt, its log and its findings. The folder itself, with the real sandbox:
// `hive-folder.test.ts`.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { HiveReviewReach } from '@symbiote/core';
import { createRepo, tempDir } from '../../core/test/helpers/git-repo.js';
import { openCopy, type OpenedFor, type ReviewFolder } from '../src/hive-folder.js';
import {
  readReviewerConfig,
  reviewerSettingsService,
  startReview,
  type ReviewDeps,
  type ReviewRequest,
} from '../src/hive-review.js';
import type { RunGroup, SpawnGroup } from '../src/programs.js';

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});
const folder = () => {
  const dir = tempDir();
  folders.push(dir);
  return dir;
};

const FINDING = {
  defect: 'The count is one too many',
  test: 'counts the rows',
  command: './count.sh',
  files: ['count.sh'],
};

/** One review by a fake Claude Code, in a folder that says what it reaches as the real ones do. */
async function review(
  asks: Partial<ReviewRequest>,
  {
    copied,
    findings = [FINDING],
    rerun = { code: 1, output: 'connection refused\n' },
    reruns = [rerun],
  }: {
    copied?: string;
    findings?: readonly (typeof FINDING)[];
    rerun?: { code: number | null; output: string };
    /** Each run of the test in turn, the last for all that follow. */
    reruns?: readonly { code: number | null; output: string }[];
  } = {},
) {
  const at = folder();
  const opened: OpenedFor[] = [];
  const started: { args: readonly string[]; input: string }[] = [];
  let log = '';
  const open = (asked: OpenedFor): Promise<ReviewFolder> => {
    opened.push(asked);
    mkdirSync(asked.at, { recursive: true });
    writeFileSync(join(asked.at, 'count.sh'), 'exit 1\n');
    const start = (program: string, args: readonly string[]) => ({
      ...{ program, args: [...args], cwd: asked.at },
    });
    return Promise.resolve({
      ...{ path: asked.at, confined: start, agent: start },
      ...{ writes: [], keeps: [], hides: [], sees: [] },
      reach: copied === undefined ? (asked.reach ?? 'confined') : 'confined',
      ...(copied === undefined ? {} : { copied }),
    });
  };
  const result = {
    ...{ type: 'result', subtype: 'success', is_error: false },
    structured_output: { summary: 'One too many.', ran: 'Its tests.', findings },
  };
  const spawn: SpawnGroup = (_, args, { input }) => {
    started.push({ args, input });
    const done = Promise.resolve({ code: 0, stdout: `${JSON.stringify(result)}\n`, stderr: '' });
    return { pid: undefined, done, kill: () => undefined };
  };
  let ran = 0;
  const run: RunGroup = () => {
    const done = Promise.resolve(reruns[ran] ?? reruns.at(-1) ?? rerun);
    ran++;
    return { pid: undefined, done, kill: () => undefined };
  };
  const steps: ReviewDeps['steps'] = {
    out: (text) => (log += text),
    ...{
      step: () => undefined,
      agent: () => undefined,
      end: () => undefined,
      run: () => undefined,
    },
  };
  const request: ReviewRequest = {
    ...{ repo: at, workspace: at, tip: 'a'.repeat(40), round: 1 },
    ...{ folder: join(at, 'review'), log: join(at, 'log.jsonl') },
    ...{ prompt: 'The change.\n', instructions: 'Review it.', model: 'opus', effort: 'high' },
    ...asks,
  };
  const ended = await startReview(request, {
    ...{ claude: '/usr/bin/claude', folders: { open }, run, spawn, steps },
  }).done;
  const [agent] = started;
  const settings = agent?.args[agent.args.indexOf('--settings') + 1] ?? '{}';
  return {
    ...{ opened, log, ran, prompt: agent?.input ?? '', findings: ended?.review.findings ?? [] },
    settings: JSON.parse(settings) as { sandbox: { enabled: boolean } },
  };
}

describe('what a review reaches (decisions 1380, 1381)', () => {
  it('is nothing, or what the project asks for: the reviewer’s folder and the reruns’ the same', async () => {
    const reachOf = async (asks: Partial<ReviewRequest>) =>
      (await review(asks)).opened.map((asked) => asked.reach ?? 'confined');
    expect(await reachOf({})).toEqual(['confined', 'confined']);
    expect(await reachOf({ reach: 'confined' })).toEqual(['confined', 'confined']);
    expect(await reachOf({ reach: 'check' })).toEqual(['check', 'check']);
    // Who writes an issue is anybody.
    expect(await reachOf({ reach: 'check', issue: true })).toEqual(['confined', 'confined']);
  });

  it('decides whose sandbox its commands run in', async () => {
    expect((await review({})).settings.sandbox.enabled).toBe(true);
    expect((await review({ reach: 'check' })).settings.sandbox.enabled).toBe(false);
    // From a copy Claude Code's own confines them, whatever was asked.
    const copy = await review({ reach: 'check' }, { copied: 'there is no mount' });
    expect(copy.settings.sandbox.enabled).toBe(true);
  });
});

describe('what a reviewer is told of it (decision 1384)', () => {
  it('that it is confined, after what it is asked', async () => {
    const { prompt, log } = await review({});
    expect(prompt).toMatch(
      /^The change\.\n\nYour commands, and Symbiote's runs of your tests, are /,
    );
    expect(prompt).toContain('no network, no server of this machine and no Docker');
    expect(prompt).toContain('"ran"');
    expect(log).toBe('');
  });

  it('that it reaches this machine’s programs, and what it may do with them', async () => {
    const { prompt, log } = await review({ reach: 'check' });
    expect(prompt).toMatch(
      /^The change\.\n\nYour commands, and Symbiote's runs of your tests, reach /,
    );
    // Names of its own, by which the person knows them too.
    const name = /`(symbiote-review-[0-9a-f]{6})`/.exec(prompt)?.[1];
    expect(name).toBeDefined();
    expect(prompt).toContain('Stop, change or remove nothing that you did not start');
    expect(prompt).toContain('Remove all that you started');
    expect(prompt).toContain('waits until that answers');
    // Docker's daemon is outside the layer.
    expect(prompt).toContain('mount no folder of this machine that a container writes in');
    expect(prompt).not.toContain('confined');
    expect(log).toContain('Docker');
    expect(log).toContain(name);
    expect((await review({ reach: 'check' })).prompt).not.toContain(name);
  });

  it('that it is confined in an issue’s work and in a copy, with the setting on', async () => {
    const confined = 'no network, no server of this machine and no Docker';
    expect((await review({ reach: 'check', issue: true })).prompt).toContain(confined);
    const copy = await review({ reach: 'check' }, { copied: 'there is no mount' });
    expect(copy.prompt).toContain(confined);
    expect(copy.log).toContain('In a copy of the workspace’s folder: there is no mount');
  });
});

describe('a finding that a confined run did not prove (decision 1385)', () => {
  const NOT = 'its command failed, but its output does not name "counts the rows"';
  const whyOf = async (...of: Parameters<typeof review>) => (await review(...of)).findings[0]?.why;

  it('says so, and where the person can change it', async () => {
    expect(await whyOf({})).toBe(
      `${NOT}. It ran confined: no network, no server of this machine, no Docker. Settings → Hive Mode → Running reviewer can let it reach them.`,
    );
    const timedOut = { rerun: { code: null, output: '' } };
    expect(await whyOf({}, timedOut)).toMatch(/^its test did not end within 10 minutes\. It ran /);
    const missing = { rerun: { code: 127, output: 'sh: 1: docker: not found\n' } };
    expect(await whyOf({}, missing)).toMatch(/^its command could not run \(exit 127\)\. It ran /);
  });

  it('names no setting where none would change it: an issue’s work, a copy', async () => {
    expect(await whyOf({ reach: 'check', issue: true })).toBe(
      `${NOT}. It ran confined, as every review of an issue’s work: no network, no server of this machine, no Docker.`,
    );
    expect(await whyOf({ reach: 'check' }, { copied: 'there is no mount' })).toBe(
      `${NOT}. It ran confined, as every review in a copy of the workspace’s folder: no network, no server of this machine, no Docker.`,
    );
  });

  it('says nothing of it where it reached them, or where the confinement is not why', async () => {
    expect(await whyOf({ reach: 'check' })).toBe(NOT);
    expect(await whyOf({}, { rerun: { code: 0, output: '' } })).toBe(
      "its test passed on Symbiote's rerun",
    );
    expect(await whyOf({}, { findings: [{ ...FINDING, command: '' }] })).toBe('it gave no command');
    expect(await whyOf({}, { findings: [{ ...FINDING, test: '' }] })).toBe('it named no test');
    const proven = await review({}, { rerun: { code: 1, output: 'FAIL counts the rows' } });
    expect(proven.findings).toMatchObject([{ kept: true }]);
    expect(proven.findings[0]).not.toHaveProperty('why');
  });
});

describe('a test that needed the machine (decision 1386)', () => {
  const fails = { code: 1, output: 'FAIL counts the rows: connect ECONNREFUSED' };
  const passes = { code: 0, output: 'PASS counts the rows' };

  it('proves a defect once it has failed twice: a slow container fails it too', async () => {
    const twice = await review({ reach: 'check' }, { reruns: [fails, fails] });
    expect(twice.ran).toBe(2);
    expect(twice.findings).toMatchObject([{ kept: true, code: 1 }]);
    const once = await review({ reach: 'check' }, { reruns: [fails, passes] });
    // Not dropped: what failed it the first time nobody knows.
    expect(once.findings).toMatchObject([{ kept: false, unproven: true, code: 0 }]);
    expect(once.findings[0]?.why).toBe(
      "its test failed on Symbiote's first run and passed on the second",
    );
  });

  it('runs any other once, and every one of a confined review', async () => {
    expect((await review({ reach: 'check' }, { reruns: [passes] })).ran).toBe(1);
    expect((await review({ reach: 'check' })).ran).toBe(1);
    const confined = await review({}, { reruns: [fails, passes] });
    expect(confined.ran).toBe(1);
    expect(confined.findings).toMatchObject([{ kept: true }]);
  });
});

describe('a review in a copy', () => {
  it('leaves nothing of its temporary folder once it is over (decision 1383)', async () => {
    const repo = createRepo();
    folders.push(repo.root);
    repo.write({ 'a.txt': 'one\n' });
    repo.commit('A');
    const at = join(folder(), 'review');
    let temp = '';
    const spawn: SpawnGroup = (_, args) => {
      temp = args.find((arg) => arg.startsWith('TMPDIR='))?.slice('TMPDIR='.length) ?? '';
      expect(existsSync(temp)).toBe(true);
      writeFileSync(join(temp, 'made.txt'), 'made\n');
      const done = Promise.resolve({ code: 1, stdout: '', stderr: 'it broke' });
      return { pid: undefined, done, kill: () => undefined };
    };
    const tip = repo.git('rev-parse', 'HEAD').trim();
    const outcome = await startReview(
      {
        ...{ repo: repo.root, workspace: repo.root, tip, round: 1, folder: at },
        ...{ log: join(folder(), 'log.jsonl'), prompt: '', instructions: '' },
        ...{ model: 'opus', effort: 'high' },
      },
      {
        claude: '/usr/bin/claude',
        folders: { open: openCopy({ bwrap: '/usr/bin/bwrap' }) },
        spawn,
      },
    ).done;
    expect(outcome?.review.verdict).toBe('failed');
    expect(temp).toMatch(/^\/tmp\/symbiote-review-/);
    expect(existsSync(temp)).toBe(false);
    expect(existsSync(at)).toBe(false);
  });
});

describe("Settings' reach of the running reviewer (decision 1380)", () => {
  it('is confined without a word of the project’s, and is written only when it is not', async () => {
    const root = folder();
    const settings = reviewerSettingsService(root, () => Promise.resolve(null));
    const written = () =>
      JSON.parse(readFileSync(join(root, 'symbiote', 'config.json'), 'utf8')) as unknown;
    expect(await settings.reach()).toEqual({ reach: 'confined' });
    expect(await settings.setReach({ reach: 'check' })).toEqual({ reach: 'check' });
    expect(written()).toEqual({ hive: { reviewer: { reach: 'check' } } });
    expect(readReviewerConfig(root)).toEqual({ reach: 'check' });
    expect(await settings.reach()).toEqual({ reach: 'check' });
    expect(await settings.setReach({ reach: 'confined' })).toEqual({ reach: 'confined' });
    expect(written()).toEqual({});
    await expect(settings.setReach({ reach: 'all' as HiveReviewReach })).rejects.toThrow(
      'reach: "confined" or "check"',
    );
  });
});
