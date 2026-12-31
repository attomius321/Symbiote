// Hive's writing step (HV2): the writer started, answered, restarted; its turn's end read.
import {
  type AgentStateName,
  type ThreadEntry,
  worktreeStatus,
  type WorkspaceSummary,
} from '@symbiote/core';
import { HIVE_DECIDES, type HiveFile } from './hive-record.js';
import type { ReviewPlace } from './reviews.js';
import type { HiveContext } from './hive-context.js';
import { type HiveRoundSteps, plural, arrived, openIn } from './hive-round.js';
import type { HiveCheckSteps } from './hive-checking.js';
import { readActivityEnd } from './thread.js';
import { symbioteFolder } from './workspace-record.js';
import { refusedHosts } from './writer-reach.js';

/** How much a working writer's spend moves before the record says it again (HV7a): $0.05. */
const SPENT_STEP = 0.05;

/** How much of the activity file's end a turn's refused hosts are read from. */
const REFUSED_BYTES = 512_000;

/**
 * The hosts Claude Code's sandbox refused an issue's writer since `since` (decision 1064), as its
 * commands' recorded output names them.
 */
async function refusedSince(where: ReviewPlace, branch: string, since: string): Promise<string[]> {
  const tools = await readActivityEnd(symbioteFolder(where), branch, REFUSED_BYTES).catch(() => []);
  const text = tools
    .filter((t) => t.phase === 'end' && t.at >= since && t.output)
    .map((t) => t.output)
    .join('\n');
  return refusedHosts(text);
}

/** The agent's states with a session at work or done with a turn: whose turns Hive must see. */
const SESSION_STATES: ReadonlySet<AgentStateName> = new Set<AgentStateName>([
  'working',
  'needs-you',
  'plan-ready',
  'ready',
  'done',
]);

/**
 * Whether the writer asks the person (773, 794): it needs the person, and not as an interrupted
 * turn with nothing named. Claude Code lists a session it just resumed as `working` and `idle`
 * for a moment, which reads as an interrupted turn: every message, Hive's or the person's, is
 * sent by a stop and a resume, and that is not the writer asking.
 */
const asks = (agent: WorkspaceSummary['agent']) =>
  agent.state === 'needs-you' && (!agent.interrupted || agent.waitingFor !== undefined);

/** The writing step's functions. */
export function hiveWriting(
  {
    now,
    pacing,
    unseenMs,
    workspaces,
  }: Pick<HiveContext, 'now' | 'pacing' | 'unseenMs' | 'workspaces'>,
  {
    deliver,
    event,
    landingOf,
    leaveTo,
    moveTo,
    nextRound,
    noteSpent,
    overBudget,
    paced,
    queue,
    save,
    seen,
    sendAgain,
    stamp,
    stop,
    turnOf,
    unseen,
    checking,
  }: Pick<
    HiveRoundSteps,
    | 'deliver'
    | 'event'
    | 'landingOf'
    | 'leaveTo'
    | 'moveTo'
    | 'nextRound'
    | 'noteSpent'
    | 'overBudget'
    | 'paced'
    | 'queue'
    | 'save'
    | 'seen'
    | 'sendAgain'
    | 'stamp'
    | 'stop'
    | 'turnOf'
    | 'unseen'
  > &
    Pick<HiveCheckSteps, 'checking'>,
) {
  /**
   * A writer the gate held at the workspace's start (HV5): started once the gate lets it, its turn
   * read from then on; not a restart (773). A refused start stops, with why.
   */
  async function startHeld(where: ReviewPlace, given: HiveFile): Promise<void> {
    // Started meanwhile by the person (the page's Start the agent): theirs, held no more.
    const summary = await workspaces.summaryOf(given.branch);
    if (!summary) return;
    const state = summary.agent.state;
    if (SESSION_STATES.has(state) || ['failed', 'stopped', 'not-started'].includes(state)) {
      const theirs: HiveFile = { ...given, wrote: stamp() };
      delete theirs.unstarted;
      delete theirs.paused;
      await save(where, theirs);
      await event(where, given.branch, 'writer-started', { by: 'person' });
      return;
    }
    const record = await paced(where, given);
    if (!record) return;
    // Its writer starts now, past the pause that held it (decision 1143).
    const next: HiveFile = { ...record, since: stamp(), wrote: stamp() };
    delete next.unstarted;
    await save(where, next);
    try {
      await workspaces.startAgent(record.branch);
    } catch (error) {
      return stop(
        where,
        next,
        'failed',
        `its agent could not be started: ${(error as Error).message}`,
      );
    }
    await event(where, record.branch, 'writer-started');
  }

  /**
   * Hive answers in place of the person (773): a plan gets its OK, a question or a permission "no
   * one answers", the writer's turn stopped to say it; after 3, Hive stops, with why.
   */
  async function answer(
    where: ReviewPlace,
    record: HiveFile,
    key: 'hive.plan' | 'hive.decide',
  ): Promise<void> {
    const decided = (record.decided ?? 0) + 1;
    if (decided > HIVE_DECIDES) {
      const note = `the writer asked for the person ${decided} times: no one answers in Hive mode`;
      return stop(where, record, 'asked', note);
    }
    const next = await queue(
      where,
      { ...record, decided },
      key,
      {},
      { stop: key === 'hive.decide' },
    );
    await deliver(where, next);
  }

  /** A writer that failed or never started is started again, once (773); then Hive stops. */
  async function restart(
    where: ReviewPlace,
    record: HiveFile,
    summary: WorkspaceSummary,
  ): Promise<void> {
    const why = summary.agent.error?.split('\n')[0];
    if ((record.restarted ?? 0) >= 1) {
      return stop(where, record, 'failed', `its agent failed twice${why ? `: ${why}` : ''}`);
    }
    const gated = await paced(where, record);
    if (!gated) return;
    // What it was asked is in its new start (decision 1366): it is no message of its own now.
    const open = openIn(gated);
    const next: HiveFile = {
      ...gated,
      restarted: (gated.restarted ?? 0) + 1,
      since: stamp(),
      ...(open ? { open } : {}),
    };
    delete next.message;
    await save(where, next);
    await event(where, record.branch, 'restarted', { ...(why ? { why } : {}) });
    try {
      await workspaces.startAgent(record.branch);
    } catch (error) {
      const why = (error as Error).message;
      await stop(where, next, 'failed', `its agent could not be started again: ${why}`);
    }
  }

  /** Since when a writer whose turn nobody recorded is at rest, by its branch (decision 1364). */
  const resting = new Map<string, { turn: string; since: number }>();

  /**
   * A turn nobody recorded (decisions 719, 1364): no prompt since the step began, so its end is not
   * in the thread. Watched while its agent works; once that has rested for `unseenMs`, git says what
   * the turn did, and it goes on as after any other. Nothing done: what it was asked is sent once
   * more, or its start made once more; then Hive stops.
   */
  async function unrecorded(
    where: ReviewPlace,
    record: HiveFile,
    { summary, thread }: { summary: WorkspaceSummary; thread: ThreadEntry[] },
  ): Promise<void> {
    const { branch, message } = record;
    const { state } = summary.agent;
    // An agent that never started, failed or was stopped says so on its card.
    if (!SESSION_STATES.has(state) || state === 'working') return void resting.delete(branch);
    // An older runner's `sent` (before 718) proved nothing: its time counts all the same.
    const turn = message ? (message.taken ?? message.at) : record.since;
    const at = now().getTime();
    const rest = resting.get(branch);
    const since = rest?.turn === turn ? rest.since : at;
    resting.set(branch, { turn, since });
    if (at - Math.max(since, Date.parse(turn)) < unseenMs) return;
    resting.delete(branch);
    // What it names it waits for. Naming nothing, it is a turn's end as often: no report says which.
    if (summary.agent.waitingFor) return answer(where, record, 'hive.decide');
    // The person's Esc: theirs to go on from, as in a turn Hive sees.
    if (summary.agent.interrupted) return;
    const known = [record.checks.at(-1)?.at, record.checked];
    const committed = summary.ahead > 0 && !!summary.tip && !known.includes(summary.tip);
    if (committed || (summary.worktree.changed ?? 0) > 0) {
      return turnOver(where, record, summary, thread, { unseen: true });
    }
    if (message && !message.again) return sendAgain(where, record, message);
    if (!message && !record.restarted) return restart(where, record, summary);
    return unseen(where, record);
  }

  /** The writer's turn (decision 653). */
  async function writing(where: ReviewPlace, given: HiveFile): Promise<void> {
    let record = given;
    if (record.unstarted) return startHeld(where, record);
    const message = record.message;
    if (message && !message.sent && !message.taken) return deliver(where, record);
    const turn = await turnOf(where, record.branch, record.since);
    if (!turn) return;
    const { summary } = turn;
    const landing = await landingOf(record.branch, summary);
    if (landing) return leaveTo(where, record, landing);
    // No gate waits for the person in Hive mode (HV4, decision 773).
    const state = summary.agent.state;
    // The budget from the first turn (HV7a, decision 1094): while the writer works, its spend as
    // its transcript says it; past the budget, Hive stops it, before its session ever stops.
    if (pacing && !turn.ended && SESSION_STATES.has(state)) {
      const writer = await pacing.writer(turn.thread);
      if (await overBudget(where, record, true, writer)) return;
      record = await noteSpent(where, record, writer, SPENT_STEP);
    }
    if (state === 'failed' || state === 'not-started') return restart(where, record, summary);
    if (message?.taken && !message.sent && arrived(turn.thread, message)) {
      record = await seen(where, record, message);
    }
    if (!turn.prompt || turn.prompt.at < record.since) return unrecorded(where, record, turn);
    resting.delete(record.branch);
    if (state === 'plan-ready') return answer(where, record, 'hive.plan');
    if (asks(summary.agent)) return answer(where, record, 'hive.decide');
    if (turn.ended) return turnOver(where, record, summary, turn.thread);
  }

  /**
   * A turn that ended, as its report says; `unseen`, as only its agent at rest and git do. What it
   * left decides the step: work not committed or no commit is a round, a commit is checked.
   */
  async function turnOver(
    where: ReviewPlace,
    given: HiveFile,
    summary: WorkspaceSummary,
    thread: ThreadEntry[],
    { unseen = false }: { unseen?: boolean } = {},
  ): Promise<void> {
    let record = given;
    await event(where, record.branch, 'turn-ended', {
      round: record.round,
      ...(unseen ? { unseen: true } : {}),
    });
    // An issue's writer the sandbox refused a host: stopped, never the host allowed (1064).
    if (summary.issue) {
      const refused = await refusedSince(where, record.branch, record.since);
      if (refused.length > 0) {
        const note = `Claude Code's sandbox refused ${refused.join(', ')}: add it to hive.sandbox.allowedDomains in Settings → Hive if the writer needs it, then start the agent again`;
        return stop(where, record, 'sandbox', note, { data: { refused } });
      }
    }
    // Claude Code wrote its count of the session at the turn's end (HV5): kept for the Review tab.
    if (pacing) record = await noteSpent(where, record, await pacing.writer(thread));
    const changed = summary.worktree.changed ?? 0;
    if (changed > 0) {
      const files = await worktreeStatus(summary.worktree.path).catch(() => []);
      const names = files.slice(0, 10).map((f) => f.path);
      const what = `${plural(changed, 'file')} not committed: ${names.join(', ')}${changed > names.length ? ', …' : ''}`;
      return nextRound(
        where,
        record,
        'hive.commit',
        { what, branch: record.branch },
        (rounds) => `${plural(rounds, 'turn')} left work not committed`,
      );
    }
    if (summary.ahead === 0) {
      // A spike's answer is its report: nothing to check (the start prompt says so).
      if (summary.kind === 'spike') {
        return void (await moveTo(where, record, { step: 'answered' }, 'answered', { commits: 0 }));
      }
      return nextRound(
        where,
        record,
        'hive.commit',
        { what: `no commit on ${record.branch}`, branch: record.branch },
        (rounds) => `${plural(rounds, 'turn')} ended with no commit`,
      );
    }
    // Its turn ended with work: what was open is the check's and the reviewer's to say again.
    const next = await moveTo(where, record, { step: 'checking', open: undefined }, null);
    return checking(where, next, summary);
  }

  return { writing };
}
