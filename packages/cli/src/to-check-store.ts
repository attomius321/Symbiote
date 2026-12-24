// The changes' checks as Symbiote keeps them (V120): an answer for each pair of commits, in its
// cache, so that a review opened again, or after a restart, has it at once.
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToCheckAnswer } from '@symbiote/core';
import { writeFileWhole } from './file-write.js';

/** Another shape of answer has another number: an older one is asked for again. */
const VERSION = 1;

/** An answer as it is kept; one under way with the process that is at it. */
export type KeptAnswer = ToCheckAnswer & { pid?: number };

export interface ToCheckStore {
  /** The folder they are in. */
  folder: string;
  read(base: string, head: string): Promise<KeptAnswer | null>;
  write(base: string, head: string, answer: KeptAnswer): Promise<void>;
  remove(base: string, head: string): Promise<void>;
}

/** The answers kept in a repository's state folder, `most` of them, the newest. */
export function toCheckStore(stateDir: string, { most = 200 } = {}): ToCheckStore {
  const folder = join(stateDir, 'to-check');
  const isSha = (sha: string) => /^[0-9a-f]{40,64}$/.test(sha);
  const fileOf = (base: string, head: string) =>
    isSha(base) && isSha(head) ? join(folder, `${base}..${head}.json`) : null;

  return {
    folder,
    read: async (base, head) => {
      const file = fileOf(base, head);
      if (!file) return null;
      try {
        const kept = JSON.parse(await readFile(file, 'utf8')) as {
          version?: number;
          answer: KeptAnswer;
        };
        return kept.version === VERSION ? kept.answer : null;
      } catch {
        return null;
      }
    },
    write: async (base, head, answer) => {
      const file = fileOf(base, head);
      if (!file) return;
      await writeFileWhole(file, `${JSON.stringify({ version: VERSION, answer })}\n`);
      const names = (await readdir(folder)).filter((name) => name.endsWith('.json'));
      if (names.length <= most) return;
      const ages = await Promise.all(
        names.map(async (name) => ({
          name,
          at: (await stat(join(folder, name)).catch(() => undefined))?.mtimeMs ?? 0,
        })),
      );
      const old = ages.sort((a, b) => b.at - a.at).slice(most);
      await Promise.all(old.map(({ name }) => rm(join(folder, name), { force: true })));
    },
    remove: async (base, head) => {
      const file = fileOf(base, head);
      if (file) await rm(file, { force: true });
    },
  };
}
