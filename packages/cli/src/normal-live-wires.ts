// Normal mode's Live wires (V117b, decisions 1230–1237): who talked to whom in the last two
// minutes, and what holds now, as `/api/events` sends them in its `normal` part. Pure: what the
// open workspaces' threads, their reviews, Nucleus's activity and the merge queue record goes in
// (`normal-live-read.ts` reads it), the part comes out. No words: the viewer writes them (V117c).
// Apart from Hive's wires (`live-wires.ts`): neither imports the other (`live-modes.test.ts`).
import type {
  MergeEntry,
  MergeState,
  NormalEnd,
  NormalLive,
  NormalStation,
  NormalTurn,
  NormalTurnBy,
  NormalWire,
  NormalWireKind,
  NucleusActivityLine,
  PromptFrom,
  ThreadEntry,
  Verdict,
} from '@symbiote/core';

/** How long a message stays in the part (decision 1236). */
export const MESSAGE_MS = 2 * 60_000;

/** A turn with no prompt or tool call this long is quiet: its session ended unrecorded (1233). */
export const QUIET_MS = 20 * 60_000;

/**
 * A question's own call starts as it is asked, its line written by another hook beside the
 * thread's: a call within this of the ask is not its answer (decision 1234).
 */
const ASKED_CALL_MS = 1_000;

/** An Approve's merge is queued as it is given: within this, the queue's entry is its wire (1237). */
const APPROVE_QUEUED_MS = 5_000;

/** An open workspace: its record, its thread's last entries, its verdicts, its newest call. */
export interface NormalGroupInput {
  record: { branch: string; created: string; planFirst: boolean; finished?: string; hive?: true };
  /** Oldest first, each prompt labelled by who sent it (`readThreadEnd`, AR2). */
  thread: readonly ThreadEntry[];
  verdicts: readonly Verdict[];
  /** When its activity file was last written: its newest call's start or end (decision 1234). */
  lastCall?: string;
}

/** What the part is made from (`normal-live-read.ts`). */
export interface NormalLiveInput {
  groups: readonly NormalGroupInput[];
  /** Nucleus's activity's last lines, oldest first. */
  nucleus: readonly NucleusActivityLine[];
  /** The merge queue's entries, as its file keeps them. */
  merges: readonly MergeEntry[];
}

/** Who started a turn, in the part's words: the person is `you`. */
const byOf = (from: PromptFrom | undefined): NormalTurnBy =>
  from === undefined || from === 'person' ? 'you' : from;

/** Prompts sent by you or one of Symbiote's senders: a background task's or a subagent's are not. */
const SENT: ReadonlySet<PromptFrom | undefined> = new Set<PromptFrom | undefined>([
  'person',
  'nucleus',
  'merger',
  'verdict',
  'hive',
  'check',
]);

/** A prompt to Nucleus that is not yours (decision 1222): a background task's, an agent's. */
const notYours = (text: string) => /^<(task-notification|agent-message)\b/.test(text.trimStart());

/** The merge states in which an entry is being merged: the one the queue is at. */
const RUNNING: ReadonlySet<MergeState> = new Set(['merging', 'resolving', 'checking']);

type Prompt = Extract<ThreadEntry, { kind: 'prompt' }>;

/** The part: the last two minutes' messages and what holds now, oldest first. */
export function normalWires(input: NormalLiveInput, now: number): NormalLive {
  const time = (at: string) => Date.parse(at);
  // Nothing after now: a moment is the same read from its records later (the tests).
  const past = (at: string) => time(at) <= now;
  const recent = (at: string) => past(at) && time(at) >= now - MESSAGE_MS;
  const wires: NormalWire[] = [];
  const wire = (
    id: string,
    kind: NormalWireKind,
    group: string | undefined,
    [from, to]: [NormalEnd, NormalEnd],
    at: string,
    more: Partial<Pick<NormalWire, 'holds' | 'place' | 'tool'>> = {},
  ) => wires.push({ id, kind, ...(group ? { group } : {}), from, to, at, ...more });
  const holds = { holds: true as const };

  const groups = input.groups.filter(
    ({ record }) =>
      !record.hive && past(record.created) && !(record.finished && past(record.finished)),
  );
  const merges = input.merges.filter((entry) => past(entry.queued));
  const turns: NormalTurn[] = [];

  for (const { record, thread, verdicts, lastCall } of groups) {
    const branch = record.branch;
    const entries = thread.filter((entry) => past(entry.at));
    const last = (kind: ThreadEntry['kind']) => entries.findLastIndex((e) => e.kind === kind);
    const p = last('prompt');
    const r = last('report');
    const ended = last('end');
    const start = entries.findIndex((e) => e.kind === 'prompt' && e.from === 'start');
    /** No prompt from you or Symbiote between the brief and `index`: a plan-first's plan stage. */
    const planStage = (index: number) =>
      record.planFirst &&
      start >= 0 &&
      start < index &&
      !entries.slice(start + 1, index).some((e) => e.kind === 'prompt' && SENT.has(e.from));
    const callAt = lastCall && past(lastCall) ? time(lastCall) : undefined;
    const answered = (at: string) => callAt !== undefined && callAt > time(at) + ASKED_CALL_MS;

    // Your messages (decision 1222): typed by you, for two minutes or until answered (1236); the
    // first after a plan, its OK.
    entries.forEach((entry, index) => {
      if (entry.kind !== 'prompt' || entry.from !== 'person' || !recent(entry.at)) return;
      if (entries.slice(index + 1).some((e) => e.kind === 'report')) return;
      const ok =
        planStage(index) && entries.slice(start + 1, index).some((e) => e.kind === 'report');
      const kind = ok ? 'ok' : 'said';
      wire(`${branch}@${entry.at}@${kind}`, kind, branch, ['you', 'work'], entry.at);
    });

    const prompt = p >= 0 ? (entries[p] as Prompt) : undefined;
    if (prompt && p > r && p > ended) {
      // In a turn: a question or a permission asked in it waits until a call follows it.
      const asks = entries
        .slice(p + 1)
        .filter((e) => e.kind === 'asks' || (e.kind === 'notice' && e.type === 'permission_prompt'))
        .at(-1);
      if (asks && !answered(asks.at)) {
        const kind =
          asks.kind === 'asks' && asks.tool === 'AskUserQuestion' ? 'question' : 'permission';
        wire(`${branch}@${asks.at}@${kind}`, kind, branch, ['work', 'you'], asks.at, holds);
      }
      const acted = Math.max(time(prompt.at), callAt ?? -Infinity);
      if (now - acted <= QUIET_MS) turns.push({ branch, since: prompt.at, by: byOf(prompt.from) });
    } else if (r >= 0 && r > p) {
      // Its turn ended in a report: its plan, or its work to review, until a verdict after it.
      const report = entries[r] as ThreadEntry;
      if (!verdicts.some((v) => past(v.at) && time(v.at) >= time(report.at))) {
        const plan = planStage(r);
        const [kind, station]: [NormalWireKind, NormalStation] = plan
          ? ['plan', 'plan']
          : ['report', 'review'];
        wire(`${branch}@${report.at}@${kind}`, kind, branch, [station, 'you'], report.at, holds);
      }
    }

    // A verdict is a message; an Approve's is the merge it queued, when it queued one.
    for (const verdict of verdicts) {
      if (!recent(verdict.at)) continue;
      const queued =
        verdict.event === 'approve' &&
        merges.some(
          (e) => e.branch === branch && time(e.queued) >= time(verdict.at) - APPROVE_QUEUED_MS,
        );
      if (queued) continue;
      const from = verdict.via === 'nucleus' ? 'nucleus' : 'you';
      wire(
        `${branch}@${verdict.at}@${verdict.event}`,
        verdict.event,
        branch,
        [from, 'review'],
        verdict.at,
      );
    }
  }

  // Nucleus (decisions 1222, 1232, 1235): your messages, its Confirms, its starts.
  const open = new Map(groups.map(({ record }) => [record.branch, record]));
  const asked = new Map<string, Extract<NucleusActivityLine, { kind: 'confirm' }>>();
  const answeredAsks = new Set<string>();
  const lines = input.nucleus.filter((line) => past(line.at));
  const reported = lines.findLast((line) => 'kind' in line && line.kind === 'report')?.at;
  for (const line of lines) {
    if ('kind' in line && line.kind === 'prompt') {
      const answered = reported !== undefined && time(reported) >= time(line.at);
      if (recent(line.at) && !answered && !notYours(line.text)) {
        wire(`nucleus@${line.at}@said`, 'said', undefined, ['you', 'nucleus'], line.at);
      }
    } else if ('kind' in line && line.kind === 'confirm') {
      if (line.stage === 'asked') asked.set(line.ask, line);
      else answeredAsks.add(line.ask);
    } else if (
      'phase' in line &&
      line.phase === 'end' &&
      // Each Symbiote call is written twice, by Claude Code's hook (`mcp__symbiote__…`) and by
      // Symbiote's server: the server's copy alone counts.
      line.source === 'symbiote' &&
      line.tool === 'start_workspace' &&
      recent(line.at)
    ) {
      const branch = /"branch":"([^"]+)"/.exec(line.output ?? '')?.[1];
      const record = branch ? open.get(branch) : undefined;
      if (!branch || !record) continue;
      const station = record.planFirst ? 'plan' : 'work';
      wire(`nucleus@${line.id}@started`, 'started', branch, ['nucleus', station], line.at);
    }
  }
  for (const [ask, line] of asked) {
    if (answeredAsks.has(ask) || line.stage !== 'asked' || !(time(line.until) > now)) continue;
    wire(`confirm@${ask}`, 'confirm', undefined, ['nucleus', 'you'], line.at, {
      ...holds,
      tool: line.tool,
    });
  }

  // The merge queue (V26a): normal mode's merges, by their place in it; Hive's are its own part's.
  const running = merges.filter((e) => RUNNING.has(e.state));
  const queued = merges
    .filter((e) => e.state === 'queued')
    .sort((a, b) => a.queued.localeCompare(b.queued));
  for (const entry of merges) {
    if (entry.by === 'hive') continue;
    const { branch, id } = entry;
    if (RUNNING.has(entry.state)) {
      const at = (entry.state === 'checking' ? entry.check?.started : undefined) ?? entry.updated;
      wire(
        `merge@${id}@${entry.state}`,
        entry.state as NormalWireKind,
        branch,
        ['merge', 'merge-queue'],
        at,
        holds,
      );
      wire(`merge@${id}@landing`, 'landing', branch, ['merge-queue', 'main'], at, holds);
      if (entry.state === 'resolving') {
        wire(`merge@${id}@conflict`, 'conflict', branch, ['merge-queue', 'merger'], at, holds);
      }
    } else if (entry.state === 'queued') {
      wire(`merge@${id}@queued`, 'queued', branch, ['merge', 'merge-queue'], entry.queued, {
        ...holds,
        place: running.length + queued.indexOf(entry) + 1,
      });
    } else if (entry.state === 'needs-you' || entry.state === 'ready') {
      wire(
        `merge@${id}@${entry.state}`,
        entry.state,
        branch,
        ['merge', 'you'],
        entry.updated,
        holds,
      );
    }
    // The merger's agent on the spine while it acts, and for two minutes after (decision 1224).
    const resolved =
      entry.resolution && !entry.resolution.needsYou ? entry.check?.started : undefined;
    if (resolved && recent(resolved)) {
      wire(`merge@${id}@resolved`, 'resolved', branch, ['merger', 'merge-queue'], resolved);
    }
    if (entry.landed && recent(entry.landed)) {
      wire(`merge@${id}@landed`, 'landed', branch, ['merge-queue', 'main'], entry.landed);
    }
  }
  const keptFrom = merges.map((e) => e.queued).sort()[0];

  // Oldest first; wires said at one time keep the order they were made in.
  wires.sort((a, b) => time(a.at) - time(b.at));
  turns.sort((a, b) => a.branch.localeCompare(b.branch));
  return { wires, turns, merges: keptFrom ? { keptFrom } : {} };
}
