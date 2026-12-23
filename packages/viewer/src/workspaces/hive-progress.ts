// A Hive workspace's Progress in the inspector (V119; V93's pipeline card, decision 884): each step's
// words from what Hive recorded — the commits, which command of the check runs, the check's time, the
// reviewer, the landing. How long stands in the toolbar. Pure: `test/hive-progress.test.ts`.
import type { WorkspaceHiveDetail } from '@symbiote/core';
import { clockWords } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import { modelName } from './run-choices.js';
import { stepName, type ProgressRow, type StepsModel } from './workspace-steps.js';

/** A check's time: "38 s", "1:10". */
const tookWords = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : clockWords(ms));

const VERDICT_WORDS: Record<string, string> = {
  changes: 'Changes asked',
  failed: 'Failed',
  unavailable: 'Unavailable',
};

/** The rows of a Hive workspace from its steps (`hiveSteps`) and Hive's record of it. */
export function hiveProgress(
  model: StepsModel,
  detail: WorkspaceHiveDetail,
  ctx: { into: string; commits: number },
): ProgressRow[] {
  const landed = detail.landings?.findLast((landing) => landing.outcome === 'landed');
  const stopped = detail.step === 'stuck';
  const lastOk = detail.checks.findLast((check) => check.ok);
  const lastCheck = detail.checks.at(-1);
  const approved = detail.reviews.findLast((review) => review.verdict === 'approved');
  const lastReview = detail.reviews.at(-1);

  const done: Record<string, () => string | undefined> = {
    Write: () => plural(ctx.commits, 'commit'),
    Check: () => (lastOk ? `Passed in ${tookWords(lastOk.ms)}` : 'Passed'),
    Review: () =>
      approved?.cost !== undefined ? `Approved, $${approved.cost.toFixed(2)}` : 'Approved',
    Land: () => {
      const sha = (landed?.merge ?? landed?.at ?? '').slice(0, 7);
      return [sha, landed?.pushed?.ok ? 'pushed' : ''].filter(Boolean).join(', ') || undefined;
    },
  };
  const now: Record<string, () => string | undefined> = {
    Check: () =>
      detail.live?.kind === 'check' && detail.live.commands.length > 1
        ? `${detail.live.step + 1} of ${detail.live.commands.length}`
        : undefined,
    Land: () => 'In the queue',
  };
  const bad: Record<string, () => string> = {
    Write: () => 'Stopped',
    Check: () => (lastCheck?.failed ? `${lastCheck.failed} failed` : 'Failed'),
    Review: () => (lastReview ? (VERDICT_WORDS[lastReview.verdict] ?? 'Stopped') : 'Stopped'),
    Land: () => 'Stopped',
  };
  const todo: Record<string, () => string | undefined> = {
    Check: () => (stopped ? 'Not run' : undefined),
    Review: () => {
      if (stopped) return 'Not run';
      if (!lastReview?.model) return undefined;
      return [modelName(lastReview.model), lastReview.effort].filter(Boolean).join(', ');
    },
    Land: () => (stopped ? 'Nothing landed' : undefined),
  };

  // Where it stopped, from Hive's record: the list's summary may not carry its check.
  const at = stopped ? stopAt(detail) : model.at;
  return model.steps.map((step, i) => {
    const row = (state: ProgressRow['state'], end: string | undefined): ProgressRow => ({
      name: stepName(step, ctx.into),
      state,
      ...(end ? { end } : {}),
    });
    if (i < at) return row('done', done[step]?.());
    if (i > at) return row('todo', todo[step]?.());
    if (stopped || model.mark === 'bad') return row('bad', bad[step]?.());
    // Held: for usage, or Hive is off.
    if (detail.pause) return row('held', 'Paused');
    if (!detail.on) return row('held', 'Hive is off');
    return row(model.mark, now[step]?.());
  });
}

/** When a stopped run ended: its last check's end. */
export function hiveEnded(detail: WorkspaceHiveDetail): string | undefined {
  const last = detail.checks.at(-1);
  if (detail.step !== 'stuck' || last?.started === undefined) return undefined;
  return new Date(Date.parse(last.started) + last.ms).toISOString();
}

/** The step a stopped run stopped at: its landing, else its review, else its check, else Write. */
function stopAt(detail: WorkspaceHiveDetail): number {
  const landing = detail.landings?.at(-1);
  if (landing?.outcome && landing.outcome !== 'landed') return 3;
  const review = detail.reviews.at(-1);
  const check = detail.checks.at(-1);
  if (check && check.round === detail.round && !check.ok) return 1;
  if (review && review.round === detail.round && review.verdict !== 'approved') return 2;
  if (check && !check.ok) return 1;
  return 0;
}
