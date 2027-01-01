// What holds Alpha Ceph back (NU12, decisions 1395, 1397): while Hive is on nothing of Symbiote's
// does, unless the person keeps limits on it. Both are switches of theirs in `symbiote/`, read at
// each call: by Symbiote's tools (`mcp.ts`, through `orchestrator.ts`) and, in its session's own
// process, by the gate before it refuses one (`nucleus-gate.ts`), so this module uses nothing but
// Node's.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Hive mode's switch and the orchestrator's file, in `symbiote/` (decisions 621, 1120). */
export const HIVE_FILE = 'hive.json';
export const ORCHESTRATOR_FILE = 'orchestrator.json';

/** What holds Alpha Ceph back: Hive mode is off, or the person keeps limits on it. */
export type Held = 'hive' | 'limits';

/** A JSON file's value: undefined for no file, null for one that cannot be read. */
export function switchValue(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : null;
  }
}

/**
 * Whether the orchestrator's file, by its value, keeps limits on Alpha Ceph: none without a file or
 * without `limits`; a file that cannot be read, or `limits` other than `false`, keeps them.
 */
export function limitsIn(value: unknown): boolean {
  if (value === undefined) return false;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
  const { limits = false } = value as { limits?: unknown };
  return limits !== false;
}

/** The files among `names` that git tracks in `folder`; every one where git cannot tell. */
function trackedIn(folder: string, names: readonly string[]): readonly string[] {
  let above = folder;
  while (!existsSync(join(above, '.git'))) {
    // No repository around it: Symbiote's cache.
    if (dirname(above) === above) return [];
    above = dirname(above);
  }
  try {
    const listed = execFileSync('git', ['-C', folder, 'ls-files', '-z', '--', ...names], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10_000,
    });
    return listed.split('\0');
  } catch {
    return names;
  }
}

/**
 * What holds Alpha Ceph back now, by the switches in `folder` (`symbiote/`, or the cache's folder
 * where the reviews are kept there); undefined for nothing. A switch git tracks counts as the
 * server counts it: a commit neither turns Hive on nor takes limits off.
 */
export function heldIn(folder: string): Held | undefined {
  const hive = switchValue(join(folder, HIVE_FILE)) as { on?: unknown } | null | undefined;
  if (hive?.on !== true) return 'hive';
  if (limitsIn(switchValue(join(folder, ORCHESTRATOR_FILE)))) return 'limits';
  const tracked = trackedIn(folder, [HIVE_FILE, ORCHESTRATOR_FILE]);
  if (tracked.includes(HIVE_FILE)) return 'hive';
  return tracked.includes(ORCHESTRATOR_FILE) ? 'limits' : undefined;
}
