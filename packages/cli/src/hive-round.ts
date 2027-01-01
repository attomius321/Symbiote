// A Hive round's moves (HV2, HV4, HV5): the record saved and its events, a message queued and
// delivered through the pacing gate, a step moved, the next round, a failed landing sent back,
// the branch pushed after a turn.
import {
  type MergeState,
  type ThreadEntry,
  type HivePause,
  git,
  pushBranch,
  type HiveLanding,
  type HiveOpen,
  type HiveRequest,
  type WorkspaceSummary,
} from '@symbiote/core';
import {
  HIVE_MERGES,
  hiveEvent,
  openIn,
  readHive,
  ROUND_KEYS,
  writeHive,
  type HiveFile,
  type HiveMessage,
  type HiveMessageKey,
  type HiveStopKind,
} from './hive-record.js';
import {
  failedLandings,
  sameFailure,
  triedOut,
  waitsUntil,
  type Failure,
} from './hive-check-again.js';
import { pauseEvent, spendOf } from './hive-pacing.js';
import { nextRun } from './hive-runs.js';
import { readPrompts } from './prompts.js';
import { fillPrompt } from './prompt-text.js';
import type { ReviewPlace } from './reviews.js';
import { readThread, readThreadEnd } from './thread.js';
import { readRecord, symbioteFolder } from './workspace-record.js';
import { answerOfHiveEvent, dueAnswer } from './issue-answering.js';
import { judgeTake } from './issue-record.js';
import type { HiveContext, WatchRequest, Landing } from './hive-context.js';

/** Lines of a check's output kept and sent, and their characters at most (a message's limit is 20,000). */
const OUTPUT_LINES = 60;

const OUTPUT_CHARS = 6_000;

export const lastLines = (text: string) =>
  text.replace(/\n+$/, '').split('\n').slice(-OUTPUT_LINES).join('\n').slice(-OUTPUT_CHARS);

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The merge queue's states while it has a branch: every one but its ends. */
export const QUEUED: ReadonlySet<MergeState> = new Set<MergeState>([
  'queued',
  'merging',
  'resolving',
  'checking',
  'needs-you',
  'ready',
]);

/** Whether `thread` has `message` as a prompt: its session took it with its hooks. */
export const arrived = (thread: ThreadEntry[], message: HiveMessage) =>
  thread.some((e) => e.kind === 'prompt' && e.at >= message.at && e.text === message.text);

export const short = (sha: string) => sha.slice(0, 7);

/** A time as the person's clock says it, "14:27": this process runs on their machine. */
const clockTime = (at: string) => new Date(at).toTimeString().slice(0, 5);

/** A branch as one folder's name in Symbiote's cache. */
export const slug = (branch: string) => branch.replace(/[^\w.-]+/g, '-');

/** Hive's events that may be a step answered on an issue (decisions 1071, 1084). */
const ANSWERED: ReadonlySet<string> = new Set([
  'request-opened',
  'landed',
  'stuck',
  'rounds-again',
]);

/** The same pause as the record's: its reason, window and reset (HV5): an event once a pause. */
function samePause(recorded: HivePause | undefined, pause: HivePause): boolean {
  return (
    recorded !== undefined &&
    recorded.reason === pause.reason &&
    recorded.until === pause.until &&
    recorded.minutes === pause.minutes &&
    recorded.scope === pause.scope &&
    recorded.why === pause.why &&
    recorded.folder === pause.folder
  );
}

/** A record whose rounds start again: those given back in the run before (decision 1365) are not. */
function withoutGiven({ given = 0, ...record }: HiveFile): HiveFile {
  return { ...record, rounds: record.rounds - given };
}

/** "$1.20". */
const dollars = (amount: number) => `$${amount.toFixed(2)}`;

/** A request Hive still waits on: open, or merged with the start branch not brought up yet. */
export function awaiting(request: HiveRequest | undefined): request is HiveRequest {
  return (
    request !== undefined &&
    (request.state === 'open' || (request.state === 'merged' && !request.pulled?.ok))
  );
}

/** The round step's functions. */
export function hiveRound(
  ctx: Pick<
    HiveContext,
    | 'actions'
    | 'closed'
    | 'lander'
    | 'leftovers'
    | 'log'
    | 'merges'
    | 'now'
    | 'pacing'
    | 'repo'
    | 'root'
    | 'workspaces'
  >,
  { watchRequest }: { watchRequest: WatchRequest },
) {
  const { actions, lander, leftovers, log, merges, now, pacing, repo, root, workspaces } = ctx;
  /** Messages that failed once: their failure is an event once. */
  const failed = new Set<string>();

  const stamp = () => now().toISOString();

  /** Writes a record, unless this runner stopped: a killed process writes nothing. */
  async function save(where: ReviewPlace, record: HiveFile): Promise<void> {
    if (ctx.closed) return;
    await writeHive(where, record);
  }

  async function event(
    where: ReviewPlace,
    branch: string,
    kind: string,
    data: Record<string, unknown> = {},
  ): Promise<void> {
    if (ctx.closed) return;
    const at = stamp();
    await hiveEvent(where, branch, at, kind, data);
    log?.info({ branch, hive: kind, ...data }, `hive ${kind}`);
    await judged(where, branch, kind, data, at);
    await answered(where, branch, kind, data, at);
    // Each stop Hive makes ends what the writer left running (HV7a, decision 1096).
    if (kind === 'stuck') await stopLeft(where, branch);
  }

  /**
   * Stops what the writer left running in its worktree (HV7a, decisions 1095, 1096): the processes
   * there with one of the sessions its thread names; the event says which. A failure is logged.
   */
  async function stopLeft(where: ReviewPlace, branch: string): Promise<void> {
    if (!leftovers || ctx.closed) return;
    try {
      const summary = await workspaces.summaryOf(branch);
      if (!summary) return;
      const thread = await readThread(symbioteFolder(where), branch, Number.POSITIVE_INFINITY);
      const sessions = [...new Set(thread.map((e) => e.session).filter(Boolean))];
      const processes = await leftovers(summary.worktree.path, sessions);
      if (processes.length > 0) await event(where, branch, 'processes-stopped', { processes });
    } catch (error) {
      log?.warn(
        { branch, error: (error as Error).message },
        'hive could not stop what a writer left',
      );
    }
  }

  /**
   * A step of a workspace from an issue, due to be answered on it (HV11, decision 1071): a request
   * opened, landed, stopped with its kind, going on after a stop (1084). Hive's runner writes it
   * at its tick.
   */
  async function answered(
    where: ReviewPlace,
    branch: string,
    kind: string,
    data: Record<string, unknown>,
    at: string,
  ): Promise<void> {
    if (!ANSWERED.has(kind)) return;
    try {
      const workspace = await readRecord(where, branch).catch(() => null);
      if (!workspace?.issue) return;
      const landing =
        kind === 'landed' ? (await readHive(where, branch))?.landings?.at(-1) : undefined;
      const step = answerOfHiveEvent(kind, data, { branch, at, ...(landing ? { landing } : {}) });
      if (!step) return;
      const { issue } = workspace;
      await dueAnswer(symbioteFolder(where), issue.number, step, {
        root,
        forge: { kind: issue.forge, host: issue.host, project: issue.project },
        at,
      });
    } catch (error) {
      log?.warn({ branch, error: (error as Error).message }, 'issue answer not due');
    }
  }

  /**
   * A take judged by how its workspace ended (HV10, decision 1066): right once landed; wrong when
   * its request was closed without a merge. Hive's own stops judge nothing.
   */
  async function judged(
    where: ReviewPlace,
    branch: string,
    kind: string,
    data: Record<string, unknown>,
    at: string,
  ): Promise<void> {
    const closed =
      kind === 'stuck' &&
      typeof data.note === 'string' &&
      data.note.includes('closed without a merge');
    if (kind !== 'landed' && !closed) return;
    const workspace = await readRecord(where, branch).catch(() => null);
    if (!workspace?.issue) return;
    await judgeTake(symbioteFolder(where), workspace.issue.number, branch, {
      right: kind === 'landed',
      why: kind === 'landed' ? 'landed' : 'closed',
      at,
    }).catch(() => undefined);
  }

  /**
   * What the writer's turn shows: its summary, the thread's last prompt, and whether the turn
   * ended after `since` (its prompt that new: before Hive's message arrives, the last report is
   * the turn before's). Null when the workspace is gone or cleaned up.
   */
  async function turnOf(where: ReviewPlace, branch: string, since: string) {
    const summary = await workspaces.summaryOf(branch);
    if (!summary) return null;
    const thread = await readThreadEnd(symbioteFolder(where), branch);
    const prompt = thread.findLast((e) => e.kind === 'prompt');
    const finished = summary.agent.state === 'ready' || summary.agent.state === 'done';
    const ended = finished && prompt !== undefined && prompt.at >= since;
    return { summary, thread, prompt, ended };
  }

  /** A message of Hive's, its placeholders filled. */
  const textOf = (key: HiveMessageKey, values: Record<string, string>) =>
    fillPrompt(readPrompts(root).text[key], values).trim();

  /** Hive's message to the writer, written in the record before it is sent (decision 653). */
  async function queue(
    where: ReviewPlace,
    record: HiveFile,
    key: HiveMessageKey,
    values: Record<string, string>,
    { stop = false }: { stop?: boolean } = {},
  ): Promise<HiveFile> {
    const at = stamp();
    const text = textOf(key, values);
    const open = openIn(record);
    const next: HiveFile = {
      ...record,
      step: 'writing',
      since: at,
      message: { key, text, at, ...(stop ? { stop: true as const } : {}) },
      ...(open ? { open } : {}),
    };
    delete next.interrupted;
    delete next.stop;
    if (ROUND_KEYS.has(key)) {
      // A round's message: its writer starts once it takes it (decision 1143), and it is what is
      // open from now on.
      delete next.wrote;
      delete next.open;
    }
    await save(where, next);
    await event(where, record.branch, 'message', { key, round: next.round });
    return next;
  }

  /**
   * Hive's last message once more, in the same round (decision 1364): nothing shows that the
   * writer took it up.
   */
  async function sendAgain(
    where: ReviewPlace,
    record: HiveFile,
    { key, text, stop }: HiveMessage,
  ): Promise<void> {
    const at = stamp();
    const next: HiveFile = {
      ...record,
      since: at,
      message: { key, text, at, ...(stop ? { stop } : {}), again: true },
    };
    await save(where, next);
    await event(where, record.branch, 'message', { key, round: next.round, again: true });
    await deliver(where, next);
  }

  /**
   * Sends the record's message unless its session has it already; kept for a retry when refused.
   * Sent once its prompt is in the thread (decision 718); taken when Claude Code took it and no
   * prompt came yet: the writing step watches that turn (decision 1364). Nothing goes to a branch
   * being landed (decision 717).
   */
  async function deliver(where: ReviewPlace, record: HiveFile): Promise<void> {
    const message = record.message;
    if (!message || message.sent || message.taken || ctx.closed) return;
    const landing = await landingOf(record.branch);
    if (landing) return leaveTo(where, record, landing);
    const symbiote = symbioteFolder(where);
    let copy: string | undefined;
    const thread = await readThreadEnd(symbiote, record.branch);
    if (!arrived(thread, message)) {
      // HV5: while Hive held its message, the person's reached the writer: theirs is the turn,
      // and the rounds start again (795), as at a stop.
      const prompt = thread.findLast((e) => e.kind === 'prompt');
      if (record.paused && prompt && prompt.at > message.at) {
        return roundsAgain(where, record, prompt.at);
      }
      // A resume starts a turn: through the gate (HV5, decision 796).
      if (!(await paced(where, record))) return;
      try {
        // Noted as Hive's (AR2, decision 741): the record says who sent it.
        ({ copy } = await workspaces.reply({
          branch: record.branch,
          text: message.text,
          by: 'hive',
          key: message.key,
          ...(message.stop ? { stop: true } : {}),
        }));
      } catch (error) {
        if (!failed.has(record.branch)) {
          failed.add(record.branch);
          await event(where, record.branch, 'send-failed', { error: (error as Error).message });
        }
        return;
      }
    }
    failed.delete(record.branch);
    const read = (await readHive(where, record.branch)) ?? record;
    if (read.message?.at !== message.at) return;
    // The round's writer starts here, past any pause the gate held it for (decision 1143).
    const fresh: HiveFile = read.wrote ? read : { ...read, wrote: stamp() };
    if (arrived(await readThreadEnd(symbiote, record.branch), message)) {
      await seen(where, fresh, message);
      return;
    }
    const taken: HiveFile = {
      ...fresh,
      message: { ...message, taken: stamp(), ...(copy ? { copy } : {}) },
    };
    await save(where, taken);
    await event(where, record.branch, 'taken', { key: message.key, ...(copy ? { copy } : {}) });
  }

  /** The message's prompt is in the thread: sent (decision 718). */
  async function seen(where: ReviewPlace, record: HiveFile, message: HiveMessage) {
    const next: HiveFile = { ...record, message: { ...message, sent: true } };
    await save(where, next);
    await event(where, record.branch, 'sent', { key: message.key });
    return next;
  }

  /**
   * A turn Hive cannot see (decision 719) that git shows nothing of either, and asking again did
   * not change it (1364): stopped for the person, with why; the writer is left as it is.
   */
  async function unseen(where: ReviewPlace, record: HiveFile): Promise<void> {
    const message = record.message;
    const at = clockTime(message ? (message.taken ?? message.at) : record.since);
    const copy = message?.copy
      ? ` (Claude Code took it into a copy of its session, ${message.copy}, whose hooks record nothing)`
      : '';
    const asked = `after Hive's message at ${at}${copy}${message?.again ? ', sent twice' : ''}`;
    const note = `the writer's turn cannot be seen: no prompt recorded ${message ? asked : `since its turn began at ${at}`}, and nothing new on its branch`;
    await stop(where, record, 'unseen', note, { data: { unseen: true } });
  }

  /**
   * Hive stops a workspace for the person: its kind (1072), its note, and what is open, which a
   * writer started again is told (decision 1366): `open`, when Hive was about to ask it, else what
   * the writer was last asked. `change` is what else the stop leaves in the record.
   */
  async function stop(
    where: ReviewPlace,
    record: HiveFile,
    kind: HiveStopKind,
    note: string,
    {
      open = openIn(record),
      change = {},
      data = {},
    }: {
      open?: HiveOpen | undefined;
      change?: Partial<HiveFile>;
      data?: Record<string, unknown>;
    } = {},
  ): Promise<void> {
    await moveTo(
      where,
      record,
      { ...change, step: 'stuck', stop: kind, note, message: undefined, open },
      'stuck',
      { note, stop: kind, ...data },
    );
  }

  /** Whether a branch is being landed (decision 717): merged, or in the merge queue. */
  async function landingOf(
    branch: string,
    known?: WorkspaceSummary | null,
  ): Promise<Landing | null> {
    const summary = known === undefined ? await workspaces.summaryOf(branch) : known;
    if (summary?.merged) return 'merged';
    const queue = await merges().catch(() => []);
    return queue.some((m) => m.branch === branch && QUEUED.has(m.state)) ? 'queued' : null;
  }

  /**
   * A branch being landed is left to its landing (decision 717): `landed` once merged, `landing`
   * while the merge queue has it; a message not sent yet is dropped.
   */
  async function leaveTo(
    where: ReviewPlace,
    record: HiveFile,
    landing: Landing,
    data: Record<string, unknown> = {},
  ): Promise<void> {
    const step = landing === 'merged' ? 'landed' : 'landing';
    if (landing === 'merged' && awaiting(record.request)) {
      // HV8: merged on its forge or outside its request, the forge says which: at its next read.
      const kept: HiveFile = { ...record };
      for (const key of ['message', 'check', 'review', 'interrupted'] as const) delete kept[key];
      if (Object.keys(kept).length !== Object.keys(record).length) await save(where, kept);
      return void (await watchRequest(where, kept));
    }
    await moveTo(
      where,
      record,
      { step, message: undefined, check: undefined, review: undefined, interrupted: undefined },
      step,
      landing === 'queued' ? { queued: true, ...data } : data,
    );
  }

  /**
   * The next check, or landing, of a commit that failed there before (decisions 1365, 1368): held
   * until its wait is over, the pause in the record once; the person's message meanwhile is their
   * turn. `unasked`: the writer could not be asked about them (1405). The record to go on with;
   * null: held, or the person's.
   */
  async function heldCheck(
    where: ReviewPlace,
    record: HiveFile,
    failures: readonly Failure[],
    unasked: boolean,
  ): Promise<HiveFile | null> {
    const until = waitsUntil(failures, unasked);
    const held = record.paused?.reason === 'check' ? record.paused : undefined;
    if (until !== undefined && now().getTime() < until) {
      const thread = await readThreadEnd(symbioteFolder(where), record.branch);
      const prompt = thread.findLast((e) => e.kind === 'prompt');
      if (prompt && prompt.at > record.since) {
        await roundsAgain(where, record, prompt.at);
        return null;
      }
      const last = failures.at(-1);
      const pause: HivePause = {
        reason: 'check',
        ...(last?.failed ? { why: last.failed } : {}),
        // The usage threshold every pause names: none held this one.
        pauseAt: 0,
        until: new Date(until).toISOString(),
        since: new Date(last?.ended ?? until).toISOString(),
      };
      if (!samePause(held, pause)) {
        await save(where, { ...record, paused: pause });
        await event(where, record.branch, 'paused', pauseEvent(pause));
      }
      return null;
    }
    if (!held) return record;
    const next: HiveFile = { ...record };
    delete next.paused;
    await save(where, next);
    await event(where, record.branch, 'goes-on', { reason: 'check' });
    return next;
  }

  /**
   * A workspace's rounds as the project says now (decision 1358): a change holds from the next one.
   * With those given back (1365).
   */
  const roundsOf = (record: HiveFile): number =>
    pacing ? pacing.config().rounds + (record.given ?? 0) : record.rounds;

  /** Whether the round a workspace is in is its last. */
  const isLastRound = (record: HiveFile): boolean => record.round >= roundsOf(record);

  /** The next round with `key`'s message, or the person once the rounds are spent. */
  async function nextRound(
    where: ReviewPlace,
    record: HiveFile,
    key: 'hive.check' | 'hive.review' | 'hive.commit',
    values: Record<string, string>,
    why: (round: number, rounds: number) => string,
  ): Promise<void> {
    const rounds = roundsOf(record);
    if (record.round >= rounds) {
      const open = { key, text: textOf(key, values), at: stamp() };
      return stop(where, record, 'rounds', why(record.round, rounds), { open, change: { rounds } });
    }
    const next = await queue(where, { ...record, round: record.round + 1, rounds }, key, values);
    await deliver(where, next);
  }

  /** Another failure of a commit that failed before (decision 1365): sent, in the same round. */
  async function tellAgain(
    where: ReviewPlace,
    record: HiveFile,
    values: Record<string, string>,
  ): Promise<void> {
    await deliver(where, await queue(where, record, 'hive.check', values));
  }

  /** A step's change, written, with its event. */
  async function moveTo(
    where: ReviewPlace,
    record: HiveFile,
    change: Partial<HiveFile>,
    kind: string | null,
    data: Record<string, unknown> = {},
  ): Promise<HiveFile> {
    const next: HiveFile = { ...record, ...change, since: change.since ?? stamp() };
    for (const key of Object.keys(change) as (keyof HiveFile)[]) {
      if (change[key] === undefined) delete (next as Partial<HiveFile>)[key];
    }
    // A pause holds a step's start (HV5): another step has none waiting.
    if (change.step !== undefined && change.step !== record.step) delete next.paused;
    if (next.step !== 'stuck') delete next.stop;
    await save(where, next);
    if (kind) await event(where, record.branch, kind, data);
    return next;
  }

  /**
   * The writer's spend (HV5, decision 801; HV7a, 1093), written when it changed: by `step` at
   * least, while the writer works (a look every 2 s would write each time).
   */
  async function noteSpent(
    where: ReviewPlace,
    record: HiveFile,
    writer: number | undefined,
    step = 0,
  ): Promise<HiveFile> {
    const was = record.spent?.writer;
    if (writer === undefined || was === writer) return record;
    if (was !== undefined && Math.abs(writer - was) < step) return record;
    const next: HiveFile = { ...record, spent: { writer, at: stamp() } };
    await save(where, next);
    return next;
  }

  /**
   * At or over `hive.budget` (decisions 801, 1094): the workspace stopped, with why, and true. At a
   * start, nothing more starts; `during` its turn, Hive stops its agent first.
   */
  async function overBudget(
    where: ReviewPlace,
    given: HiveFile,
    during: boolean,
    writer = given.spent?.writer,
  ): Promise<boolean> {
    const budget = pacing?.config().budget ?? null;
    if (budget === null) return false;
    const spend = spendOf(given, writer, budget);
    if (spend.total < budget) return false;
    const record = await noteSpent(where, given, writer);
    const who =
      spend.writer === undefined
        ? "the writer's cost not read"
        : `the writer ${dollars(spend.writer)}`;
    const reviews = spend.reviewed
      ? `${plural(spend.reviewed, 'review')} ${dollars(spend.reviews)}`
      : 'no review';
    const what = `${dollars(spend.total)} of ${dollars(budget)} (${who}, ${reviews})`;
    if (during) {
      await workspaces.stopAgent(record.branch).catch((error: unknown) => {
        log?.warn(
          { branch: record.branch, error: (error as Error).message },
          'hive could not stop a writer',
        );
      });
    }
    const note = during
      ? `its spend passed its budget during its turn: ${what}. Hive stopped its agent. Raise the budget in Settings, then send it a message to go on`
      : `its spend reached its budget: ${what}. Raise the budget in Settings, then send it a message to go on`;
    await stop(where, record, 'budget', note, {
      change: { paused: undefined },
      data: { spent: spend.total, budget },
    });
    return true;
  }

  /**
   * The one gate before an agent Hive starts (HV5, decisions 796–801): the writer's first start, a
   * message (a resume starts a turn), a restart, a running review. At or over its budget, the
   * workspace stops, with why. While Claude's usage is at or over the threshold, or unknown, the
   * start waits: the pause in the record (once a pause), the step kept. Once it may start, the
   * pause is gone. The record to start with; null: held or stopped. Without `pacing`, as before.
   */
  async function paced(
    where: ReviewPlace,
    given: HiveFile,
    { review = false }: { review?: boolean } = {},
  ): Promise<HiveFile | null> {
    if (!pacing || ctx.closed) return given;
    const thread = await readThreadEnd(symbioteFolder(where), given.branch);
    let record = await noteSpent(where, given, await pacing.writer(thread));
    if (await overBudget(where, record, false)) return null;
    // A writer's start waits on Claude Code's trust too (HV7a); a review (`claude -p`) does not.
    const pause = review ? await pacing.usage() : await pacing.hold();
    if (pause) {
      if (!samePause(record.paused, pause)) {
        await save(where, { ...record, paused: pause });
        await event(where, record.branch, 'paused', pauseEvent(pause));
      }
      return null;
    }
    if (record.paused) {
      const next: HiveFile = { ...record };
      delete next.paused;
      await save(where, next);
      await event(where, record.branch, 'goes-on', { reason: record.paused.reason });
      record = next;
    }
    return record;
  }

  /**
   * The person's message reached the writer: its turn, the rounds and Hive's answers in the
   * person's place counted again (795). A request the person closed is left behind (HV8): the
   * next landing opens a new one. After a stop, the event says so (`after: 'stuck'`, decision
   * 1084): a workspace from an issue says on it that it works again.
   */
  async function roundsAgain(where: ReviewPlace, given: HiveFile, at: string): Promise<void> {
    let record = withoutGiven(given);
    const after = record.step === 'stuck' ? { after: 'stuck' as const } : {};
    if (record.request?.state === 'closed') {
      record = { ...record };
      delete record.request;
    }
    // A new run once this one ran a check or a review (decision 1141); its writer starts here.
    const runs = await nextRun(where, record, {
      at,
      by: 'message',
      ...after,
      ...(after.after && record.note ? { note: record.note } : {}),
    });
    await moveTo(
      where,
      record,
      {
        ...runs,
        wrote: at,
        step: 'writing',
        round: 1,
        since: at,
        message: undefined,
        note: undefined,
        check: undefined,
        review: undefined,
        decided: undefined,
        paused: undefined,
      },
      'rounds-again',
      { prompt: at, ...after },
    );
  }

  /**
   * Pushes the workspace's branch to `origin` at `sha` (HV4, decision 768), never forced; the push
   * and git's words are in the record, and a refused one stops nothing.
   */
  async function pushOut(where: ReviewPlace, branch: string, sha: string): Promise<void> {
    if (!lander || ctx.closed) return;
    const remotes = await git(repo.root, ['remote']).catch(() => '');
    const result = remotes.split('\n').includes('origin')
      ? await pushBranch(repo, { remote: 'origin', sha, branch })
      : { ok: false as const, error: 'no remote named origin' };
    const fresh = await readHive(where, branch);
    if (!fresh || ctx.closed) return;
    const pushed = {
      at: stamp(),
      sha,
      ok: result.ok,
      ...(result.ok ? {} : { error: result.error }),
    };
    await save(where, { ...fresh, pushed });
    await event(where, branch, 'pushed', {
      commit: sha,
      ok: result.ok,
      ...(result.ok ? {} : { error: result.error }),
    });
  }

  /**
   * A landing that failed (769): written, then `hive.land` to the writer and the rounds again;
   * after 2 merges of the start branch, or a target diverged from its remote, Hive stops, with why.
   */
  async function landingFailed(
    where: ReviewPlace,
    record: HiveFile,
    landing: HiveLanding,
    { outcome, why }: { outcome: NonNullable<HiveLanding['outcome']>; why: string },
  ): Promise<void> {
    const done: HiveLanding = { ...landing, outcome, ended: landing.ended ?? stamp() };
    const after: HiveFile = {
      ...record,
      landings: [...(record.landings ?? []).slice(0, -1), done],
    };
    await save(where, after);
    await event(where, record.branch, 'land-failed', { outcome, into: done.into });
    // The merge's check, failing on a commit it failed on before (decision 1368): no merge of the
    // start branch is asked for, so none is counted. Nor is one past the first with none left.
    const failures = outcome === 'check-failed' ? failedLandings(after, done.at) : [];
    const before = failures.at(-2);
    const merges = Math.min((record.merges ?? 0) + (before ? 0 : 1), HIVE_MERGES + 1);
    const isSpent = merges > HIVE_MERGES;
    const values = {
      why,
      branch: record.branch,
      at: short(done.at),
      into: done.into,
      merge: String(merges),
      merges: String(HIVE_MERGES),
    };
    if (before && triedOut(failures)) {
      const open: HiveOpen = { key: 'hive.land', text: textOf('hive.land', values), at: stamp() };
      const note = `the check failed on its merge into ${done.into} ${failures.length} times, with nothing changed: ${done.failed ?? ''}`;
      return stop(where, after, 'check', note, { open });
    }
    // No merge is left to ask the writer for: the same commit lands once more, after a wait, before
    // Hive stops (decision 1405). The count past the last one says that nobody was asked.
    if (isSpent && failures.length === 1) return save(where, { ...after, merges });
    // The same words: the writer has said its branch is not the cause. The next landing waits.
    if (before && !isSpent && sameFailure(before, done)) return;
    if (outcome === 'diverged' || isSpent) {
      const plain = why.split('\n')[0]?.replace(/[.:]$/, '') ?? why;
      const times = `${HIVE_MERGES + 1} times${before ? ', nor once more after a wait' : ''}`;
      const note =
        outcome === 'diverged'
          ? (done.message ?? plain)
          : `could not land in ${done.into} ${times}: ${plain.replace(/`/g, '')}`;
      const open: HiveOpen = { key: 'hive.land', text: textOf('hive.land', values), at: stamp() };
      return stop(where, after, 'landing', note, { open });
    }
    // The landing sent back starts a new run (decision 1141).
    const runs = await nextRun(where, after, { at: stamp(), by: 'landing', outcome });
    const next = await queue(
      where,
      { ...withoutGiven(after), ...runs, merges, round: 1 },
      'hive.land',
      values,
    );
    await deliver(where, next);
  }

  /** Runs `work` as the workspace's one action in flight. */
  function act(branch: string, work: Promise<void>): Promise<void> {
    const done = work
      .catch((error: unknown) => {
        log?.warn({ branch, error: (error as Error).message }, 'hive step failed');
      })
      .finally(() => {
        if (actions.get(branch) === done) actions.delete(branch);
      });
    actions.set(branch, done);
    return Promise.resolve();
  }

  return {
    stamp,
    save,
    event,
    turnOf,
    queue,
    deliver,
    sendAgain,
    seen,
    unseen,
    stop,
    landingOf,
    leaveTo,
    heldCheck,
    isLastRound,
    nextRound,
    tellAgain,
    textOf,
    moveTo,
    noteSpent,
    overBudget,
    paced,
    roundsAgain,
    stopLeft,
    pushOut,
    landingFailed,
    act,
  };
}

export type HiveRoundSteps = ReturnType<typeof hiveRound>;
