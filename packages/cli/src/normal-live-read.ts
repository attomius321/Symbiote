// The reads behind normal mode's Live wires (V117b, decision 1230): `/api/events`'s `normal` part,
// read on each trigger of the records it is made of. The open workspaces' records, their threads'
// tails, their reviews and Nucleus's activity's tail are parsed again only when their size or time
// changed; an activity file is only stat'ed, its time the newest call (decision 1234). What it
// reads goes to `normalWires`, which is pure. Apart from Hive's read (`live-read.ts`): its few
// helpers are its own, so that neither imports the other (`live-modes.test.ts`).
import { readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { MergeEntry, NormalLive, NucleusActivityLine, ThreadEntry } from '@symbiote/core';
import { normalWires, type NormalGroupInput } from './normal-live-wires.js';
import { readNucleusActivity, NUCLEUS_ACTIVITY } from './nucleus-activity.js';
import { readReview } from './reviews.js';
import { activityPath, readThreadEnd, threadPath } from './thread.js';
import { readWorkspace, workspacePath, type WorkspaceFile } from './workspace-record.js';

/**
 * How much of Nucleus's activity is read: a Confirm waits ten minutes at most, a message stays
 * two. 256 KB held 55 minutes to 4 days of this repository's lines on 19 November.
 */
export const NUCLEUS_TAIL = 256 * 1024;

export interface NormalLiveReadOptions {
  /** The records' folder: `symbiote/`, or the cache's (`reviewPlace`). */
  folder: () => Promise<string>;
  /** The merge queue's entries, as its file holds them. */
  merges: () => Promise<MergeEntry[]>;
  now?: () => number;
}

export interface NormalLiveService {
  read(): Promise<NormalLive>;
}

/** A file's size and time; null when it is not there. */
const statOf = (path: string) =>
  stat(path).then(
    (s) => (s.isFile() ? { size: s.size, mtimeMs: s.mtimeMs } : null),
    () => null,
  );

/** A file's read, made again only once its size or time changed; null when it is not there. */
function kept<T>(load: (path: string) => Promise<T>) {
  const files = new Map<string, { size: number; mtimeMs: number; value: T }>();
  return async (path: string): Promise<T | null> => {
    const file = await statOf(path);
    if (!file) {
      files.delete(path);
      return null;
    }
    const known = files.get(path);
    if (known && known.size === file.size && known.mtimeMs === file.mtimeMs) return known.value;
    const value = await load(path);
    files.set(path, { ...file, value });
    return value;
  };
}

/** The `normal` part's read. */
export function normalLiveService(o: NormalLiveReadOptions): NormalLiveService {
  const now = o.now ?? Date.now;
  const records = kept(readWorkspace);
  const reviews = kept(readReview);
  /** Each thread's tail by its path; the folder rides along, `readThreadEnd` takes it. */
  const threads = new Map<string, ReturnType<typeof kept<ThreadEntry[]>>>();
  const threadOf = (folder: string, branch: string) => {
    const path = threadPath(folder, branch);
    let read = threads.get(path);
    if (!read) {
      read = kept(() => readThreadEnd(folder, branch));
      threads.set(path, read);
    }
    return read(path);
  };
  const nucleus = kept(async (path: string) => {
    const folder = path.slice(0, -NUCLEUS_ACTIVITY.length - 1);
    return (await readNucleusActivity(folder, NUCLEUS_TAIL)).lines;
  });

  /** The open workspaces' records: not finished, not Hive's; a file not its branch's left out. */
  async function openRecords(folder: string): Promise<WorkspaceFile[]> {
    const dir = join(folder, 'workspaces');
    const files = await readdir(dir, { recursive: true }).catch(() => [] as string[]);
    const read = await Promise.all(
      files
        .filter((file) => file.endsWith('.json'))
        .map(async (file) => {
          const record = await records(join(dir, file));
          if (!record || record.finished || record.hive) return null;
          try {
            return relative(dir, workspacePath(dir, record.branch)) === file ? record : null;
          } catch {
            return null;
          }
        }),
    );
    return read.filter((record): record is WorkspaceFile => record !== null);
  }

  /** A workspace's verdicts, from each reviewer's file in its folder (not a later branch's). */
  async function verdictsOf(folder: string, branch: string) {
    const dir = join(folder, 'reviews', ...branch.split('/'));
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    const files = await Promise.all(
      entries
        .filter((e) => e.isFile() && e.name.endsWith('.json'))
        .map((e) => reviews(join(dir, e.name))),
    );
    return files.flatMap((file) => (file && file.branch === branch ? file.verdicts : []));
  }

  async function group(folder: string, record: WorkspaceFile): Promise<NormalGroupInput> {
    const { branch } = record;
    const [thread, verdicts, activity] = await Promise.all([
      threadOf(folder, branch),
      verdictsOf(folder, branch),
      statOf(activityPath(folder, branch)),
    ]);
    return {
      record,
      thread: thread ?? [],
      verdicts,
      ...(activity ? { lastCall: new Date(activity.mtimeMs).toISOString() } : {}),
    };
  }

  return {
    async read() {
      const at = now();
      const folder = await o.folder();
      const [open, lines, merges] = await Promise.all([
        openRecords(folder),
        nucleus(join(folder, NUCLEUS_ACTIVITY)),
        o.merges().catch(() => [] as MergeEntry[]),
      ]);
      const groups = await Promise.all(open.map((record) => group(folder, record)));
      return normalWires({ groups, nucleus: lines ?? ([] as NucleusActivityLine[]), merges }, at);
    },
  };
}
