// A lock by a process's number in a file: one Symbiote process at a time merges in a repository
// (V26a), and one breaks a change's code on a machine (V120).
import { mkdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface PidLock {
  /** The way to let go of it; null when another process holds it. */
  take: () => Promise<(() => Promise<void>) | null>;
  /** Whether a live process other than this one holds it. */
  elsewhere: () => Promise<boolean>;
}

/**
 * The lock kept in `file`. With `staleMs` its holder touches it while it lives, and one untouched for
 * so long is free: after a restart of the machine its number may be any other program's.
 */
export function pidLock(file: string, { staleMs }: { staleMs?: number } = {}): PidLock {
  async function take(): Promise<(() => Promise<void>) | null> {
    await mkdir(dirname(file), { recursive: true });
    try {
      await writeFile(file, `${process.pid}\n`, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (await elsewhere()) return null;
      await rm(file, { force: true });
      return take();
    }
    const touch = () => utimes(file, new Date(), new Date()).catch(() => undefined);
    const timer = staleMs === undefined ? undefined : setInterval(() => void touch(), staleMs / 4);
    timer?.unref();
    return () => {
      clearInterval(timer);
      return rm(file, { force: true });
    };
  }

  async function elsewhere(): Promise<boolean> {
    const pid = Number((await readFile(file, 'utf8').catch(() => '')).trim());
    if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) return false;
    if (staleMs !== undefined) {
      const touched = (await stat(file).catch(() => undefined))?.mtimeMs ?? 0;
      if (Date.now() - touched > staleMs) return false;
    }
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'EPERM';
    }
  }

  return { take, elsewhere };
}
