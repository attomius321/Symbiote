// Live's details in Hive mode (V112d, decision 1174; V119): what the picked group, step, participant
// or Hive has to say, as `LivePicked.tsx` draws it. A group's are its steps, what the step shown said
// last — the writer's calls from its activity, the reviewer's lines from its review's log — its
// hand-offs, its rounds, its spend and its agent; everything else is what the stream's parts carry
// (1171), in the words the canvas, the Overview and the Run tab already use. Lists have the newest
// first. Pure: `liveCardReads` says what to read, `liveCard` what the details say once it is read.
import type {
  ActivityEntry,
  HiveCheckStep,
  HiveLogLine,
  HiveSpend,
  IssueRecord,
  LiveHive,
  LiveEnd,
  LiveShared,
  LiveStation,
  MergeAgentEvent,
  MergeList,
  WorkspaceHive,
  WorkspaceHiveDetail,
  WorkspaceSummary,
} from '@symbiote/core';
import { queueChip } from '../issues/queue.js';
import { timeOfDay } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import { shownCommand } from '../workspaces/activity/classify.js';
import { durationText } from '../workspaces/activity/words.js';
import { checkSteps, clockWords, tryWords } from '../workspaces/hive-live.js';
import {
  costWords,
  durationWords,
  goesOnWords,
  landingOutcome,
  pauseWords,
  requestKind,
  requestState,
  reviewWords,
  verdictWords,
  windowWords,
} from '../workspaces/hive-rounds.js';
import { modelName } from '../workspaces/run-choices.js';
import { liveJumpHref } from '../workspaces/tab-address.js';
import { agentFacts, hiveFacts } from '../workspaces/workspace-facts.js';
import { hiveSteps } from '../workspaces/workspace-steps.js';
import { workspaceName } from '../workspaces/workspaces.js';
import type { LivePick } from './hive-live-spec.js';
import { hiveSetFacts, moneyWords, type HiveSet } from './live-figures.js';
import type { LiveGroupIn } from './live-groups.js';
import { handOffs } from './live-hand-offs.js';
import { callDone, callLines, CALLS, firstLine } from './live-last.js';
import { ordinal, queueCard } from './live-shared-words.js';
import type {
  LiveJumpWords,
  LiveMeter,
  LivePickedWords,
  LiveRow,
  LiveSaid,
  LiveSection,
  LiveTone,
  LiveWireIn,
} from './live-spec.js';
import {
  endNames,
  STATION_NAMES,
  whyWords,
  type LiveGroupWords,
  type LiveParticipantWords,
} from './live-words.js';

/** Where the details go: a workspace's tab, the Issues page, a page of Symbiote's, the forge. */
export interface LiveJump extends LiveJumpWords {
  kind: 'terminal' | 'run' | 'issue' | 'forge' | 'request' | 'page';
}
export type LiveCard = LivePickedWords<LivePick, LiveJump>;
type Section = LiveSection<LivePick>;
type Row = LiveRow<LivePick>;

export interface LiveCardInput {
  pick: LivePick;
  groups: readonly LiveGroupIn[];
  groupWords: Readonly<Record<string, LiveGroupWords>>;
  participants: Readonly<Record<LiveShared, LiveParticipantWords>>;
  workspaces: readonly WorkspaceSummary[];
  hive: LiveHive | null;
  merges: MergeList | null;
  /** The wires drawn now, aged by the page's clock, in Live's words. */
  wires: readonly LiveWireIn<LiveEnd>[];
  now: number;
  /** How Hive is set, for its own details. */
  set?: HiveSet;
  /** A group's records, as read for its details; absent or null until read. */
  tools?: readonly ActivityEntry[] | null;
  detail?: WorkspaceHiveDetail | null;
  review?: readonly HiveLogLine[] | null;
  /** A forming group's classification, as the Issues page reads it (V112e, decision 1184). */
  classification?: IssueRecord | null;
}

const STATIONS = ['write', 'check', 'review', 'land'] as const;

const short = (sha: string) => sha.slice(0, 7);
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
/** A list's words where the pages it comes from set a dot between them. */
const commas = (text: string) => text.replaceAll(' · ', ', ');
const facts = (...pairs: (readonly [string, string] | false | undefined)[]) =>
  pairs.flatMap((pair) => (pair ? [{ name: pair[0], value: pair[1] }] : []));
/** A command's time as the check's facts say it: "0.16 s" under a second, else a clock. */
const checkTime = (ms: number) => (ms < 1000 ? `${(ms / 1000).toFixed(2)} s` : clockWords(ms));
/** A quote's or a summary's longest shown: the Run tab has it whole. */
const QUOTE = 280;
const cut = (text: string) =>
  text.length > QUOTE ? `${text.slice(0, QUOTE - 1).trimEnd()}…` : text;

/** The workspace of a group, when it has one. */
const workspaceOf = (input: Pick<LiveCardInput, 'workspaces'>, key: string) =>
  input.workspaces.find((w) => w.branch === key && w.hive);

/** The step a group's details speak for: the one picked, else the one acting, else where it is. */
function shownStation(
  pick: Extract<LivePick, { kind: 'group' }>,
  words: LiveGroupWords | undefined,
  hive: WorkspaceHive,
): LiveStation {
  if (pick.station) return pick.station;
  if (words?.acting) return words.acting;
  if (hive.request && hive.landing?.via === 'request' && hive.step === 'landing') return 'request';
  return STATIONS[Math.min(hiveSteps(hive).at, 3)] ?? 'land';
}

/** The log the reviewer's lines are read from: the running review's, else the last one's. */
function reviewLog(hive: WorkspaceHive, detail: WorkspaceHiveDetail | null | undefined) {
  if (hive.live?.kind === 'review') return hive.live.log;
  return detail?.reviews.at(-1)?.log;
}

/**
 * What the details read for `input.pick`: a group's branch, its activity when the writer's lines
 * show, its review's log when the reviewer's do (`detail`, once read, names an ended review's);
 * Hive's detail is read for every group with a workspace. Null: nothing to read.
 */
export function liveCardReads(
  input: Pick<LiveCardInput, 'pick' | 'workspaces' | 'groupWords'>,
  detail: WorkspaceHiveDetail | null,
): { branch: string; tools: boolean; log?: string } | null {
  const { pick } = input;
  if (pick.kind !== 'group') return null;
  const workspace = workspaceOf(input, pick.key);
  if (!workspace?.hive) return null;
  const station = shownStation(pick, input.groupWords[pick.key], workspace.hive);
  const log = station === 'review' ? reviewLog(workspace.hive, detail) : undefined;
  return { branch: workspace.branch, tools: station === 'write', ...(log ? { log } : {}) };
}

/**
 * The issue whose classification the details read: a forming group's, while it is picked (V112e,
 * decision 1184); null for anything else.
 */
export function liveFormingRead(
  input: Pick<LiveCardInput, 'pick' | 'groups' | 'workspaces'>,
): number | null {
  const { pick } = input;
  if (pick.kind !== 'group' || workspaceOf(input, pick.key)?.hive) return null;
  return input.groups.find((g) => g.key === pick.key && g.forming)?.issue ?? null;
}

/** The details: see the file's head. */
export function liveCard(input: LiveCardInput): LiveCard {
  const { pick } = input;
  if (pick.kind === 'participant') return participantCard(input, pick.name);
  if (pick.kind === 'group') {
    const workspace = workspaceOf(input, pick.key);
    if (workspace?.hive) return groupCard(input, pick, workspace, workspace.hive);
    if (input.groups.some((g) => g.key === pick.key)) return formingCard(input, pick.key);
  }
  return hiveCard(input);
}

// ---------- A group ----------

/**
 * A workspace's terminal and Run tab, its issue here and on the forge, its request; first and filled,
 * what the person is to do: its request while it waits for their merge, its Run tab once it stopped.
 */
function groupJumps(
  workspace: WorkspaceSummary,
  hive: WorkspaceHive,
  tone: LiveTone | undefined,
): LiveJump[] {
  const { branch, issue } = workspace;
  const { request } = hive;
  const jumps: LiveJump[] = [
    {
      kind: 'terminal',
      label: 'Open Terminal',
      href: liveJumpHref(branch, 'terminal'),
      keys: '↵',
    },
    { kind: 'run', label: 'Run', href: liveJumpHref(branch, 'run'), keys: 'r' },
  ];
  if (issue) {
    jumps.push(...issueJumps(issue.number, issue.forge, issue.url, !request));
  }
  if (request) {
    const kind = request.forge === 'gitlab' ? 'Merge Request !' : 'Pull Request #';
    jumps.push({
      kind: 'request',
      label: `${kind}${request.number}`,
      href: request.url,
      external: true,
      keys: '⇧O',
    });
  }
  const next =
    tone === 'you'
      ? jumps.find((jump) => jump.kind === 'request')
      : tone === 'fail'
        ? jumps.find((jump) => jump.kind === 'run')
        : undefined;
  return next ? [{ ...next, next: true }, ...jumps.filter((jump) => jump !== next)] : jumps;
}

/** An issue here and on its forge; `O` opens the forge's unless a request has it. */
function issueJumps(
  number: number,
  forge: 'github' | 'gitlab',
  url: string,
  key: boolean,
): LiveJump[] {
  return [
    { kind: 'issue', label: `Issue #${number}`, href: `/issues?number=${number}`, keys: 'o' },
    {
      kind: 'forge',
      label: `Issue on ${forge === 'gitlab' ? 'GitLab' : 'GitHub'}`,
      href: url,
      external: true,
      ...(key ? { keys: '⇧O' } : {}),
    },
  ];
}

/** A rerun's title: its test's name, the last part of its path through the suites. */
const testName = (title: string) => title.split(' > ').at(-1) ?? title;
/** The reviewer's answer for Symbiote, JSON: the log's own words say it is being written. */
const isAnswer = (text: string) => /^\s*[{`]/.test(text);

/** The reviewer's lines from its review's log: its calls and their results, its words, its steps. */
function reviewerLines(log: readonly HiveLogLine[]): LiveSaid[] {
  const lines: LiveSaid[] = [];
  let open: { line: LiveSaid; rerun?: true } | null = null;
  let saying = false;
  const start = (line: LiveSaid, rerun = false) => {
    lines.push(line);
    open = { line, ...(rerun ? { rerun: true } : {}) };
  };
  const end = (how: (rerun: boolean) => LiveSaid['end']) => {
    const ended = open && !open.line.end ? how(open.rerun === true) : undefined;
    if (open && ended) open.line.end = ended;
    open = null;
  };
  for (const line of log) {
    const at = new Date(line.at).toISOString();
    if ('step' in line) {
      saying = false;
      open = null;
      if (line.step === 'rerun') start({ at, words: `Reran ${testName(line.title)}` }, true);
      else if (line.step === 'install' || line.step === 'check')
        start({ at, words: `Ran ${line.title}` });
    } else if ('end' in line) {
      const { ok, ms } = line.end;
      end((rerun) => ({
        words: rerun ? (ok ? 'passed' : 'failed') : durationText(ms),
        tone: ok ? (rerun ? 'ok' : 'idle') : 'fail',
      }));
      saying = false;
    } else if ('agent' in line) {
      const event: MergeAgentEvent = line.agent;
      if ('say' in event) {
        const last = lines.at(-1);
        if (saying && last?.quote) last.words += event.say;
        else if (!isAnswer(event.say)) {
          lines.push({ at, words: event.say, quote: true });
          saying = true;
        }
        continue;
      }
      saying = false;
      if ('tool' in event) {
        const subject = firstLine(shownCommand(event.input, ''));
        start({ at, words: callDone({ tool: event.tool, subject }, '') });
      } else if ('result' in event) {
        end(() => ({ words: event.result, tone: 'idle' }));
      } else if ('note' in event) {
        start({ at, words: event.note });
      }
    }
  }
  for (const line of lines) if (line.quote) line.words = cut(line.words.trim());
  return lines.slice(-CALLS).reverse();
}

/** A check's commands: running now, else the last check's, each with how it ran and its time. */
export function checkLines(
  hive: WorkspaceHive,
  detail: WorkspaceHiveDetail | null | undefined,
  now: number,
): { lines: LiveSaid[]; end?: string } {
  const live = hive.live;
  if (live?.kind === 'check') {
    const lines = checkSteps(live, now).map((step, i): LiveSaid => {
      const done = live.done[i];
      // A command ended says its own time, as the check's facts do ("0.16 s"); the rest the Run tab's.
      const time = done ? checkTime(done.ms) : step.time;
      const tone = step.mark === 'failed' ? 'fail' : step.mark === 'running' ? 'run' : 'idle';
      return {
        mark: step.mark,
        words: step.command,
        ...(time ? { end: { words: time, tone } } : {}),
      };
    });
    return { lines, ...(hive.pushed ? { end: `On ${short(hive.pushed.sha)}` } : {}) };
  }
  const check = detail?.checks.at(-1) ?? hive.check;
  if (!check) return { lines: [] };
  const end = `On ${short(check.at)}`;
  const steps = check.steps ?? [];
  const how = (
    step: Pick<HiveCheckStep, 'ok' | 'ms' | 'first'>,
  ): Pick<LiveSaid, 'mark' | 'end'> => ({
    mark: step.ok ? 'passed' : 'failed',
    end: { words: tryWords(step, checkTime(step.ms)), tone: step.ok ? 'idle' : 'fail' },
  });
  if (steps.length === 0) {
    const words = check.ok ? 'Passed' : `Failed${check.failed ? `: ${check.failed}` : ''}`;
    return { lines: [{ words, ...how({ ok: check.ok, ms: check.ms }) }], end };
  }
  const ran = steps.map((step): LiveSaid => ({ words: step.command, ...how(step) }));
  const rest = (check.commands ?? [])
    .slice(steps.length)
    .map((command): LiveSaid => ({ mark: 'waiting', words: command }));
  return { lines: [...ran, ...rest], end };
}

/** A landing's lines: each one queued, and how it ended. */
function landLines(
  hive: WorkspaceHive,
  detail: WorkspaceHiveDetail | null | undefined,
): LiveSaid[] {
  const landings = detail?.landings ?? (hive.landing ? [hive.landing] : []);
  return landings
    .flatMap((landing): LiveSaid[] => [
      ...(landing.via !== 'request'
        ? [{ at: landing.queued, icon: 'queued' as const, words: 'Joined the merge queue' }]
        : []),
      ...(landing.outcome && landing.ended
        ? [
            {
              at: landing.ended,
              icon: landing.outcome === 'landed' ? ('merge' as const) : ('stopped' as const),
              words: commas(landingOutcome(landing, hive.request)),
            },
          ]
        : []),
    ])
    .slice(-CALLS)
    .reverse();
}

/** A request: its state as last read, Symbiote's review on it, its pull. */
function requestSection(request: NonNullable<WorkspaceHive['request']>): Section {
  const { pulled, read, error } = request;
  return {
    kind: 'facts',
    label: requestKind(request),
    facts: facts(
      ['State', requestState(request).text],
      ['Opened', timeOfDay(request.opened)],
      read !== undefined && ['Last read', `${timeOfDay(read)}${error ? ', not since' : ''}`],
      ['Review', sentence(reviewWords(request).replace(/^Symbiote’s review: /, ''))],
      pulled && [
        request.into,
        pulled.ok
          ? `Brought up to the forge’s at ${timeOfDay(pulled.at)}`
          : `Not brought up: ${pulled.error ?? ''}`,
      ],
    ),
  };
}

/** What the step shown said last. */
function stationSection(
  input: LiveCardInput,
  workspace: WorkspaceSummary,
  hive: WorkspaceHive,
  station: LiveStation,
  acting: boolean,
): Section {
  const { detail, now } = input;
  switch (station) {
    case 'write':
      return {
        kind: 'said',
        label: acting ? 'This turn' : 'The writer’s last calls',
        lines: input.tools
          ? callLines(input.tools, {
              worktree: workspace.worktree.path,
              working: workspace.agent.state === 'working',
            })
          : [],
        none: input.tools ? 'No call yet' : 'Reading its calls',
      };
    case 'check': {
      const { lines, end } = checkLines(hive, detail, now);
      return {
        kind: 'said',
        label: 'Check',
        ...(end ? { end } : {}),
        lines,
        none: 'No check yet',
      };
    }
    case 'review': {
      const running = hive.live?.kind === 'review';
      const last = running ? undefined : detail?.reviews.at(-1);
      return {
        kind: 'said',
        label: 'Review',
        ...(last ? { end: `Round ${last.round}` } : {}),
        ...(last?.summary ? { lead: cut(last.summary) } : {}),
        lines: input.review ? reviewerLines(input.review) : [],
        none:
          input.review === null || (running && input.review === undefined)
            ? 'Reading its log'
            : 'No review yet',
      };
    }
    case 'land':
      return {
        kind: 'said',
        label: 'Landing',
        lines: landLines(hive, detail),
        none: 'Not landing yet',
      };
    case 'request':
      return hive.request
        ? requestSection(hive.request)
        : { kind: 'said', label: 'Request', lines: [], none: 'No request yet' };
  }
}

/** Each round's review that ended: its verdict, its time and what it cost, the newest first. */
function roundsRows(detail: WorkspaceHiveDetail): Row[] {
  const run = detail.run ?? 1;
  return detail.reviews
    .filter((r) => (r.run ?? 1) === run)
    .map((r): Row => {
      const { text, tone } = verdictWords(r);
      return {
        tone: tone === 'ok' ? 'ok' : tone === 'bad' ? 'fail' : 'idle',
        words: `Round ${r.round}: ${text.charAt(0).toLowerCase()}${text.slice(1)}`,
        end: [durationWords(r.ms), ...(r.cost !== undefined ? [costWords(r.cost)] : [])].join(', '),
      };
    })
    .reverse();
}

/** What a workspace spent, of its budget: its writer and its reviews. */
function spendSection(spend: HiveSpend): Section {
  const { budget, reviewed, reviews, total, writer } = spend;
  return {
    kind: 'facts',
    label: 'Spend',
    facts: facts(
      ['Spent', `${costWords(total)}${budget !== undefined ? ` of ${moneyWords(budget)}` : ''}`],
      ['Writer', writer === undefined ? 'Not read' : costWords(writer)],
      [
        'Reviews',
        reviewed === 0
          ? 'None yet'
          : `${costWords(reviews)}, ${reviewed === 1 ? 'one review' : plural(reviewed, 'review')}`,
      ],
    ),
  };
}

function groupCard(
  input: LiveCardInput,
  pick: Extract<LivePick, { kind: 'group' }>,
  workspace: WorkspaceSummary,
  hive: WorkspaceHive,
): LiveCard {
  const { detail } = input;
  const words = input.groupWords[pick.key];
  const station = shownStation(pick, words, hive);
  const since = words?.live?.since;
  // Why it stands still, whole, where its card's foot had less room for it.
  const why = whyWords(workspace, input.now);
  const rounds = detail ? roundsRows(detail) : [];
  const agent = [
    ...agentFacts(workspace, { nucleus: 'Alpha Ceph' }),
    ...(detail ? hiveFacts(detail) : []),
  ];
  return {
    title: workspaceName(workspace),
    branch: workspace.branch,
    state: {
      ...(words?.status ?? { word: 'Hive', tone: 'idle' }),
      ...(words?.look === 'stopped' ? { stopped: true as const } : {}),
      ...(since ? { since } : {}),
    },
    ...(why ? { about: why } : {}),
    jumps: groupJumps(workspace, hive, words?.status.tone),
    sections: [
      {
        kind: 'steps',
        label: 'Progress',
        ...(words?.round ? { end: words.round } : {}),
        steps: [...STATIONS, ...(hive.request ? ['request' as const] : [])].map((name) => {
          const said = words?.stations[name];
          return {
            name: STATION_NAMES[name],
            state: said?.state ?? 'todo',
            ...(said?.fact ? { end: said.fact } : {}),
            shown: name === station,
            pick: { kind: 'group', key: pick.key, station: name },
          };
        }),
      },
      stationSection(input, workspace, hive, station, words?.acting === station),
      handOffs(
        input.wires.filter((w) => w.group?.branch === workspace.branch),
        endNames(input.participants),
        false,
      ),
      ...(rounds.length ? [{ kind: 'rows' as const, label: 'Rounds', rows: rounds }] : []),
      ...(detail?.spend ? [spendSection(detail.spend)] : []),
      {
        kind: 'facts',
        label: 'Agent',
        facts: agent.map(({ name, value }) => ({ name, value })),
      },
    ],
  };
}

// ---------- A forming group ----------

function formingCard(input: LiveCardInput, key: string): LiveCard {
  const words = input.groupWords[key];
  const number = input.groups.find((g) => g.key === key)?.issue;
  const entry = input.hive?.queue?.entries.find((e) => e.number === number);
  const record = input.classification;
  return {
    title: words?.title ?? `#${number ?? '?'}`,
    state: words?.status ?? { word: 'Forming', tone: 'idle' },
    jumps:
      number === undefined
        ? []
        : record
          ? issueJumps(number, record.forge.kind, record.url, true)
          : issueJumps(number, 'github', '', true).slice(0, 1),
    sections: [
      {
        kind: 'facts',
        label: 'In the issue queue',
        ...(entry ? { end: ordinal(entry.place) } : {}),
        facts: entry ? facts(['Labelled', `${timeOfDay(entry.labelledAt)}, by ${entry.by}`]) : [],
        words: words?.live?.words ?? 'Not in the queue',
      },
      ...(record
        ? classifierSections(record)
        : entry
          ? [
              {
                kind: 'facts' as const,
                label: 'Classifier',
                facts: facts(
                  ['Runs', String(entry.classifications)],
                  ['Cost', costWords(entry.cost)],
                ),
              },
            ]
          : []),
      handOffs(
        input.wires.filter((w) => number !== undefined && w.group?.issue === number),
        endNames(input.participants),
        false,
      ),
    ],
  };
}

/** A classifier's decision in a few words: "Take: a fix". */
function decisionWords(record: IssueRecord): string {
  if (record.decision === 'take') return `Take: a ${record.answer?.kind ?? 'change'}`;
  if (record.decision === 'ask') return 'Ask its author';
  if (record.decision === 'refuse') return 'Refuse';
  return 'Classification failed';
}

/** A run's time: "8.1 s", "42 s" under a minute. */
const runTime = (ms: number) =>
  ms < 10_000
    ? `${(ms / 1000).toFixed(1)} s`
    : ms < 60_000
      ? `${Math.round(ms / 1000)} s`
      : durationWords(ms);

/** What the classifier decided and why, and the brief its take starts with (decision 1184). */
function classifierSections(record: IssueRecord): Section[] {
  const { answer, brief, run } = record;
  return [
    {
      kind: 'facts',
      label: 'Classifier',
      facts: facts(
        ['Decision', decisionWords(record)],
        record.decision === 'take' &&
          answer && ['Writer', `${modelName(answer.model)}, ${answer.effort}`],
        ['Took', `${runTime(run.ms)}, ${costWords(run.cost)}`],
      ),
      ...(answer?.reasons.length ? { words: answer.reasons.join(' ') } : {}),
    },
    ...(brief ? [{ kind: 'text' as const, label: 'The brief it starts with', text: brief }] : []),
  ];
}

// ---------- A participant ----------

const HIVE_SETTINGS: LiveJump = {
  kind: 'page',
  label: 'Hive Settings',
  href: '/settings?prompt=hive-mode',
};
const ISSUES_PAGE: LiveJump = { kind: 'page', label: 'Open Issues', href: '/issues' };

/** An issue's state in the queue, as the canvas's signs say it. */
const QUEUE_TONES: Partial<Record<string, LiveTone>> = {
  held: 'you',
  spent: 'you',
  starting: 'run',
  classifying: 'run',
  failed: 'fail',
};

function participantCard(input: LiveCardInput, name: Exclude<LiveShared, 'hive'>): LiveCard {
  const words = input.participants[name];
  const { hive, now } = input;
  const said = handOffs(
    input.wires.filter((w) => w.from === name || w.to === name),
    endNames(input.participants),
  );
  /** Its line on the canvas is its state; `tone` null: one of its sections says it. */
  const says = (
    tone: LiveTone | null,
    jumps: LiveJump[],
    sections: Section[],
    more: Partial<LiveCard> = {},
  ): LiveCard => ({
    title: words.name,
    ...(tone
      ? { state: { word: words.line ?? words.name, tone: words.quiet ? 'idle' : tone } }
      : {}),
    jumps,
    sections: [...sections, said],
    ...more,
  });
  const drawn = (keep: (g: LiveGroupIn) => boolean): { pick?: LivePick } => {
    const group = input.groups.find(keep);
    return group ? { pick: { kind: 'group', key: group.key } } : {};
  };
  switch (name) {
    case 'watch': {
      const watch = hive?.watch;
      return says(
        'idle',
        [ISSUES_PAGE],
        watch?.on
          ? [
              {
                kind: 'facts',
                label: 'Set to',
                facts: facts(
                  hive?.queue?.label !== undefined && ['Label', hive.queue.label],
                  ['Reads', `every ${watch.every} s`],
                  watch.at !== undefined && ['Last read', timeOfDay(watch.at, true)],
                ),
              },
            ]
          : [],
        watch?.on ? { state: { word: 'Waits for its next read', tone: 'idle' } } : {},
      );
    }
    case 'issues': {
      const entries = hive?.queue?.entries ?? [];
      return says(
        entries.length ? null : 'idle',
        [ISSUES_PAGE],
        entries.length
          ? [
              {
                kind: 'rows',
                label: 'In the queue',
                ...(hive?.queue ? { end: `${hive.queue.atOnce} at once` } : {}),
                rows: entries.map((e) => ({
                  tone: QUEUE_TONES[e.state] ?? 'idle',
                  words: `#${e.number}${e.title ? ` ${e.title}` : ''}`,
                  end: queueChip(e).word,
                  ...drawn((g) => g.issue === e.number),
                })),
              },
            ]
          : [],
      );
    }
    case 'classifier': {
      const today = hive?.queue?.today;
      const reads = hive?.queue?.entries.some((e) => e.state === 'classifying');
      return says(
        reads ? 'run' : 'idle',
        [ISSUES_PAGE],
        today && today.classifications > 0
          ? [{ kind: 'facts', label: 'Today', facts: facts(['Cost', costWords(today.cost)]) }]
          : [],
      );
    }
    case 'alpha':
      // Its page by the name over its details, Nucleus only once Hive is off (decision 682).
      return says(
        words.line === 'Working' ? 'run' : words.line === 'Waits for you' ? 'you' : 'idle',
        [{ kind: 'page', label: `Open ${words.name}`, href: '/nucleus' }],
        [],
      );
    case 'limits': {
      const limits = hive?.limits;
      const { pause, pauseAt, budget } = limits ?? {};
      const windows = limits?.usage?.windows ?? [];
      const held = heldRows(input);
      return says(
        // Its usage and its budget are under it: a pause, or Hive off, is a state.
        pause ? 'info' : words.quiet ? 'idle' : null,
        [HIVE_SETTINGS],
        [
          ...(windows.length
            ? [
                {
                  kind: 'meters' as const,
                  label: 'Usage',
                  meters: windows.map((w): LiveMeter => {
                    const percent = Math.round(w.usedPercent);
                    const limit = typeof pauseAt === 'number' ? pauseAt : undefined;
                    return {
                      name: sentence(windowWords(w.minutes, w.scope)),
                      percent,
                      value: `${percent} %`,
                      ...(limit !== undefined && w.usedPercent >= limit
                        ? { high: true as const }
                        : {}),
                      ...(limit !== undefined ? { mark: limit } : {}),
                    };
                  }),
                },
              ]
            : []),
          ...(held.length
            ? [{ kind: 'rows' as const, label: 'Held until usage allows', rows: held }]
            : []),
          {
            kind: 'facts',
            label: 'Set to',
            facts: facts(
              ['Pauses at', typeof pauseAt === 'number' ? `${pauseAt} % of a window` : 'Never'],
              ['Budget', typeof budget === 'number' ? `${moneyWords(budget)} a workspace` : 'None'],
            ),
          },
        ],
        // The meters say which window, and how much of it: until when, then.
        pause
          ? {
              about:
                pause.until && windows.length
                  ? `Goes on ${goesOnWords(pause.until, now)}`
                  : sentence(pauseWords(pause, now).replace(/^Paused: /, '')),
            }
          : {},
      );
    }
    case 'merge-queue':
      return queueCard<LivePick>({
        merges: input.merges?.merges ?? [],
        pick: (branch) => drawn((g) => g.branch === branch).pick,
        said,
      });
    case 'main':
      return says('idle', [{ kind: 'page', label: 'Open Git', href: '/git' }], []);
    case 'forge': {
      const open = input.workspaces.flatMap((w): Row[] => {
        const request = w.hive?.request;
        if (!request || request.state !== 'open') return [];
        const sign = request.forge === 'gitlab' ? '!' : '#';
        return [
          {
            tone: request.conflict ? 'fail' : 'you',
            words: `${sign}${request.number} ${workspaceName(w)}`,
            ...drawn((g) => g.branch === w.branch),
          },
        ];
      });
      return says(
        open.length ? null : 'idle',
        [],
        open.length ? [{ kind: 'rows', label: 'Open requests', rows: open }] : [],
      );
    }
  }
}

/**
 * What a usage pause holds (V112e, decision 1184): each group whose writer's start waits for it,
 * each issue whose start waits in the queue; from the parts, nothing read.
 */
function heldRows(input: LiveCardInput): Row[] {
  const rows: Row[] = [];
  for (const g of input.groups) {
    const workspace = g.branch !== undefined ? workspaceOf(input, g.branch) : undefined;
    const pause = workspace?.hive?.pause;
    // A folder to trust and a check that fails again are not the limits' to hold.
    if (!workspace || !pause || pause.reason === 'trust' || pause.reason === 'check') continue;
    if (workspace.agent.state === 'working') continue;
    rows.push({
      tone: 'info',
      words: input.groupWords[g.key]?.title ?? workspaceName(workspace),
      since: pause.since,
      pick: { kind: 'group', key: g.key },
    });
  }
  for (const entry of input.hive?.queue?.entries ?? []) {
    if (entry.wait?.kind !== 'pause') continue;
    const drawn = input.groups.find((g) => g.issue === entry.number);
    rows.push({
      tone: 'info',
      words: `#${entry.number}${entry.title ? ` ${entry.title}` : ''}`,
      since: entry.wait.pause.since,
      ...(drawn ? { pick: { kind: 'group' as const, key: drawn.key } } : {}),
    });
  }
  return rows;
}

// ---------- Hive ----------

/** Where Hive off left a group, at its row's end. */
const OFF_STEP: Partial<Record<WorkspaceHive['step'], string>> = {
  writing: 'Writing',
  checking: 'Checking',
  reviewing: 'Reviewing',
  landing: 'Landing',
};

function hiveCard(input: LiveCardInput): LiveCard {
  const on = input.hive?.on !== false;
  const rows = (
    keep: (words: LiveGroupWords) => boolean,
    /** What stands at a row's end, where its section does not say it. */
    end: (key: string, words: LiveGroupWords) => Pick<Row, 'end' | 'since'> = (_, words) => ({
      end: words.status.word,
    }),
  ): Row[] =>
    input.groups.flatMap((g): Row[] => {
      const words = input.groupWords[g.key];
      if (!words || !keep(words)) return [];
      return [
        {
          tone: words.status.tone,
          words: words.title,
          ...end(g.key, words),
          pick: { kind: 'group', key: g.key },
        },
      ];
    });
  const going = ({ look, status }: LiveGroupWords) =>
    look !== 'off' && !['you', 'fail', 'ok'].includes(status.tone);
  const yours = rows(
    (w) => w.status.tone === 'you',
    (_, { live }) => (live?.since ? { since: live.since } : {}),
  );
  // Forming apart, as the toolbar's line counts them (V112e). Not "In flight": the toolbar's "3 in
  // flight" counts those that wait for you too.
  const flight = rows((w) => going(w) && w.look !== 'forming');
  const kinds: [string, Row[]][] = [
    ['Waits for you', yours],
    ['In progress', flight],
    ['Forming', rows((w) => going(w) && w.look === 'forming')],
    [
      // Hive off (V112e, decision 1182): each group it paused, at its step.
      'Paused',
      rows(
        (w) => w.look === 'off',
        (key, words) => ({
          end: OFF_STEP[workspaceOf(input, key)?.hive?.step ?? 'writing'] ?? words.status.word,
        }),
      ),
    ],
    [
      'Stopped',
      rows(
        (w) => w.status.tone === 'fail',
        () => ({}),
      ),
    ],
  ];
  const set = input.set ? hiveSetFacts(input.set) : [];
  const state = !on ? 'Off' : yours.length || flight.length ? null : 'Nothing in flight';
  return {
    title: 'Hive',
    ...(state ? { state: { word: state, tone: 'idle' as const } } : {}),
    ...(on
      ? {}
      : {
          about:
            'Each workspace keeps its step, and goes on from it once Hive is on again. ' +
            'A landing already in the merge queue goes on now.',
        }),
    jumps: [HIVE_SETTINGS],
    sections: [
      ...kinds.flatMap(([label, found]) =>
        found.length ? [{ kind: 'rows' as const, label, rows: found }] : [],
      ),
      ...(set.length ? [{ kind: 'facts' as const, label: 'Set to', facts: set }] : []),
      handOffs(
        input.wires.filter((w) => w.from === 'hive' || w.to === 'hive'),
        endNames(input.participants),
      ),
    ],
  };
}
