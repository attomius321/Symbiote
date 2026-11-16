// The queue (HV13b, decisions 1106–1115): what the label watch let in goes on with no click. Issues
// wait in the order their label was set; Hive's runner looks after the watch, while Hive is on, and
// does one thing at a time: the first take that may start (HV10's start, while fewer than
// `hive.issues.atOnce` workspaces from issues are open and the precision bar is met or lifted),
// else the first issue to classify (HV9b's classifier, which records the decision and the answer
// due on the issue, HV11). Both go through HV5's gate. The queue is kept in the issues' events
// (`let-in`, `started`, `out`): a restart, or Hive off and on, derives it again.
import { existsSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ClassifierStanding,
  HivePause,
  HiveState,
  Issue,
  IssueForge,
  IssueQueueAnswer,
  IssueQueueEntry,
  IssueQueueSetting,
  IssueQueueState,
  IssueQueueWait,
  IssueRecord,
  IssueSummary,
  WorkspaceSummary,
} from '@symbiote/core';
import type { Forge } from '@symbiote/forge';
import type { Logger } from '@symbiote/log';
import { writeConfig } from './config-write.js';
import { writeFileWhole } from './file-write.js';
import type { HivePacing } from './hive-pacing.js';
import { IssueRefused, type IssueClassifier } from './issue-classifier.js';
import {
  appendIssueEvent,
  leftQueue,
  readIssueEvents,
  readIssueRecord,
  type ClassifiedEvent,
  type IssueEvent,
  type OutEvent,
  type QueuePausedEvent,
  type WatchedEvent,
} from './issue-record.js';
import type { IssueStarter } from './issue-start.js';
import { readWatchConfig } from './issue-watch.js';
import { CONFIG_FILES } from './plugins.js';

/** The queue's settings unless set (decision 1107): one workspace from issues at once. */
export const QUEUE_DEFAULTS = { atOnce: 1, startBelowBar: false } as const;
/** How many workspaces from issues may be open at once: HV7 measured four as too many. */
export const AT_ONCE = { min: 1, max: 5 } as const;
export const AT_ONCE_CHOICES = [1, 2, 3, 4, 5];
/** How many times the queue classifies one issue a let-in (decision 1111). */
export const MAX_CLASSIFICATIONS = 5;
/** How often the queue looks when nothing pokes it: a pause's end, a workspace landed. */
const LOOK_MS = 5_000;
/**
 * How long the standing read is kept between steps: it finds the check (git, without
 * `merge.checks`) and reads every record. A mark shows within this.
 */
const STANDING_MS = 15_000;

/** Every queue file's first key: what it is. */
const QUEUE_ABOUT =
  "Symbiote's issue queue (HV13b): its last look, why each issue waits. Agents: do not edit it.";

export interface QueueConfig {
  atOnce: number;
  startBelowBar: boolean;
}

const isAtOnce = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= AT_ONCE.min &&
  value <= AT_ONCE.max;

/** `hive.issues.atOnce` and `hive.issues.startBelowBar` in the project's config (1107, 1115). */
export function readQueueConfig(root: string): QueueConfig {
  const file = CONFIG_FILES.find((name) => existsSync(join(root, name)));
  let issues: Record<string, unknown> = {};
  if (file) {
    try {
      const value = JSON.parse(readFileSync(join(root, file), 'utf8')) as {
        hive?: { issues?: unknown };
      } | null;
      const read = value?.hive?.issues;
      if (read && typeof read === 'object') issues = read as Record<string, unknown>;
    } catch {
      // an unreadable config: the defaults
    }
  }
  return {
    atOnce: isAtOnce(issues.atOnce) ? issues.atOnce : QUEUE_DEFAULTS.atOnce,
    startBelowBar: issues.startBelowBar === true,
  };
}

/** Sets the queue's settings (Settings); the defaults are written as no key. */
export async function setQueueConfig(
  root: string,
  { atOnce, startBelowBar }: { atOnce?: number; startBelowBar?: boolean },
): Promise<void> {
  if (atOnce !== undefined && !isAtOnce(atOnce)) {
    throw new IssueRefused(
      `Issues at once: a whole number from ${AT_ONCE.min} to ${AT_ONCE.max}, not ${JSON.stringify(atOnce)}`,
      400,
    );
  }
  if (atOnce !== undefined) {
    await writeConfig(
      root,
      ['hive', 'issues', 'atOnce'],
      atOnce === QUEUE_DEFAULTS.atOnce ? undefined : atOnce,
    );
  }
  if (startBelowBar !== undefined) {
    await writeConfig(root, ['hive', 'issues', 'startBelowBar'], startBelowBar || undefined);
  }
}

const CLASSIFIED: ReadonlySet<string> = new Set(['classified', 'classified-again', 'failed']);

const sameForge = (a: IssueForge | undefined, b: IssueForge) =>
  a?.kind === b.kind && a.host === b.host && a.project === b.project;

const sameLabel = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** An issue's last verdict of the watch on `label`, and where it is among its events. */
function lastVerdictAt(events: readonly IssueEvent[], forge: IssueForge, label: string): number {
  return events.findLastIndex(
    (e) =>
      (e.event === 'let-in' || e.event === 'left-out') &&
      sameForge(e.forge, forge) &&
      typeof e.label === 'string' &&
      sameLabel(e.label, label),
  );
}

/** An issue in the queue, as its records say (decision 1106). */
export interface QueuedIssue {
  number: number;
  letIn: WatchedEvent;
  record: IssueRecord | null;
  /** Its events since the let-in. */
  since: IssueEvent[];
  /** Classifications since the let-in (decision 1111). */
  classifications: number;
  /** Its classifications ever, and what they cost. */
  total: number;
  cost: number;
  /** The gate's last pause at it since the let-in that no `goes-on` followed. */
  paused?: QueuePausedEvent;
}

/**
 * Whether issue `number` is in the queue of `label` on `forge` (decision 1106): its last verdict on
 * the label a let-in with no `started` or `out` after it. Read from its events, as every process
 * reads them (decision 1153).
 */
export async function inQueue(
  folder: string,
  forge: IssueForge,
  label: string,
  number: number,
): Promise<boolean> {
  const events = await readIssueEvents(folder, number);
  const at = lastVerdictAt(events, forge, label);
  return events[at]?.event === 'let-in' && !leftQueue(events, at);
}

/** The issues of `folder` in the queue of `label` on `forge`, in the order of their labels. */
export async function readQueue(
  folder: string,
  forge: IssueForge,
  label: string,
): Promise<QueuedIssue[]> {
  const names = await readdir(join(folder, 'issues')).catch(() => [] as string[]);
  const numbers = names
    .map((name) => /^([1-9]\d{0,9})\.jsonl$/.exec(name)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number);
  const queued: QueuedIssue[] = [];
  for (const number of numbers) {
    const events = await readIssueEvents(folder, number);
    const at = lastVerdictAt(events, forge, label);
    const letIn = events[at];
    if (!letIn || letIn.event !== 'let-in' || leftQueue(events, at)) continue;
    const since = events.slice(at + 1);
    const runs = events.filter((e): e is ClassifiedEvent => CLASSIFIED.has(e.event));
    const gate = since.findLast((e) => e.event === 'paused' || e.event === 'goes-on');
    queued.push({
      number,
      letIn,
      record: await readIssueRecord(folder, number, forge),
      since,
      classifications: since.filter((e) => CLASSIFIED.has(e.event)).length,
      total: runs.length,
      cost: Math.round(runs.reduce((sum, e) => sum + (e.cost ?? 0), 0) * 1e6) / 1e6,
      ...(gate?.event === 'paused' ? { paused: gate } : {}),
    });
  }
  return queued.sort(
    (a, b) => a.letIn.labelledAt.localeCompare(b.letIn.labelledAt) || a.number - b.number,
  );
}

/**
 * An issue's state in the queue (decisions 1109, 1111): from its record, the hash of its text now
 * (when read) and the classifier's identity now (when known); `refused` leaves the queue.
 */
export function queueStateOf(
  q: QueuedIssue,
  hash: string | undefined,
  identity: string | undefined,
): IssueQueueState | 'refused' {
  const r = q.record;
  if (r?.decision === 'failed' && q.classifications > 0) return 'failed';
  const changed =
    !r || r.decision === 'failed' || (hash !== undefined && r.snapshot?.hash !== hash);
  const other =
    r?.decision === 'take' && identity !== undefined && r.classifier?.identity !== identity;
  if (changed || other) return q.classifications >= MAX_CLASSIFICATIONS ? 'spent' : 'classify';
  if (r.decision === 'refuse') return 'refused';
  if (r.decision === 'ask') return 'ask';
  return r.held?.length ? 'held' : 'take';
}

/** The open workspaces from an issue (decision 1107): not landed, merged or cleaned up. */
export function openFromIssues(workspaces: readonly WorkspaceSummary[]): WorkspaceSummary[] {
  return workspaces.filter((w) => w.issue && !w.finished && !w.merged && w.hive?.step !== 'landed');
}

/** The issue now, as the classifier would read it: its hash (decision 1057); or why not. */
export type IssueNow = { issue: Issue; hash: string } | { why: string };

type Found = { forge: Forge } | { why: string; forge?: Forge };

export interface IssueQueueOptions {
  /** The `symbiote/` folder that holds the issues' records. */
  folder: () => Promise<string>;
  /** Where `symbiote/config.json` is read. */
  root: string;
  forge: () => Promise<Found>;
  read: (number: number) => Promise<IssueNow>;
  classifier: Pick<IssueClassifier, 'classify' | 'standing'>;
  starter: Pick<IssueStarter, 'start'>;
  /** The open workspaces, as the page lists them. */
  workspaces: () => Promise<readonly WorkspaceSummary[]>;
  /** HV5's gate: `usage()` before a classification, `hold()` before a start (decision 1108). */
  pacing?: Pick<HivePacing, 'usage' | 'hold'>;
  /** How often it looks unasked (0: at each tick, tests). */
  lookMs?: number;
  now?: () => Date;
  log?: Pick<Logger, 'info' | 'warn'>;
}

/** What `issues/queue.json` keeps of the last look: each issue's state and why it waits. */
export interface QueueFile {
  about?: string;
  label: string;
  /** The issue being classified or started. */
  doing?: { number: number; step: 'classify' | 'start' };
  entries: Record<string, { state: IssueQueueState; wait?: IssueQueueWait }>;
  problem?: string;
}

export async function readQueueFile(folder: string): Promise<QueueFile | null> {
  try {
    const value = JSON.parse(
      await readFile(join(folder, 'issues', 'queue.json'), 'utf8'),
    ) as unknown;
    return value && typeof value === 'object' ? (value as QueueFile) : null;
  } catch {
    return null;
  }
}

/** The same pause still: its reason, window and reset. */
const samePause = (a: Omit<HivePause, 'since'>, b: Omit<HivePause, 'since'>) =>
  a.reason === b.reason &&
  a.until === b.until &&
  a.minutes === b.minutes &&
  a.scope === b.scope &&
  a.folder === b.folder;

const withoutSince = (pause: HivePause): Omit<HivePause, 'since'> => {
  const kept: Partial<HivePause> = { ...pause };
  delete kept.since;
  return kept as Omit<HivePause, 'since'>;
};

/** The queue, looked at by Hive's runner after the watch while Hive is on (decision 1112). */
export function issueQueue(o: IssueQueueOptions) {
  const now = o.now ?? (() => new Date());
  const lookMs = o.lookMs ?? LOOK_MS;
  /** The action in flight: one at a time (decision 1107). */
  let action: Promise<void> | null = null;
  let doing: QueueFile['doing'];
  /** The last list the watch read, not looked at yet. */
  let list: readonly IssueSummary[] | null = null;
  /** Each queued issue's `updated` as last read, and the hash of its text then. */
  const seen = new Map<number, string>();
  const hashes = new Map<number, string>();
  let lookedAt: number | undefined;
  let poked = true;
  let written = '';
  let problem: string | undefined;
  let kept: { at: number; read: { standing: ClassifierStanding } | { why: string } } | undefined;

  const stamp = () => now().toISOString();

  async function out(dir: string, q: QueuedIssue, why: OutEvent['why']): Promise<void> {
    await appendIssueEvent(dir, q.number, { event: 'out', at: stamp(), why, label: q.letIn.label });
    hashes.delete(q.number);
    seen.delete(q.number);
    o.log?.info({ issue: q.number, why }, 'issue queue: out');
  }

  /**
   * The issue now (decision 1109): out when closed or without the label; else its hash kept. False
   * when it left the queue.
   */
  async function readNow(dir: string, q: QueuedIssue, label: string): Promise<boolean> {
    const read = await o.read(q.number).catch((error: unknown) => ({
      why: (error as Error).message,
    }));
    if ('why' in read) {
      problem = read.why;
      return true;
    }
    if (read.issue.state === 'closed') {
      await out(dir, q, 'closed');
      return false;
    }
    if (!read.issue.labels.some((l) => sameLabel(l.name, label))) {
      await out(dir, q, 'unlabelled');
      return false;
    }
    hashes.set(q.number, read.hash);
    return true;
  }

  /** The gate held the queue at `q`: an event once a pause (decision 1108). */
  async function pausedAt(
    dir: string,
    q: QueuedIssue,
    step: 'classify' | 'start',
    pause: HivePause,
  ): Promise<void> {
    const kept = withoutSince(pause);
    if (q.paused && q.paused.step === step && samePause(q.paused.pause, kept)) return;
    await appendIssueEvent(dir, q.number, { event: 'paused', at: stamp(), step, pause: kept });
  }

  async function goesOn(dir: string, q: QueuedIssue, step: 'classify' | 'start'): Promise<void> {
    if (!q.paused) return;
    await appendIssueEvent(dir, q.number, { event: 'goes-on', at: stamp(), step });
  }

  function start(number: number, step: 'classify' | 'start', task: () => Promise<unknown>): void {
    doing = { number, step };
    action = (async () => {
      try {
        await task();
      } catch (error) {
        problem = (error as Error).message;
        o.log?.warn({ issue: number, step, error: problem }, 'issue queue step failed');
      } finally {
        doing = undefined;
        poked = true;
        // A classification or a start changes the standing's counts.
        kept = undefined;
      }
    })().finally(() => {
      action = null;
    });
  }

  async function save(dir: string, file: QueueFile): Promise<void> {
    const text = `${JSON.stringify({ about: QUEUE_ABOUT, ...file }, null, 2)}\n`;
    if (text === written) return;
    written = text;
    await writeFileWhole(join(dir, 'issues', 'queue.json'), text);
  }

  async function look(): Promise<void> {
    const watch = readWatchConfig(o.root);
    if (!watch.on) return;
    const found = await o.forge();
    if (!found.forge) return;
    const forge: IssueForge = {
      kind: found.forge.kind,
      host: found.forge.host,
      project: found.forge.project,
    };
    const dir = await o.folder();
    const config = readQueueConfig(o.root);
    problem = undefined;
    let queued = await readQueue(dir, forge, watch.label);
    // Changes of place (decision 1109): what the watch read since the last look.
    const read = list;
    list = null;
    const left = new Set<number>();
    if (read) {
      const listed = new Map(read.map((i) => [i.number, i]));
      for (const q of queued) {
        const there = listed.get(q.number);
        if (there) {
          if (seen.get(q.number) !== there.updated) hashes.delete(q.number);
          seen.set(q.number, there.updated);
        } else if (!(await readNow(dir, q, watch.label))) {
          left.add(q.number);
        }
      }
    }
    for (const q of queued) {
      if (left.has(q.number) || hashes.has(q.number)) continue;
      if (!(await readNow(dir, q, watch.label))) left.add(q.number);
    }
    queued = queued.filter((q) => !left.has(q.number));

    const standingNow = async () => {
      const at = now().getTime();
      if (!kept || at - kept.at >= STANDING_MS) {
        const read = await o.classifier.standing().catch((error: unknown) => ({
          why: (error as Error).message,
        }));
        kept = { at, read };
      }
      return kept.read;
    };
    // A take under another classifier is classified again before a start (1041): its identity.
    let identity: string | undefined;
    if (queued.some((q) => q.record?.decision === 'take')) {
      const read = await standingNow();
      if ('standing' in read) identity = read.standing.identity;
    }

    const entries: QueueFile['entries'] = {};
    const states: { q: QueuedIssue; state: IssueQueueState }[] = [];
    for (const q of queued) {
      const state = queueStateOf(q, hashes.get(q.number), identity);
      if (state === 'refused') {
        await out(dir, q, 'refused');
        continue;
      }
      states.push({ q, state });
      entries[q.number] = { state };
    }

    let acting = false;
    // The first take that may start (decision 1107), on its current text.
    const takes = states.filter((s) => s.state === 'take' && hashes.has(s.q.number));
    if (takes.length > 0) {
      const now = await standingNow();
      const meets = 'standing' in now && now.standing.meets;
      if ('why' in now) {
        for (const t of takes)
          entries[t.q.number] = { state: 'take', wait: { kind: 'cannot', why: now.why } };
      } else if (!meets && !config.startBelowBar) {
        const { judged, needed } = now.standing;
        const wait: IssueQueueWait = {
          kind: 'bar',
          judged: judged.right + judged.wrong,
          needed,
        };
        for (const t of takes) entries[t.q.number] = { state: 'take', wait };
      } else {
        const open = openFromIssues(await o.workspaces());
        if (open.length >= config.atOnce) {
          const wait: IssueQueueWait = {
            kind: 'at-once',
            atOnce: config.atOnce,
            open: open.map((w) => ({ branch: w.branch, number: w.issue?.number ?? 0 })),
          };
          for (const t of takes) entries[t.q.number] = { state: 'take', wait };
        } else {
          const [first, ...rest] = takes;
          if (first) {
            for (const t of rest) {
              entries[t.q.number] = {
                state: 'take',
                wait: { kind: 'turn', number: first.q.number },
              };
            }
            const pause = (await o.pacing?.hold()) ?? null;
            if (pause) {
              await pausedAt(dir, first.q, 'start', pause);
              for (const t of takes)
                entries[t.q.number] = { state: 'take', wait: { kind: 'pause', pause } };
            } else {
              await goesOn(dir, first.q, 'start');
              entries[first.q.number] = { state: 'starting' };
              acting = true;
              start(first.q.number, 'start', () => o.starter.start(first.q.number, { by: 'hive' }));
            }
          }
        }
      }
    }

    // Else the first issue to classify (decision 1107), through the gate's usage (1108).
    const toClassify = states.filter((s) => s.state === 'classify');
    const [first, ...rest] = toClassify;
    if (first && acting) {
      for (const c of toClassify) {
        entries[c.q.number] = {
          state: 'classify',
          wait: { kind: 'turn', number: doing?.number ?? 0 },
        };
      }
    } else if (first) {
      for (const c of rest) {
        entries[c.q.number] = { state: 'classify', wait: { kind: 'turn', number: first.q.number } };
      }
      const pause = (await o.pacing?.usage()) ?? null;
      if (pause) {
        await pausedAt(dir, first.q, 'classify', pause);
        for (const c of toClassify)
          entries[c.q.number] = { state: 'classify', wait: { kind: 'pause', pause } };
      } else {
        await goesOn(dir, first.q, 'classify');
        entries[first.q.number] = { state: 'classifying' };
        start(first.q.number, 'classify', async () => {
          const record = await o.classifier.classify(first.q.number);
          hashes.set(first.q.number, record.snapshot.hash);
          o.log?.info(
            { issue: first.q.number, decision: record.decision, cost: record.run?.cost },
            'issue queue: classified',
          );
        });
      }
    }
    await save(dir, {
      label: watch.label,
      ...(doing ? { doing } : {}),
      entries,
      ...(problem ? { problem } : {}),
    });
  }

  return {
    /**
     * One look, with what the watch read at this tick (null: it did not read). Nothing while the
     * queue's step is in flight: the list is kept for the next look.
     */
    async tick(read: readonly IssueSummary[] | null): Promise<void> {
      if (read) {
        list = read;
        poked = true;
      }
      if (action) return;
      const at = now().getTime();
      if (!poked && lookedAt !== undefined && at - lookedAt < lookMs) return;
      poked = false;
      lookedAt = at;
      try {
        await look();
      } catch (error) {
        o.log?.warn({ error: (error as Error).message }, 'issue queue failed');
      }
    },
    /** Resolves once the queue's step in flight, if any, is done. */
    async idle(): Promise<void> {
      while (action) await action;
    },
    /** The issue being classified or started, if any (Hive off's dialog). */
    doing(): QueueFile['doing'] {
      return doing;
    },
  };
}

export type IssueQueue = ReturnType<typeof issueQueue>;

/** Settings' rows and the Issues page's Queue tab (HV13b, decisions 1107, 1112, 1115). */
export interface IssueQueueService {
  /** The queue in order, why each waits, the classifier's spend since `since` (an ISO time). */
  answer(since?: string): Promise<IssueQueueAnswer>;
  setting(): Promise<IssueQueueSetting>;
  set(change: { atOnce?: number; startBelowBar?: boolean }): Promise<IssueQueueSetting>;
  /** What Hive off pauses (decision 1112): the waiting issues, the one being classified. */
  waiting(): Promise<Pick<HiveState, 'waiting' | 'classifying'>>;
}

/** The queue's states that wait on Hive: Hive off says so (decision 1112). */
const ON_HIVE: ReadonlySet<IssueQueueState> = new Set([
  'classify',
  'classifying',
  'take',
  'starting',
]);

/** The queue of the project at `root`, its records in `folder()`, as the page and Settings read it. */
export function issueQueueService({
  root,
  folder,
  forge,
  hive,
  classifier,
  doing,
}: {
  root: string;
  folder: () => Promise<string>;
  forge: () => Promise<Found>;
  hive: () => Promise<boolean>;
  classifier: Pick<IssueClassifier, 'standing'>;
  /** The queue's step in flight in this process (the runner's), if any. */
  doing?: () => QueueFile['doing'];
}): IssueQueueService {
  const setting = (): IssueQueueSetting => ({
    ...readQueueConfig(root),
    atOnceChoices: AT_ONCE_CHOICES,
  });

  /** The queue now, each issue with its title, state and why it waits. */
  async function entries(): Promise<{
    entries: IssueQueueEntry[];
    meets: boolean | null;
    problem?: string;
    forge?: IssueForge;
  }> {
    const watch = readWatchConfig(root);
    const found = await forge();
    if (!found.forge) {
      return { entries: [], meets: null, problem: 'why' in found ? found.why : 'no forge' };
    }
    const f: IssueForge = {
      kind: found.forge.kind,
      host: found.forge.host,
      project: found.forge.project,
    };
    const dir = await folder();
    const [queued, file, on, standing] = await Promise.all([
      readQueue(dir, f, watch.label),
      readQueueFile(dir),
      hive().catch(() => false),
      classifier.standing().catch((error: unknown) => ({ why: (error as Error).message })),
    ]);
    const looked = file && sameLabel(file.label, watch.label) ? file : null;
    const live = doing?.() ?? looked?.doing;
    const identity = 'standing' in standing ? standing.standing.identity : undefined;
    const list: IssueQueueEntry[] = [];
    for (const q of queued) {
      const kept = looked?.entries[q.number];
      let state: IssueQueueState | 'refused' = kept?.state ?? queueStateOf(q, undefined, identity);
      if (state === 'refused') continue;
      let wait = kept?.wait;
      if (live?.number === q.number) {
        state = live.step === 'classify' ? 'classifying' : 'starting';
        wait = undefined;
      } else if (state === 'classifying' || state === 'starting') {
        // A step of a look before this process, or ended since: it waits again.
        state = state === 'classifying' ? 'classify' : 'take';
      }
      if (!on && ON_HIVE.has(state)) wait = { kind: 'hive-off' };
      const title = q.letIn.title ?? q.record?.title;
      list.push({
        number: q.number,
        ...(title ? { title } : {}),
        place: list.length + 1,
        labelledAt: q.letIn.labelledAt,
        by: q.letIn.by,
        state,
        ...(wait ? { wait } : {}),
        classifications: q.total,
        cost: q.cost,
      });
    }
    return {
      entries: list,
      meets: 'standing' in standing ? standing.standing.meets : null,
      ...(looked?.problem ? { problem: looked.problem } : {}),
      forge: f,
    };
  }

  return {
    async answer(since) {
      const watch = readWatchConfig(root);
      const [read, on] = await Promise.all([entries(), hive().catch(() => false)]);
      const today = { classifications: 0, cost: 0 };
      if (since && read.forge) {
        const dir = await folder();
        const names = await readdir(join(dir, 'issues')).catch(() => [] as string[]);
        for (const name of names) {
          const number = /^([1-9]\d{0,9})\.jsonl$/.exec(name)?.[1];
          if (!number) continue;
          for (const e of await readIssueEvents(dir, Number(number))) {
            if (!CLASSIFIED.has(e.event) || e.at < since) continue;
            today.classifications += 1;
            today.cost += (e as ClassifiedEvent).cost ?? 0;
          }
        }
        today.cost = Math.round(today.cost * 1e6) / 1e6;
      }
      const config = readQueueConfig(root);
      return {
        watch: watch.on,
        hive: on,
        label: watch.label,
        atOnce: config.atOnce,
        startBelowBar: config.startBelowBar,
        meets: read.meets,
        entries: read.entries,
        today,
        ...(read.problem ? { problem: read.problem } : {}),
      };
    },
    setting: () => Promise.resolve(setting()),
    async set(change) {
      await setQueueConfig(root, change);
      return setting();
    },
    async waiting() {
      const read = await entries().catch(() => ({ entries: [] as IssueQueueEntry[] }));
      const named = (e: IssueQueueEntry) => ({
        number: e.number,
        ...(e.title ? { title: e.title } : {}),
      });
      const busy = read.entries.find((e) => e.state === 'classifying');
      return {
        waiting: read.entries.filter((e) => e !== busy).map(named),
        ...(busy ? { classifying: named(busy) } : {}),
      };
    },
  };
}
