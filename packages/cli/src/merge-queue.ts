// The merger's queue (V26a): a repository's merges in Symbiote's cache (`merges.json`), changed
// one write at a time in a process, and the pid lock by which one Symbiote process merges.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MergeEntry } from '@symbiote/core';
import { writeFileWhole } from './file-write.js';
import { pidLock } from './pid-lock.js';

/** The queue of merges kept in `stateDir`, and its lock. */
export function mergeQueue(stateDir: string) {
  const queueFile = join(stateDir, 'merges.json');
  const lockFile = join(stateDir, 'merges.lock');
  const { take: lock, elsewhere: lockedElsewhere } = pidLock(lockFile);

  async function read(): Promise<MergeEntry[]> {
    try {
      const value = JSON.parse(await readFile(queueFile, 'utf8')) as { merges?: unknown };
      return Array.isArray(value.merges) ? (value.merges as MergeEntry[]) : [];
    } catch {
      return [];
    }
  }

  /** One change to the queue file at a time in this process. */
  let writing: Promise<unknown> = Promise.resolve();
  function change<T>(task: (merges: MergeEntry[]) => T | Promise<T>): Promise<T> {
    const next = writing.then(async () => {
      const merges = await read();
      const result = await task(merges);
      await writeFileWhole(queueFile, `${JSON.stringify({ merges }, null, 2)}\n`);
      return result;
    });
    writing = next.catch(() => undefined);
    return next;
  }

  /** Resolves once the changes asked for so far are written. */
  const written = () => writing;

  return { lockFile, read, change, written, lock, lockedElsewhere };
}
