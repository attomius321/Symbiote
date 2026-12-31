// Deletes a folder that programs wrote in, whatever they left there.
import { chmodSync, readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';

/** Deletes a folder, also what a test made unreadable in it. */
export async function clearFolder(folder: string): Promise<void> {
  // One that has just ended may still have written a last file.
  const options = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
  try {
    await rm(folder, options);
  } catch {
    unlockFolder(folder);
    await rm(folder, options);
  }
}

/** Makes every folder in it one that can be read and emptied, but for those of these names. */
export function unlockFolder(folder: string, but: readonly string[] = []): void {
  chmodSync(folder, 0o700);
  for (const entry of readdirSync(folder, { withFileTypes: true }))
    if (entry.isDirectory() && !but.includes(entry.name))
      unlockFolder(join(folder, entry.name), but);
}
