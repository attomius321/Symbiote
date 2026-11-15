// Claude Code's trust of a folder (HV7a, decisions 1097, 1098), read without writing anything of
// the person's: `projects[<folder>].hasTrustDialogAccepted` in its config file. Trust is keyed by
// the repository's main checkout (a worktree has no entry and starts there); a trusted parent
// folder does not count. `claude --bg` in a folder not trusted is refused ("Workspace not
// trusted"), so Hive says it, and holds its writers' starts, before any writer starts.
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Claude Code's config file: `.claude.json` in `CLAUDE_CONFIG_DIR`, else in the home folder. */
export function claudeConfigFile(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  const dir = env.CLAUDE_CONFIG_DIR?.trim();
  return join(dir || home, '.claude.json');
}

/** What the config's text says of `folders`: trusted when one of them is; unknown when unread. */
export function trustIn(
  text: string,
  folders: readonly string[],
): 'trusted' | 'untrusted' | 'unknown' {
  let projects: unknown;
  try {
    projects = (JSON.parse(text) as { projects?: unknown } | null)?.projects;
  } catch {
    return 'unknown';
  }
  if (!projects || typeof projects !== 'object' || Array.isArray(projects)) return 'unknown';
  const entries = projects as Record<string, { hasTrustDialogAccepted?: unknown } | undefined>;
  return folders.some((folder) => entries[folder]?.hasTrustDialogAccepted === true)
    ? 'trusted'
    : 'untrusted';
}

/** Claude Code's trust of a repository's folders, as Hive's gate asks it. */
export interface ClaudeTrust {
  /** The folder Claude Code does not trust (the first given); null when trusted or not known. */
  untrusted(): Promise<string | null>;
}

/**
 * The trust of `folders` (the main checkout first) in `file`, read again when its size or time
 * changed. No file is unknown, which holds nothing (the e2e suite's fake Claude Code has none); a
 * file cut while Claude Code rewrites it keeps the answer read before.
 */
export function claudeTrust({
  file,
  folders,
}: {
  file: string;
  folders: readonly string[];
}): ClaudeTrust {
  let last: { size: number; mtimeMs: number; answer: 'trusted' | 'untrusted' | 'unknown' } | null =
    null;
  return {
    async untrusted() {
      const seen = await stat(file).catch(() => null);
      if (!seen) {
        last = null;
        return null;
      }
      if (!last || last.size !== seen.size || last.mtimeMs !== seen.mtimeMs) {
        const text = await readFile(file, 'utf8').catch(() => null);
        const read = text === null ? 'unknown' : trustIn(text, folders);
        const answer = read === 'unknown' && last ? last.answer : read;
        last = { size: seen.size, mtimeMs: seen.mtimeMs, answer };
      }
      return last.answer === 'untrusted' ? (folders[0] ?? null) : null;
    },
  };
}
