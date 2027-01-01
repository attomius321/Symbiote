// What Symbiote's MCP says of the workspaces Hive drives (decision 1371): Hive's step, its last
// check and review in counts, a stop's kind, note and time; of one workspace each review's counts,
// the last one's findings with why one is not proven, the small defects they named and left (1393),
// and what was open when Hive stopped. The agent's state alone hid Hive's stops. Nothing while Hive
// is off: the tools answer as without it.
import type {
  HiveFinding,
  HiveReview,
  WorkspaceHive,
  WorkspaceHiveDetail,
  WorkspaceSummary,
} from '@symbiote/core';
import { smallOnes } from './hive-request.js';
import { cut } from './mcp-tools.js';

/** Most of Hive's note, of what was open at a stop, of a finding's words and why; most findings. */
const MAX_NOTE = 1000;
const MAX_OPEN = 6000;
const MAX_FINDING = 1000;
const MAX_FINDINGS = 20;

/** Where Hive is with a workspace it drives now; undefined for the person's, and while Hive is off. */
export const drivenBy = ({ hive }: Pick<WorkspaceSummary, 'hive'>): WorkspaceHive | undefined =>
  hive && !hive.off ? hive : undefined;

/** A stop's kind, note and time. */
const stopSays = ({ stop, stopped, note }: WorkspaceHive) => ({
  ...(stop ? { stop } : {}),
  ...(stopped ? { stopped } : {}),
  ...(note ? { note: cut(note, MAX_NOTE) } : {}),
});

/** A workspace's `hive` as the tools give it. */
export function hiveSays(hive: WorkspaceHive) {
  const { check, review, live, landing, request, pause } = hive;
  return {
    step: hive.step,
    round: hive.round,
    rounds: hive.rounds,
    ...stopSays(hive),
    ...(live ? { runs: { what: live.kind, since: live.started } } : {}),
    ...(check
      ? {
          check: {
            commit: check.at,
            ok: check.ok,
            ...(check.failed ? { failed: check.failed } : {}),
          },
        }
      : {}),
    // Proven: its test failed on Symbiote's rerun; unproven, neither way, so not a pass (1357).
    ...(review
      ? {
          review: {
            commit: review.at,
            verdict: review.verdict,
            proven: review.kept,
            ...(review.unproven ? { unproven: review.unproven } : {}),
            ...(review.minor ? { small: review.minor } : {}),
          },
        }
      : {}),
    ...(landing
      ? {
          landing: {
            into: landing.into,
            ...(landing.outcome
              ? { outcome: landing.outcome }
              : landing.state
                ? { state: landing.state }
                : {}),
            ...(landing.message ? { message: landing.message } : {}),
          },
        }
      : {}),
    ...(request
      ? { request: { number: request.number, url: request.url, state: request.state } }
      : {}),
    ...(pause
      ? {
          pause: {
            reason: pause.reason,
            ...(pause.percent === undefined ? {} : { percent: pause.percent }),
            ...(pause.until ? { until: pause.until } : {}),
          },
        }
      : {}),
  };
}

/** What a workspace Hive drives waits on the person for, besides a stop (770, HV8, 1098). */
export function waitsForPerson({
  step,
  landing,
  pause,
  request,
}: WorkspaceHive): string | undefined {
  if (pause?.reason === 'trust') {
    return `the person to trust ${pause.folder ?? 'its folder'} in Claude Code`;
  }
  if (!request || step === 'landed') return undefined;
  if (request.state === 'merged' && !request.pulled?.ok) {
    return `the person's checkout: its request is merged on the forge, and ${request.into} is not moved to it here yet`;
  }
  return request.state === 'open' &&
    step === 'landing' &&
    landing?.via === 'request' &&
    !landing.outcome
    ? `the person's merge of its request into ${request.into}: ${request.url}`
    : undefined;
}

/** Hive's steps in which it works, or its writer does. */
const WORKING: ReadonlySet<WorkspaceHive['step']> = new Set([
  'writing',
  'checking',
  'reviewing',
  'landing',
]);

/** Whether Hive works on a workspace now, so that something is still to come of it (1373). */
export function hiveWorks(w: WorkspaceSummary): boolean {
  const hive = drivenBy(w);
  return !!hive && !w.merged && WORKING.has(hive.step) && !waitsForPerson(hive);
}

/** What `overview` says someone must do about a workspace Hive drives; undefined: it is Hive's turn. */
export function hiveNeeds(workspace: WorkspaceSummary, hive: WorkspaceHive) {
  const waitingFor = waitsForPerson(hive);
  if (waitingFor) return { workspace: workspace.branch, state: hive.step, waitingFor };
  if (hive.step !== 'stuck' || workspace.merged) return undefined;
  return { workspace: workspace.branch, state: hive.step, ...stopSays(hive) };
}

/** What Symbiote's rerun made of a finding's test. */
const outcomeOf = (finding: HiveFinding) =>
  finding.kept ? 'proven' : finding.unproven ? 'unproven' : 'dropped';

/** A review in counts: a finding neither proven nor dropped is said beside its verdict. */
function reviewSays(review: HiveReview) {
  const count = (outcome: ReturnType<typeof outcomeOf>) =>
    review.findings.filter((finding) => outcomeOf(finding) === outcome).length;
  const [unproven, dropped] = [count('unproven'), count('dropped')];
  return {
    ...(review.run && review.run > 1 ? { run: review.run } : {}),
    round: review.round,
    commit: review.at,
    verdict: review.verdict,
    proven: count('proven'),
    ...(unproven ? { unproven } : {}),
    ...(dropped ? { dropped } : {}),
    ...(review.minor?.length ? { small: review.minor.length } : {}),
    ...(review.error ? { error: cut(review.error, MAX_NOTE) } : {}),
  };
}

/** What `workspace` says besides `hiveSays`: the reviews, the last findings, the small defects left,
 * what was open. */
export function hiveDetailSays({ open, reviews }: WorkspaceHiveDetail) {
  const findings = reviews.at(-1)?.findings ?? [];
  const small = smallOnes({ reviews });
  return {
    ...(open ? { open: { at: open.at, text: cut(open.text, MAX_OPEN) } } : {}),
    ...(reviews.length > 0 ? { reviews: reviews.map(reviewSays) } : {}),
    ...(findings.length > 0
      ? {
          findings: findings.slice(0, MAX_FINDINGS).map((finding) => ({
            defect: cut(finding.defect, MAX_FINDING),
            outcome: outcomeOf(finding),
            ...(finding.why ? { why: cut(finding.why, MAX_FINDING) } : {}),
          })),
        }
      : {}),
    ...(small.length > 0
      ? { small: small.slice(0, MAX_FINDINGS).map((line) => cut(line, MAX_FINDING)) }
      : {}),
  };
}
