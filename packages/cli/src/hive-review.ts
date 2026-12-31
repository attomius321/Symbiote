// Hive's running reviewer (HV3, decisions 676–678): one review of a commit the check passed on. A
// clean-context Claude Code (`claude -p`) in the workspace's own folder at that commit, through a
// layer that is thrown away (`hive-folder.ts`, decision 1354), its commands in Claude Code's sandbox,
// or in ours where they reach what the check does (`hive.reviewer.reach`, decisions 1380–1382),
// which reports only defects a failing test of its own shows. Symbiote then runs each test again in
// the folder opened afresh, with only its files added: a finding is proven when its test fails there
// and its output names it, dropped when its test passes, and told as not proven in any other case
// (decision 1357). What was written is removed whatever the end.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  EFFORT_LEVEL,
  MODEL_ID,
  type AgentLevels,
  type EffortChange,
  type HiveFinding,
  type HiveLogStep,
  type HiveReachSetting,
  type HiveReview,
  type HiveReviewReach,
  type MergeAgentEvent,
  type ModelChange,
} from '@symbiote/core';
import {
  AGENT_NAMES,
  effortOnProblem,
  effortWordProblem,
  levelsOn,
  modelProblem,
  modelWordProblem,
} from './agent-levels.js';
import { SESSION_TOOLS, shellWord, type ClaudeCode } from './claude-code.js';
import {
  clearReview,
  putFiles,
  takeFiles,
  type OpenReviewFolder,
  type ReviewFolder,
} from './hive-folder.js';
import { confinedWords, reachLine, reachPrompt } from './hive-reach.js';
import { claudeLine } from './merge-agent.js';
import type { MergeLog } from './merge-log.js';
import { CONFIG_FILES } from './plugins.js';
import { PromptRefused, readPrompts } from './prompts.js';
import { HIVE_REVIEW_ANSWER } from './prompt-text.js';
import { writeConfig } from './config-write.js';
import {
  runGroup,
  spawnGroup,
  type GroupRun,
  type ProgramGroupRun,
  type RunGroup,
  type SpawnGroup,
} from './programs.js';

/** The running reviewer's model and level without the project's (the person's answer, HV2's plan). */
export const REVIEWER_MODEL = 'opus';
export const REVIEWER_EFFORT = 'high';

/** `hive.reviewer.model`, `.effort` and `.reach` in the project's config, where set. */
export function readReviewerConfig(root: string): {
  model?: string;
  effort?: string;
  reach?: HiveReviewReach;
} {
  const file = CONFIG_FILES.find((name) => existsSync(join(root, name)));
  if (!file) return {};
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(join(root, file), 'utf8'));
  } catch {
    return {};
  }
  const hive = (value as { hive?: unknown } | null)?.hive;
  const reviewer = (hive && typeof hive === 'object' ? (hive as { reviewer?: unknown }) : {})
    .reviewer;
  const v = (reviewer && typeof reviewer === 'object' ? reviewer : {}) as {
    model?: unknown;
    effort?: unknown;
    reach?: unknown;
  };
  return {
    ...(typeof v.model === 'string' && MODEL_ID.test(v.model) ? { model: v.model } : {}),
    ...(typeof v.effort === 'string' && EFFORT_LEVEL.test(v.effort) ? { effort: v.effort } : {}),
    ...(v.reach === 'check' ? { reach: v.reach } : {}),
  };
}

/**
 * How long the reviewer may work, and each rerun of its tests (decisions 676, 678). A review cut
 * off gives nothing, and after two of them Hive lands the work unreviewed. Of 88 first reviews one
 * took 23 minutes and one $4.21, and a first review is asked for more now (decision 1394).
 */
export const REVIEWER_MS = 45 * 60_000;
export const RERUN_MS = 10 * 60_000;
/** Its spend at most, at list price, by Claude Code's own count (decision 1394). */
export const REVIEWER_BUDGET_USD = 10;

/** What one review reads of the reviewer's answer, at most: a first one reports all it can show
 * (decision 1394), and one of the old kind reported 10. */
const MAX_FINDINGS = 20;
const MAX_FILES = 10;
const MAX_FILE_BYTES = 200_000;
/** The small defects it names beside them (decision 1393), and each one's characters, at most. */
const MAX_MINOR = 20;
const MAX_MINOR_CHARS = 400;
/** The last lines of a rerun's output kept, and their characters at most. */
const OUTPUT_LINES = 40;
const OUTPUT_CHARS = 4_000;

/** The tools the reviewer has: it reads, writes in its folder and runs commands in the sandbox. */
export const REVIEWER_TOOLS = ['Bash', 'Read', 'Edit', 'Write', 'Grep', 'Glob'] as const;

/** The answer's JSON schema (`--json-schema`): Symbiote's, as `HIVE_REVIEW_ANSWER` says it. */
export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    ran: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          defect: { type: 'string' },
          test: { type: 'string' },
          command: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
        },
        required: ['defect', 'test', 'command', 'files'],
      },
    },
    minor: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'ran', 'findings'],
} as const;

/**
 * The reviewer's settings (decision 677): Claude Code's sandbox on, required, every command allowed
 * and run in it, none outside (the network is refused); nothing asked (`dontAsk`), edits only in its
 * folder; no hook of any settings file, and nothing that Claude Code remembers of the project. Its
 * commands may write wherever that is thrown away, as the project's tools do in the person's caches,
 * but not in what is lent as it is (decision 1355), and see none of the machine's temporary files
 * (1383). Where they reach what the check does, each is confined by the folder itself, and this sandbox,
 * which opens no port and no socket of the machine's, is off (1382). Given with `--setting-sources ""`:
 * no user, project or local settings are read, so neither the person's (their MCP servers, hooks,
 * plugins) nor the branch's own reach it.
 */
export function reviewerSettings({
  writes,
  keeps,
  hides = [],
  sees = [],
  reach = 'confined',
}: Pick<ReviewFolder, 'writes' | 'keeps'> &
  Partial<Pick<ReviewFolder, 'hides' | 'sees' | 'reach'>>): string {
  const filesystem = {
    ...{ allowWrite: writes, denyWrite: keeps },
    ...(hides.length > 0 ? { denyRead: hides } : {}),
    ...(sees.length > 0 ? { allowRead: sees } : {}),
  };
  return JSON.stringify({
    disableAllHooks: true,
    autoMemoryEnabled: false,
    permissions: {
      defaultMode: 'dontAsk',
      allow: ['Bash', 'Edit(./**)', 'Write(./**)'],
      deny: [...SESSION_TOOLS],
    },
    sandbox:
      reach === 'check'
        ? { enabled: false }
        : {
            enabled: true,
            failIfUnavailable: true,
            autoAllowBashIfSandboxed: true,
            allowUnsandboxedCommands: false,
            network: { allowLocalBinding: true },
            ...(writes.length > 0 ? { filesystem } : {}),
          },
  });
}

/** `claude -p`'s arguments for the reviewer (decision 676); its prompt goes on stdin. */
export function reviewerArgs(request: {
  settings: string;
  instructions: string;
  model: string;
  effort: string;
}): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--json-schema',
    JSON.stringify(REVIEW_SCHEMA),
    '--model',
    request.model,
    '--effort',
    request.effort,
    '--permission-mode',
    'dontAsk',
    '--tools',
    REVIEWER_TOOLS.join(','),
    '--setting-sources',
    '',
    '--settings',
    request.settings,
    '--strict-mcp-config',
    '--no-session-persistence',
    '--max-budget-usd',
    String(REVIEWER_BUDGET_USD),
    '--append-system-prompt',
    `${request.instructions.trimEnd()}\n\n${HIVE_REVIEW_ANSWER}`,
  ];
}

/** Proven findings, and those neither proven nor dropped (decision 1357). */
const sorted = (findings: readonly HiveFinding[]) => ({
  proven: findings.filter((f) => f.kept),
  unproven: findings.filter((f) => f.unproven),
});

/** What changed on a branch since a review went through it at `at` (decision 1391). */
export interface ChangedSince {
  at: string;
  /** The branch's own commits, oldest first, as `git log` lists them: a merge is one. */
  commits: readonly string[];
  /** The files its own commits changed; not what a merge brought. */
  files: readonly string[];
}

/** The first `most` of `all`, and how many more there are. */
const listed = (all: readonly string[], most: number): string[] =>
  all.length > most ? [...all.slice(0, most), `and ${all.length - most} more`] : [...all];

/**
 * What a review is to look at (decision 1391): all of the change at first; then the defects before
 * and what changed since, and of the rest what is serious alone. A review of all of it each time
 * found small new cases as long as it ran: 32 of 52 later reviews on record found something.
 */
function scopeOf(tip: string, since: ChangedSince | undefined): string[] {
  const short = (sha: string) => sha.slice(0, 7);
  const time = `You have ${REVIEWER_MS / 60_000} minutes, and an answer after that is lost: answer before, with what you have shown by then.`;
  if (!since) {
    return [
      'This is the first review of this change. Go through all of it, and report every defect you can show, not only the first few, the most serious first: the reviews after this one look mostly at what changed since. When you find a mistake, look for the same mistake in the rest of the change, and name each place in that finding.',
      time,
    ];
  }
  const range = `${short(since.at)}..${short(tip)}`;
  const changed = [
    `An earlier review went through this change at ${short(since.at)}. Since then the writer committed:`,
    listed(since.commits, 20)
      .map((commit) => `- ${commit}`)
      .join('\n'),
    `Files: ${listed(since.files, 60)
      .join(', ')
      .replace(
        /, (and \d+ more)$/,
        ' $1',
      )}. \`git log -p --first-parent --diff-merges=cc ${range}\` shows it.`,
  ];
  const nothing = [
    `An earlier review went through this same commit, ${short(tip)}. The writer has committed nothing since: weigh its reasons.`,
  ];
  return [
    ...(since.commits.length > 0 ? changed : nothing),
    [
      'Look at these, in this order:',
      '',
      '1. The defects above, if there are any: is each one fixed, in every place that has it?',
      ...(since.commits.length > 0
        ? [
            `2. What changed since ${short(since.at)}, and what it touches: a fix can break what is near it.`,
          ]
        : []),
      `${since.commits.length > 0 ? 3 : 2}. The rest of the change, where you report only a serious defect: one that loses or corrupts data, lets in someone it should not, stops a person in an ordinary case, or leaves out what the brief asks for. A small or rare defect there is no finding now: name it under "minor", in one line.`,
    ].join('\n'),
    time,
  ];
}

/** The reviewer's prompt (decision 676): the brief, the change, the check, the round before. */
export function reviewPrompt(input: {
  brief: string;
  branch: string;
  base: string;
  tip: string;
  diff: string;
  check: { ok: true; ms: number; commands: readonly string[] } | null;
  /** The round before's findings and the writer's report of its turn after them. */
  before?: { round: number; findings: readonly HiveFinding[]; report?: string };
  /** What changed since the last review of the branch; none: this is the first. */
  since?: ChangedSince;
}): string {
  const short = (sha: string) => sha.slice(0, 7);
  const MAX_DIFF = 80_000;
  const cut = input.diff.length > MAX_DIFF;
  const parts = [
    `The brief this change was written for:\n\n${input.brief.trim()}`,
    `The change on ${input.branch}: git diff ${short(input.base)}..${short(input.tip)}` +
      `${cut ? ` (cut at ${MAX_DIFF.toLocaleString('en')} characters: run \`git diff ${input.base}..${input.tip}\` for the rest)` : ''}:\n\n` +
      '```diff\n' +
      `${input.diff.slice(0, MAX_DIFF).trimEnd()}\n` +
      '```',
    input.check
      ? `Symbiote's check passed on ${short(input.tip)} in ${Math.round(input.check.ms / 1000)} s: ${input.check.commands.map((c) => `\`${c}\``).join(', ')}.`
      : 'No check is set or found for this project: Symbiote ran none.',
    ...(input.before ? roundBefore(input.before) : []),
    ...scopeOf(input.tip, input.since),
    `You work in a throwaway copy of the writer's folder at ${short(input.tip)}, at that folder's own path. What the writer installed and built is there, so the project's commands run as they are; what you change is thrown away. Read the project's own instructions first (CLAUDE.md, AGENTS.md, its README) for how it builds and tests.`,
  ];
  return `${parts.join('\n\n')}\n`;
}

/** What a reviewer reported in the round before, for the next: what was proven, then what was not. */
function roundBefore({
  round,
  findings,
  report,
}: {
  round: number;
  findings: readonly HiveFinding[];
  report?: string;
}): string[] {
  const { proven, unproven } = sorted(findings);
  if (proven.length + unproven.length === 0) return [];
  const numbered = (some: readonly HiveFinding[], from: number) =>
    some
      .map(
        (f, i) =>
          `${from + i + 1}. ${f.defect}\n   Test: ${f.test}, run with \`${f.command}\` (${f.files.join(', ')})` +
          (f.unproven && f.why ? `\n   Not proven: ${f.why}` : ''),
      )
      .join('\n');
  return [
    ...(proven.length > 0
      ? [
          `In round ${round}, a reviewer proved these defects with failing tests, and the writer was asked to add each test and make it pass, or to say in one line why a test is wrong:\n\n${numbered(proven, 0)}`,
        ]
      : []),
    ...(unproven.length > 0
      ? [
          `${proven.length > 0 ? 'It also reported these defects' : `In round ${round}, a reviewer reported these defects`}, whose tests gave no answer. The writer was asked to check each by hand, and to fix it or to say in one line why it is none:\n\n${numbered(unproven, proven.length)}`,
        ]
      : []),
    ...(report
      ? [`The writer's report of its turn since, its own claims to check:\n\n${report.trim()}`]
      : []),
    'Check that each defect is fixed. Report a test the writer left out again only with an answer to its reason.' +
      (unproven.length > 0
        ? ' Where a test gave no answer and the defect is still there, show it with a test that gives one.'
        : ''),
  ];
}

/** What the reviewer answered (`structured_output`), read; null when it is not that. */
export function parseReviewAnswer(value: unknown): {
  summary: string;
  ran: string;
  findings: { defect: string; test: string; command: string; files: string[] }[];
  minor?: string[];
} | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.findings)) return null;
  const text = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const minor = (Array.isArray(v.minor) ? v.minor : [])
    .map((x) => text(x).replace(/\s+/g, ' ').slice(0, MAX_MINOR_CHARS))
    .filter(Boolean)
    .slice(0, MAX_MINOR);
  return {
    summary: text(v.summary),
    ran: text(v.ran),
    ...(minor.length > 0 ? { minor } : {}),
    findings: (v.findings as unknown[]).flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const f = item as Record<string, unknown>;
      const files = Array.isArray(f.files)
        ? f.files.filter((p): p is string => typeof p === 'string' && p.trim() !== '')
        : [];
      return text(f.defect)
        ? [{ defect: text(f.defect), test: text(f.test), command: text(f.command), files }]
        : [];
    }),
  };
}

const ANSI = new RegExp(String.raw`\u001b\[[0-9;?]*[ -/]*[@-~]`, 'g');

const lastLines = (text: string) =>
  text
    .replace(ANSI, '')
    .replace(/\n+$/, '')
    .split('\n')
    .slice(-OUTPUT_LINES)
    .join('\n')
    .slice(-OUTPUT_CHARS);

/** What Symbiote's rerun made of a finding: proven, dropped, or not proven and why. */
export type RerunVerdict = Pick<HiveFinding, 'kept' | 'unproven' | 'why'>;

const unproven = (why: string): RerunVerdict => ({ kept: false, unproven: true, why });

/**
 * Symbiote's word on one rerun (decisions 678, 1357): kept when the test's command failed by itself
 * (not 126 or 127, which mean it never ran; not stopped at the limit) and its output names the test.
 * Dropped only when it passed: any other end says nothing of the defect.
 */
export function rerunVerdict(
  test: string,
  result: { code: number | null; output: string },
): RerunVerdict {
  if (result.code === 0) return { kept: false, why: "its test passed on Symbiote's rerun" };
  if (result.code === null)
    return unproven(`its test did not end within ${RERUN_MS / 60_000} minutes`);
  if (result.code === 126 || result.code === 127)
    return unproven(`its command could not run (exit ${result.code})`);
  if (test === '') return unproven('it named no test');
  if (!result.output.replace(ANSI, '').includes(test))
    return unproven(`its command failed, but its output does not name "${test}"`);
  return { kept: true };
}

/** What Symbiote does not run of what a reviewer reported, and why; null: it tries. */
function leftOut(finding: Pick<HiveFinding, 'command' | 'files'>, index: number): string | null {
  if (index >= MAX_FINDINGS) return `it is past the first ${MAX_FINDINGS} findings`;
  if (finding.files.length === 0) return 'it gave no test file';
  if (finding.files.length > MAX_FILES) return `it gave more than ${MAX_FILES} files`;
  return finding.command === '' ? 'it gave no command' : null;
}

/** One review's ask (decisions 676–678, 1354). */
export interface ReviewRequest {
  /** The repository, the workspace's folder, and the commit under review. */
  repo: string;
  workspace: string;
  tip: string;
  round: number;
  /** Where what is written goes, in Symbiote's cache: this review's alone, removed whole at the end. */
  folder: string;
  /** Where the reviewer's stream is kept (the journal's numbers, a diagnosis). */
  log: string;
  prompt: string;
  instructions: string;
  model: string;
  effort: string;
  /** What the project lets it reach (decision 1380); absent: nothing. */
  reach?: HiveReviewReach;
  /** The workspace is from an issue, which anybody may have written: confined all the same (1381). */
  issue?: boolean;
}

/** What a review needs from its surroundings; tests give fakes and shorter limits. */
export interface ReviewDeps {
  /** Claude Code's program; null when there is none. */
  claude: string | null;
  /** How the folder it works in is opened; else why there is none here: then nothing is reviewed. */
  folders: { open: OpenReviewFolder } | { why: string };
  run?: RunGroup;
  spawn?: SpawnGroup;
  /** Each process group's leader as it starts: the record names it for a new runner to end. */
  onPid?: (pid: number) => void;
  reviewerMs?: number;
  rerunMs?: number;
  /**
   * Its log beside Hive's record (decisions 695, 696): the reviewer and its stream's events, each
   * rerun, as they come.
   */
  steps?: MergeLog<HiveLogStep>;
}

/**
 * The reviewer's stream's events for its log (decision 696): what the merger's log keeps
 * (`claudeLine`), and the reviewer's words and thinking, which come whole (no partial messages).
 */
export function reviewerEvents(line: string, cwd: string): MergeAgentEvent[] {
  // Its answer is a call of its own (`--json-schema`): said, not shown whole.
  const events = claudeLine(line, cwd).events.map((event) =>
    'tool' in event && event.tool === 'StructuredOutput' ? { note: 'Writing its answer' } : event,
  );
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return events;
  }
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const content = (v.message as { content?: unknown } | undefined)?.content;
  if (v.type !== 'assistant' || !Array.isArray(content)) return events;
  const words: MergeAgentEvent[] = [];
  for (const part of content as Record<string, unknown>[]) {
    if (part.type === 'thinking' && typeof part.thinking === 'string' && part.thinking) {
      words.push({ think: `${part.thinking.trimEnd()}\n` });
    } else if (part.type === 'text' && typeof part.text === 'string' && part.text) {
      words.push({ say: `${part.text.trimEnd()}\n` });
    }
  }
  return [...words, ...events];
}

/** A review's end: what it found, and its findings' files (repo-relative path → text), but for those
 * of a dropped one. */
export interface ReviewOutcome {
  review: HiveReview;
  files: Map<string, string>;
}

/** A review running: its end (null when stopped) and a stop. */
export interface ReviewRun {
  done: Promise<ReviewOutcome | null>;
  /** Ends the process running; what it wrote is removed before `done` resolves. */
  stop(): void;
}

/** The result line of Claude Code's `stream-json`, the last one in `stdout`. */
function resultOf(stdout: string): Record<string, unknown> | null {
  const lines = stdout.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]?.trim();
    if (!line?.startsWith('{')) continue;
    try {
      const value = JSON.parse(line) as Record<string, unknown>;
      if (value.type === 'result') return value;
    } catch {
      continue;
    }
  }
  return null;
}

const wordsOf = (text: string) => text.trim().split('\n').slice(-3).join('\n').slice(0, 1_000);

/**
 * Claude Code refused to start without its sandbox (`failIfUnavailable`): its words, one line of
 * 300 characters at most. Read only where Claude Code says it — its errors, or a line of its output
 * that is not its stream's JSON — and only when it gave no answer: a reviewer that read Symbiote's
 * own source has these words in its stream, inside a tool's result.
 */
const SANDBOX_MISSING = /sandbox required but unavailable[^\n]{0,300}/;

/** Claude Code's refusal of a missing sandbox, if it refused; null when it ran. */
export function sandboxMissing(answer: { stdout: string; stderr: string }): string | null {
  if (resultOf(answer.stdout)) return null;
  const plain = answer.stdout
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('{'))
    .join('\n');
  return SANDBOX_MISSING.exec(`${answer.stderr}\n${plain}`)?.[0] ?? null;
}

/** Starts one review (decisions 676–678, 1354); `done` resolves with what it found, or null if stopped. */
export function startReview(request: ReviewRequest, deps: ReviewDeps): ReviewRun {
  const run = deps.run ?? runGroup;
  const spawn = deps.spawn ?? spawnGroup;
  const reviewerMs = deps.reviewerMs ?? REVIEWER_MS;
  const rerunMs = deps.rerunMs ?? RERUN_MS;
  const started = Date.now();
  let stopped = false;
  let current: GroupRun | ProgramGroupRun | null = null;
  const base = {
    round: request.round,
    at: request.tip,
    model: request.model,
    effort: request.effort,
  };
  const ended = (
    verdict: HiveReview['verdict'],
    more: Partial<HiveReview> = {},
  ): ReviewOutcome => ({
    review: { ...base, verdict, ms: Date.now() - started, findings: [], ...more },
    files: new Map(),
  });

  async function group<T extends GroupRun | ProgramGroupRun>(
    process: T,
  ): Promise<Awaited<T['done']> | null> {
    current = process;
    if (process.pid !== undefined) deps.onPid?.(process.pid);
    const result = (await process.done) as Awaited<T['done']>;
    current = null;
    return stopped ? null : result;
  }

  /** The workspace's folder at the commit, always at one path: a command may name it. */
  const opened = (open: OpenReviewFolder) => {
    const { repo, workspace, tip, folder, issue, reach = 'confined' } = request;
    return open({ repo, workspace, tip, at: folder, reach: issue ? 'confined' : reach });
  };

  /**
   * Each finding's test once more, in the folder as it was before the reviewer worked in it: what came
   * of each, and their files' texts; null when stopped. What Symbiote cannot run is said to be that,
   * whatever kept it from it (decision 1357).
   */
  async function runAgain(
    reported: readonly Pick<HiveFinding, 'defect' | 'test' | 'command' | 'files'>[],
    reviewed: ReviewFolder,
    open: OpenReviewFolder,
  ): Promise<{ findings: HiveFinding[]; texts: Map<string, string> } | null> {
    const results = reported.map(
      (finding, i): (RerunVerdict & Pick<HiveFinding, 'code' | 'output'>) | null => {
        const why = leftOut(finding, i);
        return why === null ? null : unproven(why);
      },
    );
    const left = () => reported.flatMap((finding, i) => (results[i] ? [] : [{ i, ...finding }]));
    const texts = new Map<string, string>();
    let problem = '';
    try {
      const paths = [...new Set(left().flatMap((f) => f.files))];
      const taken = await takeFiles(reviewed, paths, MAX_FILE_BYTES);
      for (const { i, files } of left()) {
        for (const file of taken)
          if ('why' in file && files.includes(file.path)) results[i] ??= unproven(file.why);
      }
      const toRun = left();
      const files = taken.flatMap((file) =>
        'text' in file && toRun.some((f) => f.files.includes(file.path)) ? [file] : [],
      );
      for (const { path, text } of files) texts.set(path, text);
      if (toRun.length > 0) {
        await clearReview(request.folder);
        const folder = await opened(open);
        if (stopped) return null;
        await putFiles(folder, files);
        for (const { i, test, command } of toRun) {
          const { program, args, cwd } = folder.confined('sh', ['-c', command]);
          const line = [program, ...args].map((word) => shellWord(word, 'linux')).join(' ');
          const onOutput = (chunk: string) => deps.steps?.out(chunk);
          const once = async (title: string) => {
            deps.steps?.step('rerun', title);
            const result = await group(run(line, cwd, { timeoutMs: rerunMs, onOutput }));
            if (result) deps.steps?.end(result.code === 0);
            return result;
          };
          let result = await once(test || command);
          if (!result) return null;
          let verdict = rerunVerdict(test, result);
          // A server or a container that is slow to start fails a test too: twice is a proof (1386).
          if (verdict.kept && folder.reach === 'check') {
            result = await once(`${test} (again)`);
            if (!result) return null;
            verdict =
              result.code === 0
                ? unproven("its test failed on Symbiote's first run and passed on the second")
                : rerunVerdict(test, result);
          }
          const { code, output } = result;
          const confined = verdict.unproven && test !== '' && folder.reach === 'confined';
          results[i] = {
            ...verdict,
            ...(confined
              ? { why: `${verdict.why}. ${confinedWords(folder, request.issue === true)}` }
              : {}),
            ...{ code, output: lastLines(output) },
          };
        }
      }
    } catch (error) {
      problem = (error as Error).message;
    }
    if (stopped) return null;
    return {
      findings: reported.map((f, i) => ({ ...f, ...(results[i] ?? unproven(problem)) })),
      texts,
    };
  }

  async function review(): Promise<ReviewOutcome | null> {
    if (!deps.claude) return ended('unavailable', { error: 'Claude Code is not installed' });
    if ('why' in deps.folders) return ended('unavailable', { error: deps.folders.why });
    const { open } = deps.folders;
    const folder = await opened(open);
    if (stopped) return null;
    deps.steps?.step('review', 'The reviewer');
    if (folder.copied !== undefined)
      deps.steps?.out(`In a copy of the workspace’s folder: ${folder.copied}\n`);
    const name = `symbiote-review-${randomBytes(3).toString('hex')}`;
    const line = reachLine(folder.reach, name);
    if (line) deps.steps?.out(line);
    const { program, args, cwd } = folder.agent(
      deps.claude,
      reviewerArgs({
        settings: reviewerSettings(folder),
        instructions: request.instructions,
        model: request.model,
        effort: request.effort,
      }),
    );
    const answer = await group(
      spawn(program, args, {
        cwd,
        input: `${request.prompt}\n${reachPrompt(folder.reach, name)}\n`,
        timeoutMs: reviewerMs,
        ...(deps.steps
          ? {
              onLine: (line: string) => {
                for (const event of reviewerEvents(line, folder.path)) deps.steps?.agent(event);
              },
            }
          : {}),
      }),
    );
    if (!answer) return null;
    const answered = resultOf(answer.stdout);
    deps.steps?.end(answer.code === 0 && answered !== null && answered.is_error !== true);
    await mkdir(dirname(request.log), { recursive: true });
    await writeFile(request.log, answer.stdout).catch(() => undefined);
    const missing = sandboxMissing(answer);
    if (missing) {
      return ended('unavailable', {
        error: `Claude Code's sandbox is not available: ${missing.replace(/^sandbox required but unavailable:\s*/, '')}`,
      });
    }
    const result = answered;
    const cost = typeof result?.total_cost_usd === 'number' ? result.total_cost_usd : undefined;
    const said = parseReviewAnswer(result?.structured_output);
    if (!result || result.is_error === true || !said) {
      const why =
        (typeof result?.result === 'string' && result.result) ||
        (typeof result?.subtype === 'string' && result.subtype !== 'success' && result.subtype) ||
        wordsOf(answer.stderr) ||
        (answer.code === null
          ? `it did not end within ${reviewerMs / 60_000} minutes`
          : `Claude Code exited with code ${answer.code}`);
      return ended('failed', {
        error: `the reviewer gave no answer: ${String(why).slice(0, 1_000)}`,
        ...(cost !== undefined ? { cost } : {}),
      });
    }
    const told = {
      ...(said.summary ? { summary: said.summary } : {}),
      ...(said.ran ? { ran: said.ran } : {}),
      ...(said.minor ? { minor: said.minor } : {}),
      ...(cost !== undefined ? { cost } : {}),
    };
    if (said.findings.length === 0) return ended('approved', told);

    const again = await runAgain(said.findings, folder, open);
    if (!again) return null;
    const { findings, texts } = again;
    // All but a dropped one, whose test passes.
    const standing = findings.filter((f) => f.kept || f.unproven);
    return {
      review: {
        ...base,
        verdict: standing.length > 0 ? 'changes' : 'approved',
        ms: Date.now() - started,
        ...told,
        findings,
      },
      files: new Map([...texts].filter(([path]) => standing.some((f) => f.files.includes(path)))),
    };
  }

  const done = review()
    .catch((error: unknown): ReviewOutcome | null =>
      stopped ? null : ended('failed', { error: (error as Error).message }),
    )
    .then(async (outcome) => {
      await clearReview(request.folder).catch(() => undefined);
      return stopped ? null : outcome;
    });
  return {
    done,
    stop() {
      stopped = true;
      current?.kill();
    },
  };
}

/** A file's text as a fenced block, its fence longer than any run of backticks in it. */
function fenced(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}\n${text.replace(/\n+$/, '')}\n${fence}`;
}

/** What the writer does about findings that are not proven (decision 1357). */
const UNPROVEN =
  'The tests of these gave no answer, for the reason that each one says, so nothing proves these ' +
  'defects and nothing clears them. Check each by hand: if one is real, fix it and add a test that the ' +
  "project's own commands run; if it is none, say in one line why.";

/**
 * `{findings}` of `hive.review` (decisions 679, 1357): each proven finding's defect, test, command,
 * files and the rerun's last lines, then those not proven, with why; within `budget`
 * characters. Over it, the files' text goes first (the largest first: it is kept in `folder`), then the
 * outputs' lines, then the end.
 */
export function findingsText(
  findings: readonly HiveFinding[],
  files: ReadonlyMap<string, string>,
  folder: string,
  budget: number,
): string {
  const { proven, unproven } = sorted(findings);
  const shownFiles = new Set(files.keys());
  let outputLines = OUTPUT_LINES;
  const one = (f: HiveFinding, i: number) => {
    const parts = [`${i + 1}. ${f.defect}`, `Test: ${f.test}, run with \`${f.command}\``];
    if (f.unproven && f.why) parts.push(`Not proven: ${f.why}`);
    for (const path of f.files) {
      const text = files.get(path);
      const where = `${folder}/${path}`;
      parts.push(
        text !== undefined && shownFiles.has(path)
          ? `${path} (kept in ${where}):\n${fenced(text)}`
          : files.has(path)
            ? `${path}: its text is in ${where}`
            : `${path}: Symbiote has no copy of it`,
      );
    }
    if (f.output) {
      const lines = f.output.split('\n').slice(-outputLines).join('\n');
      parts.push(`Symbiote's rerun, its last lines:\n${fenced(lines)}`);
    }
    return parts.join('\n');
  };
  const render = () =>
    [
      ...proven.map(one),
      ...(unproven.length > 0 ? [UNPROVEN] : []),
      ...unproven.map((f, i) => one(f, proven.length + i)),
    ].join('\n\n');
  let text = render();
  const bySize = [...shownFiles].sort(
    (a, b) => (files.get(b)?.length ?? 0) - (files.get(a)?.length ?? 0),
  );
  for (const path of bySize) {
    if (text.length <= budget) break;
    shownFiles.delete(path);
    text = render();
  }
  if (text.length > budget) {
    outputLines = 8;
    text = render();
  }
  return text.length > budget ? `${text.slice(0, Math.max(0, budget - 2))}\n…` : text;
}

/** A defect in a note: its first words, without the stop at its end. */
function inShort(defect: string): string {
  const MOST = 120;
  const line = (defect.split('\n')[0] ?? '').trim().replace(/\.$/, '');
  return line.length <= MOST ? line : `${line.slice(0, MOST).replace(/\s+\S*$/, '')}…`;
}

/** Why Hive stops once its rounds are spent on a review (decision 1357): what the last one proved, and
 * by name what it reported that is not proven. */
export function lastRoundNote(findings: readonly HiveFinding[], rounds: number): string {
  const { proven, unproven } = sorted(findings);
  const NAMED = 2;
  const named = [
    ...unproven.slice(0, NAMED).map((f) => inShort(f.defect)),
    ...(unproven.length > NAMED ? [`and ${unproven.length - NAMED} more`] : []),
  ].join('; ');
  const isOne = unproven.length === 1;
  const not = `that ${isOne ? 'is' : 'are'} not proven: ${named}`;
  if (proven.length === 0)
    return `the reviewer still reports ${isOne ? 'a defect' : `${unproven.length} defects`} ${not}`;
  const also = `, and reports ${isOne ? 'one' : unproven.length} ${not}`;
  return `the reviewer proved defects in ${rounds} rounds${unproven.length > 0 ? also : ''}`;
}

/** The Reviewer's settings in Settings (decision 680): its levels and models, and setting them. */
export interface ReviewerSettings {
  /** Claude Code's levels on the reviewer's model, its models, Symbiote's default. */
  efforts(): Promise<AgentLevels>;
  /** Sets `hive.reviewer.effort`, one of Claude Code's levels on its model; null removes it. */
  setEffort(change: EffortChange): Promise<AgentLevels>;
  /** Sets `hive.reviewer.model`, one of Claude Code's models; null removes it. */
  setModel(change: ModelChange): Promise<AgentLevels>;
  /** What its reviews reach (decision 1380). */
  reach(): Promise<HiveReachSetting>;
  /** Sets `hive.reviewer.reach`; confined, the default, removes it. */
  setReach(change: HiveReachSetting): Promise<HiveReachSetting>;
}

/** The Reviewer's settings of the project at `root`, on Claude Code as `claude` finds it. */
export function reviewerSettingsService(
  root: string,
  claude: () => Promise<ClaudeCode | null>,
): ReviewerSettings {
  const levels = async (agent: ClaudeCode) => {
    const list = await agent.efforts().catch(() => null);
    return list ? { levels: list } : null;
  };
  async function efforts(): Promise<AgentLevels> {
    const config = readReviewerConfig(root);
    const about = {
      ...(config.effort ? { effort: config.effort } : {}),
      ...(config.model ? { model: config.model } : {}),
      file: readPrompts(root).file,
    };
    const agent = await claude();
    if (!agent) return { agents: [], ...about };
    const [fallback, models] = await Promise.all([levels(agent), agent.models().catch(() => null)]);
    const on = levelsOn(models, config.model ?? REVIEWER_MODEL, fallback);
    return {
      agents: [
        {
          kind: 'claude',
          ...(on ? { efforts: { ...on, default: REVIEWER_EFFORT, by: 'symbiote' as const } } : {}),
          ...(models ? { models } : {}),
          ...(models ? { defaultModel: { id: REVIEWER_MODEL, by: 'symbiote' as const } } : {}),
        },
      ],
      ...about,
    };
  }
  const reach = () => Promise.resolve({ reach: readReviewerConfig(root).reach ?? 'confined' });
  return {
    efforts,
    async setEffort({ effort }) {
      if (effort !== null) {
        if (typeof effort !== 'string' || !EFFORT_LEVEL.test(effort)) {
          throw new PromptRefused(effortWordProblem(effort), 400);
        }
        const agent = await claude();
        if (!agent)
          throw new PromptRefused('the reviewer needs Claude Code: it is not installed', 409);
        const model = readReviewerConfig(root).model ?? REVIEWER_MODEL;
        const models = await agent.models().catch(() => null);
        const problem = effortOnProblem(
          effort,
          AGENT_NAMES.claude,
          models,
          model,
          await levels(agent),
        );
        if (problem) throw new PromptRefused(problem, 400);
      }
      await writeConfig(root, ['hive', 'reviewer', 'effort'], effort ?? undefined);
      return efforts();
    },
    async setModel({ model }) {
      if (model !== null) {
        if (typeof model !== 'string' || !MODEL_ID.test(model)) {
          throw new PromptRefused(modelWordProblem(model), 400);
        }
        const agent = await claude();
        if (!agent)
          throw new PromptRefused('the reviewer needs Claude Code: it is not installed', 409);
        const problem = modelProblem(
          model,
          AGENT_NAMES.claude,
          await agent.models().catch(() => null),
        );
        if (problem) throw new PromptRefused(problem, 400);
      }
      await writeConfig(root, ['hive', 'reviewer', 'model'], model ?? undefined);
      return efforts();
    },
    reach,
    async setReach(change) {
      if (change.reach !== 'confined' && change.reach !== 'check')
        throw new PromptRefused('reach: "confined" or "check"', 400);
      const value = change.reach === 'check' ? change.reach : undefined;
      await writeConfig(root, ['hive', 'reviewer', 'reach'], value);
      return reach();
    },
  };
}
