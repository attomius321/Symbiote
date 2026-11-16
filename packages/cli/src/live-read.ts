// The reads behind Live's wires (V112a, decision 1145): `/api/events`'s `hive` part, read on each
// trigger of the records it is made of (decision 1148). Hive's records and the workspaces' are
// parsed again only when their size or time changed; an event file is read only when it was
// written in the last minute, the only lines a wire comes from. What it reads goes to
// `liveWires`, which is pure.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type {
  HivePacingSetting,
  IssueQueueAnswer,
  LiveHive,
  MergeEntry,
  UsageSubscription,
} from '@symbiote/core';
import { parseHive, type HiveFile } from './hive-record.js';
import { liveWires, WIRE_MS, type LiveGroupInput, type LiveLine } from './live-wires.js';
import { readWorkspace, workspacePath, type WorkspaceFile } from './workspace-record.js';

export interface LiveReadOptions {
  /** The records' folder: `symbiote/`, or the cache's (`reviewPlace`). */
  folder: () => Promise<string>;
  /** Hive mode is on. */
  on: () => Promise<boolean>;
  /** The merge queue's entries, as its file holds them. */
  merges: () => Promise<MergeEntry[]>;
  /** The label watch's setting (HV13a). */
  watch: () => { on: boolean; every: number };
  /** The issue queue as `GET /api/issues/queue` answers it; asked only with the watch on. */
  queue?: () => Promise<IssueQueueAnswer>;
  /** Hive's limits as `GET /api/hive/pacing` answers them. */
  pacing: () => Promise<HivePacingSetting>;
  /** Claude's usage as last read, never read for this (decision 1151). */
  usage?: () => UsageSubscription | undefined;
  now?: () => number;
}

export interface LiveService {
  read(): Promise<LiveHive>;
}

/** A file's parse, made again only once its size or time changed; null when it is not there. */
function kept<T>(parse: (text: string) => T) {
  const files = new Map<string, { size: number; mtimeMs: number; value: T }>();
  return async (path: string, size: number, mtimeMs: number): Promise<T | null> => {
    const known = files.get(path);
    if (known && known.size === size && known.mtimeMs === mtimeMs) return known.value;
    const text = await readFile(path, 'utf8').catch(() => null);
    if (text === null) return null;
    const value = parse(text);
    files.set(path, { size, mtimeMs, value });
    return value;
  };
}

/** A file's size and time; null when it is not there. */
const statOf = (path: string) =>
  stat(path).then(
    (s) => (s.isFile() ? { size: s.size, mtimeMs: s.mtimeMs } : null),
    () => null,
  );

/** One JSON object a line, as Hive (`kind`) and the issues (`event`) append them. */
export function linesOf(text: string, kindKey: 'kind' | 'event'): LiveLine[] {
  const lines: LiveLine[] = [];
  for (const row of text.split('\n')) {
    if (!row) continue;
    let value: unknown;
    try {
      value = JSON.parse(row);
    } catch {
      continue;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const { at, [kindKey]: kind, ...data } = value as Record<string, unknown>;
    if (typeof at !== 'string' || typeof kind !== 'string' || Number.isNaN(Date.parse(at)))
      continue;
    lines.push({ at, kind, data });
  }
  return lines;
}

/** The label watch's last read (`issues/watch.json`, HV13a): its time. */
function watchedAt(text: string): string | undefined {
  try {
    const at = (JSON.parse(text) as { at?: unknown } | null)?.at;
    return typeof at === 'string' ? at : undefined;
  } catch {
    return undefined;
  }
}

/** In a record's own folder, its checks' and reviews' logs and its rounds' kept tests. */
const BESIDE_RECORD = /^(logs|r\d+)$/;

/**
 * Hive's records under `dir` (`<branch>.json`), by their path in it. A record's logs and kept
 * tests (`<branch>/logs/`, `<branch>/r<n>/`) are not walked: they made a recursive listing two
 * thirds of a read (4 of 6 ms on this repository's 14 records). The rest of its folder is: a
 * record outlives its branch, and a later branch's name may be inside it (`spike`, `spike/x`).
 */
async function recordNames(dir: string, prefix = '', ofRecord = false): Promise<string[]> {
  const entries = await readdir(join(dir, prefix), { withFileTypes: true }).catch(() => []);
  const files = new Set(entries.filter((e) => e.isFile()).map((e) => e.name));
  const nested = await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !(ofRecord && BESIDE_RECORD.test(e.name)))
      .map((e) => recordNames(dir, join(prefix, e.name), files.has(`${e.name}.json`))),
  );
  return [
    ...[...files].filter((name) => name.endsWith('.json')).map((name) => join(prefix, name)),
    ...nested.flat(),
  ];
}

/** The `hive` part's read. */
export function liveService(o: LiveReadOptions): LiveService {
  const now = o.now ?? Date.now;
  const records = kept((text): HiveFile | null => {
    try {
      return parseHive(JSON.parse(text));
    } catch {
      return null;
    }
  });
  /** Each workspace's issue and who started it: set at its start, so read once it is found. */
  const starts = new Map<string, Pick<LiveGroupInput, 'issue' | 'via'>>();
  const hiveLines = kept((text) => linesOf(text, 'kind'));
  const issueLines = kept((text) => linesOf(text, 'event'));
  const watchRead = kept(watchedAt);

  async function startOf(
    folder: string,
    branch: string,
  ): Promise<Pick<LiveGroupInput, 'issue' | 'via'>> {
    const known = starts.get(branch);
    if (known) return known;
    let workspace: WorkspaceFile | null = null;
    try {
      workspace = await readWorkspace(workspacePath(join(folder, 'workspaces'), branch));
    } catch {
      // Not a branch's name.
    }
    if (!workspace) return {};
    const start = {
      ...(workspace.issue ? { issue: workspace.issue.number } : {}),
      ...(workspace.via ? { via: workspace.via } : {}),
    };
    starts.set(branch, start);
    return start;
  }

  async function groups(folder: string, since: number): Promise<LiveGroupInput[]> {
    const dir = join(folder, 'hive');
    const read = await Promise.all(
      (await recordNames(dir)).map(async (name): Promise<LiveGroupInput | null> => {
        const path = join(dir, name);
        const file = await statOf(path);
        if (!file) return null;
        const record = await records(path, file.size, file.mtimeMs);
        // The file must be its branch's, as `readHives` has it.
        if (!record) return null;
        try {
          if (relative(dir, workspacePath(dir, record.branch)) !== name) return null;
        } catch {
          return null;
        }
        const eventsPath = `${path.slice(0, -'.json'.length)}.jsonl`;
        const events = await statOf(eventsPath);
        const lines =
          events && events.mtimeMs >= since
            ? ((await hiveLines(eventsPath, events.size, events.mtimeMs)) ?? [])
            : [];
        return { record, events: lines, ...(await startOf(folder, record.branch)) };
      }),
    );
    return read.filter((group): group is LiveGroupInput => group !== null);
  }

  async function issues(folder: string, since: number) {
    const dir = join(folder, 'issues');
    const names = await readdir(dir).catch(() => [] as string[]);
    const read = await Promise.all(
      names.map(async (name) => {
        const number = /^([1-9]\d{0,9})\.jsonl$/.exec(name)?.[1];
        if (!number) return null;
        const path = join(dir, name);
        const file = await statOf(path);
        if (!file || file.mtimeMs < since) return null;
        const events = await issueLines(path, file.size, file.mtimeMs);
        return events ? { number: Number(number), events } : null;
      }),
    );
    return read.filter((issue): issue is { number: number; events: LiveLine[] } => issue !== null);
  }

  return {
    async read() {
      const at = now();
      // A file's time is a tick behind on some systems: a second more than the window.
      const since = at - WIRE_MS - 1_000;
      const folder = await o.folder();
      const watch = o.watch();
      const watchPath = join(folder, 'issues', 'watch.json');
      const watchFile = watch.on ? await statOf(watchPath) : null;
      const [on, inGroups, inIssues, merges, queue, pacing, watched] = await Promise.all([
        o.on().catch(() => false),
        groups(folder, since),
        issues(folder, since),
        o.merges().catch(() => [] as MergeEntry[]),
        watch.on && o.queue ? o.queue().catch(() => null) : Promise.resolve(null),
        o.pacing(),
        watchFile ? watchRead(watchPath, watchFile.size, watchFile.mtimeMs) : Promise.resolve(null),
      ]);
      const usage = o.usage?.();
      return liveWires(
        {
          on,
          groups: inGroups,
          issues: inIssues,
          merges,
          watch: { on: watch.on, every: watch.every, ...(watched ? { at: watched } : {}) },
          queue,
          limits: { ...pacing, ...(usage ? { usage } : {}) },
        },
        at,
      );
    },
  };
}
