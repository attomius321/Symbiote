// Deletes a folder that programs wrote in, whatever they left there.
import { chmod, lstat, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Deletes a folder, also what a test made unreadable in it. All of it is unlocked first: an `rm` that
 * fails at one folder is still deleting the others when it says so, and would meet what is made anew
 * at the same path.
 */
export async function clearFolder(folder: string): Promise<void> {
  await unlockFolder(folder);
  // One that has just ended may still have written a last file.
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

/** Makes every folder in it one that can be read and emptied, but for those of these names. */
export async function unlockFolder(folder: string, but: readonly string[] = []): Promise<void> {
  // Never what a link leads to.
  const isFolder = await lstat(folder).then(
    (entry) => entry.isDirectory(),
    () => false,
  );
  if (isFolder) await unlock(folder, but);
}

async function unlock(folder: string, but: readonly string[]): Promise<void> {
  try {
    await chmod(folder, 0o700);
    const entries = await readdir(folder, { withFileTypes: true });
    const inner = entries.filter((entry) => entry.isDirectory() && !but.includes(entry.name));
    await Promise.all(inner.map((entry) => unlock(join(folder, entry.name), but)));
  } catch {
    // It is gone, or not the person's: what needs it unlocked will say so.
  }
}
