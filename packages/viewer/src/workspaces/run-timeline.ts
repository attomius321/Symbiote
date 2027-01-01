// A Hive workspace's Run tab in words (V92, decisions 861–866; V119): each round's steps — what the writer
// did, the check, the running review, the landing — the newest open and an older one as the one step it came
// to; and why Hive stopped. The rounds of the run Hive is on; each earlier run (decision 1141: the rounds
// started again by the person's message or a landing sent back) as one step too, opening to its rounds. Pure:
// from Hive's detail and the branch's commits (each with its lines), as recorded.
import type {
  HiveCheck,
  HiveLanding,
  HiveRequest,
  HiveReview,
  HiveRunEnd,
  WorkspaceCommit,
  WorkspaceHiveDetail,
} from '@symbiote/core';
import { clockWords, tryWords } from './hive-live.js';
import {
  costWords,
  foundBy,
  landingOutcome,
  requestName,
  requestState,
  reviewWords,
  waitsForCheckout,
} from './hive-rounds.js';
import { modelName } from './run-choices.js';
import type { ItemState, RunCommand } from './RunItem.js';
import { plural } from '../ui/plural.js';

/** What a round or a run came to, as one step. */
export interface Came {
  name: string;
  state: ItemState;
  words?: string;
  /** What it cost, else how long it took. */
  end?: string;
  /** The first defect proven, else reported, or why nobody answered. */
  says?: string;
}

/**
 * A round's writer: its own commits (newest first), their lines, its time, what it did; a merge
 * of the start branch in is said apart (decision 1144), with how many commits it brought.
 */
export interface RunWriter {
  words: string;
  commits: WorkspaceCommit[];
  added: number;
  removed: number;
  /** Its merge commits, and the commits they brought that are not the writer's. */
  merges: WorkspaceCommit[];
  brought: number;
  /**
   * From its start (the latest of its run's start, the round before's end and when it took Hive's
   * message, decision 1143) to its check's; absent while unknown (a record before 693).
   */
  ms?: number;
}

/** One round of the Run tab. */
export interface RunRound {
  round: number;
  /** The round Hive is on: open; the others fold to what they came to. */
  current: boolean;
  came: Came;
  /** Its span, in ms since the epoch: the writer's start, the last run's end. */
  from?: number;
  to?: number;
  writer: RunWriter;
  /** Its last check and running review. */
  check?: HiveCheck;
  review?: HiveReview;
}

/** An earlier run, folded to one step (decision 1142): how it ended, when, its rounds. */
export interface RunGroup {
  run: number;
  /** How it ended: "Stopped after 3 rounds", and why, or its last round's verdict. */
  came: Came;
  /** When its last round ended, else when the rounds started again; ms since the epoch. */
  at?: number;
  /** Its rounds, the newest first, none current. */
  rounds: RunRound[];
  /** Its landings that did not land, the one that sent it back last. */
  landings: HiveLanding[];
}

const startOf = (check: HiveCheck | undefined) =>
  check?.started === undefined ? undefined : Date.parse(check.started);
const runOf = (entry: { run?: number }) => entry.run ?? 1;

/** When a round's runs ended: its check's start, its time, its review's. */
function endOf(check: HiveCheck | undefined, review: HiveReview | undefined): number | undefined {
  const started = startOf(check);
  if (started === undefined || !check) return undefined;
  return started + check.ms + (review?.ms ?? 0);
}

/** What the writer did in `round` (`now`: does), from what the round before it found, or what began its run. */
function writerWords(
  round: number,
  before: { check?: HiveCheck; review?: HiveReview },
  began: HiveRunEnd | undefined,
  now: boolean,
): string {
  const words = (does: string, did: string) => (now ? does : did);
  if (round === 1) {
    if (!began) return words('Works on the brief', 'Worked on the brief');
    return began.by === 'landing'
      ? words('Goes back to land', 'Went back to land')
      : words('Works on your message', 'Worked on your message');
  }
  const { proven, unproven } = foundBy(before.review);
  if (proven.length > 0) {
    return `${words('Fixes', 'Fixed')} the proven ${proven.length === 1 ? 'defect' : 'defects'}`;
  }
  if (unproven.length > 0) {
    return `${words('Checks', 'Checked')} the reported ${unproven.length === 1 ? 'defect' : 'defects'}`;
  }
  if (before.check && !before.check.ok) {
    return `${words('Fixes', 'Fixed')} the failing check`;
  }
  return words('Goes on', 'Went on');
}

const defects = (n: number) => (n === 1 ? 'a defect' : plural(n, 'defect'));
const testsOf = (n: number) => (n === 1 ? 'its test' : 'their tests');
const moreUnproven = (n: number) => (n > 0 ? `, ${n} more not proven` : '');
/** The small defects a review named and did not send to the agent (decision 1393). */
const smallLeft = ({ minor }: HiveReview) =>
  minor?.length ? `, ${plural(minor.length, 'small one')} left` : '';

/** What a round came to: the review's verdict, else the check's. */
function cameTo(
  check: HiveCheck | undefined,
  review: HiveReview | undefined,
  running: boolean,
): Came {
  if (running) return { name: 'In progress', state: 'run' };
  const cost = review?.cost !== undefined ? { end: costWords(review.cost) } : {};
  const { proven, unproven } = foundBy(review);
  switch (review?.verdict) {
    case 'changes':
      if (proven.length === 0 && unproven[0]) {
        return {
          name: `Review reported ${defects(unproven.length)}`,
          state: 'warning',
          words: `Not proven, ${testsOf(unproven.length)} gave no answer`,
          ...cost,
          says: unproven[0].defect,
        };
      }
      return {
        name: `Review found ${defects(proven.length)}`,
        state: 'fail',
        words: `Proven by ${proven.length === 1 ? 'a failing test' : 'failing tests'}${moreUnproven(unproven.length)}`,
        ...cost,
        ...(proven[0] ? { says: proven[0].defect } : {}),
      };
    case 'approved':
      return {
        ...{
          name: 'Review approved it',
          state: 'ok',
          words: `No defect proven${smallLeft(review)}`,
        },
        ...cost,
      };
    case 'failed':
    case 'unavailable':
      if (check && !check.ok) break;
      return {
        name: review.verdict === 'failed' ? 'Review gave no answer' : 'Not reviewed',
        state: 'warning',
        ...cost,
        ...(review.error ? { says: review.error } : {}),
      };
  }
  if (!check) return { name: 'Not checked', state: 'warning' };
  return check.ok
    ? { name: 'Check passed', state: 'ok', end: clockWords(check.ms) }
    : {
        name: 'Check failed',
        state: 'fail',
        ...(check.failed ? { words: check.failed } : {}),
        end: clockWords(check.ms),
      };
}

/** Hive works on the round now: the writer writes, or the check or the review runs. */
const working = (step: WorkspaceHiveDetail['step']) =>
  step === 'writing' || step === 'checking' || step === 'reviewing';

/** The writer's part of `commits`: its own, its merges, how many a merge brought. */
function writerOf(slice: readonly WorkspaceCommit[]): Omit<RunWriter, 'words' | 'ms'> {
  const commits = slice.filter((c) => !c.side && !c.merge);
  return {
    commits,
    added: commits.reduce((sum, c) => sum + (c.added ?? 0), 0),
    removed: commits.reduce((sum, c) => sum + (c.removed ?? 0), 0),
    merges: slice.filter((c) => c.merge && !c.side),
    brought: slice.filter((c) => c.side).length,
  };
}

/** A merge of the start branch in, as one line (decision 1144); null without one. */
export function mergeWords(
  into: string,
  writer: Pick<RunWriter, 'merges' | 'brought'>,
): string | null {
  if (writer.merges.length === 0) return null;
  const times = writer.merges.length > 1 ? ` ${writer.merges.length} times` : '';
  // "of its commits": the start branch's, never "1 of its commit".
  const brought = writer.brought > 0 ? `, with ${writer.brought} of its commits` : '';
  return `Merged ${into} in${times}${brought}`;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** An earlier run as one step (decision 1142): how it ended, and why or what its last round came to. */
function groupCame(end: HiveRunEnd, rounds: readonly RunRound[]): Came {
  const count = plural(rounds.length, 'round');
  const last = rounds[0]?.came.name ?? '';
  if (end.by === 'landing') {
    const why =
      end.outcome === 'conflict'
        ? 'It conflicted with the start branch'
        : end.outcome === 'check-failed'
          ? 'The merge’s check failed'
          : end.outcome === 'closed'
            ? 'Its request was closed without a merge'
            : end.outcome
              ? `Its landing: ${end.outcome.replace(/-/g, ' ')}`
              : 'Its landing failed';
    return { name: `Sent back after ${count}`, state: 'warning', words: why };
  }
  if (end.after === 'stuck') {
    return { name: `Stopped after ${count}`, state: 'stop', ...(last ? { words: last } : {}) };
  }
  return {
    name: `Started again after ${count}`,
    state: 'paused',
    words: `By your message${last ? `, its last round: ${lower(last)}` : ''}`,
  };
}

/**
 * The run a landing was tried in (decision 1141): one more than the runs that ended before it was
 * queued.
 */
export function landingRun(
  detail: Pick<WorkspaceHiveDetail, 'runs'>,
  landing: Pick<HiveLanding, 'queued'>,
): number {
  return 1 + (detail.runs ?? []).filter((end) => end.at <= landing.queued).length;
}

const failedLanding = (l: HiveLanding) => l.outcome !== undefined && l.outcome !== 'landed';

/**
 * The rounds of the run Hive is on, the newest first, and each earlier run folded (decisions
 * 1141–1144). A round's writer has its commits between the check before its own (in any run) and
 * its own check's, its last check and review, its status and folded line. `commits` is the
 * branch's, newest first; `created` when the workspace started (the first run's writer starts
 * then). A record before 1141 has no run: one run, as before. Each run's landings that did not
 * land go with it: the current run's in `landings`.
 */
export function runTimeline(
  detail: Pick<
    WorkspaceHiveDetail,
    'step' | 'round' | 'checks' | 'reviews' | 'live' | 'run' | 'runs' | 'landings'
  >,
  commits: readonly WorkspaceCommit[],
  created: string,
): { current: RunRound[]; earlier: RunGroup[]; landings: HiveLanding[] } {
  const now = detail.run ?? 1;
  const ends = detail.runs ?? [];
  const index = (sha: string | undefined) =>
    sha === undefined ? -1 : commits.findIndex((c) => c.sha === sha);
  // The last check of the run before: where the next run's commits start.
  let lastCheck: HiveCheck | undefined;
  const runs: { run: number; rounds: RunRound[] }[] = [];
  for (let run = 1; run <= now; run++) {
    const checks = detail.checks.filter((c) => runOf(c) === run);
    const reviews = detail.reviews.filter((r) => runOf(r) === run);
    const current = run === now;
    const last = Math.max(
      current ? detail.round : 0,
      ...checks.map((c) => c.round),
      ...reviews.map((r) => r.round),
    );
    const began = run === 1 ? undefined : ends.find((e) => e.run === run - 1);
    const rounds: RunRound[] = [];
    let before: { check?: HiveCheck; review?: HiveReview } = {};
    let from: number | undefined = began ? Date.parse(began.at) : Date.parse(created);
    for (let round = 1; round <= last; round++) {
      const check = checks.findLast((c) => c.round === round);
      const review = reviews.findLast((r) => r.round === round);
      const open = current && round === detail.round;
      // Its commits: newer than the check before's commit, up to its own check's.
      const upTo = check ? index(check.at) : 0;
      const after = index((before.check ?? lastCheck)?.at);
      const slice = upTo < 0 ? [] : commits.slice(upTo, after < 0 ? commits.length : after);
      // The writer's start: its message taken, past a pause or a wait for a merge (1143).
      const wrote = check?.wrote === undefined ? undefined : Date.parse(check.wrote);
      const start = from === undefined ? wrote : wrote === undefined ? from : Math.max(from, wrote);
      // The check running now in the round Hive is on: the writer's time ends at its start.
      const running = open && detail.live?.kind === 'check' ? detail.live : undefined;
      const started = running ? Date.parse(running.started) : startOf(check);
      const writer: RunWriter = {
        words: writerWords(round, before, began, open && detail.step === 'writing'),
        ...writerOf(slice),
        ...(start !== undefined && started !== undefined ? { ms: started - start } : {}),
      };
      const to = endOf(check, review);
      rounds.push({
        round,
        current: open,
        came: cameTo(check, review, open && working(detail.step)),
        ...(start !== undefined ? { from: start } : {}),
        ...(to !== undefined ? { to } : {}),
        writer,
        ...(check ? { check } : {}),
        ...(review ? { review } : {}),
      });
      before = { ...(check ? { check } : {}), ...(review ? { review } : {}) };
      if (check) lastCheck = check;
      from = to;
    }
    runs.push({ run, rounds: rounds.reverse() });
  }
  const earlier = runs
    .slice(0, -1)
    .filter((r) => r.rounds.length > 0)
    .map(({ run, rounds }): RunGroup => {
      const end = ends.find((e) => e.run === run) ?? { run, at: '', by: 'message' as const };
      const at = rounds.find((r) => r.to !== undefined)?.to ?? Date.parse(end.at);
      return {
        run,
        came: groupCame(end, rounds),
        ...(Number.isNaN(at) ? {} : { at }),
        rounds,
        landings: (detail.landings ?? []).filter(
          (l) => failedLanding(l) && landingRun(detail, l) === run,
        ),
      };
    })
    .reverse();
  return {
    current: runs.at(-1)?.rounds ?? [],
    earlier,
    landings: (detail.landings ?? []).filter(
      (l) => failedLanding(l) && landingRun(detail, l) === now,
    ),
  };
}

/** The rounds of the run Hive is on, the newest first (see `runTimeline`). */
export function runRounds(
  detail: Parameters<typeof runTimeline>[0],
  commits: readonly WorkspaceCommit[],
  created: string,
): RunRound[] {
  return runTimeline(detail, commits, created).current;
}

/**
 * A finished check's commands (decision 862): each one run with its time, those after a failure
 * not run; a check recorded before its steps (693), only the command that failed.
 */
export function checkRows(check: HiveCheck): RunCommand[] {
  const steps = check.steps ?? [];
  if (steps.length === 0) {
    return check.failed
      ? [{ command: check.failed, mark: 'failed', time: clockWords(check.ms) }]
      : [];
  }
  const ran = steps.map((step): RunCommand => ({
    command: step.command,
    mark: step.ok ? 'passed' : 'failed',
    time: tryWords(step, clockWords(step.ms)),
  }));
  const rest = (check.commands ?? []).slice(steps.length);
  return [...ran, ...rest.map((command): RunCommand => ({ command, mark: 'skipped' }))];
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (text: string) => capital(text.replace(/[.\s]+$/, '')) + '.';

/**
 * Why Hive stopped a workspace (decision 865): its round cap, its budget, a check that fails with
 * nothing changed, else its note; by the kind of stop (1361), an older record's by its rounds.
 */
export function stopWords(
  detail: Pick<WorkspaceHiveDetail, 'step' | 'round' | 'rounds' | 'note' | 'stop'>,
): { title: string; why: string } | null {
  if (detail.step !== 'stuck') return null;
  const { stop, note = 'Hive cannot go on' } = detail;
  if (note.startsWith('its spend reached its budget')) {
    return { title: 'Hive stopped at its budget', why: sentence(note) };
  }
  if (stop === 'check') {
    return {
      title: 'Hive stopped: its check keeps failing',
      why: `${sentence(note)} Look at what it needs on this machine, then message the writer.`,
    };
  }
  if (stop ? stop === 'rounds' : detail.round >= detail.rounds && detail.rounds > 0) {
    return {
      title: `Hive stopped after ${plural(detail.rounds, 'round')}`,
      why: `${sentence(note)} Each earlier failure went back to the writer, and nothing landed.`,
    };
  }
  return { title: 'Hive stopped', why: sentence(note) };
}

const short = (sha: string) => sha.slice(0, 7);

/** A step's words, with its state, its end and what it says. */
export interface RunStep {
  state: ItemState;
  words: string;
  /** When it was, or its model, effort, time and cost. */
  end?: string;
  says?: string;
}

/** A round's running review (decision 864): to come, or what it came to. */
export function reviewStep(review: HiveReview | undefined, check: HiveCheck | undefined): RunStep {
  if (!review) {
    return {
      state: 'todo',
      words: check && !check.ok ? 'Not run, the check failed' : 'Starts when the check passes',
    };
  }
  const { proven, unproven } = foundBy(review);
  const end = [
    review.model ? modelName(review.model) : undefined,
    review.effort,
    clockWords(review.ms),
    review.cost !== undefined ? costWords(review.cost) : undefined,
  ]
    .filter(Boolean)
    .join(', ');
  const step = (state: ItemState, words: string): RunStep => ({ state, words, end });
  switch (review.verdict) {
    case 'approved':
      return step('ok', `No defect proven${smallLeft(review)}`);
    case 'changes': {
      if (proven.length === 0 && unproven.length > 0) {
        const reported = `Reported ${defects(unproven.length)}`;
        return step('warning', `${reported}, ${testsOf(unproven.length)} gave no answer`);
      }
      const tests = proven.length === 1 ? 'a failing test' : 'failing tests';
      return step(
        'fail',
        `Proved ${defects(proven.length)} with ${tests}${moreUnproven(unproven.length)}`,
      );
    }
    case 'failed':
      return step('warning', 'Gave no answer');
    default:
      return step('warning', 'Not run');
  }
}

/** A landing's step (HV4): what it will do, where it is, how it ended. */
export interface LandStep {
  state: ItemState;
  words: string;
  /** When it ended. */
  at?: string;
  says?: string;
  /** The landing it is of: its log, its output. */
  landing?: HiveLanding;
}

const FORGE = { github: 'GitHub', gitlab: 'GitLab' } as const;

/** A landing on its way: in the queue, merging, checked, or waiting for the person. */
function landingNow(landing: HiveLanding, request: HiveRequest | undefined): LandStep {
  const { into, state } = landing;
  if (landing.via === 'request' && request) {
    const forge = FORGE[request.forge];
    return {
      state: 'you',
      words: waitsForCheckout(request)
        ? `Merged on ${forge}, ${into} waits for your checkout`
        : `Waits for your merge on ${forge}`,
    };
  }
  switch (state) {
    case 'merging':
      return { state: 'run', words: `Merges into ${into}` };
    case 'checking':
      return { state: 'run', words: `Checks the merge into ${into}` };
    case 'ready':
      return { state: 'you', words: `${into} waits for your checkout` };
    default:
      return { state: 'run', words: `In the merge queue, into ${into}` };
  }
}

/** Where and how it landed (decision 866), and what was pushed. */
function landedStep(landing: HiveLanding, request: HiveRequest | undefined): LandStep {
  const { into, merge, pushed } = landing;
  if (landing.via === 'request' && request) {
    const { pulled } = request;
    return {
      state: pulled?.ok === false ? 'warning' : 'ok',
      words: `Merged on ${FORGE[request.forge]}`,
      ...(pulled?.ok === false
        ? { says: `${into} was not brought up: ${pulled.error ?? 'not fetched'}` }
        : {}),
    };
  }
  const at = merge ? `${into} is at ${short(merge)}` : `In ${into}`;
  if (!pushed) return { state: 'ok', words: at };
  return pushed.ok
    ? { state: 'ok', words: `${at}, pushed to ${pushed.remote} with its branch` }
    : {
        state: 'warning',
        words: `${at}, not pushed to ${pushed.remote}`,
        ...(pushed.error ? { says: pushed.error } : {}),
      };
}

/**
 * The landings of the run Hive is on, a step each, the last the one on its way or to come (HV4,
 * decisions 774, 866).
 */
export function landSteps(
  detail: Pick<WorkspaceHiveDetail, 'step' | 'run' | 'runs' | 'landings' | 'request'>,
): LandStep[] {
  const { request } = detail;
  const landings = (detail.landings ?? []).filter(
    (landing) => landingRun(detail, landing) === (detail.run ?? 1),
  );
  const steps = landings.map((landing): LandStep => {
    const step =
      landing.outcome === undefined
        ? landingNow(landing, request)
        : landing.outcome === 'landed'
          ? landedStep(landing, request)
          : { state: 'fail' as const, words: landingOutcome(landing, request) };
    return { ...step, ...(landing.ended ? { at: landing.ended } : {}), landing };
  });
  const last = landings.at(-1);
  // Failed and sent back: another is to come, unless Hive stopped there.
  const more =
    !last || (last.outcome !== undefined && last.outcome !== 'landed' && detail.step !== 'stuck');
  if (!more) return steps;
  return [
    ...steps,
    {
      state: 'todo',
      words:
        detail.step === 'stuck'
          ? 'Nothing landed'
          : request
            ? `After an approval: the ${request.forge === 'github' ? 'pull' : 'merge'} request into ${request.into}`
            : 'After an approval: the merge queue, then push',
    },
  ];
}

/** Hive's pull or merge request (HV8) as a row under its landing. */
export function requestRow(request: HiveRequest): {
  name: string;
  state: ItemState;
  words: string;
  about: string;
} {
  const { text, tone } = requestState(request);
  return {
    name: requestName(request),
    state: tone === 'ok' ? 'ok' : tone === 'bad' ? 'fail' : 'you',
    words: text.replace(': ', ', '),
    about: `At ${short(request.at)}. ${reviewWords(request)}`,
  };
}
