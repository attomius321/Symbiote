// Hive's checking step (HV2): the project's check on the branch's tip, run, watched and its
// failures sent back.
import type { HiveCheck, HiveCheckStep, WorkspaceSummary } from '@symbiote/core';
import { failedChecks, sameFailure, triedOut, wasAsked } from './hive-check-again.js';
import { readHive, type HiveFile } from './hive-record.js';
import { hiveLogId, hiveLogs } from './hive-live.js';
import { projectCheck } from './merge-config.js';
import { CHECK_MINUTES } from './programs.js';
import type { ReviewPlace } from './reviews.js';
import { readThreadEnd } from './thread.js';
import { symbioteFolder } from './workspace-record.js';
import type { Stop, Running, HiveContext } from './hive-context.js';
import { awaiting, type HiveRoundSteps, lastLines } from './hive-round.js';
import type { HiveReviewSteps } from './hive-reviewing.js';

/** The same commands, in the same order: a check's result holds only for the commands it ran. */
const sameCommands = (ran: string[] | undefined, now: string[]) =>
  ran !== undefined && ran.length === now.length && ran.every((c, i) => c === now[i]);

/** The checking step's functions. */
export function hiveChecking(
  ctx: Pick<HiveContext, 'checks' | 'closed' | 'repo' | 'root' | 'run' | 'workspaces'>,
  {
    act,
    event,
    heldCheck,
    isLastRound,
    landingOf,
    leaveTo,
    moveTo,
    nextRound,
    pushOut,
    roundsAgain,
    save,
    stamp,
    stop,
    tellAgain,
    textOf,
    turnOf,
    reviewing,
  }: Pick<
    HiveRoundSteps,
    | 'act'
    | 'event'
    | 'heldCheck'
    | 'isLastRound'
    | 'landingOf'
    | 'leaveTo'
    | 'moveTo'
    | 'nextRound'
    | 'pushOut'
    | 'roundsAgain'
    | 'save'
    | 'stamp'
    | 'stop'
    | 'tellAgain'
    | 'textOf'
    | 'turnOf'
  > &
    Pick<HiveReviewSteps, 'reviewing'>,
) {
  const { checks, repo, root, run, workspaces } = ctx;
  /**
   * Runs the project's check on the branch's tip (decision 654), unless a check of the same
   * commands passed on that commit already: then its review (decision 716). One that failed there
   * twice, with nothing changed, waits first (decision 1365), and so does one that failed there in
   * the last round (1405).
   */
  async function checking(
    where: ReviewPlace,
    given: HiveFile,
    known?: WorkspaceSummary,
  ): Promise<void> {
    let record = given;
    const summary = known ?? (await workspaces.summaryOf(record.branch));
    if (!summary?.tip) return;
    const landing = await landingOf(record.branch, summary);
    if (landing) return leaveTo(where, record, landing);
    const tip = summary.tip;
    const check = await projectCheck(repo, root, tip).catch(() => null);
    const passed =
      check &&
      record.checks.findLast(
        (c) => c.at === tip && c.ok && sameCommands(c.commands, check.commands),
      );
    if (passed) {
      const next = await moveTo(
        where,
        record,
        { step: 'reviewing', checked: tip, note: undefined },
        'reviewing',
        { passed: passed.round },
      );
      return reviewing(where, next);
    }
    if (!check) {
      // No check, but a review all the same (decision 674): the note stays for the person.
      const note = 'no check is set or found';
      const next = await moveTo(
        where,
        record,
        { step: 'reviewing', checked: tip, note },
        'reviewing',
        { note },
      );
      return reviewing(where, next);
    }
    const failures = failedChecks(record, tip);
    const unasked = isLastRound(record) && !wasAsked(failures, record.round);
    const due = await heldCheck(where, record, failures, unasked);
    if (!due) return;
    record = due;
    // HV8: with a request open, a push would put an unchecked commit on it; the landing pushes
    // what the rounds passed, and the request updates then (769's rounds before the push).
    const push = awaiting(record.request) ? Promise.resolve() : pushOut(where, record.branch, tip);
    return act(
      record.branch,
      push.then(() => runCheck(where, record, tip, check.commands, summary.worktree.path)),
    );
  }

  /**
   * The running check's place in its record (decisions 693, 694): read again, and written only
   * while the record is still checking and this runner still runs that check, so nothing written
   * meanwhile is undone by an older copy.
   */
  async function markCheck(
    where: ReviewPlace,
    branch: string,
    running: Running,
    check: NonNullable<HiveFile['check']>,
  ): Promise<void> {
    const fresh = await readHive(where, branch);
    if (fresh?.step !== 'checking' || checks.get(branch) !== running) return;
    const next: HiveFile = { ...fresh, check };
    delete next.interrupted;
    await save(where, next);
  }

  async function runCheck(
    where: ReviewPlace,
    record: HiveFile,
    tip: string,
    commands: string[],
    worktree: string,
  ): Promise<void> {
    const began = Date.now();
    const started = stamp();
    // Its log beside the record (decision 695): each command a step, its output as it comes.
    const id = hiveLogId(started);
    const log = hiveLogs(where, record.branch).of(id);
    const steps: HiveCheckStep[] = [];
    /** Runs one of its commands to its end; null: stopped before it, or Symbiote closes. */
    const once = async (command: string, again: boolean) => {
      const since = Date.now();
      const running: Running = {
        run: run(command, worktree, { onOutput: (chunk) => log.out(chunk), mark: id }),
      };
      checks.set(record.branch, running);
      if (running.run.pid !== undefined) {
        await markCheck(where, record.branch, running, {
          pid: running.run.pid,
          started,
          at: tip,
          commands,
          step: steps.length,
          since: stamp(),
          done: steps.map(({ ok, ms }) => ({ ok, ms })),
          log: id,
        });
      }
      if (steps.length === 0 && !again) {
        await event(where, record.branch, 'check-started', {
          round: record.round,
          commit: tip,
          commands,
          log: id,
        });
      }
      const { left, ...ended } = await running.run.done;
      checks.delete(record.branch);
      if (ctx.closed) return null;
      if (left) {
        // Nothing of a check outlives it: a server left on its port fails the next one (1369).
        log.out(`\nLeft running, stopped by Symbiote: ${left.map((p) => p.command).join(', ')}\n`);
        await event(where, record.branch, 'processes-stopped', { by: 'check', processes: left });
      }
      if (running.stopped) {
        await stoppedCheck(where, record.branch, running.stopped);
        return null;
      }
      const said = `\nStopped by Symbiote: it did not end within ${CHECK_MINUTES} minutes.\n`;
      if (ended.timedOut) log.out(said);
      return {
        ...ended,
        output: ended.output + (ended.timedOut ? said : ''),
        ms: Date.now() - since,
      };
    };
    let output = '';
    let failed: { command: string; how: string } | undefined;
    for (const command of commands) {
      if (ctx.closed) return;
      log.step('check', command);
      let ended = await once(command, false);
      // A command that failed runs once more, at once, before that counts (decision 1360).
      let first: number | undefined;
      if (ended && ended.code !== 0 && !ended.timedOut) {
        first = ended.ms;
        log.out('\nIt failed. Symbiote runs it once more before it counts.\n\n');
        ended = await once(command, true);
      }
      if (!ended) return;
      const ok = ended.code === 0;
      log.end(ok);
      output += ended.output;
      steps.push({ command, ok, ms: ended.ms, ...(first !== undefined ? { first } : {}) });
      if (!ok) {
        const how = ended.timedOut
          ? `did not end within ${CHECK_MINUTES} minutes`
          : 'failed twice in a row';
        failed = { command, how };
        break;
      }
    }
    const fresh = (await readHive(where, record.branch)) ?? record;
    const ran: HiveCheck = {
      round: fresh.round,
      // Its run and its writer's start (decisions 1141, 1143); a record before them has none.
      ...(fresh.run !== undefined ? { run: fresh.run } : {}),
      ...(fresh.wrote ? { wrote: fresh.wrote } : {}),
      at: tip,
      ok: !failed,
      ms: Date.now() - began,
      ...(failed ? { failed: failed.command } : {}),
      output: lastLines(output),
      started,
      commands,
      steps,
      log: id,
    };
    const after: HiveFile = { ...fresh, checks: [...fresh.checks, ran] };
    delete after.check;
    await save(where, after);
    // Passed on a commit it had failed on in this run: the change had not caused that, and the
    // round it cost is the workspace's again (decision 1365).
    const before = failedChecks(fresh, tip);
    const back = ran.ok && before[0] ? fresh.round - before[0].round : 0;
    await event(where, record.branch, 'check', {
      round: ran.round,
      ok: ran.ok,
      ms: ran.ms,
      ...(ran.failed ? { failed: ran.failed } : {}),
      ...(back > 0 ? { back } : {}),
    });
    // Merged or queued while it ran (HV3's record: a failure sent at 14:19:23, merged 14:22:42).
    const landing = await landingOf(record.branch);
    if (landing) return leaveTo(where, after, landing);
    if (!failed) {
      const next = await moveTo(
        where,
        after,
        {
          step: 'reviewing',
          checked: tip,
          note: undefined,
          ...(back > 0 ? { given: (after.given ?? 0) + back, rounds: after.rounds + back } : {}),
        },
        'reviewing',
      );
      return reviewing(where, next);
    }
    const { command, how } = failed;
    const values = {
      output: ran.output ?? '',
      command,
      failed: how,
      branch: record.branch,
      at: tip.slice(0, 7),
      round: String(ran.round),
      rounds: String(after.rounds),
    };
    const last = before.at(-1);
    if (!last || !wasAsked(before, after.round)) {
      // No round is left to ask the writer in, whose change may not be the cause: the next look
      // holds the check, which runs once more before Hive says that the rounds are spent (1405).
      if (!last && isLastRound(after)) return;
      return nextRound(
        where,
        after,
        'hive.check',
        values,
        // The card's words: plain text, no Markdown.
        (round, rounds) =>
          `the check failed in round ${round} of ${rounds}, and once more after a wait: ${command}`,
      );
    }
    // The commit it failed on before, with nothing changed since: no round (decision 1365).
    const failures = [...before, ran];
    if (triedOut(failures)) {
      const note = `the check failed ${failures.length} times on the same commit, with nothing changed: ${command}`;
      const open = { key: 'hive.check', text: textOf('hive.check', values), at: stamp() };
      return stop(where, after, 'check', note, { open });
    }
    // The same words: the writer has said its change is not the cause. The next look holds it.
    if (!sameFailure(last, ran)) await tellAgain(where, after, values);
  }

  /** A check stopped before its end: no result; the step kept, the person's turn, or the landing. */
  async function stoppedCheck(where: ReviewPlace, branch: string, why: Stop): Promise<void> {
    const record = await readHive(where, branch);
    if (!record || record.step === 'landed') return;
    if (why === 'merged' || why === 'queued') {
      return leaveTo(where, record, why, { stopped: 'check' });
    }
    if (why === 'took-over') {
      const turn = await turnOf(where, branch, record.since);
      await roundsAgain(where, record, turn?.prompt?.at ?? stamp());
      return;
    }
    const kept: HiveFile = { ...record, interrupted: true };
    delete kept.check;
    await save(where, kept);
    await event(where, branch, 'check-stopped', { why });
  }

  /**
   * While a check runs: the branch's landing stops it (decision 717), as does a message the writer
   * got (the person took over).
   */
  async function watchCheck(where: ReviewPlace, record: HiveFile): Promise<void> {
    const running = checks.get(record.branch);
    if (!running || running.stopped) return;
    const landing = await landingOf(record.branch);
    if (checks.get(record.branch) !== running || running.stopped) return;
    if (landing) {
      running.stopped = landing;
      running.run.kill();
      return;
    }
    const thread = await readThreadEnd(symbioteFolder(where), record.branch);
    const prompt = thread.findLast((e) => e.kind === 'prompt');
    if (prompt && prompt.at > record.since) {
      running.stopped = 'took-over';
      running.run.kill();
    }
  }

  return { checking, watchCheck };
}

export type HiveCheckSteps = ReturnType<typeof hiveChecking>;
