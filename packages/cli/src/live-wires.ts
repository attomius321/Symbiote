// Live's wires (V112a, decisions 1145–1151): who talked to whom in Hive in the last minute, and
// what holds now, as `/api/events` sends them in its `hive` part. Pure: what Hive, the issues and
// the merge queue record goes in (`live-read.ts` reads it), the part comes out. Messages are their
// records' events, in Hive's words (`@symbiote/core`'s `hive-words.ts`, the Overview's); relations
// that hold are the records' state now (decision 1149). Groups never talk to each other: one end
// of every wire is Hive or another participant on the spine.
import {
  hiveWords,
  issueWords,
  pauseWords,
  queuedWords,
  queueStateWords,
  requestWords,
  spendWords,
  waitWords,
  wireWords,
  type HiveWords,
  type IssueQueueAnswer,
  type LiveEnd,
  type LiveGroup,
  type LiveHive,
  type LiveWire,
  type McpVia,
  type MergeEntry,
} from '@symbiote/core';
import { shownPause, type HiveFile } from './hive-record.js';

/** How long a message stays in the part (decision 1145): the page fades it after 30 s. */
export const WIRE_MS = 60_000;

/** Let-ins this close are one read of the label watch: one wire. */
const ONE_READ_MS = 2_000;

/** One line of Hive's events, or of an issue's (its `event` as `kind`): its time, the rest. */
export interface LiveLine {
  at: string;
  kind: string;
  data: Record<string, unknown>;
}

/** A Hive workspace: its record, its events (the last minute's at least), who started it. */
export interface LiveGroupInput {
  record: HiveFile;
  /** Oldest first. */
  events: readonly LiveLine[];
  /** The issue it was started from (HV10). */
  issue?: number;
  /** Started through Symbiote's tools: by Alpha Ceph (`nucleus`), or an agent (`mcp`). */
  via?: McpVia;
}

/** What the part is made from (`live-read.ts`). */
export interface LiveInput {
  on: boolean;
  groups: readonly LiveGroupInput[];
  /** Each issue's events, the last minute's at least, oldest first. */
  issues: readonly { number: number; events: readonly LiveLine[] }[];
  /** The merge queue's entries. */
  merges: readonly MergeEntry[];
  watch: LiveHive['watch'];
  queue: IssueQueueAnswer | null;
  limits: LiveHive['limits'];
}

/** Each of Hive's event kinds that draws a wire: its two ends. */
function hiveEnds(
  kind: string,
  data: Record<string, unknown>,
  started: LiveEnd,
): [LiveEnd, LiveEnd] | null {
  switch (kind) {
    case 'started':
      return [started, 'write'];
    case 'writer-started':
    case 'message':
    case 'send-failed':
    case 'restarted':
    case 'rounds-again':
      return ['hive', 'write'];
    case 'turn-ended':
    case 'answered':
      return ['write', 'hive'];
    case 'pushed':
      return ['write', 'forge'];
    case 'check-started':
      return ['hive', 'check'];
    case 'check':
    case 'check-stopped':
      return ['check', 'hive'];
    case 'review-started':
      return ['hive', 'review'];
    case 'review':
    case 'review-stopped':
      return ['review', 'hive'];
    case 'land-queued':
      return ['land', 'merge-queue'];
    case 'landed':
      return ['land', 'main'];
    case 'land-failed':
      return ['merge-queue', 'hive'];
    case 'stuck':
      return data.stop === 'budget'
        ? ['limits', 'write']
        : data.stop === 'sandbox'
          ? ['write', 'limits']
          : ['hive', 'write'];
    case 'paused':
      if (data.reason === 'check') return ['hive', 'check'];
      return data.reason === 'trust' ? ['hive', 'write'] : ['limits', 'write'];
    case 'goes-on':
      return data.reason === 'check' ? ['hive', 'check'] : ['limits', 'write'];
    case 'request-opened':
    case 'request-updated':
      return ['request', 'forge'];
    case 'request-reviewed':
    case 'request-review-failed':
      return ['hive', 'forge'];
    case 'request-merged':
    case 'request-closed':
      return ['forge', 'request'];
    default:
      return null;
  }
}

/** The station a pause holds, by the step its record stands at; its writer's start otherwise. */
const HELD_AT: Partial<Record<HiveFile['step'], LiveEnd>> = {
  checking: 'check',
  reviewing: 'review',
  landing: 'land',
};

/** An issue's event that draws a wire: its two ends. */
function issueEnds(kind: string): [LiveEnd, LiveEnd] | null {
  switch (kind) {
    case 'let-in':
    case 'left-out':
    case 'out':
      return ['watch', 'issues'];
    case 'classified':
    case 'classified-again':
    case 'failed':
      return ['classifier', 'issues'];
    case 'paused':
    case 'goes-on':
      return ['limits', 'issues'];
    default:
      return null;
  }
}

/** The merge states in which an entry is being merged: the one the queue is at. */
const MERGING: ReadonlySet<MergeEntry['state']> = new Set(['merging', 'resolving', 'checking']);

/** The part: the last minute's messages and what holds now, oldest first. */
export function liveWires(input: LiveInput, now: number): LiveHive {
  const since = now - WIRE_MS;
  // Nothing after now: a moment of a run is the same read from its records later (the tests).
  const recent = (at: string) => {
    const t = Date.parse(at);
    return t >= since && t <= now;
  };
  // A group is there from its start.
  const groups = input.groups.filter(({ record }) => !(Date.parse(record.started) > now));
  const wires: LiveWire[] = [];
  const wire = (
    id: string,
    kind: string,
    group: LiveGroup | undefined,
    [from, to]: [LiveEnd, LiveEnd],
    words: HiveWords,
    at: string,
    holds = false,
  ) =>
    wires.push({
      id,
      kind,
      ...(group ? { group } : {}),
      from,
      to,
      tone: words.tone,
      icon: words.icon,
      words: wireWords(words),
      at,
      ...(holds ? { holds: true as const } : {}),
    });

  /** Each issue's group: its branch once a workspace was started from it. */
  const byIssue = new Map<number, LiveGroup>();
  const byBranch = new Map<string, LiveGroup>();
  for (const { record, issue } of groups) {
    const group: LiveGroup = { branch: record.branch, ...(issue ? { issue } : {}) };
    byBranch.set(record.branch, group);
    if (issue) byIssue.set(issue, group);
  }
  const issueGroup = (number: number): LiveGroup => byIssue.get(number) ?? { issue: number };
  const branchGroup = (branch: string): LiveGroup => byBranch.get(branch) ?? { branch };

  for (const { record, events, issue, via } of groups) {
    const group = branchGroup(record.branch);
    const started: LiveEnd = issue ? 'issues' : via === 'nucleus' ? 'alpha' : 'hive';
    // A running check or review is a relation from its start (decision 1149): its start's message
    // is left out while it runs, and Hive off stops them both.
    const checking = input.on && record.step === 'checking' ? record.check : undefined;
    const reviewing = input.on && record.step === 'reviewing' ? record.review : undefined;
    const into = record.landings?.at(-1)?.into ?? record.request?.into;
    for (const event of events) {
      if (!recent(event.at)) continue;
      if (event.kind === 'check-started' && checking) continue;
      if (event.kind === 'review-started' && reviewing) continue;
      const data =
        event.kind === 'message' && into
          ? { ...event.data, into }
          : event.kind === 'stuck'
            ? { ...event.data, rounds: record.rounds }
            : event.data;
      const words = hiveWords(event.kind, data);
      const ends = hiveEnds(event.kind, event.data, started);
      if (!words || !ends) continue;
      wire(`${record.branch}@${event.at}@${event.kind}`, event.kind, group, ends, words, event.at);
    }
    if (checking) {
      const words = hiveWords('check-started', { commit: checking.at });
      if (words) {
        wire(
          `${record.branch}@check@${checking.started}`,
          'check-started',
          group,
          ['hive', 'check'],
          words,
          checking.started,
          true,
        );
      }
    }
    if (reviewing) {
      const words = hiveWords('review-started', { commit: reviewing.at });
      if (words) {
        wire(
          `${record.branch}@review@${reviewing.started}`,
          'review-started',
          group,
          ['hive', 'review'],
          words,
          reviewing.started,
          true,
        );
      }
    }
    const pause = input.on ? shownPause(record) : undefined;
    if (pause) {
      const from: LiveEnd =
        pause.reason === 'trust' || pause.reason === 'check' ? 'hive' : 'limits';
      wire(
        `${record.branch}@paused@${pause.since}`,
        'paused',
        group,
        [from, HELD_AT[record.step] ?? 'write'],
        pauseWords(pause.reason),
        pause.since,
        true,
      );
    }
    const request = record.request;
    if (request?.state === 'open') {
      wire(
        `${record.branch}@request@${request.number}`,
        'request',
        group,
        ['request', 'forge'],
        requestWords(request.number, request.conflict === true, request.into),
        request.read ?? request.opened,
        true,
      );
    }
    if (record.spent && recent(record.spent.at)) {
      wire(
        `${record.branch}@spend@${record.spent.at}`,
        'spend',
        group,
        ['write', 'limits'],
        spendWords(record.spent.writer, input.limits.budget),
        record.spent.at,
      );
    }
  }

  // The merge queue (V26a): Hive's landings, by their place in it.
  const merging = input.merges.filter((entry) => MERGING.has(entry.state));
  const queued = input.merges
    .filter((entry) => entry.state === 'queued')
    .sort((a, b) => a.queued.localeCompare(b.queued));
  for (const entry of merging) {
    if (entry.by !== 'hive') continue;
    wire(
      `merge@${entry.id}@merging`,
      'merging',
      branchGroup(entry.branch),
      ['merge-queue', 'main'],
      queuedWords('merging', 1, entry.into),
      entry.updated,
      true,
    );
  }
  for (const [index, entry] of queued.entries()) {
    if (entry.by !== 'hive') continue;
    wire(
      `merge@${entry.id}@queued`,
      'queued',
      branchGroup(entry.branch),
      ['land', 'merge-queue'],
      queuedWords('queued', merging.length + index + 1, entry.into),
      entry.queued,
      true,
    );
  }

  // The issues' events (HV9b–HV13b): the let-ins of one watch read are one wire.
  const letIns = input.issues
    .flatMap(({ number, events }) =>
      events.filter((e) => e.kind === 'let-in' && recent(e.at)).map((e) => ({ number, at: e.at })),
    )
    .sort((a, b) => a.at.localeCompare(b.at));
  for (let i = 0; i < letIns.length;) {
    const first = letIns[i];
    if (!first) break;
    const read = [first];
    while (i + read.length < letIns.length) {
      const next = letIns[i + read.length];
      if (!next || Date.parse(next.at) - Date.parse(first.at) > ONE_READ_MS) break;
      read.push(next);
    }
    i += read.length;
    const numbers = read.map((r) => r.number).sort((a, b) => a - b);
    const words = issueWords('let-in', {}, numbers);
    if (!words) continue;
    const only = numbers.length === 1 ? numbers[0] : undefined;
    wire(
      `let-in@${first.at}@${numbers.join(',')}`,
      'let-in',
      only !== undefined ? issueGroup(only) : undefined,
      ['watch', 'issues'],
      words,
      first.at,
    );
  }
  for (const { number, events } of input.issues) {
    for (const event of events) {
      if (event.kind === 'let-in' || !recent(event.at)) continue;
      const words = issueWords(event.kind, event.data, [number]);
      const ends = issueEnds(event.kind);
      if (!words || !ends) continue;
      wire(
        `issue@${number}@${event.at}@${event.kind}`,
        event.kind,
        issueGroup(number),
        ends,
        words,
        event.at,
      );
    }
  }

  // The issue queue (HV13b): each issue's step or wait that holds now.
  for (const entry of input.queue?.entries ?? []) {
    const group = issueGroup(entry.number);
    const step = queueStateWords(entry.state);
    const at = entry.labelledAt;
    if (step) {
      const ends: [LiveEnd, LiveEnd] =
        entry.state === 'classifying' ? ['issues', 'classifier'] : ['issues', 'write'];
      wire(`queue@${entry.number}@${entry.state}`, entry.state, group, ends, step, at, true);
      continue;
    }
    if (!entry.wait) continue;
    const words = waitWords(entry.wait);
    if (!words) continue;
    const ends: [LiveEnd, LiveEnd] =
      entry.wait.kind === 'pause'
        ? ['limits', 'issues']
        : entry.wait.kind === 'cannot'
          ? ['classifier', 'issues']
          : ['issues', 'write'];
    wire(`queue@${entry.number}@${entry.wait.kind}`, entry.wait.kind, group, ends, words, at, true);
  }

  wires.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  return {
    on: input.on,
    wires,
    watch: input.watch,
    queue: input.queue,
    limits: input.limits,
  };
}
