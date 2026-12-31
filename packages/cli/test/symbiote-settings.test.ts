// Symbiote's settings as Alpha Ceph reads and changes them (NU12, decision 1401): one table of the
// config's keys, held to the modules that read each, and to the reference that documents each.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROMPT_KEYS } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { readLandsBy, readIssueLandsBy } from '../src/hive-request.js';
import { readPacingConfig } from '../src/hive-pacing.js';
import { readReviewerConfig } from '../src/hive-review.js';
import { readAnswerConfig } from '../src/issue-answer.js';
import { readClassifierConfig } from '../src/issue-classifier.js';
import { readQueueConfig } from '../src/issue-queue.js';
import { readWatchConfig } from '../src/issue-watch.js';
import { readMarkedConfig } from '../src/mark-merged.js';
import { readMergeConfig } from '../src/merge-config.js';
import { DEFAULT_PROMPTS } from '../src/prompt-text.js';
import { readPrompts } from '../src/prompts.js';
import { SETTING_KEYS, readSettings, settingChange } from '../src/symbiote-settings.js';
import { readReviewConfig } from '../src/to-check-setting.js';
import { readWorkspaceConfig } from '../src/workspaces.js';
import { readSandboxDomains } from '../src/writer-reach.js';

/** A project whose config is `config`: none when it is left out. */
function project(config?: unknown): string {
  const root = tempDir();
  if (config !== undefined) {
    mkdirSync(join(root, 'symbiote'));
    writeFileSync(
      join(root, 'symbiote', 'config.json'),
      typeof config === 'string' ? config : `${JSON.stringify(config, null, 2)}\n`,
    );
  }
  return root;
}

const fileOf = (root: string) =>
  JSON.parse(readFileSync(join(root, 'symbiote', 'config.json'), 'utf8')) as unknown;

const change = async (root: string, key: string, value: unknown) => {
  const prepared = settingChange(root, key, value);
  return { words: prepared.words, done: await prepared.act() };
};

/** A setting as `settings` answers it. */
const one = (root: string, key: string) => {
  const { settings } = readSettings(root, key);
  expect(settings.map((s) => s.key)).toEqual([key]);
  return settings[0];
};

/** A value for each key that is not its default, and the module's own read of it. */
const READ: Record<string, [value: unknown, read: (root: string) => unknown]> = {
  plugins: [['angular'], (root) => (fileOf(root) as { plugins: unknown }).plugins],
  ...Object.fromEntries(
    (['feature', 'fix', 'refactor', 'chore', 'spike'] as const).map((kind) => [
      `workspaces.branchPrefixes.${kind}`,
      [`my-${kind}/`, (root: string) => readWorkspaceConfig(root).branchPrefixes[kind]],
    ]),
  ),
  'workspaces.worktrees': ['../trees/{repo}', (root) => readWorkspaceConfig(root).worktrees],
  'agent.kind': ['codex', (root) => readWorkspaceConfig(root).agent],
  'agent.permissionMode': ['auto', (root) => readWorkspaceConfig(root).permissionMode],
  'agent.model': ['opus', (root) => readWorkspaceConfig(root).model],
  'nucleus.model': ['claude-opus-5-6', (root) => readWorkspaceConfig(root).nucleusModel],
  'nucleus.effort': ['xhigh', (root) => readWorkspaceConfig(root).nucleusEffort],
  'nucleus.web': [false, (root) => readWorkspaceConfig(root).nucleusWeb],
  'scribe.model': ['sonnet', (root) => readWorkspaceConfig(root).scribeModel],
  'scribe.effort': ['low', (root) => readWorkspaceConfig(root).scribeEffort],
  'advisor.claude.model': ['sonnet', (root) => readWorkspaceConfig(root).advisor?.claude?.model],
  'advisor.claude.effort': ['high', (root) => readWorkspaceConfig(root).advisor?.claude?.effort],
  'advisor.codex.model': ['gpt-6', (root) => readWorkspaceConfig(root).advisor?.codex?.model],
  'advisor.codex.effort': ['high', (root) => readWorkspaceConfig(root).advisor?.codex?.effort],
  'merge.checks': [['make deps', 'make test'], (root) => readMergeConfig(root).checks],
  'merge.push': [true, (root) => readMergeConfig(root).push],
  'merge.strategy': ['fast-forward', (root) => readMergeConfig(root).strategy],
  'merge.agent': ['codex', (root) => readMergeConfig(root).agent],
  'merge.model': ['opus', (root) => readMergeConfig(root).model],
  'merge.effort': ['xhigh', (root) => readMergeConfig(root).effort],
  'review.check': [false, (root) => readReviewConfig(root).check],
  'review.agentFirst': [false, (root) => readReviewConfig(root).agentFirst],
  'review.skip': [['spikes/**'], (root) => readReviewConfig(root).skip],
  'merged.commands': [['node mark.mjs'], (root) => readMarkedConfig(root)?.commands],
  'merged.message': [
    'Docs: done',
    (root) => (fileOf(root) as { merged: { message: unknown } }).merged.message,
  ],
  'hive.lands': ['request', readLandsBy],
  'hive.usage.pauseAt': [80, (root) => readPacingConfig(root).pauseAt],
  'hive.budget': [12.5, (root) => readPacingConfig(root).budget],
  'hive.rounds': [8, (root) => readPacingConfig(root).rounds],
  'hive.restarts': [0, (root) => readPacingConfig(root).restarts],
  'hive.reviewer.model': ['sonnet', (root) => readReviewerConfig(root).model],
  'hive.reviewer.effort': ['xhigh', (root) => readReviewerConfig(root).effort],
  'hive.reviewer.reach': ['check', (root) => readReviewerConfig(root).reach],
  'hive.classifier.model': ['sonnet', (root) => readClassifierConfig(root).model],
  'hive.classifier.effort': ['low', (root) => readClassifierConfig(root).effort],
  'hive.issues.watch.on': [true, (root) => readWatchConfig(root).on],
  'hive.issues.watch.label': ['hive', (root) => readWatchConfig(root).label],
  'hive.issues.watch.every': [300, (root) => readWatchConfig(root).every],
  'hive.issues.atOnce': [3, (root) => readQueueConfig(root).atOnce],
  'hive.issues.startBelowBar': [true, (root) => readQueueConfig(root).startBelowBar],
  'hive.issues.about': ['A shop. Fixes only.', (root) => readClassifierConfig(root).about],
  'hive.issues.lands': ['queue', readIssueLandsBy],
  'hive.issues.answer': [false, (root) => readAnswerConfig(root).answer],
  ...Object.fromEntries(
    (['working', 'question', 'declined', 'stopped'] as const).map((role) => [
      `hive.issues.labels.${role}`,
      [`bot ${role}`, (root: string) => readAnswerConfig(root).labels[role].name],
    ]),
  ),
  'hive.sandbox.allowedDomains': [['npm.example.com', '*.example.org:8443'], readSandboxDomains],
};

describe('the settings and the modules that read them (NU12, decision 1401)', () => {
  it('has a value here for each key but the prompts', () => {
    expect([...SETTING_KEYS].sort()).toEqual(Object.keys(READ).sort());
  });

  it.each(Object.keys(READ))('%s: what is written is what its module reads', async (key) => {
    const [value, read] = READ[key] ?? [undefined, () => undefined];
    const root = project();
    const before = one(root, key);
    expect(before).not.toHaveProperty('value');
    expect(before?.about, 'says what it is').toMatch(/^[A-Z].*\.$/);
    // Its default as the module has it, where it is a value and not words.
    if (before && 'default' in before && key !== 'plugins' && key !== 'merged.message') {
      const own = read(root);
      if (own !== undefined) expect(before.default).toEqual(own);
    }
    const { done } = await change(root, key, value);
    expect(read(root)).toEqual(value);
    expect(one(root, key)).toMatchObject({ key, value });
    expect(done).toMatchObject({ key, value, file: 'symbiote/config.json' });
    // Back to the default: the key and its emptied sections are gone.
    await change(root, key, null);
    expect(fileOf(root)).toEqual({});
    expect(one(root, key)).toEqual(before);
  });

  it('is what the reference documents: a new key belongs in both', () => {
    const page = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../docs/reference/configuration.md'),
      'utf8',
    );
    const table = page.slice(
      page.indexOf('| Key | Default |'),
      page.indexOf('\n\n', page.indexOf('| Key | Default |')),
    );
    const documented = table
      .split('\n')
      .slice(2)
      .flatMap((row) =>
        [...(row.split('|')[1] ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ''),
      );
    const holds = (name: string, key: string) => key === name || key.startsWith(`${name}.`);
    for (const key of SETTING_KEYS) {
      expect(
        documented.some((name) => holds(name, key)),
        `${key} in the reference`,
      ).toBe(true);
    }
    for (const name of documented.filter((n) => n !== 'prompts')) {
      expect(
        SETTING_KEYS.some((key) => holds(name, key)),
        `${name} in the tool`,
      ).toBe(true);
    }
  });
});

describe('a change of a setting (NU12, decision 1401)', () => {
  it('says what it changes, from what, and writes a default as no key', async () => {
    const root = project({ merge: { push: true }, hive: { rounds: 7 } });
    expect((await change(root, 'hive.rounds', 9)).words).toBe('Set hive.rounds to 9 (now 7)');
    const back = await change(root, 'hive.rounds', 5);
    expect(back.words).toBe('Set hive.rounds back to its default, 5 (now 9)');
    expect(back.done).toEqual({
      key: 'hive.rounds',
      value: 5,
      was: 9,
      file: 'symbiote/config.json',
    });
    expect(fileOf(root)).toEqual({ merge: { push: true } });
    expect((await change(root, 'hive.budget', 20)).words).toBe(
      'Set hive.budget to 20 (now not set: no budget)',
    );
    expect((await change(root, 'hive.budget', null)).words).toBe(
      'Set hive.budget back to its default, no budget (now 20)',
    );
    expect((await change(root, 'merge.checks', ['make deps', 'make test'])).words).toBe(
      'Set merge.checks to "make deps", "make test" (now not set: the command Symbiote finds)',
    );
  });

  it('refuses a value the key does not take, with what it takes, and writes nothing', () => {
    const root = project({ hive: { rounds: 7 } });
    const refused: [string, unknown, RegExp][] = [
      ['hive.rounds', 0, /^hive\.rounds takes a whole number, 1 to 20, not 0$/],
      ['hive.rounds', 'many', /^hive\.rounds takes a whole number, 1 to 20, not "many"$/],
      [
        'hive.usage.pauseAt',
        101,
        /takes a whole percent, 1 to 100, or false for no pause, not 101$/,
      ],
      ['hive.budget', -1, /takes dollars above 0/],
      ['hive.lands', 'main', /takes "queue" or "request", not "main"$/],
      ['hive.issues.watch.label', 'a,b', /1 to 50 characters, no comma/],
      ['hive.issues.watch.label', 'symbiote: working', /one of the labels Hive sets itself/],
      ['hive.issues.labels.working', 'symbiote', /the label Hive watches/],
      ['hive.sandbox.allowedDomains', ['http://x.example'], /takes a list of hosts/],
      ['merge.checks', ['a\nb'], /one line each/],
      ['merge.checks', Array.from({ length: 21 }, () => 'a'), /20 at most/],
      ['agent.permissionMode', 'bypassPermissions', /"default", "acceptEdits" or "auto"/],
      ['agent.model', 'two words', /takes a model/],
      ['nucleus.web', 'no', /takes true or false/],
      ['workspaces.branchPrefixes.fix', 'a b/', /takes the start of a branch's name/],
      ['prompts.hive.check', 'It failed.', /has no \{output\}/],
      ['prompts.merger', 7, /takes a text/],
    ];
    for (const [key, value, why] of refused) {
      expect(() => settingChange(root, key, value), `${key} ${JSON.stringify(value)}`).toThrow(why);
    }
    expect(fileOf(root)).toEqual({ hive: { rounds: 7 } });
  });

  it('names the keys near an unknown one, and says whose the switches are', () => {
    const root = project();
    expect(() => settingChange(root, 'hive.round', 5)).toThrow(
      'no setting hive.round: settings lists them (hive.rounds?)',
    );
    for (const key of ['hive', 'hive.on', 'hive.mode', 'limits', 'orchestrator.limits']) {
      expect(() => settingChange(root, key, true), key).toThrow(/no setting/);
    }
    expect(() => settingChange(root, 'hive.on', true)).toThrow(
      "Hive mode and the limits on Alpha Ceph are the person's switches, in Settings",
    );
  });

  it('refuses a file that is not JSON, and reads it as its defaults with why', async () => {
    const root = project('{ "hive": ');
    expect(readSettings(root).warning).toMatch(/not JSON/);
    await expect(change(root, 'hive.rounds', 8)).rejects.toThrow('is not JSON: fix it first');
    expect(readFileSync(join(root, 'symbiote', 'config.json'), 'utf8')).toBe('{ "hive": ');
  });

  it('says of a value in the file that its key does not take: the default holds', async () => {
    const root = project({ hive: { rounds: 'many' } });
    expect(one(root, 'hive.rounds')).toMatchObject({
      default: 5,
      problem: 'the file holds "many", which it does not take: its default holds',
    });
    expect(readPacingConfig(root).rounds).toBe(5);
    await change(root, 'hive.rounds', 5);
    expect(fileOf(root)).toEqual({});
  });

  it('reads and writes a project with the names of before', async () => {
    const root = project({
      features: { branchPrefix: 'feat/', worktrees: '../old' },
      scout: { model: 'opus', effort: 'xhigh' },
    });
    expect(one(root, 'workspaces.branchPrefixes.feature')).toMatchObject({ value: 'feat/' });
    expect(one(root, 'workspaces.worktrees')).toMatchObject({ value: '../old' });
    expect(one(root, 'nucleus.effort')).toMatchObject({ value: 'xhigh' });
    // A new `workspaces` section would hide the old one's other settings.
    await change(root, 'workspaces.branchPrefixes.fix', 'bug/');
    expect(readWorkspaceConfig(root)).toMatchObject({
      worktrees: '../old',
      branchPrefixes: { feature: 'feat/', fix: 'bug/' },
    });
    await change(root, 'workspaces.branchPrefixes.feature', null);
    expect(readWorkspaceConfig(root).branchPrefixes.feature).toBe('feature/');
    await change(root, 'nucleus.effort', 'high');
    expect(readWorkspaceConfig(root)).toMatchObject({
      nucleusEffort: 'high',
      nucleusModel: 'opus',
    });
    await change(root, 'nucleus.effort', null);
    expect(readWorkspaceConfig(root).nucleusEffort).toBeUndefined();
  });

  it('writes the older file at the root where a project has that one', async () => {
    const root = project();
    writeFileSync(join(root, 'symbiote.config.json'), '{ "merge": { "push": true } }\n');
    const { done } = await change(root, 'hive.rounds', 8);
    expect(done.file).toBe('symbiote.config.json');
    expect(existsSync(join(root, 'symbiote', 'config.json'))).toBe(false);
    expect(readPacingConfig(root).rounds).toBe(8);
  });
});

describe('the prompts among the settings (NU12, decision 1401)', () => {
  it('are named, which of them are the project’s, and given whole only when asked for by name', () => {
    const root = project({ prompts: { merger: ['One.', 'Two.'] } });
    const all = readSettings(root);
    expect(all.settings.some((s) => s.key.startsWith('prompts.'))).toBe(false);
    expect(all.prompts).toEqual({
      keys: PROMPT_KEYS.map((k) => `prompts.${k}`),
      changed: ['prompts.merger'],
    });
    expect(readSettings(root, 'hive').prompts).toBeUndefined();
    expect(readSettings(root, 'prompts.merger').settings).toEqual([
      expect.objectContaining({ key: 'prompts.merger', value: 'One.\nTwo.' }),
    ]);
    const own = one(root, 'prompts.hive.check');
    expect(own).toMatchObject({ default: DEFAULT_PROMPTS['hive.check'] });
    expect(own?.takes).toContain('{output}');
    // A group of them: named, as in the whole list.
    expect(readSettings(root, 'prompts').settings).toEqual([]);
    expect(readSettings(root, 'prompts').prompts?.keys).toHaveLength(PROMPT_KEYS.length);
  });

  it('are written as Settings writes them, and back to Symbiote’s own', async () => {
    const root = project();
    const text = 'Resolve it.\nKeep both sides.';
    const set = await change(root, 'prompts.merger', text);
    expect(set.words).toBe(
      `Set prompts.merger to "Resolve it. Keep both sides." (now Symbiote's own text)`,
    );
    expect(fileOf(root)).toEqual({ prompts: { merger: ['Resolve it.', 'Keep both sides.'] } });
    expect(readPrompts(root).text.merger).toBe(text);
    // The text is not said twice: its length is.
    expect(set.done).toEqual({
      key: 'prompts.merger',
      characters: text.length,
      file: 'symbiote/config.json',
    });
    const long = await change(root, 'prompts.merger', 'word '.repeat(200));
    expect(long.words).toMatch(
      /^Set prompts\.merger to "word .*…" \(999 characters; now the project's own text\)$/,
    );
    expect((await change(root, 'prompts.merger', null)).words).toBe(
      "Set prompts.merger back to Symbiote's own text (now the project's own text)",
    );
    expect(fileOf(root)).toEqual({});
  });
});

describe('what of the settings is asked for', () => {
  it('is a key, or all under the start of one; an unknown one is refused', () => {
    const root = project();
    expect(readSettings(root, 'hive.issues.watch').settings.map((s) => s.key)).toEqual([
      'hive.issues.watch.on',
      'hive.issues.watch.label',
      'hive.issues.watch.every',
    ]);
    expect(readSettings(root).settings).toHaveLength(SETTING_KEYS.length);
    expect(() => readSettings(root, 'hive.iss')).toThrow('no setting hive.iss');
    expect(readSettings(root).file).toBe('symbiote/config.json');
  });
});
