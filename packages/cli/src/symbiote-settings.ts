// Symbiote's settings as one table (NU12, decision 1401): each key of `symbiote/config.json`, what
// it takes and what holds without it, for Alpha Ceph to read and change by a tool as the person does
// in Settings. The numbers and defaults are the modules' own; `symbiote-settings.test.ts` holds what
// is written here to what each module reads. Hive's switch and Alpha Ceph's limits are not among
// them: files of their own, and the person's (decision 1397).
import {
  EFFORT_LEVEL,
  MERGE_STRATEGIES,
  MODEL_ID,
  PERMISSION_MODES,
  PROMPT_KEYS,
  WORK_KINDS,
  type PromptKey,
} from '@symbiote/core';
import { MAX_COMMANDS, MAX_COMMAND_LENGTH } from './check-setting.js';
import { writeConfig, writePrompt } from './config-write.js';
import { MAX_BUDGET, MAX_COUNT, PAUSE_AT, RESTARTS, ROUNDS, isBudget } from './hive-pacing.js';
import { REVIEWER_EFFORT, REVIEWER_MODEL } from './hive-review.js';
import { ANSWER_LABELS, labelName, readAnswerConfig } from './issue-answer.js';
import { CLASSIFIER_EFFORT, CLASSIFIER_MODEL } from './issue-classify.js';
import { MAX_ABOUT } from './issue-classifier.js';
import { AT_ONCE, QUEUE_DEFAULTS } from './issue-queue.js';
import { WATCH_DEFAULTS, WATCH_EVERY, labelProblem, readWatchConfig } from './issue-watch.js';
import { MARKED_MESSAGE } from './mark-merged.js';
import { MERGER_CLAUDE_MODEL } from './merge-config.js';
import { SPECS } from './prompt-specs.js';
import { DEFAULT_PROMPTS } from './prompt-text.js';
import { PromptRefused, normalized, problemOf, readPrompts } from './prompts.js';
import { ADVISOR_DEFAULTS, ADVISING_AGENTS } from './workspace-advice.js';
import { HOST } from './writer-reach.js';

/** A setting's value, as the config holds it. */
export type SettingValue = string | number | boolean | readonly string[];

/**
 * What a key takes: in words, and a given value as the config would hold it, undefined when it is
 * not one. `held`: a value found in the file, taken as its module takes it, which is wider.
 */
interface Takes {
  words: string;
  of(given: unknown): SettingValue | undefined;
  held?(given: unknown): SettingValue | undefined;
}

/** A setting; `default`, the value that holds without one, or `unset`, what does in words. */
type Setting = { key: string; about: string; takes: Takes } & (
  { default: SettingValue } | { unset: string }
);

const quoted = (value: string) => JSON.stringify(value);

const oneOf = (values: readonly string[]): Takes => ({
  words: `${values.slice(0, -1).map(quoted).join(', ')} or ${quoted(values.at(-1) ?? '')}`,
  of: (given) => values.find((value) => value === given),
});

const yesOrNo: Takes = {
  words: 'true or false',
  of: (given) => (typeof given === 'boolean' ? given : undefined),
};

const whole = (min: number, max: number, unit = 'a whole number'): Takes => ({
  words: `${unit}, ${min} to ${max.toLocaleString('en-US')}`,
  of: (given) =>
    typeof given === 'number' && Number.isInteger(given) && given >= min && given <= max
      ? given
      : undefined,
});

/** Text without blanks around it, when `fits` takes it. */
const text = (words: string, fits: (value: string) => boolean): Takes => ({
  words,
  of: (given) => {
    const value = typeof given === 'string' ? given.trim() : '';
    return value !== '' && fits(value) ? value : undefined;
  },
});

const anyText = (given: unknown) => (typeof given === 'string' && given !== '' ? given : undefined);

const oneLine = (max: number) => (value: string) => value.length <= max && !/[\r\n]/.test(value);

/** A list, or its only item, at most `most` of them; an empty one is no list: the default. */
const list = (words: string, most: number, item: (value: string) => boolean): Takes => {
  const trimmed = (given: unknown) =>
    (Array.isArray(given) ? given : [given]).map((v: unknown) =>
      typeof v === 'string' ? v.trim() : undefined,
    );
  const fits = (v: string | undefined): v is string => v !== undefined && v !== '' && item(v);
  return {
    words,
    of: (given) => {
      const items = trimmed(given);
      return items.length > 0 && items.length <= most && items.every(fits) ? items : undefined;
    },
    held: (given) => {
      const items = trimmed(given).filter(fits);
      return items.length > 0 ? items : undefined;
    },
  };
};

const model: Takes = text("a model's name, used where its agent lists it", (v) => MODEL_ID.test(v));
/** As `agent.model` and `merge.model` are read: whatever the file holds goes to the agent. */
const anyModel: Takes = { ...model, held: anyText };
const effort: Takes = text(
  'an effort level, as low, medium, high, xhigh or max, used where its model takes it',
  (v) => EFFORT_LEVEL.test(v),
);
const commands = list(
  `a command or a list run in order, one line each, ${MAX_COMMANDS} at most`,
  MAX_COMMANDS,
  oneLine(MAX_COMMAND_LENGTH),
);
const label: Takes = {
  words: '1 to 50 characters, no comma',
  of: labelName,
};
const prefix: Takes = {
  words: "the start of a branch's name, as fix/, 50 characters at most",
  of: (given) =>
    typeof given === 'string' &&
    /^(?![-/])[^\s\p{Cc}~^:?*[\]\\]{0,50}$/u.test(given) &&
    !given.includes('..')
      ? given
      : undefined,
  held: (given) => (typeof given === 'string' ? given : undefined),
};

/** The settings, in the reference's order (`docs/reference/configuration.md`). */
const SETTINGS: readonly Setting[] = [
  {
    key: 'plugins',
    about: 'Framework plugins every analysis uses.',
    takes: list("a list of plugins' names or paths", 20, oneLine(500)),
    unset: 'none',
  },
  ...WORK_KINDS.map((kind): Setting => ({
    key: `workspaces.branchPrefixes.${kind}`,
    about: `The start of a new ${kind} workspace's branch name.`,
    takes: prefix,
    default: `${kind}/`,
  })),
  {
    key: 'workspaces.worktrees',
    about: "Where workspaces' worktrees go; {repo} is the checkout's folder name.",
    takes: { ...text('a folder, relative to the checkout', oneLine(1_000)), held: anyText },
    default: '../{repo}.worktrees',
  },
  {
    key: 'agent.kind',
    about: 'The agent offered first for a new workspace, where it is installed.',
    takes: oneOf(['claude', 'codex']),
    default: 'claude',
  },
  {
    key: 'agent.permissionMode',
    about: "Claude Code's permission mode in a workspace Hive does not drive.",
    takes: oneOf(PERMISSION_MODES),
    default: 'default',
  },
  {
    key: 'agent.model',
    about: "The model a new workspace's Claude Code starts on.",
    takes: anyModel,
    unset: "Claude Code's own",
  },
  {
    key: 'nucleus.model',
    about: 'The model your next conversation starts on.',
    takes: model,
    unset: "agent.model, else the agent's own",
  },
  {
    key: 'nucleus.effort',
    about: 'The effort level your next conversation starts at.',
    takes: effort,
    unset: "the agent's own",
  },
  {
    key: 'nucleus.web',
    about:
      "Whether Nucleus's next conversation has the web; yours has it while you have no limits.",
    takes: yesOrNo,
    default: true,
  },
  {
    key: 'scribe.model',
    about: "The model Scribe's next conversation starts on.",
    takes: model,
    unset: "agent.model, else the agent's own",
  },
  {
    key: 'scribe.effort',
    about: "The effort level Scribe's next conversation starts at.",
    takes: effort,
    unset: "the agent's own",
  },
  ...ADVISING_AGENTS.flatMap((agent): Setting[] => [
    {
      key: `advisor.${agent}.model`,
      about: `The model behind suggest_settings for ${agent === 'claude' ? 'Claude Code' : 'Codex'}.`,
      takes: model,
      default: ADVISOR_DEFAULTS[agent].model,
    },
    {
      key: `advisor.${agent}.effort`,
      about: 'The effort level that model runs at.',
      takes: effort,
      default: ADVISOR_DEFAULTS[agent].effort,
    },
  ]),
  {
    key: 'merge.checks',
    about: 'The check: what Hive runs on every commit, and a merge before it lands.',
    takes: commands,
    unset: 'the command Symbiote finds',
  },
  {
    key: 'merge.push',
    about: "Whether a merge outside Hive is pushed once it landed; Hive's always are.",
    takes: yesOrNo,
    default: false,
  },
  {
    key: 'merge.strategy',
    about: 'How a merge lands unless it says otherwise.',
    takes: oneOf(MERGE_STRATEGIES),
    default: 'merge',
  },
  {
    key: 'merge.agent',
    about: 'The agent that resolves conflicts.',
    takes: oneOf(['claude', 'codex']),
    unset: 'agent.kind, else Claude Code, else Codex',
  },
  {
    key: 'merge.model',
    about: 'The model the merger runs on.',
    takes: anyModel,
    unset: `${MERGER_CLAUDE_MODEL} for Claude Code, else the agent's own`,
  },
  {
    key: 'merge.effort',
    about: 'The effort level the merger runs at.',
    takes: effort,
    unset: "the agent's own",
  },
  {
    key: 'review.check',
    about: 'Whether Symbiote checks by itself what an agent changed, once it finished.',
    takes: yesOrNo,
    default: true,
  },
  {
    key: 'review.agentFirst',
    about: 'Whether the agent gets the places no test holds before the person does.',
    takes: yesOrNo,
    default: true,
  },
  {
    key: 'review.skip',
    about: "Code that check leaves out, by patterns as .symbioteignore's.",
    takes: list('a list of patterns, as spikes/**', 200, oneLine(500)),
    unset: 'none',
  },
  {
    key: 'merged.commands',
    about: "What mark_merged runs to mark merged work in the project's docs.",
    takes: commands,
    unset: 'none: mark_merged is not offered',
  },
  {
    key: 'merged.message',
    about: "The subject of mark_merged's commit.",
    takes: text('one line, 200 characters at most', oneLine(200)),
    default: MARKED_MESSAGE,
  },
  {
    key: 'hive.lands',
    about: 'How Hive lands a workspace: by the merge queue, or a request the person merges.',
    takes: oneOf(['queue', 'request']),
    default: 'queue',
  },
  {
    key: 'hive.usage.pauseAt',
    about: "The use of the person's Claude subscription at which Hive starts no agent.",
    takes: {
      words: 'a whole percent, 1 to 100, or false for no pause',
      of: (given) => (given === false ? false : whole(1, 100).of(given)),
    },
    default: PAUSE_AT,
  },
  {
    key: 'hive.budget',
    about: 'What a workspace may spend before Hive stops it.',
    takes: {
      words: `dollars above 0, ${MAX_BUDGET.toLocaleString('en-US')} at most`,
      of: (given) => (isBudget(given) ? given : undefined),
    },
    unset: 'no budget',
  },
  {
    key: 'hive.rounds',
    about: 'The rounds a workspace gets before Hive stops it; workspaces under way take it too.',
    takes: whole(1, MAX_COUNT),
    default: ROUNDS,
  },
  {
    key: 'hive.restarts',
    about:
      'How often you start an agent again for each kind of stop without a Confirm, while the person keeps limits on you.',
    takes: whole(0, MAX_COUNT),
    default: RESTARTS,
  },
  {
    key: 'hive.reviewer.model',
    about: "The model of Hive's running reviewer.",
    takes: model,
    default: REVIEWER_MODEL,
  },
  {
    key: 'hive.reviewer.effort',
    about: "The effort level of Hive's running reviewer.",
    takes: effort,
    default: REVIEWER_EFFORT,
  },
  {
    key: 'hive.reviewer.reach',
    about:
      "What the running reviewer's commands reach: no network, server or Docker, or all that the check does.",
    takes: oneOf(['confined', 'check']),
    default: 'confined',
  },
  {
    key: 'hive.issues.watch.on',
    about: "Whether Hive takes origin's issues with the label into its queue.",
    takes: yesOrNo,
    default: false,
  },
  {
    key: 'hive.issues.watch.label',
    about: 'The label Hive watches.',
    takes: label,
    default: WATCH_DEFAULTS.label,
  },
  {
    key: 'hive.issues.watch.every',
    about: 'How often it reads them.',
    takes: whole(WATCH_EVERY.min, WATCH_EVERY.max, 'whole seconds'),
    default: WATCH_DEFAULTS.every,
  },
  {
    key: 'hive.issues.atOnce',
    about: 'How many workspaces from issues are open at once before the queue starts another.',
    takes: whole(AT_ONCE.min, AT_ONCE.max),
    default: QUEUE_DEFAULTS.atOnce,
  },
  {
    key: 'hive.issues.startBelowBar',
    about: 'Whether the queue starts work before the classifier has met its precision bar.',
    takes: yesOrNo,
    default: QUEUE_DEFAULTS.startBelowBar,
  },
  {
    key: 'hive.issues.about',
    about: 'What the project is and what Hive may take on, for the classifier.',
    takes: {
      ...text(
        `a text, ${MAX_ABOUT.toLocaleString('en-US')} characters at most`,
        (v) => v.length <= MAX_ABOUT,
      ),
      held: (given) => anyText(given)?.slice(0, MAX_ABOUT),
    },
    unset: 'none: no issue is classified',
  },
  {
    key: 'hive.issues.lands',
    about: 'How a workspace from an issue lands, whatever hive.lands says.',
    takes: oneOf(['request', 'queue']),
    default: 'request',
  },
  {
    key: 'hive.issues.answer',
    about: 'Whether Hive answers the issue it works from, on GitHub or GitLab.',
    takes: yesOrNo,
    default: true,
  },
  ...(Object.keys(ANSWER_LABELS) as (keyof typeof ANSWER_LABELS)[]).map((role): Setting => ({
    key: `hive.issues.labels.${role}`,
    about: `The label Hive sets: ${ANSWER_LABELS[role].description}.`,
    takes: label,
    default: ANSWER_LABELS[role].name,
  })),
  {
    key: 'hive.classifier.model',
    about: 'The model the classifier runs on.',
    takes: model,
    default: CLASSIFIER_MODEL,
  },
  {
    key: 'hive.classifier.effort',
    about: 'The effort level the classifier runs at.',
    takes: effort,
    default: CLASSIFIER_EFFORT,
  },
  {
    key: 'hive.sandbox.allowedDomains',
    about: "Hosts an issue's writer may reach beyond its packages' registries.",
    takes: list(
      'a list of hosts, as npm.example.com, *.example.com or example.com:8443',
      200,
      (v) => HOST.test(v.toLowerCase()),
    ),
    unset: 'none',
  },
];

/** Every key but the prompts'. */
export const SETTING_KEYS: readonly string[] = SETTINGS.map((s) => s.key);

const PROMPTS = 'prompts.';
const PROMPT_NAMES: readonly string[] = PROMPT_KEYS.map((key) => `${PROMPTS}${key}`);

/** A setting as `settings` answers it: `value` when the project sets one, else what holds. */
export interface SettingNow {
  key: string;
  value?: SettingValue;
  default?: SettingValue;
  unset?: string;
  takes: string;
  about: string;
  /** Why the file's value does not count. */
  problem?: string;
}

/** The project's settings now; `prompts`, their keys and which are the project's own text. */
export interface SettingsNow {
  file: string;
  /** The file is not JSON: every default holds. */
  warning?: string;
  settings: SettingNow[];
  prompts?: { keys: string[]; changed: string[] };
}

const at = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>(
    (v, part) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[part] : undefined),
    value,
  );

/**
 * Where `key` is in the project's config: its path, and its name before a rename, which counts
 * while the key is not there (`features` since V25, `scout` since NU1).
 */
function placeOf(key: string, config: unknown): { path: string[]; older?: string[] } {
  const [section = '', ...rest] = key.split('.');
  if (section === 'workspaces') {
    const old = !at(config, ['workspaces']) && at(config, ['features']) !== undefined;
    const name = old ? 'features' : 'workspaces';
    return {
      path: [name, ...rest],
      ...(key === 'workspaces.branchPrefixes.feature' ? { older: [name, 'branchPrefix'] } : {}),
    };
  }
  const scouts = key === 'nucleus.model' || key === 'nucleus.effort';
  return { path: [section, ...rest], ...(scouts ? { older: ['scout', ...rest] } : {}) };
}

/** The config's JSON; undefined when there is no file, or it is not JSON (`warning`). */
function configOf(root: string) {
  const { file, source, warning } = readPrompts(root);
  return {
    file,
    ...(warning ? { warning: `${file} is not JSON: every default holds` } : {}),
    config: warning || source === null ? undefined : (JSON.parse(source) as unknown),
  };
}

/** What the project's file holds for `setting`: its value, or why it does not count. */
function heldOf(setting: Setting, config: unknown): { value?: SettingValue; problem?: string } {
  const { path, older } = placeOf(setting.key, config);
  const given = at(config, path) ?? (older ? at(config, older) : undefined);
  if (given === undefined) return {};
  const { takes } = setting;
  const value = (takes.held ?? takes.of)(given);
  if (value !== undefined) return { value };
  return { problem: `the file holds ${shown(given)}, which it does not take: its default holds` };
}

/** `key`'s prompt as a setting. */
function promptNow(root: string, key: PromptKey): SettingNow {
  const { text: texts, changed, warnings } = readPrompts(root);
  const { about, max, placeholders } = SPECS[key];
  const named = placeholders.map((p) => `{${p.name}}${p.required ? ' (required)' : ''}`);
  const problem = warnings[key];
  return {
    key: `${PROMPTS}${key}`,
    ...(changed.has(key) ? { value: texts[key] } : {}),
    default: DEFAULT_PROMPTS[key],
    takes: `a text, ${max.toLocaleString('en-US')} characters at most${named.length > 0 ? `, that may hold ${named.join(', ')}` : ''}`,
    about,
    ...(problem ? { problem } : {}),
  };
}

const under = (key: string, start: string) => key === start || key.startsWith(`${start}.`);

/** Asked for by names that are none: Hive's own switch and Alpha Ceph's limits (decision 1397). */
const SWITCHES = /^(?:hive(?:\.(?:on|off|mode|enabled|limits))?|limits|orchestrator(?:\..*)?)$/;

function unknown(key: string): PromptRefused {
  const near = [...SETTING_KEYS, ...PROMPT_NAMES].filter(
    (k) => k.startsWith(key) || k.endsWith(`.${key}`),
  );
  return new PromptRefused(
    SWITCHES.test(key)
      ? `no setting ${key}: Hive mode and the limits on Alpha Ceph are the person's switches, in Settings`
      : `no setting ${key}: settings lists them${near.length > 0 ? ` (${near.slice(0, 3).join(', ')}?)` : ''}`,
    400,
  );
}

/**
 * The settings of the project at `root`: all, or the one that `start` names, or those under it.
 * The prompts are named; one's text is given when `start` is its key.
 */
export function readSettings(root: string, start?: string): SettingsNow {
  const { file, warning, config } = configOf(root);
  const prompt = PROMPT_KEYS.find((key) => `${PROMPTS}${key}` === start);
  const settings = SETTINGS.filter((s) => start === undefined || under(s.key, start));
  const prompts = PROMPT_NAMES.filter((k) => start === undefined || under(k, start));
  if (start !== undefined && settings.length === 0 && prompts.length === 0) throw unknown(start);
  const { changed } = readPrompts(root);
  return {
    file,
    ...(warning ? { warning } : {}),
    settings: prompt
      ? [promptNow(root, prompt)]
      : settings.map((setting) => ({
          key: setting.key,
          ...heldOf(setting, config),
          ...('default' in setting ? { default: setting.default } : { unset: setting.unset }),
          takes: setting.takes.words,
          about: setting.about,
        })),
    ...(prompt === undefined && prompts.length > 0
      ? { prompts: { keys: prompts, changed: [...changed].map((key) => `${PROMPTS}${key}`) } }
      : {}),
  };
}

/** Most of a value's characters that a change's words hold. */
const MAX_SHOWN = 300;

/** A value in a change's words, on one line and cut; its length is said by the caller. */
function shown(value: unknown): string {
  const words = Array.isArray(value)
    ? value.map((v) => JSON.stringify(v)).join(', ')
    : typeof value === 'string'
      ? quoted(value.replace(/\s+/g, ' ').trim())
      : JSON.stringify(value);
  if (words.length <= MAX_SHOWN) return words;
  const quote = typeof value === 'string' ? '"' : '';
  return `${words.slice(0, MAX_SHOWN).trimEnd()}…${quote}`;
}

const lengthOf = (value: SettingValue) =>
  Array.isArray(value) ? value.join('\n').length : String(value).length;

/** A change prepared: what it does in words, the state they were made from, and the doing. */
export interface SettingChange {
  words: string;
  /** The value it was made from: a late yes to another does nothing (decision 1344). */
  holds: string;
  act(): Promise<{
    key: string;
    file: string;
    /** The value that holds now; null, none of the project's. */
    value?: SettingValue | null;
    was?: SettingValue | null;
    /** A prompt's length, in place of its text. */
    characters?: number;
  }>;
}

/** "Set <key> to <value> (now <was>)", with the value's length where it is cut. */
function changeWords(key: string, value: SettingValue | null, standard: string, was: string) {
  if (value === null) return `Set ${key} back to ${standard} (now ${was})`;
  const said = shown(value);
  const cut = said.endsWith('…') || said.endsWith('…"');
  const length = cut ? `${lengthOf(value).toLocaleString('en-US')} characters; ` : '';
  return `Set ${key} to ${said} (${length}now ${was})`;
}

function promptChange(root: string, key: PromptKey, value: unknown): SettingChange {
  const name = `${PROMPTS}${key}`;
  // Its lines, as the file holds a longer one (decision 168), are its text too.
  const lines = Array.isArray(value) && value.every((line) => typeof line === 'string');
  const given = lines ? value.join('\n') : value;
  if (given !== null && typeof given !== 'string') {
    throw new PromptRefused(`${name} takes a text, not ${shown(given)}`, 400);
  }
  const now = readPrompts(root);
  const next = given === null ? null : normalized(given);
  const problem = next === null ? null : problemOf(key, next);
  if (problem) throw new PromptRefused(`${name} ${problem}`, 400);
  const own = "Symbiote's own text";
  const was = now.changed.has(key) ? "the project's own text" : own;
  const text = next === DEFAULT_PROMPTS[key] ? null : next;
  return {
    words: changeWords(name, text, own, was),
    holds: now.text[key],
    async act() {
      const { file, version } = readPrompts(root);
      await writePrompt(root, { key, text, version });
      return {
        key: name,
        file,
        ...(text === null ? { value: null } : { characters: text.length }),
      };
    },
  };
}

/** Why `value` cannot be `key`'s beside the other settings: one label with two meanings. */
function clash(root: string, key: string, value: SettingValue): string | null {
  const same = (name: string) => name.toLowerCase() === String(value).toLowerCase();
  if (key === 'hive.issues.watch.label') {
    const problem = labelProblem(String(value));
    if (problem) return problem;
    const own = Object.values(readAnswerConfig(root).labels) as { name: string }[];
    return own.some((l) => same(l.name))
      ? `${quoted(String(value))} is one of the labels Hive sets itself`
      : null;
  }
  if (key.startsWith('hive.issues.labels.') && same(readWatchConfig(root).label)) {
    return `${quoted(String(value))} is the label Hive watches`;
  }
  return null;
}

/** Text that a caller's client sent for a value whose type it does not know; else undefined. */
function asJson(value: unknown): unknown {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** A value given for a key that takes `takes`, sent as it is or as its JSON. */
function taken(takes: Takes, given: unknown): SettingValue | undefined {
  const parsed = asJson(given);
  // A list's JSON would pass for a list of one.
  return (
    (Array.isArray(parsed) ? takes.of(parsed) : undefined) ?? takes.of(given) ?? takes.of(parsed)
  );
}

/**
 * The change of `key` to `given` in the project at `root`, checked and in words, or refused with
 * what the key takes; null is its default, which is written as no key.
 */
export function settingChange(root: string, key: string, given: unknown): SettingChange {
  const value = given === 'null' ? null : given;
  const prompt = PROMPT_KEYS.find((k) => `${PROMPTS}${k}` === key);
  if (prompt) return promptChange(root, prompt, value);
  const setting = SETTINGS.find((s) => s.key === key);
  if (!setting) throw unknown(key);
  // An empty list is the default too: no module reads one.
  const back = value === null || (Array.isArray(value) && value.length === 0);
  const wanted = back ? null : taken(setting.takes, value);
  if (wanted === undefined) {
    throw new PromptRefused(`${key} takes ${setting.takes.words}, not ${shown(value)}`, 400);
  }
  const problem = wanted === null ? null : clash(root, key, wanted);
  if (problem) throw new PromptRefused(problem, 400);
  const standard = 'default' in setting ? setting.default : null;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const next = wanted === null || same(wanted, standard) ? null : wanted;
  const { config } = configOf(root);
  const held = heldOf(setting, config).value;
  const unset = 'default' in setting ? shown(setting.default) : setting.unset;
  const was = held !== undefined ? shown(held) : 'default' in setting ? unset : `not set: ${unset}`;
  return {
    words: changeWords(key, next, `its default, ${unset}`, was),
    holds: JSON.stringify(held ?? null),
    async act() {
      const { file } = readPrompts(root);
      const { path, older } = placeOf(key, configOf(root).config);
      await writeConfig(root, path, next ?? undefined, older);
      return { key, file, value: next ?? standard, was: held ?? standard };
    },
  };
}

/** The settings of one project, for the MCP's tools. */
export interface SymbioteSettings {
  read(start?: string): SettingsNow;
  change(key: string, value: unknown): SettingChange;
}

export const symbioteSettings = (root: string): SymbioteSettings => ({
  read: (start) => readSettings(root, start),
  change: (key, value) => settingChange(root, key, value),
});
