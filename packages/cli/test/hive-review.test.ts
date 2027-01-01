// HV3: the running reviewer's parts — what a rerun makes of a finding, its arguments and settings, the
// message's findings within their room. Where it works: `hive-folder.test.ts`.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { HiveFinding } from '@symbiote/core';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import {
  findingsText,
  lastRoundNote,
  parseReviewAnswer,
  readReviewerConfig,
  REVIEW_SCHEMA,
  reviewerArgs,
  reviewerSettings,
  reviewPrompt,
  rerunVerdict,
  reviewerSettingsService,
  reviewerEvents,
  sandboxMissing,
} from '../src/hive-review.js';
import type { ClaudeCode } from '../src/claude-code.js';
import { HIVE_REVIEW_ANSWER } from '../src/prompt-text.js';

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});
const folder = () => {
  const dir = tempDir();
  folders.push(dir);
  return dir;
};

describe("Symbiote's rerun of a reviewer's test (decisions 678, 1357)", () => {
  it('proves a finding when its test failed by itself and its output names it', () => {
    expect(rerunVerdict('one says one', { code: 1, output: 'FAIL one says one\n' })).toEqual({
      kept: true,
    });
    // Colours do not hide the name.
    expect(rerunVerdict('a > b', { code: 1, output: '\u001b[31mFAIL\u001b[39m a > b' })).toEqual({
      kept: true,
    });
  });

  it('drops one only when its test passes: any other end proves nothing, and says why', () => {
    expect(rerunVerdict('t', { code: 0, output: 'PASS t' })).toEqual({
      kept: false,
      why: "its test passed on Symbiote's rerun",
    });
    const unproven = (why: string) => ({ kept: false, unproven: true, why });
    expect(
      rerunVerdict('counts nested comments', { code: 1, output: 'No test files found' }),
    ).toEqual(
      unproven('its command failed, but its output does not name "counts nested comments"'),
    );
    expect(rerunVerdict('t', { code: 127, output: 'sh: vitset: not found t' })).toEqual(
      unproven('its command could not run (exit 127)'),
    );
    expect(rerunVerdict('t', { code: null, output: 't' })).toEqual(
      unproven('its test did not end within 10 minutes'),
    );
    expect(rerunVerdict('', { code: 1, output: 'FAIL' })).toEqual(unproven('it named no test'));
  });
});

describe("the reviewer's run (decisions 676, 677)", () => {
  it("is asked with Symbiote's settings only: no user, project or local settings, no MCP, no session kept", () => {
    const args = reviewerArgs({
      settings: '{"disableAllHooks":true}',
      instructions: 'Review it.\n',
      model: 'opus',
      effort: 'high',
    });
    const after = (name: string) => args[args.indexOf(name) + 1];
    expect(args[0]).toBe('-p');
    expect(after('--output-format')).toBe('stream-json');
    expect(after('--setting-sources')).toBe('');
    expect(after('--settings')).toBe('{"disableAllHooks":true}');
    expect(after('--permission-mode')).toBe('dontAsk');
    expect(after('--tools')).toBe('Bash,Read,Edit,Write,Grep,Glob');
    expect(after('--max-budget-usd')).toBe('10');
    expect(args).toContain('--strict-mcp-config');
    expect(args).toContain('--no-session-persistence');
    expect(JSON.parse(after('--json-schema') ?? '')).toMatchObject({
      required: ['summary', 'ran', 'findings'],
    });
    // Its instructions, then Symbiote's answer, which a project cannot change.
    expect(after('--append-system-prompt')).toBe(`Review it.\n\n${HIVE_REVIEW_ANSWER}`);
  });

  it('runs every command in the sandbox, refuses to start without it, and runs no hook', () => {
    const folder = { writes: ['/home/ada', '/tmp'], keeps: ['/home/ada/.claude'] };
    const settings = JSON.parse(reviewerSettings(folder)) as Record<
      string,
      Record<string, unknown>
    >;
    expect(settings.sandbox).toMatchObject({
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      // What is thrown away it may write in, as the project's tools do; never in Claude Code's own.
      filesystem: { allowWrite: folder.writes, denyWrite: folder.keeps },
    });
    // Every command allowed, and run in the sandbox: measured, a write outside its folder fails
    // ("Read-only file system") and the network is refused. Without the rule, `dontAsk` refused a
    // whole command line that reached outside before it ran.
    expect(settings.permissions).toEqual({
      defaultMode: 'dontAsk',
      allow: ['Bash', 'Edit(./**)', 'Write(./**)'],
      deny: ['ListAgents', 'RemoteTrigger'],
    });
    expect(settings.disableAllHooks).toBe(true);
    // It runs in the writer's folder: what Claude Code remembers of the project is not its to read.
    expect(settings.autoMemoryEnabled).toBe(false);
  });

  it('may write in a copy alone', () => {
    const settings = JSON.parse(reviewerSettings({ writes: [], keeps: [] })) as {
      sandbox: Record<string, unknown>;
    };
    expect(settings.sandbox).not.toHaveProperty('filesystem');
  });

  it('sees none of the machine’s temporary files from a copy, but its own (decision 1383)', () => {
    const settings = JSON.parse(
      reviewerSettings({
        ...{ writes: ['/tmp/own'], keeps: ['/tmp/claude'], hides: ['/tmp'] },
        sees: ['/tmp/project/.git'],
      }),
    ) as { sandbox: Record<string, unknown> };
    expect(settings.sandbox.filesystem).toEqual({
      allowWrite: ['/tmp/own'],
      denyWrite: ['/tmp/claude'],
      denyRead: ['/tmp'],
      allowRead: ['/tmp/project/.git'],
    });
  });

  it('has our sandbox in place of its own where it reaches what the check does (decision 1382)', () => {
    const folder = { writes: ['/home/ada', '/tmp'], keeps: ['/home/ada/.claude'] };
    const settings = JSON.parse(reviewerSettings({ ...folder, reach: 'check' })) as Record<
      string,
      unknown
    >;
    // Claude Code's opens no socket and no port of the machine's. All else is as it was.
    const confined = JSON.parse(reviewerSettings(folder)) as typeof settings;
    expect(settings).toEqual({ ...confined, sandbox: { enabled: false } });
  });

  it("reads the project's model and level, and leaves a word it does not take", () => {
    const root = folder();
    expect(readReviewerConfig(root)).toEqual({});
    mkdirSync(join(root, 'symbiote'));
    writeFileSync(
      join(root, 'symbiote', 'config.json'),
      JSON.stringify({ hive: { reviewer: { model: 'sonnet', effort: 'max' } } }),
    );
    expect(readReviewerConfig(root)).toEqual({ model: 'sonnet', effort: 'max' });
    writeFileSync(
      join(root, 'symbiote', 'config.json'),
      JSON.stringify({ hive: { reviewer: { model: 'rm -rf /', effort: 7, reach: 'everything' } } }),
    );
    expect(readReviewerConfig(root)).toEqual({});
    writeFileSync(
      join(root, 'symbiote', 'config.json'),
      JSON.stringify({ hive: { reviewer: { reach: 'check' } } }),
    );
    expect(readReviewerConfig(root)).toEqual({ reach: 'check' });
  });

  it('reads its answer, leaving out a finding without a defect', () => {
    expect(parseReviewAnswer(null)).toBeNull();
    expect(parseReviewAnswer({ summary: 'x' })).toBeNull();
    expect(
      parseReviewAnswer({
        summary: ' Two. ',
        ran: 'tests',
        findings: [
          { defect: 'd', test: 't', command: 'c', files: ['a', 3, ''] },
          { defect: '', test: 't', command: 'c', files: [] },
        ],
      }),
    ).toEqual({
      summary: 'Two.',
      ran: 'tests',
      findings: [{ defect: 'd', test: 't', command: 'c', files: ['a'] }],
    });
  });

  it('is told the brief, the change, the check, and the round before as claims to check', () => {
    const before = {
      round: 1,
      findings: [
        {
          defect: 'uno',
          test: 'one says one',
          command: 'sh t.sh',
          files: ['t.sh'],
          kept: true,
        },
      ],
      report: 'I fixed it; the second test is wrong because the brief says nothing of it.',
    };
    const prompt = reviewPrompt({
      brief: 'Write one.',
      branch: 'feature/one',
      base: 'a'.repeat(40),
      tip: 'b'.repeat(40),
      diff: `+${'x'.repeat(90_000)}`,
      check: { ok: true, ms: 12_400, commands: ['pnpm install', 'pnpm check'] },
      before,
    });
    expect(prompt).toContain('Write one.');
    expect(prompt).toContain('git diff aaaaaaa..bbbbbbb (cut at 80,000 characters');
    expect(prompt).toContain(
      "Symbiote's check passed on bbbbbbb in 12 s: `pnpm install`, `pnpm check`.",
    );
    expect(prompt).toContain('In round 1, a reviewer proved these defects');
    expect(prompt).toContain('the second test is wrong because');
    // Nothing to install: it is where the check has just run.
    expect(prompt).toContain("a throwaway copy of the writer's folder at bbbbbbb");
    expect(prompt).not.toContain('gave no answer');
    expect(prompt.length).toBeLessThan(82_000);
  });

  it('is told what the round before reported and Symbiote’s runs did not prove', () => {
    const about = { brief: 'b', branch: 'x', base: 'a', tip: 'b', diff: '', check: null };
    const one = { defect: 'uno', test: 't', command: 'sh t.sh', files: ['t.sh'] };
    const unproven = {
      ...one,
      defect: 'due',
      kept: false,
      unproven: true as const,
      why: 'exit 127',
    };
    const alone = reviewPrompt({ ...about, before: { round: 1, findings: [unproven] } });
    expect(alone).toContain('In round 1, a reviewer reported these defects');
    expect(alone).toContain(
      'whose tests gave no answer. The writer was asked to check each by hand',
    );
    expect(alone).toContain(
      '1. due\n   Test: t, run with `sh t.sh` (t.sh)\n   Not proven: exit 127',
    );
    expect(alone).not.toContain('proved these defects');
    const both = reviewPrompt({
      ...about,
      before: { round: 1, findings: [{ ...one, kept: true }, unproven] },
    });
    expect(both).toContain('proved these defects with failing tests');
    expect(both.indexOf('1. uno')).toBeLessThan(both.indexOf('2. due'));
  });
});

describe('what a review looks at (decisions 1391, 1392)', () => {
  const about = {
    ...{ brief: 'b', branch: 'feature/x', base: 'a'.repeat(40), tip: 'c'.repeat(40) },
    ...{ diff: '+x', check: null },
  };

  it('the first one: all of the change, every defect at once, within its time', () => {
    const prompt = reviewPrompt(about);
    expect(prompt).toContain('This is the first review of this change');
    expect(prompt).toContain('every defect you can show, not only the first few');
    expect(prompt).toContain('the most serious first');
    expect(prompt).toContain('look for the same mistake in the rest of the change');
    expect(prompt).toContain('You have 45 minutes');
    expect(prompt).not.toContain('An earlier review');
  });

  it('a later one: the defects before, what changed since, and elsewhere only what is serious', () => {
    const prompt = reviewPrompt({
      ...about,
      since: {
        at: 'b'.repeat(40),
        commits: ['1111111 Keep the draft', '2222222 Merge main'],
        files: ['src/draft.ts', 'test/draft.test.ts'],
      },
    });
    expect(prompt).toContain('An earlier review went through this change at bbbbbbb');
    expect(prompt).toContain('- 1111111 Keep the draft\n- 2222222 Merge main');
    expect(prompt).toContain('src/draft.ts, test/draft.test.ts');
    expect(prompt).toContain('git log -p --first-parent --diff-merges=cc bbbbbbb..ccccccc');
    expect(prompt).toMatch(/only a serious defect/);
    // What it leaves out is recorded, not silent (decision 1393).
    expect(prompt).toContain('name it under "minor", in one line');
    expect(HIVE_REVIEW_ANSWER).toContain('"minor"');
    expect(REVIEW_SCHEMA.properties.minor).toEqual({ type: 'array', items: { type: 'string' } });
    expect(REVIEW_SCHEMA.required).not.toContain('minor');
    expect(prompt).toContain('You have 45 minutes');
    expect(prompt).not.toContain('This is the first review');
  });

  it('a later one of the same commit says that the writer changed nothing', () => {
    const since = { at: about.tip, commits: [], files: [] };
    const prompt = reviewPrompt({ ...about, since });
    expect(prompt).toContain('The writer has committed nothing since');
    expect(prompt).not.toContain('git log');
  });

  it('lists the first commits and files of a long turn, and how many more there are', () => {
    const many = (n: number, what: string) => Array.from({ length: n }, (_, i) => `${what}${i}`);
    const prompt = reviewPrompt({
      ...about,
      since: { at: 'b'.repeat(40), commits: many(30, 'c'), files: many(90, 'f') },
    });
    expect(prompt).toContain('- c19\n- and 10 more');
    expect(prompt).toContain('f59 and 30 more');
    expect(prompt).not.toContain('c20');
  });
});

describe('the small defects a review names and does not report (decision 1393)', () => {
  const answer = (minor: unknown) =>
    parseReviewAnswer({ summary: 's', ran: 'r', findings: [], minor })?.minor;

  it('are read as lines: words alone, in one line each, twenty at most', () => {
    expect(answer(['  The title\n is cut at 200 letters ', 3, '', null])).toEqual([
      'The title is cut at 200 letters',
    ]);
    expect(answer(Array.from({ length: 30 }, (_, i) => `d${i}`))).toHaveLength(20);
    expect(answer(['x'.repeat(900)])?.[0]).toHaveLength(400);
    expect(answer([])).toBeUndefined();
    expect(answer('one')).toBeUndefined();
  });
});

describe("the writer's message (decision 679)", () => {
  const finding = (n: number): HiveFinding => ({
    defect: `defect ${n}`,
    test: `test ${n}`,
    command: `sh t${n}.sh`,
    files: [`t${n}.sh`],
    kept: true,
    code: 1,
    output: Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n'),
  });

  it('gives each kept finding its defect, command, files and output; a dropped one not', () => {
    const files = new Map([['t1.sh', 'exit 1\n']]);
    const text = findingsText(
      [finding(1), { ...finding(2), kept: false, why: 'passed' }],
      files,
      '/s/hive/feature/x/r1',
      10_000,
    );
    expect(text).toContain('1. defect 1');
    expect(text).toContain('Test: test 1, run with `sh t1.sh`');
    expect(text).toContain('t1.sh (kept in /s/hive/feature/x/r1/t1.sh):\n```\nexit 1\n```');
    expect(text).toContain("Symbiote's rerun, its last lines:");
    expect(text).not.toContain('defect 2');
  });

  it('gives what is not proven apart, with why, and what to do about it', () => {
    const files = new Map([
      ['t1.sh', 'exit 1\n'],
      ['t2.sh', 'docker run x\n'],
    ]);
    const unproven: HiveFinding = {
      ...finding(2),
      ...{ kept: false, unproven: true, why: 'its command could not run (exit 127)' },
      ...{ code: 127, output: 'docker: not found' },
    };
    const text = findingsText([unproven, finding(1)], files, '/k', 10_000);
    const [proven = '', rest = ''] = text.split(/^The tests of these gave no answer/m);
    expect(proven).toContain('1. defect 1');
    expect(proven).not.toContain('defect 2');
    expect(rest).toContain('2. defect 2');
    expect(rest).toContain('Not proven: its command could not run (exit 127)');
    expect(rest).toContain('t2.sh (kept in /k/t2.sh):\n```\ndocker run x\n```');
    expect(rest).toContain('docker: not found');
    // Alone, it is all there is to say: nothing reads as proven.
    const alone = findingsText([unproven], files, '/k', 10_000);
    expect(alone).toMatch(/^The tests of these gave no answer/);
    expect(alone).toContain('1. defect 2');
    // What it is to do comes first, so a cut at the end leaves it.
    expect(findingsText([unproven], files, '/k', 420)).toContain('say in one line why');
  });

  it('fits its room: the largest files leave first, named where they are kept', () => {
    const files = new Map([
      ['t1.sh', 'a'.repeat(9_000)],
      ['t2.sh', 'b'.repeat(500)],
    ]);
    const text = findingsText([finding(1), finding(2)], files, '/kept', 3_000);
    expect(text.length).toBeLessThanOrEqual(3_000);
    expect(text).toContain('t1.sh: its text is in /kept/t1.sh');
    expect(text).toContain('b'.repeat(500));
  });

  it('fences a file holding backticks with a longer fence', () => {
    const text = findingsText([finding(1)], new Map([['t1.sh', 'echo ```']]), '/k', 10_000);
    expect(text).toContain('````\necho ```\n````');
  });
});

describe('why Hive stops after its last round (decision 1357)', () => {
  const one = { test: 't', command: 'c', files: [] };
  const proven = { ...one, defect: 'uno', kept: true };
  const unproven = (defect: string) => ({ ...one, defect, kept: false, unproven: true as const });

  it('says what was proven, and names what was never run', () => {
    expect(lastRoundNote([proven], 3)).toBe('the reviewer proved defects in 3 rounds');
    expect(lastRoundNote([unproven('size L reads M.')], 3)).toBe(
      'the reviewer still reports a defect that is not proven: size L reads M',
    );
    expect(lastRoundNote([unproven('a'), unproven('b'), unproven('c')], 3)).toBe(
      'the reviewer still reports 3 defects that are not proven: a; b; and 1 more',
    );
    expect(lastRoundNote([proven, unproven('due')], 3)).toBe(
      'the reviewer proved defects in 3 rounds, and reports one that is not proven: due',
    );
    const long = lastRoundNote([unproven(`${'word '.repeat(80)}end`)], 3);
    expect(long.length).toBeLessThan(230);
    expect(long).toMatch(/word…$/);
  });
});

describe("Settings' Reviewer (decision 680)", () => {
  const levels = ['low', 'medium', 'high', 'xhigh', 'max'];
  const claude = {
    efforts: () => Promise.resolve(levels),
    models: () =>
      Promise.resolve([
        { id: 'opus', name: 'Opus 5.5', efforts: { levels } },
        { id: 'sonnet', name: 'Sonnet 5.5', efforts: { levels: ['low', 'medium', 'high'] } },
        { id: 'haiku', name: 'Haiku 4.5' },
      ]),
  } as unknown as ClaudeCode;

  it("says Opus at high by default, Symbiote's, and keeps a change in the config", async () => {
    const root = folder();
    const settings = reviewerSettingsService(root, () => Promise.resolve(claude));
    const read = await settings.efforts();
    expect(read).toMatchObject({
      agents: [
        {
          kind: 'claude',
          efforts: { levels, default: 'high', by: 'symbiote' },
          defaultModel: { id: 'opus', by: 'symbiote' },
        },
      ],
      file: 'symbiote/config.json',
    });
    expect(read.model).toBeUndefined();
    const set = await settings.setModel({ model: 'sonnet' });
    expect(set.model).toBe('sonnet');
    // Sonnet's own levels now.
    expect(set.agents[0]?.efforts?.levels).toEqual(['low', 'medium', 'high']);
    await expect(settings.setEffort({ effort: 'max' })).rejects.toThrow(
      /Sonnet 5.5 takes low, medium or high: max/,
    );
    expect((await settings.setEffort({ effort: 'medium' })).effort).toBe('medium');
    expect(readReviewerConfig(root)).toEqual({ model: 'sonnet', effort: 'medium' });
    expect(
      JSON.parse(readFileSync(join(root, 'symbiote', 'config.json'), 'utf8')) as unknown,
    ).toEqual({ hive: { reviewer: { model: 'sonnet', effort: 'medium' } } });
    await settings.setModel({ model: null });
    await settings.setEffort({ effort: null });
    expect(readReviewerConfig(root)).toEqual({});
    await expect(settings.setModel({ model: 'gpt-6' })).rejects.toThrow(/lists no model gpt-6/);
  });
});

describe("the reviewer's events for its log (decision 696)", () => {
  it('its words and thinking come whole, then its calls, a command as typed and a path short', () => {
    const line = JSON.stringify({
      type: 'assistant',
      message: {
        content: [
          { type: 'thinking', thinking: 'The parser first.' },
          { type: 'text', text: 'I will run the tests.' },
          { type: 'tool_use', name: 'Bash', input: { command: 'pnpm vitest run a.test.ts\nmore' } },
          { type: 'tool_use', name: 'Read', input: { file_path: '/copy/src/a.ts' } },
        ],
      },
    });
    expect(reviewerEvents(line, '/copy')).toEqual([
      { think: 'The parser first.\n' },
      { say: 'I will run the tests.\n' },
      { tool: 'Bash', input: 'pnpm vitest run a.test.ts' },
      { tool: 'Read', input: 'src/a.ts' },
    ]);
    expect(reviewerEvents('not json', '/copy')).toEqual([]);
    // Its answer is a call of its own (`--json-schema`): said, not shown whole.
    const answer = JSON.stringify({
      type: 'assistant',
      message: {
        content: [{ type: 'tool_use', name: 'StructuredOutput', input: { summary: 'None.' } }],
      },
    });
    expect(reviewerEvents(answer, '/copy')).toEqual([{ note: 'Writing its answer' }]);
    expect(
      reviewerEvents(
        JSON.stringify({
          type: 'user',
          message: { content: [{ type: 'tool_result', content: 'a\nb\n' }] },
        }),
        '/copy',
      ),
    ).toEqual([{ result: '2 lines' }]);
  });
});

describe("Claude Code's refusal of a missing sandbox (HV3, fix)", () => {
  const SAID = 'sandbox required but unavailable: socat not installed';
  it('is read on its errors or a plain line of its output, never inside its stream', () => {
    expect(sandboxMissing({ stdout: '', stderr: `Error: ${SAID}\nmore` })).toBe(SAID);
    expect(sandboxMissing({ stdout: `${SAID}\n`, stderr: '' })).toBe(SAID);
    const quoted = JSON.stringify({
      type: 'user',
      message: { content: [{ type: 'tool_result', content: `const X = /${SAID}/;` }] },
    });
    expect(sandboxMissing({ stdout: `${quoted}\n`, stderr: '' })).toBeNull();
    // It answered: whatever its errors say, it ran.
    const result = JSON.stringify({ type: 'result', subtype: 'success', is_error: false });
    expect(sandboxMissing({ stdout: `${result}\n`, stderr: SAID })).toBeNull();
  });
});
