// `symbiote view`'s checks of this repository's changes (V120d): the service over its settings, its
// sandbox, its store, and what else runs a check here.
import { join } from 'node:path';
import type { GitRepo, MergeEntry } from '@symbiote/core';
import type { Logger } from '@symbiote/log';
import { pairKey, type Pair } from './diffs.js';
import { readHives } from './hive-record.js';
import { mergeQueue } from './merge-queue.js';
import { readPrompts } from './prompts.js';
import { readReview, reviewPath, reviewPlace } from './reviews.js';
import { agentFirst } from './to-check-agent.js';
import { findSandbox } from './to-check-sandbox.js';
import { whyNotChecked } from './to-check-read.js';
import { checkRunner } from './to-check-runner.js';
import { toCheckService, type ToCheckService } from './to-check-service.js';
import {
  readReviewConfig,
  toCheckSettingService,
  type ToCheckSettingService,
} from './to-check-setting.js';
import { toCheckStore } from './to-check-store.js';
import type { Workspaces } from './workspace-context.js';

type Env = Readonly<Record<string, string | undefined>>;

/** The merge's states in which its check or its agent runs. */
const MERGING = new Set<MergeEntry['state']>(['merging', 'resolving', 'checking']);

export function repositoryChecks(
  repo: GitRepo,
  cacheDir: string,
  {
    command,
    cwd,
    env,
    hive,
    workspaces,
    log,
  }: {
    /** The CLI: node and its script. */
    command: readonly string[];
    cwd: string;
    env: Env;
    /** Whether Hive mode is on. */
    hive: () => Promise<boolean>;
    /** Made after the checks are, which they read: asked for when one is needed. */
    workspaces: () => Pick<Workspaces, 'summaryOf' | 'thread' | 'reply'>;
    log: Logger;
  },
): { service: ToCheckService; setting: ToCheckSettingService } {
  const stateDir = join(cacheDir, 'state', repo.id);

  /** Why nothing is checked on this machine: asked again until it can be. */
  let able = false;
  const machine = async (): Promise<string | null> => {
    if (able) return null;
    const found = await findSandbox(env);
    if ('why' in found) return found.why;
    able = true;
    return null;
  };

  /** What git says of a pair never changes; what the project leaves out may. */
  const pairs = new Map<string, Promise<string | null>>();
  const unable = async (pair: Pair): Promise<string | null> => {
    const missing = await machine();
    if (missing !== null) return missing;
    const key = [pairKey(pair), ...readReviewConfig(repo.root).skip].join('\n');
    let why = pairs.get(key);
    if (!why) {
      why = whyNotChecked(repo, pair.base, pair.head);
      pairs.set(key, why);
      why.catch(() => pairs.delete(key));
    }
    return why;
  };

  const store = toCheckStore(stateDir);
  const service = toCheckService({
    store,
    agent: agentFirst({
      folder: join(store.folder, 'asked'),
      on: () => readReviewConfig(repo.root).agentFirst,
      prompt: () => readPrompts(repo.root).text['check.tests'],
      workspaces,
      async review(branch) {
        const { dir, reviewer } = await reviewPlace(repo, cacheDir);
        return readReview(reviewPath(dir, branch, reviewer));
      },
      log,
    }),
    run: checkRunner({ command, cwd, env }),
    byItself: () => readReviewConfig(repo.root).check,
    unable,
    async busy() {
      const merges = await mergeQueue(stateDir).read();
      if (merges.some((entry) => MERGING.has(entry.state))) return true;
      if (!(await hive())) return false;
      const hives = await readHives(await reviewPlace(repo, cacheDir));
      return hives.some((record) => record.step === 'checking' || record.step === 'reviewing');
    },
    log,
  });
  return { service, setting: toCheckSettingService(repo.root, machine) };
}
