// What a project says of its changes' checks (V120d, decision 1311): `review.check` and
// `review.agentFirst` in `symbiote/config.json`, on unless `false`, and their switches in Settings;
// and `review.skip`, what is not checked: throwaway code that nobody writes a test for.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ToCheckSetting, ToCheckSettingChange } from '@symbiote/core';
import { writeConfig } from './config-write.js';
import { CONFIG_FILES } from './plugins.js';

export interface ReviewConfig extends Pick<ToCheckSetting, 'check' | 'agentFirst'> {
  /** Patterns as `.symbioteignore`'s. */
  skip: string[];
}

/** The `review` section of the config file in `root`; a file that is not JSON says nothing. */
export function readReviewConfig(root: string): ReviewConfig {
  const file = CONFIG_FILES.find((name) => existsSync(join(root, name)));
  let review: { check?: unknown; agentFirst?: unknown; skip?: unknown } = {};
  try {
    const value = JSON.parse(readFileSync(join(root, file ?? ''), 'utf8')) as { review?: unknown };
    if (value.review && typeof value.review === 'object') review = value.review;
  } catch {
    // None, or not JSON: Settings' own pages say so.
  }
  const skip = Array.isArray(review.skip) ? (review.skip as unknown[]) : [];
  return {
    check: review.check !== false,
    agentFirst: review.agentFirst !== false,
    skip: skip.filter((pattern) => typeof pattern === 'string'),
  };
}

/** `/api/settings/to-check`: read, and set. */
export interface ToCheckSettingService {
  read(): Promise<ToCheckSetting>;
  set(change: ToCheckSettingChange): Promise<ToCheckSetting>;
}

/** The switches of the project at `root`; `why`: what this machine lacks for a check. */
export function toCheckSettingService(
  root: string,
  why: () => Promise<string | null>,
): ToCheckSettingService {
  const read = async (): Promise<ToCheckSetting> => {
    const missing = await why();
    const { check, agentFirst } = readReviewConfig(root);
    return { check, agentFirst, ...(missing === null ? {} : { why: missing }) };
  };
  return {
    read,
    async set(change) {
      // On is how it is without a word: only an off is written down.
      for (const name of ['check', 'agentFirst'] as const) {
        const on = change[name];
        if (on !== undefined) await writeConfig(root, ['review', name], on ? undefined : false);
      }
      return read();
    },
  };
}
