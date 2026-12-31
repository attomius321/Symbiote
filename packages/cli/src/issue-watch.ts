// The label watch (HV13a, decisions 1027, 1028, 1100–1105): Hive learns of an issue with no click.
// While `hive.issues.watch` is on and Hive is on, Hive's runner ticks it; at most once every
// `every` seconds it reads origin's open issues with the label (a conditional read: a 304 costs
// nothing), and for each issue not judged yet reads who last added the label and their access.
// Write access lets the issue in; anyone else's label, or a bot's, leaves it out. Each verdict is
// an event in the issue's `<number>.jsonl`, once a label event; the watch's own state is
// `issues/watch.json`. It classifies nothing and starts nothing: HV13b's queue reads what it let in,
// and the list each read gives (`tick`'s answer).
import { readdir, readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  GitRepo,
  IssueForge,
  IssueSummary,
  IssueWatchAnswer,
  IssueWatchBlock,
  IssueWatchRead,
  IssueWatchSetting,
  IssueWatchVerdict,
} from '@symbiote/core';
import { ForgeError, type Env, type Forge } from '@symbiote/forge';
import type { Logger } from '@symbiote/log';
import { writeConfig } from './config-write.js';
import { writeFileWhole } from './file-write.js';
import { originForge } from './hive-request.js';
import { readAnswerConfig } from './issue-answer.js';
import { IssueRefused } from './issue-classifier.js';
import { appendIssueEvent, leftQueue, readIssueEvents, type WatchedEvent } from './issue-record.js';
import { CONFIG_FILES } from './plugins.js';

/** The label watched, and how often, unless set (decision 1028; HV8's request poll is 60 s). */
export const WATCH_DEFAULTS = { label: 'symbiote', every: 60 } as const;
/** The seconds `every` may take (decision 1104): GitHub's 5,000 reads an hour stay far off. */
export const WATCH_EVERY = { min: 30, max: 3_600 } as const;
/** What Settings offers; a value set by hand within the bounds is offered too. */
export const WATCH_EVERY_CHOICES = [30, 60, 120, 300, 900, 3_600];
const MAX_LABEL = 50;

/** Every watch file's first key: what it is. */
const WATCH_ABOUT =
  "Symbiote's label watch (HV13a): its last read of the labelled issues. Agents: do not edit it.";

export interface WatchConfig {
  on: boolean;
  label: string;
  every: number;
}

/** A label's problem, or null when it may be watched: 1 to 50 characters, no comma. */
export function labelProblem(label: string): string | null {
  if (label.length < 1 || label.length > MAX_LABEL)
    return `A label has 1 to ${MAX_LABEL} characters`;
  if (label.includes(',')) return 'A label has no comma: both forges read one as a list';
  return null;
}

const everyProblem = (every: number) =>
  Number.isInteger(every) && every >= WATCH_EVERY.min && every <= WATCH_EVERY.max
    ? null
    : `How often: ${WATCH_EVERY.min} to ${WATCH_EVERY.max.toLocaleString('en-US')} seconds`;

/** `hive.issues.watch` in the project's config: off, `symbiote`, 60 s unless set right. */
export function readWatchConfig(root: string): WatchConfig {
  const file = CONFIG_FILES.find((name) => existsSync(join(root, name)));
  let watch: Record<string, unknown> = {};
  if (file) {
    try {
      const value = JSON.parse(readFileSync(join(root, file), 'utf8')) as {
        hive?: { issues?: { watch?: unknown } };
      } | null;
      const read = value?.hive?.issues?.watch;
      if (read && typeof read === 'object') watch = read as Record<string, unknown>;
    } catch {
      // an unreadable config: the defaults
    }
  }
  const label = typeof watch.label === 'string' ? watch.label.trim() : '';
  const every = watch.every;
  return {
    on: watch.on === true,
    label: label && !labelProblem(label) ? label : WATCH_DEFAULTS.label,
    every: typeof every === 'number' && !everyProblem(every) ? every : WATCH_DEFAULTS.every,
  };
}

/** What origin's forge, with its token, is; or why there is none. */
type Found = { forge: Forge } | { why: string; forge?: Forge };

const forgeOf = (forge: Forge): IssueForge => ({
  kind: forge.kind,
  host: forge.host,
  project: forge.project,
});

const sameForge = (a: IssueForge | undefined, b: IssueForge) =>
  a?.kind === b.kind && a.host === b.host && a.project === b.project;

const sameLabel = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Why a forge without a token cannot say who set a label (decision 1101). */
function noTokenWords(forge: Pick<Forge, 'kind' | 'host'>): string {
  return forge.kind === 'gitlab'
    ? 'GitLab says who set a label only with a token: set GITLAB_TOKEN (a personal or project access token with api scope)'
    : `GitHub says who may write only to a token: set GITHUB_TOKEN or GH_TOKEN, or log in with gh auth login${forge.host === 'github.com' ? '' : ` --hostname ${forge.host}`}`;
}

/** The watch's state in `issues/watch.json`: its last read, why it is blocked. */
interface WatchFile extends IssueWatchRead {
  about?: string;
  forge?: IssueForge;
  blocked?: IssueWatchBlock;
}

async function readWatchFile(folder: string): Promise<WatchFile | null> {
  try {
    const value = JSON.parse(
      await readFile(join(folder, 'issues', 'watch.json'), 'utf8'),
    ) as unknown;
    return value && typeof value === 'object' ? (value as WatchFile) : null;
  } catch {
    return null;
  }
}

/** The watch's verdicts on `forge` for `label`: each issue's last, by number. */
export async function readWatchVerdicts(
  folder: string,
  forge: IssueForge,
  label: string,
): Promise<IssueWatchVerdict[]> {
  const names = await readdir(join(folder, 'issues')).catch(() => [] as string[]);
  const numbers = names
    .map((name) => /^([1-9]\d{0,9})\.jsonl$/.exec(name)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  const verdicts: IssueWatchVerdict[] = [];
  for (const number of numbers) {
    const last = lastVerdict(await readIssueEvents(folder, number), forge, label);
    if (!last) continue;
    verdicts.push({
      number,
      verdict: last.event,
      label: last.label,
      by: last.by,
      access: last.access,
      ...(last.why ? { why: last.why } : {}),
      labelledAt: last.labelledAt,
      at: last.at,
    });
  }
  return verdicts;
}

/** The last `let-in` or `left-out` of `label` on `forge` among an issue's events. */
function lastVerdict(
  events: Awaited<ReturnType<typeof readIssueEvents>>,
  forge: IssueForge,
  label: string,
): WatchedEvent | undefined {
  return events.findLast(
    (e): e is WatchedEvent =>
      (e.event === 'let-in' || e.event === 'left-out') &&
      sameForge(e.forge, forge) &&
      typeof e.label === 'string' &&
      sameLabel(e.label, label),
  );
}

export interface IssueWatchOptions {
  /** The `symbiote/` folder that holds the issues' records. */
  folder: () => Promise<string>;
  /** Where `symbiote/config.json` is read: `hive.issues.watch`. */
  root: string;
  /** `origin`'s forge, with its token, or why not. */
  forge: () => Promise<Found>;
  now?: () => Date;
  log?: Pick<Logger, 'info' | 'warn'>;
}

/** The watch, ticked by Hive's runner while Hive is on (decision 1104). */
export function issueWatch({
  folder,
  root,
  forge,
  now = () => new Date(),
  log,
}: IssueWatchOptions) {
  /** When it last read, in this process: a new runner reads at its first tick. */
  let readAt: number | undefined;
  /** Left-out issues read again since their verdict, by number: the `updated` read. */
  const checked = new Map<number, string>();

  /** One read when due: the labelled issues it read, for the queue (HV13b); null when none. */
  async function tick(): Promise<IssueSummary[] | null> {
    const config = readWatchConfig(root);
    if (!config.on) return null;
    const at = now();
    if (readAt !== undefined && at.getTime() - readAt < config.every * 1000) return null;
    readAt = at.getTime();
    try {
      return await read(config, at);
    } catch (error) {
      log?.warn({ error: (error as Error).message }, 'issue watch failed');
      return null;
    }
  }

  async function read(config: WatchConfig, at: Date): Promise<IssueSummary[] | null> {
    const dir = await folder();
    const state: WatchFile = {
      about: WATCH_ABOUT,
      at: at.toISOString(),
      label: config.label,
      issues: 0,
      letIn: 0,
      leftOut: 0,
    };
    const save = () =>
      writeFileWhole(join(dir, 'issues', 'watch.json'), `${JSON.stringify(state, null, 2)}\n`);
    const found = await forge();
    const f = found.forge;
    if (!f) {
      state.blocked = 'no-forge';
      state.problem = 'why' in found ? found.why : 'origin is on no forge';
      await save();
      return null;
    }
    state.forge = forgeOf(f);
    if (!f.token) {
      state.blocked = 'no-token';
      state.problem = noTokenWords(f);
      await save();
      return null;
    }
    let issues: IssueSummary[];
    try {
      issues = await f.labelledIssues(config.label);
    } catch (error) {
      state.problem = (error as Error).message;
      await save();
      return null;
    }
    state.issues = issues.length;
    for (const issue of issues) {
      const events = await readIssueEvents(dir, issue.number);
      const verdict = lastVerdict(events, state.forge, config.label);
      // Let in: the queue's while it is in it (decisions 1102, 1110). Out of the queue, or left
      // out: read again once it changed, and only a new label event makes a new verdict.
      if (verdict?.event === 'let-in' && !leftQueue(events, events.lastIndexOf(verdict))) continue;
      if (
        verdict &&
        (verdict.updated === issue.updated || checked.get(issue.number) === issue.updated)
      )
        continue;
      let setter;
      try {
        setter = await f.labelSetter(issue.number, config.label);
      } catch (error) {
        state.problem = (error as Error).message;
        if (!(error instanceof ForgeError) || ![401, 403, 429].includes(error.status)) continue;
        // The forge will not say who may write (decision 1101), or its limit is used up: nothing
        // more is judged until the next read.
        if (error.status === 401) state.blocked = 'no-token';
        else if (/may push/.test(error.message)) state.blocked = 'no-push';
        break;
      }
      checked.set(issue.number, issue.updated);
      // No event added it (a label renamed onto it): nothing to judge.
      if (!setter || setter.event === verdict?.labelEvent) continue;
      const event: WatchedEvent = {
        event: setter.write ? 'let-in' : 'left-out',
        at: now().toISOString(),
        forge: state.forge,
        label: config.label,
        labelEvent: setter.event,
        labelledAt: setter.at,
        by: setter.login,
        access: setter.access,
        ...(setter.write ? {} : { why: setter.bot ? ('bot' as const) : ('no-write' as const) }),
        updated: issue.updated,
        title: issue.title,
      };
      await appendIssueEvent(dir, issue.number, event);
      if (setter.write) state.letIn += 1;
      else state.leftOut += 1;
      log?.info(
        { issue: issue.number, verdict: event.event, by: setter.login, access: setter.access },
        'issue watch',
      );
    }
    await save();
    return issues;
  }

  return { tick };
}

export type IssueWatch = ReturnType<typeof issueWatch>;

/** Settings' watch and the Issues page's verdicts (HV13a, decisions 1101, 1105). */
export interface IssueWatchService {
  read(): Promise<IssueWatchSetting>;
  set(change: { on?: boolean; label?: string; every?: number }): Promise<IssueWatchSetting>;
  answer(): Promise<IssueWatchAnswer>;
}

/** The watch of the project at `root`, `origin` read in `repo`, its records in `folder()`. */
export function issueWatchService(
  repo: GitRepo,
  root: string,
  env: Env,
  {
    hive,
    folder,
    make,
  }: {
    hive: () => Promise<boolean>;
    folder: () => Promise<string>;
    make?: (url: string, env: Env) => Forge;
  },
): IssueWatchService {
  async function read(): Promise<IssueWatchSetting> {
    const config = readWatchConfig(root);
    const [on, found, dir] = await Promise.all([
      hive().catch(() => false),
      originForge(repo, env, make),
      folder(),
    ]);
    const forge = found.forge ? forgeOf(found.forge) : undefined;
    const file = await readWatchFile(dir);
    const last = file && (!forge || !file.forge || sameForge(file.forge, forge)) ? file : null;
    const blocked: IssueWatchSetting['blocked'] = !found.forge
      ? { kind: 'no-forge', why: 'why' in found ? found.why : 'origin is on no forge' }
      : !found.forge.token
        ? {
            kind: 'no-token',
            why: `${noTokenWords(found.forge)}. The watch stays off until one is set.`,
          }
        : last?.blocked === 'no-push' && last.problem
          ? { kind: 'no-push', why: last.problem }
          : undefined;
    const choices = [...new Set([...WATCH_EVERY_CHOICES, config.every])].sort((a, b) => a - b);
    return {
      on: config.on,
      label: config.label,
      every: config.every,
      everyChoices: choices,
      hive: on,
      ...(forge ? { forge } : {}),
      ...(blocked ? { blocked } : {}),
      ...(last
        ? {
            read: {
              at: last.at,
              label: last.label,
              issues: last.issues,
              letIn: last.letIn,
              leftOut: last.leftOut,
              ...(last.problem ? { problem: last.problem } : {}),
            },
          }
        : {}),
    };
  }

  return {
    read,
    async set({ on, label, every }) {
      const name = label?.trim();
      if (name !== undefined) {
        const problem = labelProblem(name);
        if (problem) throw new IssueRefused(problem, 400);
        const { labels } = readAnswerConfig(root);
        const own = [labels.working, labels.question, labels.declined, labels.stopped].map(
          (l) => l.name,
        );
        if (own.some((n) => sameLabel(n, name))) {
          throw new IssueRefused(`'${name}' is one of the labels Hive sets itself`, 400);
        }
      }
      if (every !== undefined) {
        const problem = everyProblem(every);
        if (problem) throw new IssueRefused(problem, 400);
      }
      // A default is written as no key; off keeps the label and how often.
      const at = ['hive', 'issues', 'watch'];
      if (on !== undefined) await writeConfig(root, [...at, 'on'], on ? true : undefined);
      if (name !== undefined) {
        await writeConfig(root, [...at, 'label'], name === WATCH_DEFAULTS.label ? undefined : name);
      }
      if (every !== undefined) {
        await writeConfig(
          root,
          [...at, 'every'],
          every === WATCH_DEFAULTS.every ? undefined : every,
        );
      }
      return read();
    },
    async answer() {
      const config = readWatchConfig(root);
      const found = await originForge(repo, env, make);
      return {
        on: config.on,
        label: config.label,
        verdicts: found.forge
          ? await readWatchVerdicts(await folder(), forgeOf(found.forge), config.label)
          : [],
      };
    },
  };
}
