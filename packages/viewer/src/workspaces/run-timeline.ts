// A Hive workspace's Run tab (V92, decisions 861–866): each round as a timeline — the writer's
// commits and time, the check's commands, the running review — the newest open and the others
// folded to a line; and a stop or a landing in words. The rounds of the run Hive is on; each earlier
// run (decision 1141: the rounds started again by the person's message or a landing sent back)
// folded to one line, opening to its rounds. Pure: from Hive's detail and the branch's commits
// (each with its lines), as recorded.
import type {
  HiveCheck,
  HiveLanding,
  HiveReview,
  HiveRunEnd,
  WorkspaceCommit,
  WorkspaceHiveDetail,
} from '@symbiote/core';
import { clockWords } from './hive-live.js';
import { costWords } from './hive-rounds.js';
import { plural } from '../ui/plural.js';

/** A state's tone, as `StatusLabel` and the timeline's marks draw it. */
export type RunTone = 'run' | 'ok' | 'fail' | 'warn';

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
  /** The round Hive is on: open; the others fold to a line. */
  current: boolean;
  status: { text: string; tone: RunTone };
  /** The folded line's words: the first defect proven, else the command that failed. */
  gist?: string;
  /** "check 7:02 · review $0.44". */
  facts: string;
  /** Its span, in ms since the epoch: the writer's start, the last run's end. */
  from?: number;
  to?: number;
  writer: RunWriter;
  /** Its last check and running review. */
  check?: HiveCheck;
  review?: HiveReview;
}

/** An earlier run, folded to a line (decision 1142): how it ended, when, its rounds. */
export interface RunGroup {
  run: number;
  /** How it ended: "Stopped after 3 rounds". */
  status: { text: string; tone: RunTone };
  /** Why, or its last round's verdict: "check failed". */
  gist: string;
  /** When its last round ended, else when the rounds started again; ms since the epoch. */
  at?: number;
  /** Its rounds, the newest first, none current. */
  rounds: RunRound[];
  /** Its landings that did not land, the one that sent it back last. */
  landings: HiveLanding[];
}

const kept = (review: HiveReview | undefined) => review?.findings.filter((f) => f.kept) ?? [];
const startOf = (check: HiveCheck | undefined) =>
  check?.started === undefined ? undefined : Date.parse(check.started);
const runOf = (entry: { run?: number }) => entry.run ?? 1;

/** When a round's runs ended: its check's start, its time, its review's. */
function endOf(check: HiveCheck | undefined, review: HiveReview | undefined): number | undefined {
  const started = startOf(check);
  if (started === undefined || !check) return undefined;
  return started + check.ms + (review?.ms ?? 0);
}

/** What the writer did in `round`, from what the round before it found, or what began its run. */
function writerWords(
  round: number,
  before: { check?: HiveCheck; review?: HiveReview },
  began: HiveRunEnd | undefined,
): string {
  if (round === 1) {
    if (!began) return 'wrote the goal';
    return began.by === 'landing' ? 'went back to land' : 'worked on your message';
  }
  const proven = kept(before.review).length;
  if (proven > 0) return `fixed the proven ${proven === 1 ? 'defect' : 'defects'}`;
  if (before.check && !before.check.ok) return 'fixed the failing check';
  return 'went on';
}

/** A round's verdict as its status says it. */
function statusOf(
  check: HiveCheck | undefined,
  review: HiveReview | undefined,
  running: boolean,
): RunRound['status'] {
  if (running) return { text: 'In progress', tone: 'run' };
  if (review?.verdict === 'changes') {
    return { text: `${plural(kept(review).length, 'defect')} proven`, tone: 'fail' };
  }
  if (review?.verdict === 'approved') return { text: 'Approved', tone: 'ok' };
  if (check && !check.ok) return { text: 'Check failed', tone: 'fail' };
  if (review?.verdict === 'failed') return { text: 'No answer', tone: 'warn' };
  if (review?.verdict === 'unavailable') return { text: 'Not reviewed', tone: 'warn' };
  if (check?.ok) return { text: 'Check passed', tone: 'ok' };
  return { text: 'Not checked', tone: 'warn' };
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
  return `merged ${into} in${times}${brought}`;
}

/** An earlier run's line (decision 1142): how it ended, and why or its last round's verdict. */
function groupWords(
  end: HiveRunEnd,
  rounds: readonly RunRound[],
): Pick<RunGroup, 'status' | 'gist'> {
  const count = plural(rounds.length, 'round');
  const last = rounds[0]?.status.text ?? '';
  const verdict = last.charAt(0).toLowerCase() + last.slice(1);
  if (end.by === 'landing') {
    const why =
      end.outcome === 'conflict'
        ? 'it conflicted with the start branch'
        : end.outcome === 'check-failed'
          ? "the merge's check failed"
          : end.outcome === 'closed'
            ? 'its request was closed without a merge'
            : end.outcome
              ? `its landing: ${end.outcome.replace(/-/g, ' ')}`
              : 'its landing failed';
    return { status: { text: `Sent back after ${count}`, tone: 'warn' }, gist: why };
  }
  if (end.after === 'stuck') {
    return { status: { text: `Stopped after ${count}`, tone: 'fail' }, gist: verdict };
  }
  return {
    status: { text: `Started again after ${count}`, tone: 'warn' },
    gist: `your message; ${verdict}`,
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
        words: writerWords(round, before, began),
        ...writerOf(slice),
        ...(start !== undefined && started !== undefined ? { ms: started - start } : {}),
      };
      const proven = kept(review)[0];
      const facts = [
        check ? `check ${clockWords(check.ms)}` : undefined,
        review?.cost !== undefined ? `review ${costWords(review.cost)}` : undefined,
      ].filter((fact): fact is string => fact !== undefined);
      const to = endOf(check, review);
      rounds.push({
        round,
        current: open,
        status: statusOf(check, review, open && working(detail.step)),
        ...(proven ? { gist: proven.defect } : check?.failed ? { gist: check.failed } : {}),
        facts: facts.join(' · '),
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
        ...groupWords(end, rounds),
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

/** A finished check's command, as the Run tab lists it. */
export interface CheckRow {
  command: string;
  mark: 'passed' | 'failed' | 'skipped';
  /** "1:51"; "" for a command not run. */
  time: string;
}

/**
 * A finished check's commands (decision 862): each one run with its time, those after a failure
 * not run; a check recorded before its steps (693), only the command that failed.
 */
export function checkRows(check: HiveCheck): CheckRow[] {
  const steps = check.steps ?? [];
  if (steps.length === 0) {
    return check.failed
      ? [{ command: check.failed, mark: 'failed', time: clockWords(check.ms) }]
      : [];
  }
  const ran: CheckRow[] = steps.map((step) => ({
    command: step.command,
    mark: step.ok ? 'passed' : 'failed',
    time: clockWords(step.ms),
  }));
  const rest = (check.commands ?? []).slice(steps.length);
  return [...ran, ...rest.map((command): CheckRow => ({ command, mark: 'skipped', time: '' }))];
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (text: string) => capital(text.replace(/[.\s]+$/, '')) + '.';

/** Why Hive stopped a workspace (decision 865): its round cap, its budget, else its note. */
export function stopWords(
  detail: Pick<WorkspaceHiveDetail, 'step' | 'round' | 'rounds' | 'note'>,
): { title: string; why: string } | null {
  if (detail.step !== 'stuck') return null;
  const note = detail.note ?? 'Hive cannot go on';
  if (note.startsWith('its spend reached its budget')) {
    return { title: 'Hive stopped at its budget', why: sentence(note) };
  }
  if (detail.round >= detail.rounds && detail.rounds > 0) {
    return {
      title: `Hive stopped after ${plural(detail.rounds, 'round')}`,
      why: `${sentence(note)} Each failure went back to the writer; at the round cap Hive stops and records why, and changes nothing else.`,
    };
  }
  return { title: 'Hive stopped', why: sentence(note) };
}

const short = (sha: string) => sha.slice(0, 7);

/** Where and how Hive landed a workspace (decision 866); null while it has not. */
export function landedWords(
  detail: Pick<WorkspaceHiveDetail, 'branch' | 'step' | 'landings' | 'request'>,
): { title: string; line: string; at?: string } | null {
  const landing = detail.landings?.findLast((l) => l.outcome === 'landed');
  if (!landing) return null;
  const at = landing.ended ? { at: landing.ended } : {};
  if (landing.via === 'request' && detail.request) {
    const { request } = detail;
    const forge = request.forge === 'github' ? 'GitHub' : 'GitLab';
    const sign = request.forge === 'github' ? '#' : '!';
    return {
      title: `Landed in ${landing.into}`,
      line: `Merged on ${forge} through ${sign}${request.number}`,
      ...at,
    };
  }
  const merge = landing.merge ? ` as ${short(landing.merge)}` : '';
  const pushed = landing.pushed;
  const push = !pushed
    ? ''
    : pushed.ok
      ? `; pushed ${landing.into} and ${detail.branch} to ${pushed.remote}`
      : `; not pushed: ${pushed.error}`;
  return {
    title: `Landed in ${landing.into}`,
    line: `Merged through the merge queue${merge}${push}`,
    ...at,
  };
}
