// What Live's nodes say (V112c, decision 1171), from what the stream's parts carry and nothing
// read for Live alone. A working group: its title and state in the sidenav's words
// (`hiveRowWords`), its round and the round's pips, each station's state as the stage track draws
// it (`hiveSteps`) and one fact, who acts now and what it does. A participant on the spine: its
// name and a line or two from the `hive`, `merges` and `nucleus` parts. Pure.
import type {
  IssueQueueEntry,
  LiveHive,
  LiveShared,
  LiveStation,
  MergeEntry,
  MergeList,
  PageAgentState,
  WorkspaceHive,
  WorkspaceSummary,
} from '@symbiote/core';
import type { LiveGroupIn } from './live-groups.js';
import { clockOf } from '../overview/day.js';
import { plural } from '../ui/plural.js';
import { offWords } from '../settings/hive-switch.js';
import { liveWords } from '../workspaces/hive-live.js';
import { costWords, durationWords, pauseWords, requestName } from '../workspaces/hive-rounds.js';
import { modelName } from '../workspaces/run-choices.js';
import { hiveRowWords } from '../workspaces/workspace-groups.js';
import { activityText } from '../workspaces/workspace-next.js';
import { hiveSteps } from '../workspaces/workspace-steps.js';
import { workspaceName } from '../workspaces/workspaces.js';

/** A tone as the sidenav's words give it. */
export type LiveTone = 'run' | 'ok' | 'fail' | 'info' | 'idle' | 'you';

/**
 * A station's hexagon: to come, done, acting (amber), the person's (violet), failed, paused, and
 * the step Hive off left (grey, V112e).
 */
export type LiveStationState = 'todo' | 'done' | 'now' | 'you' | 'bad' | 'info' | 'off';

/** A round's pip. */
export type LivePip = 'todo' | 'bad' | 'now' | 'ok' | 'you' | 'info' | 'off';

/**
 * How a group looks (V112e, decision 1181): forming dashed, landed green for its 30 s, stopped
 * red, the person's turn violet, Hive off translucent; a group in flight has none.
 */
export type LiveLook = 'forming' | 'landed' | 'stopped' | 'you' | 'off';

export interface LiveStationWords {
  state: LiveStationState;
  fact?: string;
  /** While it runs: since when, a clock after its fact the station counts on (`1:15`). */
  since?: string;
}

export interface LiveGroupWords {
  title: string;
  status: { word: string; tone: LiveTone };
  /** Under the title: when it started, or its issue's label. */
  sub: string;
  round?: { words: string; pips: LivePip[] };
  stations: Partial<Record<LiveStation, LiveStationWords>>;
  /** The station whose ring breathes: the agent's turn or the person's. */
  acting?: LiveStation;
  /** Who acts now and what it does, since when; a landed group, when it leaves. */
  live?: { who: string; words: string; tone: LiveTone; since?: string; leaves?: string };
  look?: LiveLook;
}

export interface LiveGroupWordsInput {
  group: LiveGroupIn;
  /** Its workspace; absent for a forming group. */
  workspace?: WorkspaceSummary;
  /** Its issue's entry in the queue, while it forms. */
  entry?: IssueQueueEntry;
  merges: MergeList | null;
  now: number;
}

const STATIONS = ['write', 'check', 'review', 'land'] as const;
/** "1st", "2nd", "11th", "23rd". */
const ordinal = (n: number) =>
  n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const short = (sha: string) => sha.slice(0, 7);
/** A check's time: "0.16 s" under a second, as the design's facts say it; else "7 s", "7 min 23 s". */
const timeOf = (ms: number) => (ms < 1000 ? `${(ms / 1000).toFixed(2)} s` : durationWords(ms));
/** A landing that ended without landing. */
const failedLanding = (hive: WorkspaceHive) =>
  hive.landing?.outcome !== undefined && hive.landing.outcome !== 'landed';
/** The merge queue's states in which an entry is ahead of every queued one (V112a's place). */
const AHEAD = new Set<MergeEntry['state']>([
  'merging',
  'resolving',
  'checking',
  'needs-you',
  'ready',
]);

/** A group's entry in the merge queue, and its place: the entry merging first, then the queued. */
export function queuePlace(
  workspace: WorkspaceSummary,
  merges: MergeList | null,
): { entry: MergeEntry; place?: number } | null {
  const list = merges?.merges ?? [];
  const id = workspace.hive?.landing?.entry;
  const entry =
    list.find((m) => m.id === id) ??
    list.find((m) => m.branch === workspace.branch && m.state !== 'landed' && m.state !== 'failed');
  if (!entry) return null;
  if (entry.state !== 'queued') return { entry };
  const ahead = list.filter(
    (m) => AHEAD.has(m.state) || (m.state === 'queued' && m.queued < entry.queued),
  ).length;
  return { entry, place: ahead + 1 };
}

/** What a landing in flight or ended says at Land. */
function landFact(workspace: WorkspaceSummary, merges: MergeList | null): string | undefined {
  const hive = workspace.hive!;
  const landing = hive.landing;
  if (landing?.outcome === 'landed') return `landed ${clockOf(landing.ended ?? landing.queued)}`;
  if (landing?.outcome) return landing.outcome.replaceAll('-', ' ');
  if (landing?.via === 'request' && hive.request) return requestName(hive.request).split(' ')[0];
  const queued = landing ? queuePlace(workspace, merges) : null;
  if (queued?.place !== undefined) return `queued ${ordinal(queued.place)}`;
  if (queued) return queued.entry.state === 'needs-you' ? 'waits for you' : 'merging';
  return undefined;
}

/** The writer's model and effort, as it was started. */
export function modelWords(workspace: WorkspaceSummary): string | undefined {
  const model = workspace.agent.model;
  if (!model) return undefined;
  return [modelName(model), workspace.agent.effort].filter(Boolean).join(' · ');
}

/** Each station's fact: the writer's model or its push, the check's, the review's, the landing's. */
function facts(
  workspace: WorkspaceSummary,
  merges: MergeList | null,
  acting: LiveStation | undefined,
): Partial<Record<LiveStation, string>> {
  const hive = workspace.hive!;
  const out: Partial<Record<LiveStation, string>> = {};
  const model = modelWords(workspace);
  const write =
    acting === 'write' ? model : hive.pushed ? `pushed ${short(hive.pushed.sha)}` : model;
  if (write) out.write = write;
  const live = hive.live;
  if (live?.kind === 'check') {
    out.check = live.commands[live.step] ?? 'check';
  } else if (hive.check) {
    out.check = hive.check.ok
      ? `passed · ${timeOf(hive.check.ms)}`
      : `failed${hive.check.failed ? `: ${hive.check.failed}` : ''}`;
  }
  if (live?.kind === 'review') {
    out.review = `round ${hive.round}`;
  } else if (hive.review) {
    const { verdict, kept } = hive.review;
    out.review =
      verdict === 'approved'
        ? 'passed'
        : verdict === 'changes'
          ? plural(kept, 'defect')
          : verdict === 'failed'
            ? 'failed'
            : 'not run';
  }
  const land = landFact(workspace, merges);
  if (land) out.land = land;
  const request = hive.request;
  if (request) {
    const name = requestName(request).split(' ')[0]!;
    out.request =
      acting === 'request'
        ? `${name} waits for you`
        : request.conflict && request.state === 'open'
          ? `${name} conflicts`
          : `${name} ${request.state}`;
  }
  return out;
}

/** Who acts now and what it does. */
function liveLine(
  workspace: WorkspaceSummary,
  status: LiveGroupWords['status'],
  facts: Partial<Record<LiveStation, string>>,
  merges: MergeList | null,
  now: number,
): LiveGroupWords['live'] {
  const hive = workspace.hive!;
  const running = liveWords(hive, now);
  if (hive.live?.kind === 'check' && running) {
    return {
      who: 'Check',
      words: running.detail ?? running.head,
      tone: 'run',
      since: hive.live.started,
    };
  }
  if (hive.live?.kind === 'review' && running) {
    return {
      who: 'Reviewer',
      words: running.detail ?? 'The reviewer reads the change',
      tone: 'run',
      since: hive.live.started,
    };
  }
  if (status.tone === 'you' && hive.request) {
    return {
      who: 'You',
      words: `merge ${requestName(hive.request)}`,
      tone: 'you',
      ...(hive.landing ? { since: hive.landing.queued } : {}),
    };
  }
  if (status.tone === 'info' && hive.pause) {
    return {
      who: 'Limits',
      words: pauseWords(hive.pause, now).replace(/^Paused: /, ''),
      tone: 'info',
    };
  }
  if (hive.step === 'stuck') return stoppedLine(workspace, now);
  if (hive.step === 'landed') {
    return { who: 'Merge queue', words: `landed in ${hive.landing?.into ?? 'main'}`, tone: 'ok' };
  }
  if (hive.step === 'landing' && hive.landing && !hive.landing.outcome) {
    const queued = queuePlace(workspace, merges);
    return {
      who: 'Merge queue',
      words: facts.land ?? (queued ? 'merging' : 'queued'),
      tone: 'run',
      since: hive.landing.queued,
    };
  }
  const activity = workspace.activity;
  const doing = activity?.doing;
  const words = doing
    ? 'thinking' in doing
      ? 'Thinking'
      : activityText(doing)
    : (activity?.report?.text ?? status.word);
  return {
    who: 'Writer',
    words,
    tone: status.tone === 'info' ? 'info' : 'run',
    ...(activity?.since ? { since: activity.since } : {}),
  };
}

/** Which station Hive stopped at: its landing, its review, its check, else the writer. */
const STOPPED_BY = ['Writer', 'Check', 'Reviewer', 'Merge queue'] as const;

/** A stopped group's line (V112e): who stopped it — its budget, the sandbox, a station — and why. */
function stoppedLine(workspace: WorkspaceSummary, now: number): LiveGroupWords['live'] {
  const hive = workspace.hive!;
  const note = hive.note;
  const words = note ?? hiveRowWords(workspace, now).detail;
  const who = note?.startsWith('its spend reached its budget')
    ? 'Budget'
    : note?.startsWith("Claude Code's sandbox")
      ? 'Sandbox'
      : hive.round >= hive.rounds
        ? (STOPPED_BY[hiveSteps(hive).at] ?? 'Hive')
        : 'Hive';
  return { who, words, tone: 'fail' };
}

/** What Hive off did to a group at its step, the words its question says (V112e, decision 1182). */
function offLine(hive: WorkspaceHive): LiveGroupWords['live'] {
  const request = hive.request
    ? { forge: hive.request.forge, number: hive.request.number }
    : undefined;
  return { who: 'Hive off', words: offWords(hive.step, request), tone: 'idle' };
}

/** A forming group's words: its issue, the queue's state and why it waits. */
function formingWords(group: LiveGroupIn, entry: IssueQueueEntry | undefined): LiveGroupWords {
  const issue = group.issue ?? entry?.number;
  const title = `#${issue ?? '?'}${entry?.title ? ` ${entry.title}` : ''}`;
  const wait = entry?.wait;
  const status: LiveGroupWords['status'] =
    entry?.state === 'held'
      ? { word: 'Held for your Start', tone: 'you' }
      : entry?.state === 'starting'
        ? { word: 'Starting', tone: 'run' }
        : wait?.kind === 'pause'
          ? { word: 'Held for usage', tone: 'info' }
          : wait
            ? { word: 'Waits for a place', tone: 'idle' }
            : { word: 'Taken', tone: 'idle' };
  const words =
    wait?.kind === 'at-once'
      ? `waits: ${wait.atOnce} at once${wait.open.length ? `, ${wait.open.map((o) => `#${o.number}`).join(', ')} ${wait.open.length === 1 ? 'is' : 'are'} open` : ''}`
      : wait?.kind === 'turn'
        ? `waits its turn: #${wait.number} first`
        : wait?.kind === 'pause'
          ? pauseWords(wait.pause, 0).replace(/^Paused: /, '')
          : wait?.kind === 'bar'
            ? `waits: ${wait.judged} of ${wait.needed} judged`
            : wait?.kind === 'hive-off'
              ? 'waits: Hive is off'
              : wait?.kind === 'cannot'
                ? wait.why
                : status.word;
  return {
    title,
    status,
    look: 'forming',
    sub: entry
      ? `labelled ${clockOf(entry.labelledAt)} by ${entry.by}`
      : 'no branch until it starts',
    stations: Object.fromEntries(STATIONS.map((s) => [s, { state: 'todo' }])),
    live: {
      who: 'Issue queue',
      words,
      tone: status.tone === 'you' ? 'you' : status.tone === 'info' ? 'info' : 'idle',
    },
  };
}

/** What a group's node says: see the file's head. */
export function groupWords(input: LiveGroupWordsInput): LiveGroupWords {
  const { group, workspace, merges, now } = input;
  const hive = workspace?.hive;
  if (!workspace || !hive) return formingWords(group, input.entry);
  const row = hiveRowWords(workspace, now);
  const status = { word: row.word, tone: row.tone };
  const model = hiveSteps(hive);
  const stations: Partial<Record<LiveStation, LiveStationWords>> = {};
  STATIONS.forEach((name, i) => {
    stations[name] = {
      state:
        i < model.at
          ? 'done'
          : i > model.at
            ? 'todo'
            : model.mark === 'bad'
              ? 'bad'
              : model.tone === 'info'
                ? 'info'
                : 'now',
    };
  });
  // A landing that conflicted or failed, sent back to the writer: Land says so until it lands.
  if (failedLanding(hive) && model.at < 3) stations.land = { state: 'bad' };
  // Hive off: the step it left grey, not acting nor paused (V112e).
  if (hive.off && hive.step !== 'stuck') {
    for (const station of Object.values(stations))
      if (station.state === 'now' || station.state === 'info') station.state = 'off';
  }
  let acting: LiveStation | undefined =
    model.at < 4 && model.mark !== 'bad' && model.tone === 'run' && !hive.off
      ? STATIONS[model.at]
      : undefined;
  if (hive.request) {
    const request = hive.request;
    stations.request = {
      state: request.state === 'merged' ? 'done' : request.state === 'closed' ? 'bad' : 'todo',
    };
    // Its merge on the forge is the person's turn: Land is done, the request waits for them.
    if (status.tone === 'you' && request.state === 'open') {
      stations.land = { state: 'done' };
      stations.request = { state: 'you' };
      acting = 'request';
    }
  }
  const said = facts(workspace, merges, acting);
  for (const [name, fact] of Object.entries(said)) {
    const station = stations[name as LiveStation];
    if (station && fact) station.fact = fact;
  }
  // What runs counts its time on.
  const running =
    hive.live?.kind === 'check' ? 'check' : hive.live?.kind === 'review' ? 'review' : undefined;
  if (running && hive.live && stations[running]) stations[running].since = hive.live.started;
  const current: LivePip =
    hive.step === 'landed' || hive.step === 'answered'
      ? 'ok'
      : hive.step === 'stuck'
        ? 'bad'
        : hive.off
          ? 'off'
          : status.tone === 'you'
            ? 'you'
            : status.tone === 'info'
              ? 'info'
              : 'now';
  const pips = Array.from({ length: Math.max(hive.rounds, hive.round) }, (_, i): LivePip =>
    i + 1 < hive.round ? 'bad' : i + 1 === hive.round ? current : 'todo',
  );
  const landed = hive.step === 'landed' || hive.step === 'answered';
  const live =
    hive.off && hive.step !== 'stuck' && !landed
      ? offLine(hive)
      : liveLine(workspace, status, said, merges, now);
  if (live && landed && group.leaves) live.leaves = group.leaves;
  const look: LiveLook | undefined = landed
    ? 'landed'
    : hive.step === 'stuck'
      ? 'stopped'
      : hive.off
        ? 'off'
        : status.tone === 'you'
          ? 'you'
          : undefined;
  return {
    title: workspaceName(workspace),
    status,
    ...(look ? { look } : {}),
    sub: `started ${clockOf(workspace.created)}${workspace.via === 'nucleus' ? ' by Alpha Ceph' : ''}`,
    round: { words: `round ${hive.round} of ${hive.rounds}`, pips },
    stations,
    ...(acting ? { acting } : {}),
    ...(live ? { live } : {}),
  };
}

/** A participant's words: its name, a line or two; `quiet` when it is off. */
export interface LiveParticipantWords {
  name: string;
  lines: string[];
  quiet?: true;
  /** `main`'s landings today, a star each (V112e, decision 1181). */
  stars?: number;
  /** The label watch's next read: its first line says in how long, counting down. */
  next?: string;
}

export interface LiveParticipantInput {
  hive: LiveHive | null;
  merges: MergeList | null;
  nucleus: PageAgentState | null;
  /** The groups drawn that have a workspace, and those that form. */
  groups: number;
  forming: number;
  now: number;
  /** The forge the requests and issues are on, when one says; the branch groups land in. */
  forge?: 'github' | 'gitlab';
  main?: string;
  /** The landings today, as the head counts them. */
  landedToday?: number;
}

const NAMES: Record<LiveShared, string> = {
  watch: 'Label watch',
  issues: 'Issue queue',
  classifier: 'Classifier',
  alpha: 'Alpha Ceph',
  hive: 'Hive',
  limits: 'Limits',
  'merge-queue': 'Merge queue',
  main: 'main',
  forge: 'Forge',
};
const quiet = (name: string, lines: string[]): LiveParticipantWords => ({
  name,
  lines,
  quiet: true,
});
const money = (dollars: number) => (Number.isInteger(dollars) ? `$${dollars}` : costWords(dollars));

/** What a participant on the spine says: see the file's head. */
export function participantWords(
  name: LiveShared,
  input: LiveParticipantInput,
): LiveParticipantWords {
  const { hive, merges, now } = input;
  const called = NAMES[name];
  switch (name) {
    case 'watch': {
      const watch = hive?.watch;
      if (!watch?.on) return quiet(called, ['off']);
      const next = watch.at ? Date.parse(watch.at) + watch.every * 1000 : NaN;
      return {
        name: called,
        lines: [`every ${watch.every} s`],
        ...(Number.isFinite(next) ? { next: new Date(next).toISOString() } : {}),
      };
    }
    case 'issues': {
      const queue = hive?.queue;
      if (!queue) return quiet(called, ['off']);
      const waiting = queue.entries;
      if (waiting.length === 0) return { name: called, lines: ['empty'] };
      const shown = waiting
        .slice(0, 3)
        .map((e) => `#${e.number}`)
        .join(', ');
      const more = waiting.length > 3 ? ` +${waiting.length - 3}` : '';
      const one = waiting.length === 1;
      const starting = waiting.every((e) => e.state === 'starting');
      const verb = starting ? (one ? 'starts' : 'start') : one ? 'waits' : 'wait';
      return { name: called, lines: [`${shown}${more} ${verb} · ${queue.atOnce} at once`] };
    }
    case 'classifier': {
      const queue = hive?.queue;
      if (!queue) return quiet(called, ['off']);
      const now = queue.entries.find((e) => e.state === 'classifying');
      if (now) return { name: called, lines: [`classifying #${now.number}`] };
      return {
        name: called,
        lines: [`today ${queue.today.classifications} · ${costWords(queue.today.cost)}`],
      };
    }
    case 'alpha': {
      const state = input.nucleus?.conversation?.state;
      const lines = [
        state === 'working' ? 'at work' : state === 'needs-you' ? 'waits for you' : 'idle',
      ];
      // Hive off: Nucleus by its own name (V112e, decision 1182).
      return hive?.on === false ? quiet('Nucleus', lines) : { name: called, lines };
    }
    case 'hive': {
      const groups =
        input.groups === 0 && !input.forming ? 'nothing in flight' : plural(input.groups, 'group');
      const lines = [
        hive?.on === false ? 'off' : 'on',
        input.forming ? `${groups} · ${input.forming} forming` : groups,
      ];
      return hive?.on === false ? quiet(called, lines) : { name: called, lines };
    }
    case 'limits': {
      const limits = hive?.limits;
      if (!limits) return { name: called, lines: [] };
      const lines: string[] = [];
      if (limits.pause) lines.push(pauseWords(limits.pause, now).replace(/^Paused: /, 'paused: '));
      const windows = limits.usage?.windows ?? [];
      const five = windows.find((w) => w.minutes === 300);
      const week = windows.find((w) => w.minutes === 10_080 && !w.scope);
      const usage = [
        five ? `usage ${Math.round(five.usedPercent)} %` : undefined,
        week ? `week ${Math.round(week.usedPercent)} %` : undefined,
      ].filter(Boolean);
      if (usage.length && !limits.pause) lines.push(usage.join(' · '));
      if (limits.budget !== null) lines.push(`${money(limits.budget)} a workspace`);
      if (hive?.on === false) {
        // Hive off holds nothing: off, its budget kept for when it is on.
        const budget = limits.budget !== null ? [`${money(limits.budget)} a workspace`] : [];
        return quiet(called, ['off', ...budget]);
      }
      return { name: called, lines };
    }
    case 'merge-queue': {
      const list = (merges?.merges ?? []).filter(
        (m) => m.state !== 'landed' && m.state !== 'failed',
      );
      if (list.length === 0) return { name: called, lines: ['empty'] };
      const merging = list.find((m) => AHEAD.has(m.state));
      const queued = list.filter((m) => m.state === 'queued').length;
      return {
        name: called,
        lines: [
          ...(merging ? [`merging ${merging.branch}`] : []),
          ...(queued ? [`${queued} queued`] : []),
        ],
      };
    }
    case 'main': {
      const landed = input.landedToday;
      if (landed === undefined) return { name: input.main ?? called, lines: [] };
      return {
        name: input.main ?? called,
        lines: [`${landed} landed today`],
        ...(landed > 0 ? { stars: landed } : {}),
      };
    }
    case 'forge': {
      const forge =
        input.forge === 'github' ? 'GitHub' : input.forge === 'gitlab' ? 'GitLab' : called;
      return hive?.on === false ? quiet(forge, ['not read']) : { name: forge, lines: [] };
    }
  }
}

/** Every participant on the spine, in its order: Issues, Hive, Landing. */
export const LIVE_SHARED = Object.keys(NAMES) as LiveShared[];

/**
 * Every participant's words at `now`, from the parts: the forge the requests and issues are on and
 * the branch groups land in, from the groups' workspaces.
 */
export function liveParticipants(input: {
  workspaces: readonly WorkspaceSummary[];
  hive: LiveHive | null;
  merges: MergeList | null;
  nucleus: PageAgentState | null;
  groups: readonly LiveGroupIn[];
  now: number;
  landedToday?: number;
}): Record<LiveShared, LiveParticipantWords> {
  const ours = input.workspaces.filter((w) => w.hive);
  const forge =
    ours.find((w) => w.hive?.request)?.hive?.request?.forge ??
    ours.find((w) => w.issue)?.issue?.forge;
  const main = ours.find((w) => w.hive?.landing)?.hive?.landing?.into ?? ours[0]?.from;
  const words: LiveParticipantInput = {
    hive: input.hive,
    merges: input.merges,
    nucleus: input.nucleus,
    groups: input.groups.filter((g) => !g.forming).length,
    forming: input.groups.filter((g) => g.forming).length,
    now: input.now,
    ...(forge ? { forge } : {}),
    ...(main ? { main } : {}),
    ...(input.landedToday !== undefined ? { landedToday: input.landedToday } : {}),
  };
  return Object.fromEntries(
    LIVE_SHARED.map((name) => [name, participantWords(name, words)]),
  ) as Record<LiveShared, LiveParticipantWords>;
}
