// Hive paces itself (HV5, decisions 796–801): one gate before every agent Hive starts. It reads
// Claude's windows through the view's usage copy and pauses every start of every Hive workspace
// while one is at or over `hive.usage.pauseAt` (90 %), until that window resets; usage unread for
// 15 min pauses as unknown. It also says what a workspace spent by Claude Code's own count — its
// writer's `cost-state` and its running reviews' `cost` — against `hive.budget`. The runner
// (`hive-runner.ts`, `paced`) and the workspaces' start record what it answers.
import { existsSync, readFileSync } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type {
  HivePacingSetting,
  HivePause,
  HiveReview,
  HiveSpend,
  ThreadEntry,
} from '@symbiote/core';
import { CONFIG_FILES } from './plugins.js';
import { PromptRefused } from './prompts.js';
import { writeConfig } from './config-write.js';
import type { ClaudeUsageRead } from './usage.js';

/** The threshold without the project's (the brief: 90 %). */
export const PAUSE_AT = 90;

/** How old a copy of Claude's numbers the gate takes before it reads again (798): the copy's age. */
export const USAGE_MAX_AGE_MS = 5 * 60_000;

/** How long the last live read stands when no read succeeds (799). */
export const USAGE_STALE_MS = 15 * 60_000;

/** The most a budget may be: a typo's guard, not a limit anyone reaches. */
export const MAX_BUDGET = 1_000_000;

/** Rounds of a workspace before Hive stops it, without the project's (decision 1358). */
export const ROUNDS = 5;

/** Restarts of Alpha Ceph's for one kind of stop, without the project's (decision 1359). */
export const RESTARTS = 1;

/** The most rounds, and the most restarts, a project may set. */
export const MAX_COUNT = 20;

/**
 * Hive's limits: `hive.usage.pauseAt` (1–100, or `false`: no pause by usage), `hive.budget`
 * (dollars), `hive.rounds` (1–20) and `hive.restarts` (0–20).
 */
export interface HivePacingConfig {
  pauseAt: number | false;
  budget: number | null;
  /** The writer's rounds before Hive stops a workspace (decision 1358). */
  rounds: number;
  /**
   * How many times Alpha Ceph starts a workspace's agent again after one kind of stop without the
   * person's Confirm (decision 1359).
   */
  restarts: number;
}

/** What Settings changes of Hive's limits. */
export type HivePacingChange = Partial<HivePacingConfig>;

const isPauseAt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
export const isBudget = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_BUDGET;
const isCount = (value: unknown, least: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= least && value <= MAX_COUNT;

/** The project's pacing (decisions 797, 801), read at each ask: Settings changes it at any time. */
export function readPacingConfig(root: string): HivePacingConfig {
  const fallback: HivePacingConfig = {
    pauseAt: PAUSE_AT,
    budget: null,
    rounds: ROUNDS,
    restarts: RESTARTS,
  };
  const file = CONFIG_FILES.find((name) => existsSync(join(root, name)));
  if (!file) return fallback;
  let hive: unknown;
  try {
    hive = (JSON.parse(readFileSync(join(root, file), 'utf8')) as { hive?: unknown } | null)?.hive;
  } catch {
    return fallback;
  }
  if (!hive || typeof hive !== 'object') return fallback;
  const { usage, budget, rounds, restarts } = hive as Record<string, unknown>;
  const pauseAt = usage && typeof usage === 'object' ? (usage as { pauseAt?: unknown }).pauseAt : 0;
  return {
    pauseAt: pauseAt === false ? false : isPauseAt(pauseAt) ? pauseAt : PAUSE_AT,
    budget: isBudget(budget) ? budget : null,
    rounds: isCount(rounds, 1) ? rounds : ROUNDS,
    restarts: isCount(restarts, 0) ? restarts : RESTARTS,
  };
}

/**
 * Sets Hive's limits (Settings): `hive.usage.pauseAt`, `hive.budget`, `hive.rounds` and
 * `hive.restarts`; the defaults are written as no key. A value out of its range is refused, and
 * nothing of the change is written.
 */
export async function setPacing(root: string, change: HivePacingChange): Promise<void> {
  const { pauseAt, budget, rounds, restarts } = change;
  if (pauseAt !== undefined && pauseAt !== false && !isPauseAt(pauseAt)) {
    throw new PromptRefused(
      `Hive pauses at a whole percent from 1 to 100, or false, not ${JSON.stringify(pauseAt)}`,
      400,
    );
  }
  if (budget !== undefined && budget !== null && !isBudget(budget)) {
    throw new PromptRefused(
      `a budget is dollars above 0 and at most ${MAX_BUDGET}, or null, not ${JSON.stringify(budget)}`,
      400,
    );
  }
  if (rounds !== undefined && !isCount(rounds, 1)) {
    throw new PromptRefused(
      `rounds are a whole number from 1 to ${MAX_COUNT}, not ${JSON.stringify(rounds)}`,
      400,
    );
  }
  if (restarts !== undefined && !isCount(restarts, 0)) {
    throw new PromptRefused(
      `restarts are a whole number from 0 to ${MAX_COUNT}, not ${JSON.stringify(restarts)}`,
      400,
    );
  }
  if (pauseAt !== undefined) {
    await writeConfig(
      root,
      ['hive', 'usage', 'pauseAt'],
      pauseAt === PAUSE_AT ? undefined : pauseAt,
    );
  }
  if (budget !== undefined) await writeConfig(root, ['hive', 'budget'], budget ?? undefined);
  if (rounds !== undefined) {
    await writeConfig(root, ['hive', 'rounds'], rounds === ROUNDS ? undefined : rounds);
  }
  if (restarts !== undefined) {
    await writeConfig(root, ['hive', 'restarts'], restarts === RESTARTS ? undefined : restarts);
  }
}

/** When a window resets, in ms; one that does not say resets last of all. */
const resetOf = (resetsAt: string | undefined) =>
  resetsAt ? Date.parse(resetsAt) : Number.POSITIVE_INFINITY;

/**
 * The pause a read of Claude's numbers gives at `now` (decisions 797, 799), without its `since`:
 * none with usage off or every window under `pauseAt`; of the windows not reset and at or over it,
 * the one that resets last; `unknown` when the last live read is older than 15 min, or there is
 * none.
 */
export function usagePause(
  read: ClaudeUsageRead,
  pauseAt: number,
  now: number,
): Omit<HivePause, 'since'> | null {
  if (read.off) return null;
  const { subscription } = read;
  const age = subscription ? now - Date.parse(subscription.at) : Number.NaN;
  if (!subscription || !(age <= USAGE_STALE_MS)) {
    return { reason: 'unknown', pauseAt, why: read.failed ?? "Claude's usage has not been read" };
  }
  const over = subscription.windows.filter(
    (w) => w.usedPercent >= pauseAt && resetOf(w.resetsAt) > now,
  );
  const last = over.reduce<(typeof over)[number] | undefined>(
    (found, w) => (!found || resetOf(w.resetsAt) > resetOf(found.resetsAt) ? w : found),
    undefined,
  );
  if (!last) return null;
  return {
    reason: 'usage',
    minutes: last.minutes,
    ...(last.scope ? { scope: last.scope } : {}),
    percent: last.usedPercent,
    pauseAt,
    ...(last.resetsAt ? { until: last.resetsAt } : {}),
  };
}

/** What a pause's event says (HV5): the pause but its `since`, which is the event's time. */
export function pauseEvent(pause: HivePause): Record<string, unknown> {
  return Object.fromEntries(Object.entries(pause).filter(([key]) => key !== 'since'));
}

/** The same pause still: its reason, its window and its reset. */
const samePause = (a: Omit<HivePause, 'since'>, b: Omit<HivePause, 'since'>) =>
  a.reason === b.reason && a.until === b.until && a.minutes === b.minutes && a.scope === b.scope;

/** One gate before every agent Hive starts (decision 796), for a repository's `symbiote view`. */
export interface HivePacing {
  /** The pause now, read when the one held has ended; null: Hive may start an agent. */
  usage(): Promise<HivePause | null>;
  /**
   * The pause of a writer's start (HV7a, decision 1098): Claude Code not trusting the folder, read
   * at each ask, else `usage()`. A running review (`claude -p`) needs no trust: it asks `usage()`.
   */
  hold(): Promise<HivePause | null>;
  /** The folder Claude Code does not trust, read now; null: trusted, or not known. */
  untrusted(): Promise<string | null>;
  /** The pause held now, without a read (Settings says it). */
  current(): HivePause | null;
  /** The pauses Hive recorded (a new runner, Hive on again): the one that ends last is held. */
  prime(pauses: readonly HivePause[]): void;
  /** The project's threshold and budget, read now. */
  config(): HivePacingConfig;
  /**
   * The writer's spend, from the transcripts its thread names: Claude Code's count, else the
   * transcript at list prices (HV7a).
   */
  writer(thread: readonly ThreadEntry[]): Promise<number | undefined>;
}

/**
 * The gate of the project at `root` (decisions 796–799): Claude's numbers through `usage` (the
 * view's copy, read again once older than 5 min); a pause is held without a read until its window
 * resets, unless the threshold was raised past it; usage unknown is asked again at each look.
 */
export function hivePacing({
  root,
  usage,
  now = () => new Date(),
  trust,
}: {
  root: string;
  usage: (maxAgeMs: number) => Promise<ClaudeUsageRead>;
  now?: () => Date;
  /** The folder Claude Code does not trust (HV7a); without it, every folder is trusted. */
  trust?: () => Promise<string | null>;
}): HivePacing {
  let held: HivePause | null = null;
  /** The trust pause held, while the same folder is untrusted: its `since` kept. */
  let distrust: HivePause | null = null;
  const untrusted = () => (trust ? trust().catch(() => null) : Promise.resolve(null));
  const costs = transcriptSpend();
  /** The pause held, while it holds: its window not reset, the threshold not raised past it. */
  const holding = (pauseAt: number): HivePause | null =>
    held?.reason === 'usage' &&
    held.until !== undefined &&
    Date.parse(held.until) > now().getTime() &&
    (held.percent ?? 0) >= pauseAt
      ? held
      : null;
  const pacing: HivePacing = {
    async hold() {
      const folder = await untrusted();
      if (!folder) {
        distrust = null;
        return pacing.usage();
      }
      if (distrust?.folder !== folder) {
        const { pauseAt } = readPacingConfig(root);
        distrust = {
          reason: 'trust',
          folder,
          pauseAt: pauseAt === false ? PAUSE_AT : pauseAt,
          since: now().toISOString(),
        };
      }
      return distrust;
    },
    untrusted,
    async usage() {
      const { pauseAt } = readPacingConfig(root);
      if (pauseAt === false) {
        held = null;
        return null;
      }
      const holds = holding(pauseAt);
      if (holds) return holds;
      const read = await usage(USAGE_MAX_AGE_MS).catch((error: unknown): ClaudeUsageRead => ({
        subscription: null,
        failed: (error as Error).message,
      }));
      const found = usagePause(read, pauseAt, now().getTime());
      held = found
        ? { ...found, since: held && samePause(held, found) ? held.since : now().toISOString() }
        : null;
      return held;
    },
    current() {
      const { pauseAt } = readPacingConfig(root);
      if (pauseAt === false || !held) return null;
      return held.reason === 'unknown' ? held : holding(pauseAt);
    },
    prime(pauses) {
      const at = now().getTime();
      for (const pause of pauses) {
        if (pause.reason !== 'usage' || !pause.until || Date.parse(pause.until) <= at) continue;
        if (!held?.until || Date.parse(pause.until) > Date.parse(held.until)) held = pause;
      }
    },
    config: () => readPacingConfig(root),
    async writer(thread) {
      let total: number | undefined;
      for (const path of writerTranscripts(thread)) {
        const cost = await costs.of(path);
        if (cost !== undefined) total = (total ?? 0) + cost;
      }
      return total;
    },
  };
  return pacing;
}

/**
 * Claude Code's own count of a session in its transcript (decision 801): the last `cost-state`
 * line's `totalCostUSD`, written at each turn's end and kept through resumes. None without one.
 */
export function costIn(text: string): number | undefined {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] ?? '';
    // Most lines are not counts: parse only those that may be.
    if (!line.includes('"cost-state"')) continue;
    try {
      const value = JSON.parse(line) as { type?: unknown; totalCostUSD?: unknown };
      if (
        value.type === 'cost-state' &&
        typeof value.totalCostUSD === 'number' &&
        Number.isFinite(value.totalCostUSD) &&
        value.totalCostUSD >= 0
      ) {
        return value.totalCostUSD;
      }
    } catch {
      // A line cut by the window: an older one.
    }
  }
  return undefined;
}

/**
 * List prices, $ per million tokens (HV7a, decision 1093): input, output, cache reads; a cache
 * write is 1.25× input for 5 min, 2× for 1 h. The claude-api skill's table of 2026-11-03.
 */
export const PRICES: Readonly<Record<string, readonly [number, number, number]>> = {
  'claude-fable-5-2': [8, 40, 0.2],
  'claude-mythos-5-2': [8, 40, 0.2],
  'claude-fable-5-1': [10, 50, 1],
  'claude-mythos-5-1': [10, 50, 1],
  'claude-fable-5': [10, 50, 1],
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-opus-5': [5, 25, 0.5],
  'claude-opus-4-8': [5, 25, 0.5],
  'claude-opus-4-7': [5, 25, 0.5],
  'claude-opus-4-6': [5, 25, 0.5],
  'claude-sonnet-5-5': [2, 10, 0.1],
  'claude-sonnet-5': [2, 10, 0.2],
  'claude-sonnet-4-6': [3, 15, 0.3],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
  'claude-haiku-4-5': [1, 5, 0.1],
};

/** The dearest prices of the table: a model it does not know (the budget stops early, not late). */
const DEAREST = Object.values(PRICES).reduce((a, b) => (b[1] > a[1] ? b : a));

/** A message's `usage` as Claude Code's transcript has it. */
export interface TranscriptUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
}

const tokens = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * What a message's usage costs at list price (decision 1093). Claude Code's `<synthetic>` lines
 * use nothing; a model the table does not know is priced as its dearest.
 */
export function listPrice(model: string, usage: TranscriptUsage): number {
  const [input, output, read] = PRICES[model] ?? DEAREST;
  const split = usage.cache_creation;
  const hour = tokens(split?.ephemeral_1h_input_tokens);
  const minutes = split
    ? tokens(split.ephemeral_5m_input_tokens)
    : tokens(usage.cache_creation_input_tokens);
  return (
    (tokens(usage.input_tokens) * input +
      tokens(usage.output_tokens) * output +
      tokens(usage.cache_read_input_tokens) * read +
      minutes * input * 1.25 +
      hour * input * 2) /
    1_000_000
  );
}

/** A transcript as read so far: its offset, each message's price, the last count and its place. */
interface SpendRead {
  read: number;
  size: number;
  mtimeMs: number;
  messages: Map<string, number>;
  priced: number;
  /** Claude Code's last `cost-state`, and whether no usage came after it. */
  count?: number;
  newest: boolean;
}

/** Reads whole lines of `path` from `from`: the text and where the next read starts. */
async function linesFrom(path: string, from: number, size: number) {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(size - from);
    await handle.read(buffer, 0, buffer.length, from);
    const end = buffer.lastIndexOf(0x0a) + 1;
    return { text: buffer.subarray(0, end).toString('utf8'), next: from + end };
  } finally {
    await handle.close();
  }
}

/** One line of a transcript into what was read: a count, or an assistant message's usage. */
function readLine(into: SpendRead, line: string): void {
  if (line.includes('"cost-state"')) {
    const count = costIn(line);
    if (count !== undefined) {
      into.count = count;
      into.newest = true;
    }
    return;
  }
  // Most lines are not a message's usage: parse only those that may be.
  if (!line.includes('"usage"') || !line.includes('"assistant"')) return;
  let message: { id?: unknown; model?: unknown; usage?: TranscriptUsage } | undefined;
  try {
    message = (JSON.parse(line) as { type?: unknown; message?: typeof message }).message;
  } catch {
    return;
  }
  if (!message || typeof message.id !== 'string' || !message.usage) return;
  if (typeof message.usage !== 'object') return;
  const model = typeof message.model === 'string' ? message.model : '';
  const price = listPrice(model, message.usage);
  // Claude Code writes a line per content block, each with the message's usage: once.
  into.priced += price - (into.messages.get(message.id) ?? 0);
  into.messages.set(message.id, price);
  into.newest = false;
}

/**
 * Reads transcripts' spend (HV7a, decision 1093), each from where the last read stopped: Claude
 * Code's `cost-state` while it is the newest line with a count; otherwise the transcript at list
 * prices, each message once, with its subagents' transcripts (`<session>/subagents/*.jsonl`),
 * never below an older `cost-state`. Whole lines only; a file shorter than read is read anew.
 */
export function transcriptSpend(): { of(path: string): Promise<number | undefined> } {
  const reads = new Map<string, SpendRead>();
  /** The file read on, or as it was when it did not change or is gone. */
  async function readOn(path: string): Promise<SpendRead | undefined> {
    const before = reads.get(path);
    const file = await stat(path).catch(() => null);
    if (!file) return before;
    if (before && before.mtimeMs === file.mtimeMs && before.size === file.size) return before;
    const kept: SpendRead =
      before && before.read <= file.size
        ? before
        : { read: 0, size: 0, mtimeMs: 0, messages: new Map(), priced: 0, newest: false };
    const { text, next } = await linesFrom(path, kept.read, file.size);
    for (const line of text.split('\n')) if (line) readLine(kept, line);
    kept.read = next;
    kept.size = file.size;
    kept.mtimeMs = file.mtimeMs;
    reads.set(path, kept);
    return kept;
  }
  return {
    async of(path) {
      const main = await readOn(path);
      const folder = join(path.replace(/\.jsonl$/, ''), 'subagents');
      const names = await readdir(folder).catch(() => [] as string[]);
      let subagents = 0;
      let any = main !== undefined && (main.messages.size > 0 || main.count !== undefined);
      for (const name of names.filter((n) => n.endsWith('.jsonl')).sort()) {
        const read = await readOn(join(folder, name));
        if (read && read.messages.size > 0) {
          subagents += read.priced;
          any = true;
        }
      }
      if (!any) return undefined;
      if (main?.newest && main.count !== undefined) return main.count;
      // To a millionth of a dollar: a sum of many prices is not exact.
      const priced = Math.round(((main?.priced ?? 0) + subagents) * 1e6) / 1e6;
      return Math.max(main?.count ?? 0, priced);
    },
  };
}

/**
 * The writer's transcripts, as its hooks named them in the workspace's thread: each absolute
 * `.jsonl` path once, in order (a thread is a file in the repository: it names nothing else). A
 * conversation gone on in a copy (`fork`) counts there alone (decision 1363): the copy's transcript
 * repeats what it was copied from, and its count holds that session's; one that went on itself
 * afterwards counts too.
 */
export function writerTranscripts(thread: readonly ThreadEntry[]): string[] {
  const paths: string[] = [];
  let last: string | undefined;
  for (const entry of thread) {
    if (entry.kind !== 'start' && entry.kind !== 'prompt') continue;
    const path = entry.transcript;
    if (!path || !isAbsolute(path) || !path.endsWith('.jsonl')) continue;
    if (entry.kind === 'start' && entry.source === 'fork' && last && last !== path) {
      paths.splice(paths.indexOf(last), 1);
    }
    if (!paths.includes(path)) paths.push(path);
    last = path;
  }
  return paths;
}

/** Dollars to the cent: what a sum of floating counts shows and is compared at. */
const cents = (dollars: number) => Math.round(dollars * 100) / 100;

/** What a workspace spent (decision 801): its writer, if read, and its reviews with a cost. */
export function spendOf(
  record: { reviews: readonly Pick<HiveReview, 'cost'>[] },
  writer: number | undefined,
  budget: number | null,
): HiveSpend {
  const costs = record.reviews.flatMap((r) => (r.cost === undefined ? [] : [r.cost]));
  const reviews = cents(costs.reduce((sum, cost) => sum + cost, 0));
  return {
    ...(writer !== undefined ? { writer: cents(writer) } : {}),
    reviews,
    reviewed: costs.length,
    total: cents((writer ?? 0) + reviews),
    ...(budget !== null ? { budget } : {}),
  };
}

/** Settings' pacing (HV5): `GET`/`POST /api/hive/pacing`. */
export interface HivePacingService {
  read(): Promise<HivePacingSetting>;
  set(change: HivePacingChange): Promise<HivePacingSetting>;
}

/**
 * The pacing of the project at `root` as Settings shows it: the threshold, the budget, the rounds,
 * the restarts, whether usage is read at all (`read`: false with `SYMBIOTE_USAGE=off`), and the
 * gate's pause now.
 */
export function hivePacingService(
  root: string,
  pacing: Pick<HivePacing, 'current'>,
  { read: reading }: { read: boolean },
): HivePacingService {
  const read = (): Promise<HivePacingSetting> => {
    const pause = reading ? pacing.current() : null;
    return Promise.resolve({
      ...readPacingConfig(root),
      read: reading,
      ...(pause ? { pause } : {}),
    });
  };
  return {
    read,
    async set(change) {
      await setPacing(root, change);
      return read();
    },
  };
}

/** A total by Claude Code's count (decision 856) and its time. */
export interface TimedCost {
  at: string;
  total: number;
}

/** A line's `"timestamp"`, read without parsing the line: most lines are long messages. */
const TIMESTAMP = /"timestamp":"([^"]+)"/;

/**
 * A transcript's `cost-state` totals (V91, decision 856), each timed by the nearest line before it
 * with a `timestamp`: Claude Code writes the total at a turn's end, after the turn's last line
 * (`turn_duration` for 41 of 63 on this repository's Hive writers). One with no time before it is
 * left out. `before`: the time the text's first line follows, when it is read on from an offset.
 */
export function costPointsIn(text: string, before?: string): TimedCost[] {
  const points: TimedCost[] = [];
  let last = before;
  for (const line of text.split('\n')) {
    if (line.includes('"cost-state"')) {
      const total = costIn(line);
      if (total !== undefined && last !== undefined) points.push({ at: last, total });
      continue;
    }
    const at = TIMESTAMP.exec(line)?.[1];
    if (at && Number.isFinite(Date.parse(at))) last = at;
  }
  return points;
}

/**
 * Reads transcripts' timed totals (V91), each from where the last read ended: a transcript only
 * grows. Its whole lines are read; a line still being written waits for the next read.
 */
export function transcriptPoints(): { of(path: string): Promise<TimedCost[]> } {
  const reads = new Map<
    string,
    { read: number; mtimeMs: number; last?: string; points: TimedCost[] }
  >();
  return {
    async of(path) {
      const before = reads.get(path);
      const file = await stat(path).catch(() => null);
      if (!file) return before?.points ?? [];
      if (before && before.mtimeMs === file.mtimeMs && before.read <= file.size)
        return before.points;
      // Shorter than read: written anew; read it whole.
      const from = before && before.read <= file.size ? before.read : 0;
      const handle = await open(path, 'r');
      try {
        const buffer = Buffer.alloc(file.size - from);
        await handle.read(buffer, 0, buffer.length, from);
        const end = buffer.lastIndexOf(0x0a) + 1;
        const text = buffer.subarray(0, end).toString('utf8');
        const kept = from === 0 ? undefined : before;
        const points = [...(kept?.points ?? []), ...costPointsIn(text, kept?.last)];
        let last = kept?.last;
        for (const line of text.split('\n')) {
          const at = TIMESTAMP.exec(line)?.[1];
          if (at && !line.includes('"cost-state"') && Number.isFinite(Date.parse(at))) last = at;
        }
        reads.set(path, {
          read: from + end,
          mtimeMs: file.mtimeMs,
          ...(last ? { last } : {}),
          points,
        });
        return points;
      } finally {
        await handle.close();
      }
    },
  };
}
