// Live's details card (V112d, decision 1174): what the picked group, station, participant or Hive
// said last. A group's card reads its records for the station shown — the writer's calls from its
// activity, the reviewer's lines from its review's log — and Hive's detail for its rounds and its
// spend; everything else is what the stream's parts carry (1171), in the words the canvas, the
// Overview and the Run tab already use. Pure: `liveCardReads` says what to read, `liveCard` what
// the card says once it is read.
import type {
  ActivityEntry,
  HiveIcon,
  HiveLogLine,
  IssueRecord,
  LiveHive,
  LiveShared,
  LiveStation,
  LiveWire,
  MergeAgentEvent,
  MergeList,
  WorkspaceHive,
  WorkspaceHiveDetail,
  WorkspaceSummary,
} from '@symbiote/core';
import { clockOf } from '../overview/day.js';
import {
  COMMAND_TOOLS,
  EDIT_TOOLS,
  shortPath,
  shownCommand,
} from '../workspaces/activity/classify.js';
import { countsText, testCounts } from '../workspaces/activity/test-summary.js';
import { durationText } from '../workspaces/activity/words.js';
import { checkSteps, clockWords } from '../workspaces/hive-live.js';
import {
  costWords,
  durationWords,
  landingOutcome,
  pauseWords,
  requestKind,
  requestState,
  reviewWords,
  spendWords,
  verdictWords,
  windowWords,
} from '../workspaces/hive-rounds.js';
import { modelName } from '../workspaces/run-choices.js';
import { hiveSteps } from '../workspaces/workspace-steps.js';
import { AGENT_NAMES, workspaceName } from '../workspaces/workspaces.js';
import { liveJumpHref } from '../workspaces/tab-address.js';
import type { LiveGroupIn } from './live-groups.js';
import type { LivePick } from './live-pick.js';
import {
  modelWords,
  type LiveGroupWords,
  type LiveParticipantWords,
  type LiveStationState,
  type LiveTone,
} from './live-words.js';

/** A line of what was said: when, by which tool, its words, how it ended. */
export interface LiveSaid {
  /** A time of day with its seconds, local: "15:17:16". */
  at?: string;
  /** The tool, or the step of a review's log: "Bash", "Install", "Rerun". */
  tool?: string;
  words: string;
  /** Its own words, quoted: the reviewer's. */
  quote?: true;
  /** A check's command: how it ran. */
  mark?: 'passed' | 'failed' | 'running' | 'waiting';
  /** How it ended, at the line's end. */
  end?: { words: string; tone: LiveTone };
  /** A wire's: its icon, its tone, its ends ("Hive → Write") and the group it concerns. */
  icon?: HiveIcon;
  tone?: LiveTone;
  ends?: string;
  group?: string;
}

/** A row that says one thing, and may pick what it names. */
export interface LiveCardRow {
  tone: LiveTone;
  words: string;
  end?: string;
  pick?: LivePick;
}

interface SectionBase {
  label: string;
  /** At the label's right. */
  end?: string;
}
export type LiveCardSection = SectionBase &
  (
    | {
        kind: 'said';
        lines: LiveSaid[];
        /** Said before the lines: a review's summary. */
        lead?: string;
        /** What runs counts its clock from here. */
        since?: string;
        /** With no line: why. */
        none: string;
      }
    | {
        kind: 'loop';
        rows: {
          station: LiveStation;
          name: string;
          state: LiveStationState;
          fact?: string;
          since?: string;
          /** Its lines are the card's. */
          shown: boolean;
        }[];
      }
    | { kind: 'rows'; rows: LiveCardRow[] }
    /** A text as it is written, in mono: a brief. */
    | { kind: 'text'; text: string }
    | { kind: 'facts'; facts: { name: string; value: string }[]; words?: string }
    | {
        kind: 'meters';
        meters: { name: string; percent: number; value: string; tone: LiveTone; mark?: number }[];
      }
  );

/** Where the card goes: a workspace's tab, the Issues page, a page of Symbiote's, the forge. */
export interface LiveJump {
  kind: 'terminal' | 'run' | 'issue' | 'forge' | 'request' | 'page';
  label: string;
  href: string;
  external?: true;
}

export interface LiveCard {
  /** Its state; Hive's card, Hive's own mark (`hive`, its identity, never a state). */
  head: { word: string; tone: LiveTone | 'hive'; more?: string };
  title: string;
  /** Under the title, first and in mono: the group's branch. */
  branch?: string;
  facts: string[];
  jumps: LiveJump[];
  sections: LiveCardSection[];
}

export interface LiveCardInput {
  pick: LivePick;
  groups: readonly LiveGroupIn[];
  groupWords: Readonly<Record<string, LiveGroupWords>>;
  participants: Readonly<Record<LiveShared, LiveParticipantWords>>;
  workspaces: readonly WorkspaceSummary[];
  hive: LiveHive | null;
  merges: MergeList | null;
  /** The wires drawn now, aged by the page's clock. */
  wires: readonly LiveWire[];
  now: number;
  /** A group's records, as read for its card; absent or null until read. */
  tools?: readonly ActivityEntry[] | null;
  detail?: WorkspaceHiveDetail | null;
  review?: readonly HiveLogLine[] | null;
  /** A forming group's classification, as the Issues page reads it (V112e, decision 1184). */
  classification?: IssueRecord | null;
}

/** The lines a card shows of what was said. */
const LINES = 5;
const STATIONS = ['write', 'check', 'review', 'land'] as const;
const STATION_NAMES: Record<LiveStation, string> = {
  write: 'Write',
  check: 'Check',
  review: 'Review',
  land: 'Land',
  request: 'Request',
};
/** Who speaks for a station. */
const WHO: Record<LiveStation, string> = {
  write: 'the writer',
  check: 'the check',
  review: 'the reviewer',
  land: 'the landing',
  request: 'the request',
};
const PARTICIPANT_NAMES: Record<LiveShared, string> = {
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
export const WIRE_TONES: Record<LiveWire['tone'], LiveTone> = {
  run: 'run',
  ok: 'ok',
  fail: 'fail',
  you: 'you',
  info: 'info',
  idle: 'idle',
};

const two = (n: number) => String(n).padStart(2, '0');
/** A time of day with its seconds, local: "15:17:16". */
export function timeOfDay(at: string | number): string {
  const d = new Date(typeof at === 'number' ? at : Date.parse(at));
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}
const short = (sha: string) => sha.slice(0, 7);
/** "1st", "2nd", "11th". */
const ordinal = (n: number) =>
  n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** A command's time as the check's facts say it: "0.16 s" under a second, else a clock. */
const checkTime = (ms: number) => (ms < 1000 ? `${(ms / 1000).toFixed(2)} s` : clockWords(ms));
/** A command's or a quote's longest shown: the card is 440 px wide, a line at most three. */
const WORDS = 140;
const QUOTE = 280;
/** `text` cut to `most` characters, "…" after it. */
const cut = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;
/** A text's first line, "…" after it when more follow; cut to a line's room. */
function firstLine(text: string): string {
  const lines = text.trim().split('\n');
  return cut(lines.length > 1 ? `${lines[0]!.trimEnd()} …` : (lines[0] ?? ''), WORDS);
}

/** The workspace of a group, when it has one. */
const workspaceOf = (input: Pick<LiveCardInput, 'workspaces'>, key: string) =>
  input.workspaces.find((w) => w.branch === key && w.hive);

/** The station a group's card speaks for: the one picked, else the one acting, else its step's. */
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
 * What the card reads for `input.pick`: a group's branch, its activity when the writer's lines show,
 * its review's log when the reviewer's do (`detail`, once read, names an ended review's); Hive's
 * detail is read for every group with a workspace. Null: nothing to read.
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
 * The issue whose classification the card reads: a forming group's, while it is picked (V112e,
 * decision 1184); null for anything else.
 */
export function liveFormingRead(
  input: Pick<LiveCardInput, 'pick' | 'groups' | 'workspaces'>,
): number | null {
  const { pick } = input;
  if (pick.kind !== 'group' || workspaceOf(input, pick.key)?.hive) return null;
  return input.groups.find((g) => g.key === pick.key && g.forming)?.issue ?? null;
}

/** The card: see the file's head. */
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

/** A workspace's jumps: its terminal and Run tab, its issue here and on the forge, its request. */
function groupJumps(workspace: WorkspaceSummary, hive: WorkspaceHive): LiveJump[] {
  const jumps: LiveJump[] = [
    { kind: 'terminal', label: 'Terminal', href: liveJumpHref(workspace.branch, 'terminal') },
    { kind: 'run', label: 'Run tab', href: liveJumpHref(workspace.branch, 'run') },
  ];
  const issue = workspace.issue;
  if (issue) {
    jumps.push({
      kind: 'issue',
      label: `Issue #${issue.number}`,
      href: `/issues?number=${issue.number}`,
    });
    const forge = issue.forge === 'gitlab' ? 'GitLab' : 'GitHub';
    jumps.push({ kind: 'forge', label: `Issue on ${forge}`, href: issue.url, external: true });
  }
  const request = hive.request;
  if (request) {
    const sign = request.forge === 'gitlab' ? '!' : '#';
    jumps.push({
      kind: 'request',
      label: `${requestKind(request)} ${sign}${request.number}`,
      href: request.url,
      external: true,
    });
  }
  return jumps;
}

/** How a writer's call ended, at its line's end; running while its writer works on it. */
function callEnd(
  start: ActivityEntry,
  end: ActivityEntry | undefined,
  running: boolean,
): LiveSaid['end'] {
  if (!end) return running ? { words: 'running', tone: 'run' } : undefined;
  if (end.interrupted) return { words: 'interrupted', tone: 'idle' };
  if (end.failed) {
    return { words: end.exit !== undefined ? `exit ${end.exit}` : 'failed', tone: 'fail' };
  }
  if (EDIT_TOOLS.has(start.tool)) {
    const parts = [end.added ? `+${end.added}` : '', end.removed ? `−${end.removed}` : ''].filter(
      Boolean,
    );
    return parts.length ? { words: parts.join(' '), tone: 'idle' } : undefined;
  }
  if (!COMMAND_TOOLS.has(start.tool)) return undefined;
  if (end.background) return { words: 'in the background', tone: 'idle' };
  const counts = end.output ? testCounts(end.output) : null;
  if (counts) return { words: countsText(counts), tone: counts.failed ? 'fail' : 'ok' };
  return end.ms !== undefined ? { words: durationText(end.ms), tone: 'idle' } : undefined;
}

/** A call's words: the agent's own for it, else its command's first line, its path, its subject. */
function callWords(start: ActivityEntry, worktree: string): string {
  if (start.about) return start.about;
  if (COMMAND_TOOLS.has(start.tool)) {
    return firstLine(shownCommand(start.input ?? start.subject ?? '', worktree));
  }
  if (start.task?.subject) return start.task.subject;
  return start.subject ? shortPath(start.subject, worktree) : '';
}

/** The writer's last calls from its activity, oldest first. */
function writerLines(workspace: WorkspaceSummary, tools: readonly ActivityEntry[]): LiveSaid[] {
  const ends = new Map<string, ActivityEntry>();
  const starts: ActivityEntry[] = [];
  for (const entry of tools) {
    if (entry.phase === 'start') starts.push(entry);
    else ends.set(entry.id, entry);
  }
  const shown = starts.slice(-LINES);
  const working = workspace.agent.state === 'working';
  return shown.map((start, i) => {
    const end = callEnd(start, ends.get(start.id), working && i === shown.length - 1);
    return {
      at: timeOfDay(start.at),
      tool: start.tool,
      words: callWords(start, workspace.worktree.path),
      ...(end ? { end } : {}),
    };
  });
}

/** A rerun's title: its test's name, the last part of its path through the suites. */
const testName = (title: string) => title.split(' > ').at(-1) ?? title;
/** The reviewer's answer for Symbiote, JSON: the log's own words say it is being written. */
const isAnswer = (text: string) => /^\s*[{`]/.test(text);

/** The reviewer's lines from its review's log: its calls and their results, its words, its steps. */
function reviewerLines(log: readonly HiveLogLine[]): LiveSaid[] {
  const lines: LiveSaid[] = [];
  let open: LiveSaid | null = null;
  let saying = false;
  for (const line of log) {
    if ('step' in line) {
      saying = false;
      open = null;
      if (line.step === 'install' || line.step === 'rerun' || line.step === 'check') {
        const tool =
          line.step === 'install' ? 'Install' : line.step === 'rerun' ? 'Rerun' : 'Check';
        open = {
          at: timeOfDay(line.at),
          tool,
          words: line.step === 'rerun' ? testName(line.title) : line.title,
        };
        lines.push(open);
      }
      continue;
    }
    if ('end' in line) {
      if (open && !open.end) {
        const { ok, ms } = line.end;
        open.end =
          open.tool === 'Rerun'
            ? { words: ok ? 'passes' : 'fails', tone: ok ? 'ok' : 'fail' }
            : { words: durationText(ms), tone: ok ? 'ok' : 'fail' };
      }
      open = null;
      saying = false;
      continue;
    }
    if (!('agent' in line)) continue;
    const event: MergeAgentEvent = line.agent;
    if ('say' in event) {
      const last = lines.at(-1);
      if (saying && last?.quote) last.words += event.say;
      else if (!isAnswer(event.say)) {
        lines.push({ at: timeOfDay(line.at), words: event.say, quote: true });
        saying = true;
        continue;
      }
      continue;
    }
    saying = false;
    if ('tool' in event) {
      open = {
        at: timeOfDay(line.at),
        tool: event.tool,
        words: firstLine(shownCommand(event.input, '')),
      };
      lines.push(open);
    } else if ('result' in event) {
      if (open && !open.end) open.end = { words: event.result, tone: 'idle' };
      open = null;
    } else if ('note' in event) {
      open = { at: timeOfDay(line.at), words: event.note };
      lines.push(open);
    }
  }
  for (const line of lines) if (line.quote) line.words = cut(line.words.trim(), QUOTE);
  return lines.slice(-LINES);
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
      const tone: LiveTone =
        step.mark === 'passed'
          ? 'ok'
          : step.mark === 'failed'
            ? 'fail'
            : step.mark === 'running'
              ? 'run'
              : 'idle';
      return {
        mark: step.mark,
        words: step.command,
        ...(time ? { end: { words: time, tone } } : {}),
      };
    });
    return { lines, ...(hive.pushed ? { end: `on ${short(hive.pushed.sha)}` } : {}) };
  }
  const check = detail?.checks.at(-1) ?? hive.check;
  if (!check) return { lines: [] };
  const end = `on ${short(check.at)}`;
  const steps = check.steps ?? [];
  if (steps.length === 0) {
    return {
      lines: [
        {
          mark: check.ok ? 'passed' : 'failed',
          words: check.ok ? 'passed' : `failed${check.failed ? `: ${check.failed}` : ''}`,
          end: { words: checkTime(check.ms), tone: check.ok ? 'ok' : 'fail' },
        },
      ],
      end,
    };
  }
  const ran = steps.map((step): LiveSaid => ({
    mark: step.ok ? 'passed' : 'failed',
    words: step.command,
    end: { words: checkTime(step.ms), tone: step.ok ? 'ok' : 'fail' },
  }));
  const rest = (check.commands ?? [])
    .slice(steps.length)
    .map((command): LiveSaid => ({ mark: 'waiting', words: command }));
  return { lines: [...ran, ...rest], end };
}

/** A landing's lines: each one queued, and how it ended. */
export function landLines(
  hive: WorkspaceHive,
  detail: WorkspaceHiveDetail | null | undefined,
): LiveSaid[] {
  const landings = detail?.landings ?? (hive.landing ? [hive.landing] : []);
  const lines: LiveSaid[] = [];
  for (const landing of landings) {
    if (landing.via !== 'request') {
      lines.push({ at: timeOfDay(landing.queued), words: `Queued to land in ${landing.into}` });
    }
    if (landing.outcome && landing.ended) {
      // A landing that did not land says how it ended at its line's end, in red.
      const failed = landing.outcome !== 'landed';
      lines.push({
        at: timeOfDay(landing.ended),
        words: landingOutcome(landing, hive.request),
        ...(failed ? { end: { words: landing.outcome.replaceAll('-', ' '), tone: 'fail' } } : {}),
      });
    }
  }
  return lines.slice(-LINES);
}

/** A request's lines: opened, its state as last read, Symbiote's review on it, its pull. */
export function requestLines(hive: WorkspaceHive): LiveSaid[] {
  const request = hive.request;
  if (!request) return [];
  const sign = request.forge === 'gitlab' ? '!' : '#';
  const state = requestState(request);
  const lines: LiveSaid[] = [
    {
      at: timeOfDay(request.opened),
      words: `Opened ${requestKind(request).toLowerCase()} ${sign}${request.number}`,
    },
  ];
  if (request.read) {
    lines.push({
      at: timeOfDay(request.read),
      words: state.text,
      end: {
        words: request.error ? 'not read' : 'read',
        tone: state.tone === 'ok' ? 'ok' : state.tone === 'bad' ? 'fail' : 'you',
      },
    });
  }
  lines.push({ words: reviewWords(request) });
  if (request.pulled) {
    lines.push({
      at: timeOfDay(request.pulled.at),
      words: request.pulled.ok
        ? `${request.into} brought up to the forge’s`
        : `${request.into} not brought up: ${request.pulled.error ?? ''}`,
    });
  }
  return lines.slice(-LINES);
}

/** What the shown station said last. */
function stationSection(
  input: LiveCardInput,
  workspace: WorkspaceSummary,
  hive: WorkspaceHive,
  station: LiveStation,
  acting: boolean,
): LiveCardSection {
  const label = `${acting ? 'Now' : 'Last'} · ${WHO[station]}`;
  const { detail, now } = input;
  switch (station) {
    case 'write': {
      const model = modelWords(workspace);
      return {
        kind: 'said',
        label,
        ...(model ? { end: model } : {}),
        lines: input.tools ? writerLines(workspace, input.tools) : [],
        ...(acting && workspace.activity?.since ? { since: workspace.activity.since } : {}),
        none:
          input.tools === undefined || input.tools === null
            ? 'Reading its activity'
            : 'No call recorded yet',
      };
    }
    case 'check': {
      const { lines, end } = checkLines(hive, detail, now);
      return {
        kind: 'said',
        label,
        ...(end ? { end } : {}),
        lines,
        ...(hive.live?.kind === 'check' ? { since: hive.live.started } : {}),
        none: 'No check yet',
      };
    }
    case 'review': {
      const running = hive.live?.kind === 'review';
      const last = running ? undefined : detail?.reviews.at(-1);
      const verdict = last ? `Round ${last.round}: ${verdictWords(last).text}` : undefined;
      return {
        kind: 'said',
        label,
        ...(verdict ? { end: verdict } : {}),
        // Its summary, cut to a few lines: the Run tab has it whole.
        ...(last?.summary ? { lead: cut(last.summary, QUOTE) } : {}),
        lines: input.review ? reviewerLines(input.review) : [],
        ...(running && hive.live ? { since: hive.live.started } : {}),
        none:
          input.review === null || (running && input.review === undefined)
            ? 'Reading its log'
            : 'No review yet',
      };
    }
    case 'land':
      return { kind: 'said', label, lines: landLines(hive, detail), none: 'Not landing yet' };
    case 'request':
      return { kind: 'said', label, lines: requestLines(hive), none: 'No request yet' };
  }
}

/** Each round's review, its verdict, time and cost; the round reviewed now. */
function roundsSection(hive: WorkspaceHive, detail: WorkspaceHiveDetail): LiveCardSection {
  const run = detail.run ?? 1;
  const rows: LiveCardRow[] = detail.reviews
    .filter((r) => (r.run ?? 1) === run)
    .map((r) => {
      const verdict = verdictWords(r);
      return {
        tone: verdict.tone === 'ok' ? 'ok' : verdict.tone === 'bad' ? 'fail' : 'idle',
        words: `Round ${r.round}: ${verdict.text}`,
        end: [durationWords(r.ms), r.cost !== undefined ? costWords(r.cost) : '']
          .filter(Boolean)
          .join(' · '),
      };
    });
  if (hive.live?.kind === 'review')
    rows.push({ tone: 'run', words: `Round ${hive.round}: reviewing` });
  return { kind: 'rows', label: 'Rounds', end: `round ${hive.round} of ${hive.rounds}`, rows };
}

function groupCard(
  input: LiveCardInput,
  pick: Extract<LivePick, { kind: 'group' }>,
  workspace: WorkspaceSummary,
  hive: WorkspaceHive,
): LiveCard {
  const words = input.groupWords[pick.key];
  const station = shownStation(pick, words, hive);
  const acting = words?.acting === station;
  const model = modelWords(workspace);
  const writer = [workspace.agent.kind ? AGENT_NAMES[workspace.agent.kind] : undefined, model]
    .filter(Boolean)
    .join(' · ');
  const stations: LiveStation[] = [...STATIONS, ...(hive.request ? ['request' as const] : [])];
  const sections: LiveCardSection[] = [
    stationSection(input, workspace, hive, station, acting),
    {
      kind: 'loop',
      label: 'The loop',
      ...(words?.round ? { end: words.round.words } : {}),
      rows: stations.map((name) => {
        const said = words?.stations[name];
        return {
          station: name,
          name: STATION_NAMES[name],
          state: said?.state ?? 'todo',
          ...(said?.fact ? { fact: said.fact } : {}),
          ...(said?.since ? { since: said.since } : {}),
          shown: name === station,
        };
      }),
    },
  ];
  const detail = input.detail;
  if (detail) {
    sections.push(roundsSection(hive, detail));
    if (detail.spend) {
      sections.push({
        kind: 'facts',
        label: 'Spend',
        end:
          detail.spend.budget !== undefined
            ? `${costWords(detail.spend.total)} of ${costWords(detail.spend.budget)}`
            : costWords(detail.spend.total),
        facts: [],
        words: spendWords(detail.spend),
      });
    }
  }
  return {
    head: {
      word: words?.status.word ?? 'Hive',
      tone: words?.status.tone ?? 'idle',
      ...(words?.round ? { more: words.round.words } : {}),
    },
    title: workspaceName(workspace),
    branch: workspace.branch,
    facts: [
      ...(workspace.from ? [`from ${workspace.from}`] : []),
      `started ${clockOf(workspace.created)}${workspace.via === 'nucleus' ? ' by Alpha Ceph' : ''}`,
      ...(writer ? [writer] : []),
    ],
    jumps: groupJumps(workspace, hive),
    sections,
  };
}

// ---------- A forming group ----------

/** A wire's line: when, its words, its ends; the group it concerns, unless the card is that group's. */
export function wireLine(wire: LiveWire, group = true): LiveSaid {
  const of = wire.group?.branch ?? (wire.group?.issue !== undefined ? `#${wire.group.issue}` : '');
  return {
    at: timeOfDay(wire.at),
    words: wire.words,
    icon: wire.icon,
    tone: WIRE_TONES[wire.tone],
    ends: `${endName(wire.from)} → ${endName(wire.to)}`,
    ...(group && of ? { group: of } : {}),
    ...(wire.holds ? { end: { words: 'holds', tone: WIRE_TONES[wire.tone] } } : {}),
  };
}
export const endName = (end: LiveWire['from']) =>
  end in STATION_NAMES ? STATION_NAMES[end as LiveStation] : PARTICIPANT_NAMES[end as LiveShared];

/** The newest wires among `wires`, oldest first. */
const lastWires = (wires: readonly LiveWire[], group = true) =>
  [...wires]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-LINES)
    .map((w) => wireLine(w, group));

function formingCard(input: LiveCardInput, key: string): LiveCard {
  const words = input.groupWords[key];
  const group = input.groups.find((g) => g.key === key);
  const number = group?.issue;
  const entry = input.hive?.queue?.entries.find((e) => e.number === number);
  const sections: LiveCardSection[] = [
    {
      kind: 'rows',
      label: 'Its place',
      rows: words?.live
        ? [{ tone: words.live.tone, words: words.live.words }]
        : [{ tone: 'idle', words: 'Not in the queue' }],
    },
  ];
  const record = input.classification;
  if (record) {
    sections.push(...classifierSections(record));
  } else if (entry) {
    sections.push({
      kind: 'facts',
      label: 'The classifier',
      facts: [
        { name: 'Runs', value: String(entry.classifications) },
        { name: 'Cost', value: costWords(entry.cost) },
      ],
    });
  }
  const said = input.wires.filter((w) => number !== undefined && w.group?.issue === number);
  sections.push({
    kind: 'said',
    label: 'What was said',
    lines: lastWires(said, false),
    none: 'Nothing in the last minute',
  });
  return {
    head: {
      word: words?.status.word ?? 'Forming',
      tone: words?.status.tone ?? 'idle',
      ...(entry ? { more: `${ordinal(entry.place)} in the issue queue` } : {}),
    },
    title: words?.title ?? `#${number ?? '?'}`,
    facts: words ? [words.sub] : [],
    jumps:
      number !== undefined
        ? [
            { kind: 'issue', label: `Issue #${number}`, href: `/issues?number=${number}` },
            ...(record
              ? [
                  {
                    kind: 'forge' as const,
                    label: `Issue on ${record.forge.kind === 'gitlab' ? 'GitLab' : 'GitHub'}`,
                    href: record.url,
                    external: true as const,
                  },
                ]
              : []),
          ]
        : [],
    sections,
  };
}

/** A classifier's decision in a few words: "Take: a fix". */
function decisionWords(record: IssueRecord): string {
  if (record.decision === 'take') return `Take: a ${record.answer?.kind ?? 'change'}`;
  if (record.decision === 'ask') return 'Ask its author';
  if (record.decision === 'refuse') return 'Refuse';
  return 'Classification failed';
}

/** A run's time: "8.1 s" under a minute. */
const runTime = (ms: number) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : durationWords(ms));

/** What the classifier decided and why, and the brief its take starts with (decision 1184). */
function classifierSections(record: IssueRecord): LiveCardSection[] {
  const answer = record.answer;
  const writer =
    record.decision === 'take' && answer
      ? [{ name: 'Writer', value: [modelName(answer.model), answer.effort].join(' · ') }]
      : [];
  const sections: LiveCardSection[] = [
    {
      kind: 'facts',
      label: 'The classifier',
      end: `${runTime(record.run.ms)} · ${costWords(record.run.cost)}`,
      facts: [{ name: 'Decision', value: decisionWords(record) }, ...writer],
      ...(answer?.reasons.length ? { words: answer.reasons.join(' ') } : {}),
    },
  ];
  if (record.brief) {
    sections.push({
      kind: 'text',
      label: 'The brief it starts with',
      end: 'in place of the issue’s text',
      text: record.brief,
    });
  }
  return sections;
}

// ---------- A participant ----------

const PAGES: Partial<Record<LiveShared, LiveJump>> = {
  watch: { kind: 'page', label: 'Issues', href: '/issues' },
  issues: { kind: 'page', label: 'Issues', href: '/issues' },
  classifier: { kind: 'page', label: 'Issues', href: '/issues' },
  alpha: { kind: 'page', label: 'Nucleus', href: '/nucleus' },
  limits: { kind: 'page', label: 'Hive mode settings', href: '/settings?prompt=hive-mode' },
  main: { kind: 'page', label: 'Git', href: '/git' },
};

/** A participant's state's tone: the newest relation that holds at it; a message says nothing of it. */
function participantTone(input: LiveCardInput, name: LiveShared): LiveTone {
  const holds = input.wires.filter((w) => w.holds && (w.from === name || w.to === name));
  const newest = [...holds].sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  return newest ? WIRE_TONES[newest.tone] : 'idle';
}

/** A line's first letter in capitals: a participant's first line is its state, its head's word. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function participantCard(input: LiveCardInput, name: Exclude<LiveShared, 'hive'>): LiveCard {
  const words = input.participants[name];
  const sections: LiveCardSection[] = [];
  const { hive, merges, now } = input;
  let head: LiveCard['head'] = {
    word: words.quiet ? 'Off' : capital(words.lines[0] ?? 'On'),
    tone: words.quiet ? 'idle' : participantTone(input, name),
  };
  const jumps: LiveJump[] = [];
  const page = PAGES[name];
  // Alpha Ceph's page by the name over its card, Nucleus only once Hive is off (decision 682).
  if (page) jumps.push(name === 'alpha' ? { ...page, label: words.name } : page);
  switch (name) {
    case 'limits': {
      const limits = hive?.limits;
      const pause = limits?.pause;
      if (pause)
        head = {
          word: 'Paused',
          tone: 'info',
          more: pauseWords(pause, now).replace(/^Paused: /, ''),
        };
      const windows = limits?.usage?.windows ?? [];
      if (windows.length) {
        sections.push({
          kind: 'meters',
          label: 'Usage',
          meters: windows.map((w) => {
            const name = windowWords(w.minutes, w.scope);
            const over = typeof limits?.pauseAt === 'number' && w.usedPercent >= limits.pauseAt;
            return {
              name: name.charAt(0).toUpperCase() + name.slice(1),
              percent: Math.round(w.usedPercent),
              value: `${Math.round(w.usedPercent)} %`,
              tone: over ? 'info' : 'run',
              ...(typeof limits?.pauseAt === 'number' ? { mark: limits.pauseAt } : {}),
            };
          }),
        });
      }
      const held = heldRows(input);
      if (held.length) {
        sections.push({ kind: 'rows', label: 'Held', end: 'until usage allows', rows: held });
      }
      sections.push({
        kind: 'facts',
        label: 'Limits',
        facts: [
          {
            name: 'Pauses at',
            value:
              typeof limits?.pauseAt === 'number' ? `${limits.pauseAt} % of a window` : 'never',
          },
          {
            name: 'Budget',
            value:
              limits?.budget !== null && limits?.budget !== undefined
                ? `${costWords(limits.budget)} a workspace`
                : 'none',
          },
        ],
      });
      break;
    }
    case 'issues': {
      const entries = hive?.queue?.entries ?? [];
      sections.push({
        kind: 'rows',
        label: 'The queue',
        ...(hive?.queue ? { end: `${hive.queue.atOnce} at once` } : {}),
        rows: entries.map((e) => {
          const drawn = input.groups.find((g) => g.issue === e.number);
          return {
            tone:
              e.state === 'held'
                ? 'you'
                : e.state === 'starting' || e.state === 'classifying'
                  ? 'run'
                  : 'idle',
            words: `#${e.number}${e.title ? ` ${e.title}` : ''}`,
            end: e.state,
            ...(drawn ? { pick: { kind: 'group' as const, key: drawn.key } } : {}),
          };
        }),
      });
      break;
    }
    case 'merge-queue': {
      const open = (merges?.merges ?? []).filter(
        (m) => m.state !== 'landed' && m.state !== 'failed',
      );
      sections.push({
        kind: 'rows',
        label: 'The queue',
        rows: open.map((m) => {
          const drawn = input.groups.find((g) => g.branch === m.branch);
          return {
            tone: m.state === 'queued' ? 'idle' : m.state === 'needs-you' ? 'you' : 'run',
            words: m.branch,
            end: m.state,
            ...(drawn ? { pick: { kind: 'group' as const, key: drawn.key } } : {}),
          };
        }),
      });
      const merging = open.find((m) => m.state !== 'queued');
      if (merging)
        jumps.push({
          kind: 'page',
          label: 'The merge',
          href: `/?merge=${encodeURIComponent(merging.branch)}`,
        });
      break;
    }
    default:
      if (words.lines.length > 1) {
        sections.push({
          kind: 'facts',
          label: 'Now',
          facts: words.lines.map((value, i) => ({ name: i === 0 ? 'Says' : '', value })),
        });
      }
  }
  const said = input.wires.filter((w) => w.from === name || w.to === name);
  sections.push({
    kind: 'said',
    label: 'What it said last',
    lines: lastWires(said),
    none: 'Nothing in the last minute',
  });
  // Its first line is its head's (its state); the rest under its name.
  return { head, title: words.name, facts: words.lines.slice(1), jumps, sections };
}

/**
 * What a usage pause holds (V112e, decision 1184): each group whose writer's start waits for it,
 * each issue whose start waits in the queue; from the parts, nothing read.
 */
function heldRows(input: LiveCardInput): LiveCardRow[] {
  const rows: LiveCardRow[] = [];
  for (const g of input.groups) {
    const workspace = g.branch !== undefined ? workspaceOf(input, g.branch) : undefined;
    const pause = workspace?.hive?.pause;
    if (!workspace || !pause || pause.reason === 'trust' || workspace.agent.state === 'working')
      continue;
    const title = input.groupWords[g.key]?.title ?? workspaceName(workspace);
    rows.push({
      tone: 'info',
      words: `${title} · its writer’s start`,
      end: timeOfDay(pause.since),
      pick: { kind: 'group', key: g.key },
    });
  }
  for (const entry of input.hive?.queue?.entries ?? []) {
    if (entry.wait?.kind !== 'pause') continue;
    const drawn = input.groups.find((g) => g.issue === entry.number);
    rows.push({
      tone: 'info',
      words: `#${entry.number}${entry.title ? ` ${entry.title}` : ''} · its start, in the issue queue`,
      end: timeOfDay(entry.wait.pause.since),
      ...(drawn ? { pick: { kind: 'group' as const, key: drawn.key } } : {}),
    });
  }
  return rows;
}

// ---------- Hive ----------

/** Where Hive off left a group, at its row's end. */
const OFF_STEP: Partial<Record<WorkspaceHive['step'], string>> = {
  writing: 'writing',
  checking: 'its check',
  reviewing: 'its review',
  landing: 'landing',
};

function hiveCard(input: LiveCardInput): LiveCard {
  const on = input.hive?.on !== false;
  const rows = (keep: (words: LiveGroupWords) => boolean): LiveCardRow[] =>
    input.groups.flatMap((g) => {
      const words = input.groupWords[g.key];
      if (!words || !keep(words)) return [];
      return [
        {
          tone: words.status.tone,
          words: words.title,
          end: words.status.word,
          pick: { kind: 'group', key: g.key },
        },
      ];
    });
  const landed = (w: LiveGroupWords) => w.status.tone === 'ok';
  const yours = rows((w) => w.status.tone === 'you');
  const stopped = rows((w) => w.status.tone === 'fail');
  const going = (w: LiveGroupWords) => !['you', 'fail'].includes(w.status.tone) && !landed(w);
  // Forming apart from in flight, as the head counts them (V112e).
  const flight = rows((w) => going(w) && w.look !== 'forming' && on);
  const forming = rows((w) => going(w) && w.look === 'forming');
  const sections: LiveCardSection[] = [];
  if (yours.length) sections.push({ kind: 'rows', label: 'Your turn', rows: yours });
  if (flight.length) sections.push({ kind: 'rows', label: 'In flight', rows: flight });
  if (forming.length) sections.push({ kind: 'rows', label: 'Forming', rows: forming });
  // Hive off (V112e, decision 1182): each group it paused, at its step.
  const paused = on
    ? []
    : input.groups.flatMap((g): LiveCardRow[] => {
        const words = input.groupWords[g.key];
        const hive = g.branch !== undefined ? workspaceOf(input, g.branch)?.hive : undefined;
        if (!words || words.look !== 'off' || !hive) return [];
        return [
          {
            tone: 'idle',
            words: words.title,
            end: OFF_STEP[hive.step] ?? hive.step,
            pick: { kind: 'group', key: g.key },
          },
        ];
      });
  if (paused.length) sections.push({ kind: 'rows', label: 'Paused by Hive off', rows: paused });
  if (stopped.length) sections.push({ kind: 'rows', label: 'Stopped', rows: stopped });
  const said = input.wires.filter((w) => w.from === 'hive' || w.to === 'hive');
  sections.push({
    kind: 'said',
    label: 'What Hive said last',
    lines: lastWires(said),
    none: 'Nothing in the last minute',
  });
  const title = !on
    ? 'Hive is off'
    : yours.length
      ? `${yours.length} wait${yours.length === 1 ? 's' : ''} for you`
      : flight.length
        ? `${flight.length} in flight`
        : 'Nothing in flight';
  return {
    head: { word: 'Hive', tone: on ? 'hive' : 'idle', more: on ? 'on' : 'off' },
    title,
    facts: on
      ? // Its line under the title, unless it says the title again ("nothing in flight").
        input.participants.hive.lines.slice(1).filter((l) => l !== title.toLowerCase())
      : [
          'Each group keeps its step: Turn on Hive goes on from it. A landing already in the merge queue goes on.',
        ],
    jumps: [{ kind: 'page', label: 'Hive mode settings', href: '/settings?prompt=hive-mode' }],
    sections,
  };
}
