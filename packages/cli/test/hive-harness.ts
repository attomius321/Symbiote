// The harness of the tests that drive Hive's runner (HV2): a fake Claude Code whose sessions and
// hooks act as the real one's, a fake running reviewer, a repository with a real check, and the
// real workspaces, runner and merge queue over them.
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { openRepo, type GitRepo, type MergeEntry } from '@symbiote/core';
import { afterEach, beforeEach, vi } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { repositoryHive, type HiveRecord } from '../src/hive.js';
import { hiveRunner, type HiveRunner } from '../src/hive-runner.js';
import { hiveEventsPath, readHive, readHives } from '../src/hive-record.js';
import { openCopy } from '../src/hive-folder.js';
import type { ReviewDeps } from '../src/hive-review.js';
import { type HiveRequests } from '../src/hive-request.js';
import { merger, type Merger } from '../src/merges.js';
import type { RunGroup } from '../src/programs.js';
import {
  branchReviews,
  readReview,
  reviewPath,
  reviewPlace,
  type ReviewPlace,
} from '../src/reviews.js';
import { readThreadEnd, recordEvent } from '../src/thread.js';
import { symbioteFolder } from '../src/workspace-record.js';
import type { Workspaces } from '../src/workspace-context.js';
import { workspaces } from '../src/workspaces.js';
import type { AgentSession, ClaudeCode } from '../src/claude-code.js';

export const HOOK = '/opt/symbiote/dist/agent-hook.js';

export const repos: TestRepo[] = [];
export const folders: string[] = [];
export const runners: HiveRunner[] = [];
export let cache: string;
beforeEach(() => {
  vi.stubEnv('GIT_CONFIG_GLOBAL', '/dev/null');
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  cache = tempDir();
  folders.push(cache);
});
afterEach(async () => {
  for (const runner of runners.splice(0)) await runner.close();
  for (const repo of repos.splice(0)) repo.cleanup();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

/**
 * A clock that moves a second each time it is read, so every record and hook is in order, and as
 * far as `skip` says.
 */
export function clock() {
  let at = Date.parse('2026-10-31T10:00:00.000Z');
  return Object.assign(() => new Date((at += 1000)), { skip: (ms: number) => void (at += ms) });
}

/** Whether a process (a check's group leader) is still there. */
export const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Waits until `ready` holds, for up to 10 s. */
export async function until(ready: () => boolean | Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await ready()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/**
 * A fake Claude Code: a start or a resume is a working session whose prompt the hooks record, as
 * `UserPromptSubmit` does; `endTurn` commits (or leaves files) in the worktree and records the
 * report, as `Stop` does; a stop is a stopped session. As the real one (V18c spike, the honeycomb
 * workspace's copy on 2026-10-31): a resume of a session whose process still lives starts a copy
 * under a new ID, without the original's settings, so its hooks record nothing, and says so; one
 * with a start's options (`as`) starts a copy that has them, its hooks recording it as a `fork`
 * (2.1.358, measured 2026-12-31). `linger` keeps a stopped session's process listed for that many
 * more listings; `deafen` silences every hook (a settings file whose hook is gone); `copies` makes
 * every resume without options a copy, `said: false` one it does not name; `drowse` leaves a resumed
 * session `working` with its process `idle`, its prompt recorded, until `wake`: what the real one
 * lists for a moment after a resume (feature/hive-pull-requests, 2026-11-02), and Symbiote reads
 * as an interrupted turn. `endTurn`'s `listed` is the state Claude Code lists once the turn ended:
 * `blocked`, or `working` as it wrote for chore/readme-remake's turn at 18:58:33 on 2026-11-02.
 */
export function fakeClaude(symbiote: string, now: () => Date) {
  const listed: AgentSession[] = [];
  /** Sessions whose hooks record nothing: the copies. */
  const deaf = new Set<string>();
  let allDeaf = false;
  let lingering = 0;
  let copying: { said: boolean } | null = null;
  let drowsy = false;
  /** Sessions made: an ID is never given twice, whatever was removed. */
  let made = 0;
  /** Stopped sessions whose process is still listed, and for how many more listings. */
  const ending = new Map<AgentSession, number>();
  const hook = (session: AgentSession, input: Record<string, unknown>) =>
    allDeaf || deaf.has(session.sessionId ?? '')
      ? Promise.resolve()
      : recordEvent(
          symbiote,
          { session_id: session.sessionId, cwd: session.cwd, ...input },
          now().toISOString(),
        );
  const add = (cwd: string): AgentSession => {
    const n = ++made;
    const session: AgentSession = {
      cwd,
      kind: 'background',
      startedAt: n,
      id: `s${n}`,
      sessionId: `session-${n}`,
      state: 'working',
      status: 'busy',
    };
    listed.push(session);
    return session;
  };
  const start = vi.fn<ClaudeCode['start']>(async ({ cwd, prompt }) => {
    const session = add(cwd);
    await hook(session, { hook_event_name: 'UserPromptSubmit', prompt });
    return { ok: true };
  });
  const resume = vi.fn<ClaudeCode['resume']>(async ({ sessionId, text, as }) => {
    const session = listed.find((s) => s.sessionId === sessionId);
    if (!session) return { ok: false, error: 'no such session' };
    if (as) {
      const copy = add(session.cwd);
      await hook(copy, { hook_event_name: 'SessionStart', source: 'fork' });
      await hook(copy, { hook_event_name: 'UserPromptSubmit', prompt: text });
      return { ok: true, copy: copy.id ?? '' };
    }
    if (copying || session.status !== undefined) {
      // A copy with the conversation, not the settings: it works, and nothing is recorded.
      const copy = add(session.cwd);
      deaf.add(copy.sessionId ?? '');
      return { ok: true, ...(copying?.said === false ? {} : { copy: copy.id ?? '' }) };
    }
    Object.assign(session, { state: 'working', status: drowsy ? 'idle' : 'busy' });
    await hook(session, { hook_event_name: 'UserPromptSubmit', prompt: text });
    return { ok: true };
  });
  const stop = vi.fn<ClaudeCode['stop']>((id) => {
    for (const session of listed) {
      if (session.id !== id) continue;
      if (lingering > 0 && session.status !== undefined) {
        ending.set(session, lingering);
        continue;
      }
      session.state = 'stopped';
      delete session.status;
    }
    return Promise.resolve({ ok: true });
  });
  const sessions = vi.fn<ClaudeCode['sessions']>(() => {
    for (const [session, left] of ending) {
      if (left > 0) {
        ending.set(session, left - 1);
        continue;
      }
      ending.delete(session);
      session.state = 'stopped';
      delete session.status;
    }
    return Promise.resolve(listed);
  });
  const remove = vi.fn<ClaudeCode['remove']>((id) => {
    const at = listed.findIndex((s) => s.id === id);
    if (at >= 0) listed.splice(at, 1);
    return Promise.resolve({ ok: true });
  });
  const claude: ClaudeCode = {
    command: '/usr/bin/claude',
    start,
    startPageAgent: () => Promise.reject(new Error('Hive never starts a page agent')),
    sessions,
    stop,
    resume,
    remove,
    account: () => Promise.resolve('your Pro subscription'),
    efforts: () => Promise.resolve(['low', 'medium', 'high']),
    models: () => Promise.resolve([]),
  };
  /** The newest session in `worktree`. */
  const sessionIn = (worktree: string) => listed.filter((s) => s.cwd === worktree).at(-1);
  /** Ends the writer's turn: files written (committed unless `commit: false`), then its report. */
  const endTurn = async (
    worktree: string,
    {
      files = {},
      commit = true,
      listed = 'blocked',
    }: { files?: Record<string, string>; commit?: boolean; listed?: 'blocked' | 'working' } = {},
  ) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(worktree, path)), { recursive: true });
      writeFileSync(join(worktree, path), text);
    }
    if (commit && Object.keys(files).length > 0) {
      gitIn(worktree, 'add', '-A');
      gitIn(worktree, 'commit', '-qm', `wrote ${Object.keys(files).join(', ')}`);
    }
    const session = sessionIn(worktree);
    if (!session) throw new Error(`no session in ${worktree}`);
    Object.assign(session, { state: listed, status: 'idle' });
    await hook(session, { hook_event_name: 'Stop', last_assistant_message: 'Done.' });
  };
  return {
    claude,
    listed,
    start,
    resume,
    stop,
    remove,
    sessions,
    sessionIn,
    endTurn,
    /** A stopped session's process is listed for `listings` more listings. */
    linger: (listings: number) => (lingering = listings),
    /** From now on no hook records anything. */
    deafen: () => (allDeaf = true),
    /** Every hook records again, a copy's without the settings never. */
    undeafen: () => (allDeaf = false),
    /** From now on every resume without options starts a copy, which it names unless `said: false`. */
    copies: ({ said = true }: { said?: boolean } = {}) => (copying = { said }),
    /** From now on a resumed session lists `working` and `idle` until `wake`. */
    drowse: () => (drowsy = true),
    /** The newest session in `worktree` at work: its process busy. */
    wake: (worktree: string) => Object.assign(sessionIn(worktree) ?? {}, { status: 'busy' }),
  };
}

/** One run of the fake reviewer: the files it writes in its copy, then its answer or its failure. */
export interface ReviewerAnswer {
  write?: Record<string, string>;
  answer?: {
    summary: string;
    ran: string;
    findings: { defect: string; test: string; command: string; files: string[] }[];
  };
  cost?: number;
  /** Milliseconds before it answers: Hive off, a message or a killed runner meanwhile. */
  sleep?: number;
  /** Lines of its stream it prints at once, before it waits (Hive's live progress). */
  stream?: unknown[];
  /** A file it waits for before it answers. */
  gate?: string;
  stderr?: string;
  exit?: number;
}

/** A run of the fake reviewer, as it recorded itself. */
export interface ReviewerCall {
  args: string[];
  cwd: string;
  input: string;
  pid: number;
}

/**
 * A fake Claude Code as Hive's running reviewer (HV3): a real program, run as `claude -p` is, that
 * answers each run with the next of its answers (the last again when none is left; an approval
 * when none was given) in `stream-json`, after writing its files into its copy. It records its
 * arguments, folder, prompt and pid.
 */
export function fakeReviewer(dir: string) {
  mkdirSync(dir, { recursive: true });
  const script = join(dir, 'claude');
  writeFileSync(
    script,
    `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const dir = ${JSON.stringify(dir)};
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  const count = path.join(dir, 'count');
  const n = Number(fs.existsSync(count) ? fs.readFileSync(count, 'utf8') : '0');
  fs.writeFileSync(count, String(n + 1));
  const file = path.join(dir, 'answers.json');
  const answers = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const a = answers[Math.min(n, answers.length - 1)] || {};
  fs.appendFileSync(path.join(dir, 'calls.jsonl'), JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), input, pid: process.pid }) + '\\n');
  for (const [name, text] of Object.entries(a.write || {})) {
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, text);
  }
  const answer = () => {
    if (a.stderr) process.stderr.write(a.stderr + '\\n');
    if (a.exit) process.exit(a.exit);
    const out = a.answer || { summary: 'Nothing found.', ran: 'Its tests.', findings: [] };
    console.log(JSON.stringify({ type: 'system', subtype: 'init', model: 'claude-fake' }));
    console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, total_cost_usd: a.cost === undefined ? 0.5 : a.cost, result: JSON.stringify(out), structured_output: out }));
  };
  for (const line of a.stream || []) console.log(JSON.stringify(line));
  const wait = () => (fs.existsSync(a.gate) ? answer() : setTimeout(wait, 50));
  if (a.gate) wait();
  else if (a.sleep) setTimeout(answer, a.sleep);
  else answer();
});
`,
  );
  chmodSync(script, 0o755);
  return {
    script,
    answers(list: ReviewerAnswer[]) {
      writeFileSync(join(dir, 'answers.json'), JSON.stringify(list));
    },
    calls(): ReviewerCall[] {
      const file = join(dir, 'calls.jsonl');
      return existsSync(file)
        ? readFileSync(file, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line) as ReviewerCall)
        : [];
    },
  };
}

/** Where the tests' reviewer works: a copy, unconfined (the layer is `hive-folder.test.ts`'s). */
export const inCopy: ReviewDeps['folders'] = { open: openCopy() };

/** Git in a worktree, as the writer (its own name: the repository has none). */
export const gitIn = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Writer', '-c', 'user.email=writer@example.com', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();

/** A repository with a commit, a git user, and `merge.checks` set to `checks`. */
export function repository(checks: string[]) {
  const repo = createRepo();
  repo.write({ 'src/a.ts': 'export const a = 1;\n' });
  repo.commit('A');
  repo.git('config', 'user.email', 'ada@example.com');
  // The merge queue's merge commits (HV4) need a name too.
  repo.git('config', 'user.name', 'Ada');
  repos.push(repo);
  folders.push(join(dirname(repo.root), `${basename(repo.root)}.worktrees`));
  setChecks(repo, checks);
  return repo;
}

/**
 * The project's check (`merge.checks` in `symbiote/config.json`) and its rounds, not committed: 3,
 * fewer to run out than the 5 of a project that sets none (decision 1358).
 */
export function setChecks(repo: TestRepo, checks: string[], rounds = 3) {
  mkdirSync(join(repo.root, 'symbiote'), { recursive: true });
  writeFileSync(
    join(repo.root, 'symbiote', 'config.json'),
    `${JSON.stringify({ hive: { rounds }, merge: { checks } })}\n`,
  );
}

export interface Setup {
  git: GitRepo;
  where: ReviewPlace;
  hive: HiveRecord;
  service: Workspaces;
  fake: ReturnType<typeof fakeClaude>;
  reviewer: ReturnType<typeof fakeReviewer>;
  /** Where the reviews' copies are, in Symbiote's cache. */
  copies: string;
  now: () => Date;
  /** Moves that clock on. */
  skip: (ms: number) => void;
  /** The merge queue's entries, as the runner reads them (decision 717). */
  queue: MergeEntry[];
  /** With `land` (HV4): the real merge queue Hive lands through. */
  merges?: Merger;
  runner: (options?: {
    pid?: number;
    unseenMs?: number;
    requestPollMs?: number;
    run?: RunGroup;
  }) => HiveRunner;
  /** Turns Hive on or off as Settings does: the record, then this process's runner told. */
  turn: (on: boolean, runner?: HiveRunner) => Promise<void>;
  start: (branch: string, more?: { planFirst?: boolean; kind?: 'spike' }) => Promise<string>;
}

export async function setup(
  repo: TestRepo,
  {
    folders = inCopy,
    stopWaitMs,
    land = false,
    requests,
  }: {
    folders?: ReviewDeps['folders'];
    stopWaitMs?: number;
    land?: boolean;
    /** HV8: how Hive lands by request, with the fake forge. */
    requests?: HiveRequests;
  } = {},
): Promise<Setup> {
  const git = await openRepo(repo.root);
  const now = clock();
  const where = await reviewPlace(git, cache);
  const hive = repositoryHive(git, cache, { now });
  const fake = fakeClaude(symbioteFolder(where), now);
  const reviewer = fakeReviewer(join(cache, 'fake-reviewer'));
  const queue: MergeEntry[] = [];
  // HV4: Hive lands through the real merge queue and records its approval in the branch's review.
  const merges = land ? merger(git, cache, { now }) : undefined;
  const reviews = land ? branchReviews(git, cache, { now }) : undefined;
  const service = workspaces(git, cache, {
    settleMs: 0,
    claude: () => Promise.resolve(fake.claude),
    now,
    env: { PATH: '/usr/bin' },
    hook: HOOK,
    node: '/usr/bin/node',
    hive: () => hive.on(),
    ...(stopWaitMs === undefined ? {} : { stopWaitMs }),
  });
  const runner = ({
    pid,
    unseenMs,
    requestPollMs = 0,
    run,
  }: { pid?: number; unseenMs?: number; requestPollMs?: number; run?: RunGroup } = {}) => {
    const made = hiveRunner(git, cache, {
      hive,
      workspaces: service,
      now,
      interval: 0,
      merges: merges ? () => merges.list().then((l) => l.merges) : () => Promise.resolve(queue),
      ...(merges && reviews
        ? {
            lander: { merges, reviews, ...(requests ? { requests } : {}) },
            landRetryMs: 0,
            requestPollMs,
          }
        : {}),
      ...(pid ? { pid } : {}),
      ...(unseenMs === undefined ? {} : { unseenMs }),
      ...(run ? { run } : {}),
      reviewer: {
        claude: () => Promise.resolve(reviewer.script),
        folders: () => Promise.resolve(folders),
      },
    });
    runners.push(made);
    return made;
  };
  return {
    git,
    where,
    hive,
    service,
    fake,
    reviewer,
    copies: join(cache, 'worktrees', git.id, 'hive-review'),
    now,
    skip: now.skip,
    queue,
    ...(merges ? { merges } : {}),
    runner,
    async turn(on, made) {
      await hive.set(on);
      made?.switched(on);
    },
    async start(branch, more = {}) {
      const { workspace } = await service.start({
        branch,
        planFirst: more.planFirst ?? false,
        ...(more.kind
          ? { kind: more.kind, title: branch, parts: { question: 'Why?' } }
          : { brief: `Write ${branch}.` }),
      });
      return workspace.worktree.path;
    },
  };
}

/** A bare `origin` with `main` pushed and tracked. */
export function origin(repo: TestRepo): string {
  const remote = tempDir();
  folders.push(remote);
  repo.git('init', '--quiet', '--bare', remote);
  repo.git('remote', 'add', 'origin', remote);
  repo.git('push', '--quiet', '-u', 'origin', 'main');
  return remote;
}

/** Looks, waits for what the look started and for the merge queue, until `done` holds. */
export async function settle(
  runner: HiveRunner,
  s: Setup,
  done: () => Promise<boolean>,
  what: string,
): Promise<void> {
  for (let i = 0; i < 40; i++) {
    await runner.tick();
    await runner.idle();
    await s.merges?.idle();
    if (await done()) return;
  }
  const record = JSON.stringify(
    (await readHives(s.where)).map((r) => [r.branch, r.step, r.note, r.landings?.at(-1)]),
  );
  throw new Error(`did not settle: ${what}: ${record}`);
}

/** The branch's last verdict, as Symbiote keeps it in the person's review file. */
export async function lastVerdict(s: Setup, branch: string) {
  const file = await readReview(reviewPath(s.where.dir, branch, s.where.reviewer));
  return file?.verdicts.at(-1);
}

export const stepOf = async (s: Setup, branch: string) => (await readHive(s.where, branch))?.step;

export const events = (where: ReviewPlace, branch: string) =>
  existsSync(hiveEventsPath(where, branch))
    ? readFileSync(hiveEventsPath(where, branch), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => (JSON.parse(line) as { kind: string }).kind)
    : [];

/** A test the fake reviewer writes: it fails, naming itself, while one.txt does not say one. */
export const ONE_TEST =
  'grep -qx one one.txt && echo "PASS one says one" || { echo "FAIL one says one"; exit 1; }\n';
export const ONE_FINDING = {
  defect: 'one.txt says uno, not one',
  test: 'one says one',
  command: 'sh test/one.test.sh',
  files: ['test/one.test.sh'],
};

/** The reviews' copies left in Symbiote's cache: none once a review ended. */
export const copiesLeft = (copies: string) =>
  existsSync(copies) ? readdirSync(copies, { recursive: true }) : [];

/** A check that counts its runs in `file`. */
export const counted = (file: string) => `echo run >> '${file}'`;
export const runsOf = (file: string) =>
  existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0;

/** `branch` in the merge queue at `state` (decision 717). */
export const inQueue = (branch: string, head: string, state: MergeEntry['state']): MergeEntry => ({
  id: 'm1',
  branch,
  head,
  into: 'main',
  title: `Merge ${branch}`,
  state,
  queued: '2026-10-31T10:00:00.000Z',
  updated: '2026-10-31T10:00:00.000Z',
});

/** The prompts the writer's sessions recorded, with their session. */
export const prompts = async (where: ReviewPlace, branch: string) =>
  (await readThreadEnd(symbioteFolder(where), branch)).flatMap((e) =>
    e.kind === 'prompt' ? [{ session: e.session, text: e.text }] : [],
  );

// fix/hive-runner-flaws: three flaws seen in real records on 2026-10-31.
