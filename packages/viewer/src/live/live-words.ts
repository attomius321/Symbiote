// What Live's nodes say in Hive mode (V112c, decision 1171; V119), from what the stream's parts carry
// and nothing read for Live alone. A working group: its title and state in the sidebar's words
// (`hiveRowWords`), its round, each step's state as the stage track draws it (`hiveSteps`) with a
// fact, what goes on at its foot, its last steps. A participant on the spine: its name and a line
// from the `hive`, `merges` and `nucleus` parts. A hand-off: Hive's words for it. Pure.
import type {
  HivePause,
  IssueQueueEntry,
  LiveEnd,
  LiveHive,
  LiveShared,
  LiveStation,
  LiveWire,
  MergeList,
  PageAgentState,
  WorkspaceHive,
  WorkspaceSummary,
} from '@symbiote/core';
import { offWords } from '../settings/hive-switch.js';
import { plural } from '../ui/plural.js';
import { shownCommand } from '../workspaces/activity/classify.js';
import {
  durationWords,
  goesOnWords,
  pauseWords,
  requestKind,
  waitsForCheckout,
} from '../workspaces/hive-rounds.js';
import { modelName } from '../workspaces/run-choices.js';
import { hiveRowWords } from '../workspaces/workspace-groups.js';
import { activityText } from '../workspaces/workspace-next.js';
import { hiveSteps } from '../workspaces/workspace-steps.js';
import { workspaceName } from '../workspaces/workspaces.js';
import { moneyWords } from './live-figures.js';
import type { LiveGroupIn } from './live-groups.js';
import { callDone, lastSteps } from './live-last.js';
import { activeMerges, mergeWords, nucleusLine } from './live-shared-words.js';
import type {
  LiveGroupWords as GroupWords,
  LiveLook,
  LiveParticipantWords,
  LiveStationState,
  LiveStationWords,
  LiveStep,
  LiveTone,
  LiveWireIn,
} from './live-spec.js';

// The words' shapes are the engine's since V117a (decision 1226), under their names here.
export type { LiveLook, LiveParticipantWords, LiveStationState, LiveStationWords, LiveTone };

/** A group's words at Hive's stations (the engine's, `live-spec.ts`). */
export type LiveGroupWords = GroupWords<LiveStation>;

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
const short = (sha: string) => sha.slice(0, 7);
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
/** A check's time: "0.16 s" under a second; else "7 s", "7 min 23 s". */
const timeOf = (ms: number) => (ms < 1000 ? `${(ms / 1000).toFixed(2)} s` : durationWords(ms));
/** A landing that ended without landing, as the queue says it: "conflict", "check failed". */
const failedLanding = (hive: WorkspaceHive) => {
  const outcome = hive.landing?.outcome;
  return outcome !== undefined && outcome !== 'landed' ? outcome.replaceAll('-', ' ') : undefined;
};
/** "pull request #9", "merge request !3". */
const requestOf = (request: NonNullable<WorkspaceHive['request']>) =>
  `${requestKind(request).toLowerCase()} ${request.forge === 'gitlab' ? '!' : '#'}${request.number}`;

/** What goes on with a group's landing in the merge queue; null when the queue has no such entry. */
function landingWords(workspace: WorkspaceSummary, merges: MergeList | null) {
  const active = activeMerges(merges?.merges ?? []);
  const id = workspace.hive?.landing?.entry;
  const entry =
    active.find((m) => m.id === id) ?? active.find((m) => m.branch === workspace.branch);
  return entry ? mergeWords(entry, active) : null;
}

/** The writer's model and effort, as it was started: "Haiku 4.5, low effort". */
export function modelWords(workspace: WorkspaceSummary): string | undefined {
  const { model, effort } = workspace.agent;
  if (!model) return undefined;
  return `${modelName(model)}${effort ? `, ${effort} effort` : ''}`;
}

/** Each step's fact: the writer's model or its push, the check's, the review's, the landing's. */
function facts(
  workspace: WorkspaceSummary,
  merges: MergeList | null,
  acting: LiveStation | undefined,
): Partial<Record<LiveStation, string>> {
  const hive = workspace.hive!;
  const { live, check, review, landing, pushed, request } = hive;
  const out: Partial<Record<LiveStation, string>> = {};
  const model = modelWords(workspace);
  const write = acting !== 'write' && pushed ? `Pushed ${short(pushed.sha)}` : model;
  if (write) out.write = write;
  if (live?.kind === 'check') {
    if (live.commands.length > 1) out.check = `${live.step + 1} of ${live.commands.length}`;
  } else if (check) {
    out.check = check.ok
      ? `Passed in ${timeOf(check.ms)}`
      : `Failed${check.failed ? `: ${check.failed}` : ''}`;
  }
  // A running one's round is its group's, and its clock says the rest.
  if (live?.kind !== 'review' && review) {
    const VERDICTS: Partial<Record<typeof review.verdict, string>> = {
      approved: 'Passed',
      changes: plural(review.kept, 'defect'),
      failed: 'No answer',
    };
    out.review = VERDICTS[review.verdict] ?? 'Not run';
  }
  const land =
    landing?.outcome === 'landed'
      ? 'Landed'
      : landing?.outcome
        ? sentence(failedLanding(hive)!)
        : landing?.via === 'request'
          ? undefined
          : landing && landingWords(workspace, merges)?.fact;
  if (land) out.land = land;
  if (request) {
    const name = `${request.forge === 'gitlab' ? '!' : '#'}${request.number}`;
    out.request =
      acting === 'request'
        ? name
        : `${name}, ${request.conflict && request.state === 'open' ? 'a conflict' : request.state}`;
  }
  return out;
}

/** What the running review does: the reviewer's call, an install or a rerun; else it reads. */
function reviewingWords(live: Extract<WorkspaceHive['live'], { kind: 'review' }>): string {
  if (live.phase === 'install' && live.title) return `Running ${live.title}`;
  if (live.phase === 'rerun' && live.title)
    return `Rerunning ${live.title.split(' > ').at(-1) ?? live.title}`;
  const call = /^(\w+): ([\s\S]+)$/.exec(live.doing ?? '');
  return call ? activityText({ tool: call[1]!, subject: call[2]! }) : 'Reviewing the change';
}

/** A pause at a card's foot: until when, where that is known; the details have the rest. */
function pausedFoot(pause: HivePause, now: number): string {
  if (pause.reason === 'trust') return 'Paused, its folder is not trusted';
  if (pause.reason === 'unknown') return 'Paused, usage not known';
  return pause.until ? `Paused, goes on ${goesOnWords(pause.until, now)}` : 'Paused for usage';
}

/** Why a group stands still, whole: what its card's foot has the first of; the details'. */
export function whyWords(workspace: WorkspaceSummary, now: number): string | undefined {
  const { note, off, pause, request, step } = workspace.hive ?? {};
  if (step === 'stuck') return note && sentence(note);
  if (step && off) return sentence(offWords(step, request));
  return pause && workspace.agent.state !== 'working' ? pauseWords(pause, now) : undefined;
}

/** What goes on now, or what the person is to do: at the card's foot. */
function footOf(
  workspace: WorkspaceSummary,
  row: ReturnType<typeof hiveRowWords>,
  merges: MergeList | null,
  now: number,
): NonNullable<LiveGroupWords['live']> {
  const hive = workspace.hive!;
  const { live, landing, request } = hive;
  if (hive.step === 'landed') {
    return { words: `Landed in ${landing?.into ?? workspace.from ?? 'main'}`, tone: 'ok' };
  }
  if (hive.step === 'answered') return { words: 'Answered, with a report', tone: 'ok' };
  if (row.tone === 'fail') {
    return { words: sentence((hive.step === 'stuck' && hive.note) || row.detail), tone: 'fail' };
  }
  // Hive off (V112e, decision 1182): what it did to the group at its step, as its question says it
  // first; what turning it on does is the details'.
  if (hive.off)
    return { words: sentence(offWords(hive.step, request)).split(';')[0]!, tone: 'idle' };
  if (live?.kind === 'check') {
    const command = live.commands[live.step];
    return {
      words: command ? `Running ${command}` : 'Checking the change',
      tone: 'run',
      since: live.started,
    };
  }
  if (live?.kind === 'review') {
    return { words: reviewingWords(live), tone: 'run', since: live.started };
  }
  if (row.tone === 'you' && request) {
    return {
      words: waitsForCheckout(request)
        ? `Bring ${request.into} up to date`
        : `Merge ${requestOf(request)}`,
      tone: 'you',
      ...(landing ? { since: landing.queued } : {}),
    };
  }
  if (row.tone === 'info' && hive.pause) {
    return { words: pausedFoot(hive.pause, now), tone: 'info' };
  }
  if (hive.step === 'landing' && landing && !landing.outcome) {
    const said = landingWords(workspace, merges);
    return {
      words: said?.foot ?? `Landing in ${landing.into}`,
      tone: said?.yours ? 'you' : 'run',
      since: said?.since ?? landing.queued,
    };
  }
  const { doing, report, since } = workspace.activity ?? {};
  const subject = doing && 'subject' in doing ? doing.subject : undefined;
  return {
    words: !doing
      ? report
        ? 'Its turn ended'
        : row.word
      : 'thinking' in doing
        ? 'Thinking'
        : activityText({
            ...doing,
            ...(subject ? { subject: shownCommand(subject, workspace.worktree.path) } : {}),
          }),
    tone: row.tone === 'info' ? 'info' : 'run',
    ...(since ? { since } : {}),
  };
}

/**
 * Its last steps (V119), from the records the parts carry: its start, what its writer finished this
 * turn, its push, its check, its request, its landing.
 */
function stepsOf(workspace: WorkspaceSummary): LiveStep[] {
  const { check, landing, pushed, request } = workspace.hive!;
  const failed = failedLanding(workspace.hive!);
  return lastSteps([
    {
      at: workspace.created,
      words: workspace.issue
        ? `Started from issue #${workspace.issue.number}`
        : workspace.via === 'nucleus'
          ? 'Started by Alpha Ceph'
          : 'Started from your goal',
    },
    ...(workspace.activity?.recent ?? []).map((call) => ({
      at: call.at,
      words: callDone(call, workspace.worktree.path),
    })),
    ...(pushed?.ok ? [{ at: pushed.at, words: `Pushed ${short(pushed.sha)}` }] : []),
    ...(check?.started
      ? [
          {
            at: new Date(Date.parse(check.started) + check.ms).toISOString(),
            words: check.ok
              ? 'Its check passed'
              : `Its check failed${check.failed ? `: ${check.failed}` : ''}`,
          },
        ]
      : []),
    ...(request ? [{ at: request.opened, words: `Opened ${requestOf(request)}` }] : []),
    ...(landing && landing.via !== 'request'
      ? [{ at: landing.queued, words: 'Joined the merge queue' }]
      : []),
    ...(landing?.ended
      ? [
          {
            at: landing.ended,
            words: failed ? `Did not land: ${failed}` : `Landed in ${landing.into}`,
          },
        ]
      : []),
  ]);
}

/** Why a forming group waits, from the queue's own reason. */
function waitWords(wait: NonNullable<IssueQueueEntry['wait']>): string {
  switch (wait.kind) {
    case 'at-once':
      return wait.open.length
        ? `Waits for ${wait.open.map((o) => `#${o.number}`).join(', ')}: ${wait.atOnce} at once`
        : `Waits for a place: ${wait.atOnce} at once`;
    case 'turn':
      return `Waits for its turn, after #${wait.number}`;
    case 'pause':
      return pauseWords(wait.pause, 0);
    case 'bar':
      return `Waits: ${wait.judged} of ${wait.needed} issues judged`;
    case 'hive-off':
      return 'Waits: Hive is off';
    case 'cannot':
      return sentence(wait.why);
  }
}

/** A forming group's words: its issue, the queue's state and why it waits. */
function formingWords(group: LiveGroupIn, entry: IssueQueueEntry | undefined): LiveGroupWords {
  const issue = group.issue ?? entry?.number;
  const wait = entry?.wait;
  const status: LiveGroupWords['status'] =
    entry?.state === 'held'
      ? { word: 'Held for your start', tone: 'you' }
      : entry?.state === 'starting'
        ? { word: 'Starting', tone: 'run' }
        : wait?.kind === 'pause'
          ? { word: 'Held for usage', tone: 'info' }
          : wait
            ? { word: 'Waits for a place', tone: 'idle' }
            : { word: 'Taken', tone: 'idle' };
  return {
    title: `#${issue ?? '?'}${entry?.title ? ` ${entry.title}` : ''}`,
    status,
    look: 'forming',
    stations: Object.fromEntries(STATIONS.map((s) => [s, { state: 'todo' }])),
    live: {
      words: status.tone === 'you' ? 'Start it, or not' : wait ? waitWords(wait) : status.word,
      tone: status.tone,
    },
    last: entry ? [{ at: entry.labelledAt, words: `Labelled by ${entry.by}` }] : [],
  };
}

/** What a group's node says: see the file's head. */
export function groupWords(input: LiveGroupWordsInput): LiveGroupWords {
  const { group, workspace, merges, now } = input;
  const hive = workspace?.hive;
  if (!workspace || !hive) return formingWords(group, input.entry);
  const row = hiveRowWords(workspace, now);
  const status = { word: row.word.replace(/ (\d+)\/(\d+)$/, ' $1 of $2'), tone: row.tone };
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
  // Hive off: the step it left waits, neither acting nor paused (V112e).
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
  const live = footOf(workspace, row, merges, now);
  for (const [name, fact] of Object.entries(facts(workspace, merges, acting))) {
    const station = stations[name as LiveStation];
    if (station && fact) station.fact = fact;
  }
  // What acts counts its time: a clock while it runs, else how long it has waited.
  const acts = acting && stations[acting];
  if (acts && live.since) acts.since = live.since;
  const landed = hive.step === 'landed' || hive.step === 'answered';
  if (landed && group.leaves) live.leaves = group.leaves;
  const look: LiveLook | undefined = landed
    ? 'landed'
    : status.tone === 'fail'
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
    round: `Round ${hive.round} of ${hive.rounds}`,
    stations,
    ...(acting ? { acting } : {}),
    live,
    last: stepsOf(workspace),
  };
}

export interface LiveParticipantInput {
  hive: LiveHive | null;
  merges: MergeList | null;
  nucleus: PageAgentState | null;
  /** The groups in flight, as the toolbar's line counts them. */
  inFlight: number;
  now: number;
  /** The forge the requests and issues are on, when one says; Hive's requests open there now. */
  forge?: 'github' | 'gitlab';
  requests?: number;
  /** The branch groups land in, and the landings today, as the head counts them. */
  main?: string;
  landedToday?: number;
}

export const PARTICIPANT_NAMES: Record<LiveShared, string> = {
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

export const STATION_NAMES: Record<LiveStation, string> = {
  write: 'Write',
  check: 'Check',
  review: 'Review',
  land: 'Land',
  request: 'Request',
};
/** What each end of a wire is called, in a sentence. */
export const END_NAMES: Record<LiveEnd, string> = {
  ...PARTICIPANT_NAMES,
  ...STATION_NAMES,
  watch: 'the label watch',
  issues: 'the issue queue',
  classifier: 'the classifier',
  limits: 'the limits',
  'merge-queue': 'the merge queue',
  forge: 'the forge',
};
/** The same, with the forge and the branch it lands in by their own names: "Request to GitHub". */
export const endNames = (
  spine: Readonly<Record<LiveShared, LiveParticipantWords>>,
): Record<LiveEnd, string> => ({
  ...END_NAMES,
  main: spine.main.name,
  ...(spine.forge.name !== PARTICIPANT_NAMES.forge ? { forge: spine.forge.name } : {}),
});

/** What a participant on the spine says: see the file's head. */
export function participantWords(
  name: LiveShared,
  input: LiveParticipantInput,
): LiveParticipantWords {
  const { hive, merges } = input;
  const called = PARTICIPANT_NAMES[name];
  const says = (line: string, more: Partial<LiveParticipantWords> = {}): LiveParticipantWords => ({
    name: called,
    line,
    ...more,
  });
  const off = says('Off', { quiet: true });
  const queue = hive?.queue;
  switch (name) {
    case 'watch': {
      const watch = hive?.watch;
      if (!watch?.on) return off;
      const next = watch.at ? Date.parse(watch.at) + watch.every * 1000 : NaN;
      return Number.isFinite(next)
        ? says('Reads in', { next: new Date(next).toISOString() })
        : says(`Every ${watch.every} s`);
    }
    case 'issues': {
      if (!queue) return off;
      const waiting = queue.entries;
      const [first] = waiting;
      if (!first) return says('Empty');
      const starts = waiting.every((e) => e.state === 'starting');
      return says(
        waiting.length === 1
          ? `#${first.number} ${starts ? 'starts' : 'waits'}`
          : `${waiting.length} ${starts ? 'start' : 'wait'}`,
      );
    }
    case 'classifier': {
      if (!queue) return off;
      const reads = queue.entries.find((e) => e.state === 'classifying');
      if (reads) return says(`Reads #${reads.number}`);
      const { classifications } = queue.today;
      return says(classifications > 0 ? `${classifications} read today` : 'None read today');
    }
    case 'alpha':
      // Hive off: Nucleus by its own name (V112e, decision 1182).
      return { name: hive?.on === false ? 'Nucleus' : called, ...nucleusLine(input.nucleus) };
    case 'hive': {
      if (hive?.on === false) return off;
      const { inFlight } = input;
      return says(inFlight > 0 ? `${inFlight} in flight` : 'Nothing in flight', { lit: true });
    }
    case 'limits': {
      if (hive?.on === false) return off;
      const { pause, usage, budget } = hive?.limits ?? {};
      // For usage: the toolbar's line says it.
      if (pause) return says('Paused');
      const five = usage?.windows.find((w) => w.minutes === 300);
      if (five) return says(`Usage ${Math.round(five.usedPercent)} %`);
      return says(typeof budget === 'number' ? `${moneyWords(budget)} a workspace` : 'No budget');
    }
    case 'merge-queue': {
      const active = activeMerges(merges?.merges ?? []).length;
      return says(active > 0 ? `${active} merging` : 'Empty');
    }
    case 'main': {
      const { landedToday = 0, main = called } = input;
      return { name: main, line: `${landedToday} landed today` };
    }
    case 'forge': {
      const forge =
        input.forge === 'github' ? 'GitHub' : input.forge === 'gitlab' ? 'GitLab' : called;
      if (hive?.on === false) return { name: forge, line: 'Not read', quiet: true };
      const { requests = 0 } = input;
      return {
        name: forge,
        line: requests > 0 ? plural(requests, 'request') : 'No requests',
      };
    }
  }
}

/** Every participant on the spine, in its order: Issues, Hive, Landing. */
export const LIVE_SHARED = Object.keys(PARTICIPANT_NAMES) as LiveShared[];

/**
 * Every participant's words at `now`, from the parts: the forge the requests and issues are on and
 * the branch groups land in, from the groups' workspaces.
 */
export function liveParticipants(input: {
  workspaces: readonly WorkspaceSummary[];
  hive: LiveHive | null;
  merges: MergeList | null;
  nucleus: PageAgentState | null;
  inFlight: number;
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
    inFlight: input.inFlight,
    now: input.now,
    requests: ours.filter((w) => w.hive?.request?.state === 'open').length,
    ...(forge ? { forge } : {}),
    ...(main ? { main } : {}),
    ...(input.landedToday !== undefined ? { landedToday: input.landedToday } : {}),
  };
  return Object.fromEntries(
    LIVE_SHARED.map((name) => [name, participantWords(name, words)]),
  ) as Record<LiveShared, LiveParticipantWords>;
}

/**
 * What a line says of what was said (V119), the first that fits: at its participant, whose name says
 * where, so what happened alone; its card, its hover card and the details have the rest.
 */
const SHORT: readonly (readonly [RegExp, string])[] = [
  [/^Started (from its brief|its writer)$/, 'Started it'],
  [/^Started its (writer|rounds) again$/, 'Started it again'],
  [/^Paused\b.*$/, 'Paused it'],
  [/^(Queued|Landed|Answered)\b.*$/, '$1'],
  [/^(\d+ defects? proven)\b.*$/, '$1'],
  [/^(Spent \S+) of .+$/, '$1'],
  [/^Opened its request$/, 'Request opened'],
  [/^Updated its request$/, 'Request updated'],
  [/^Its request was (merged|closed)$/, 'Request $1'],
  // "Check failed: pnpm test"; "#14: classification failed" has its issue first.
  [/^([^#:]+):.*$/, '$1'],
];

/**
 * A hand-off in Live's words (V119), from the record's (core's `hive-words.ts`): its commit and its
 * reason in a sentence, where the feed sets a dot between them; and `short`, what its line says of
 * it: `Review passed`, `Pushed`.
 */
export function wireSaid(wire: LiveWire): LiveWireIn<LiveEnd> {
  const [what = '', detail] = wire.words
    .replace(/^Running review/, 'Review')
    .replace(/^Spend read:/, 'Spent')
    .split(' · ');
  const verb = / (started|refused)$/.exec(what)?.[1];
  const words = !detail
    ? what
    : verb
      ? `${what.slice(0, -verb.length)}of ${detail} ${verb}`
      : `${what}${what === 'Pushed' ? '' : ','} ${detail}`;
  const letIn = wire.kind === 'let-in' ? what.split(', ').length : 0;
  const fits = SHORT.find(([pattern]) => pattern.test(what));
  const short = letIn > 1 ? `${letIn} let in` : fits ? what.replace(...fits) : what;
  return { ...wire, words, ...(short !== words ? { short } : {}) };
}
