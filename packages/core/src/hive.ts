// Hive mode (HV1–HV8): a workspace's steps, its landing and request, the pacing gate's pause and
// budget, its checks and reviews, the logs of its runs, as the server answers and the viewer reads
// them. Types only.
import type { LogLine, LogRead, MergeEntry } from './merges.js';

/**
 * Where Hive is with a workspace it drives (HV2, decision 653): its writer's turn, the check
 * Symbiote runs, the running review of a commit the check passed on (HV3, decision 674), landing
 * asked of the person; `stuck` at the round cap; `landed` once merged.
 */
/**
 * Where Hive is with a workspace (HV2, HV3); `answered` (HV4): a spike that ended without commits,
 * its answer its report, nothing to land.
 */
export type HiveStep =
  'writing' | 'checking' | 'reviewing' | 'landing' | 'stuck' | 'landed' | 'answered';

/**
 * Why Hive stopped a workspace, in a word (HV11, decision 1072): `check` (decision 1367) is a
 * check that fails where the writer changed nothing: the machine's, or the project's own.
 */
export type HiveStop =
  | 'rounds'
  | 'budget'
  | 'asked'
  | 'failed'
  | 'request-closed'
  | 'landing'
  | 'unseen'
  | 'sandbox'
  | 'check';

/**
 * What Hive had asked of the writer, or was about to ask, when it stopped (decision 1366): the
 * message by its prompt's key. A writer started again is told it.
 */
export interface HiveOpen {
  key: string;
  text: string;
  at: string;
}

/**
 * A landing Hive tried (HV4, decisions 767–769): its approval queued through the merge queue, and
 * how it ended. In flight while it has no `outcome`.
 */
export interface HiveLanding {
  round: number;
  /** The commit approved and queued. */
  at: string;
  /** The branch it lands in: the one the workspace started from. */
  into: string;
  /** The merge queue's entry; a request's number, `#12` or `!12` (HV8). */
  entry: string;
  /** Landed through a pull or merge request (HV8): the person's merge on the forge is awaited. */
  via?: 'request';
  queued: string;
  /** The queue's state as Hive last read it, while in flight; and why it waits, if it says. */
  state?: MergeEntry['state'];
  message?: string;
  /** Hive's last Land of an entry the person's checkout refused (decision 770). */
  tried?: string;
  ended?: string;
  outcome?:
    | 'landed'
    | 'conflict'
    | 'check-failed'
    | 'cannot-fast-forward'
    | 'diverged'
    | 'failed'
    | 'refused'
    | 'closed';
  /** Conflicting files; the command that failed and its output's end. */
  files?: string[];
  failed?: string;
  output?: string;
  /** The merge's log, kept beside Hive's record once its entry is removed. */
  log?: string;
  /** Landed: the merge, and the target's push. */
  merge?: string;
  pushed?: MergeEntry['pushed'];
}

/**
 * Hive's pull or merge request of a workspace (HV8, decisions 788–791): opened at landing when the
 * repository's Hive lands by request, watched until the person merges or closes it on the forge.
 */
export interface HiveRequest {
  forge: 'github' | 'gitlab';
  number: number;
  url: string;
  /** The branch it merges into: the one the workspace started from. */
  into: string;
  /** The commit it was opened or last updated for, and when it was opened. */
  at: string;
  opened: string;
  state: 'open' | 'merged' | 'closed';
  /** The forge says it cannot be merged: a conflict with `into`. */
  conflict?: true;
  /** When Hive last read it, and why that read failed, if it did. */
  read?: string;
  error?: string;
  /** Merged: the merge's commit, when the forge says it. */
  merge?: string;
  /** Symbiote's graph review on it (790): of which commit, how many findings, where; or why not. */
  review?: { at: string; posted: number; url?: string; error?: string; tries?: number };
  /** Merged: the start branch brought up to the forge's, or why not (770). */
  pulled?: { at: string; ok: boolean; error?: string };
}

/** How Hive lands a repository's workspaces (HV8, decision 788): the merge queue, or a request. */
export type HiveLandsBy = 'queue' | 'request';

/**
 * `GET /api/hive/landing` (HV8, decision 793): how Hive lands, and with a request, the forge and
 * project `origin` names and whether a token is found; why not, when it cannot.
 */
export interface HiveLandingSetting {
  by: HiveLandsBy;
  /** How a workspace from an issue lands (HV10c, `hive.issues.lands`): a request by default. */
  issues?: HiveLandsBy;
  forge?: { kind: 'github' | 'gitlab'; host: string; project: string };
  token: boolean;
  /** Why a request could not be opened now: no `origin`, no forge, no token. */
  why?: string;
}

/**
 * `GET /api/hive/answering` (HV11, decisions 1018, 1077): whether Hive answers issues
 * (`hive.issues.answer`), the labels' names (`hive.issues.labels`), and the account the token
 * writes as, with whether it may write; why not, when it cannot be read.
 */
export interface HiveAnsweringSetting {
  answer: boolean;
  labels: { working: string; question: string; declined: string; stopped: string };
  forge?: { kind: 'github' | 'gitlab'; host: string; project: string };
  account?: { login: string; write: 'yes' | 'no' | 'unknown' };
  why?: string;
}

/** Why the label watch reads nothing (HV13a, decision 1101): the forge will not say who set a label. */
export type IssueWatchBlock = 'no-forge' | 'no-token' | 'no-push';

/**
 * `GET /api/hive/watch` (HV13a, decisions 1028, 1101, 1104): `hive.issues.watch` (on, the label,
 * how often in seconds), origin's forge, why the watch cannot read there, whether Hive is on (off
 * pauses it), and its last read.
 */
export interface IssueWatchSetting {
  on: boolean;
  label: string;
  every: number;
  /** The choices of `every` Settings offers, in seconds; the one set is among them. */
  everyChoices: number[];
  hive: boolean;
  forge?: { kind: 'github' | 'gitlab'; host: string; project: string };
  blocked?: { kind: IssueWatchBlock; why: string };
  /** The watch's last read (`symbiote/issues/watch.json`). */
  read?: IssueWatchRead;
}

/** A read of the labelled issues (HV13a): when, what it found, what it could not do. */
export interface IssueWatchRead {
  at: string;
  label: string;
  /** Open issues with the label. */
  issues: number;
  /** Issues let in and left out by this read. */
  letIn: number;
  leftOut: number;
  /** The forge's refusal, when it read nothing or not all. */
  problem?: string;
}

/** A labelled issue let in or left out by the watch (HV13a, decisions 1100, 1103). */
export interface IssueWatchVerdict {
  number: number;
  verdict: 'let-in' | 'left-out';
  label: string;
  /** Who added the label, and their access in the forge's words. */
  by: string;
  access: string;
  /** Why it was left out: no write access, or a bot set the label. */
  why?: 'no-write' | 'bot';
  labelledAt: string;
  /** When the watch decided. */
  at: string;
}

/** `GET /api/issues/watch` (HV13a, decision 1105): the label watched and each issue's verdict. */
export interface IssueWatchAnswer {
  on: boolean;
  label: string;
  verdicts: IssueWatchVerdict[];
}

/** An ecosystem a repository's root files name, and its hosts (HV10, decision 1052). */
export interface WriterEcosystem {
  name: string;
  files: string[];
  hosts: string[];
}

/**
 * `GET /api/hive/sandbox` (HV10b): the network an issue's writer gets in Claude Code's sandbox,
 * read from the main checkout's root files: each ecosystem and its hosts, the repository's own
 * (`hive.sandbox.allowedDomains`), and the list in force.
 */
export interface HiveSandboxSetting {
  ecosystems: WriterEcosystem[];
  allowedDomains: string[];
  hosts: string[];
}

/**
 * What the running reviewer's commands and Symbiote's runs of its tests reach besides the review's
 * own folder (`hive.reviewer.reach`, decision 1380): nothing, or what the project's check reaches:
 * this machine's network, its local servers and its programs' sockets, Docker's among them.
 */
export type HiveReviewReach = 'confined' | 'check';

/** `GET /api/hive/reviewer/reach`: the project's; a workspace from an issue is confined whatever it says. */
export interface HiveReachSetting {
  reach: HiveReviewReach;
}

/**
 * Hive holds its next start of an agent (HV5, decisions 797–800): a window of Claude's subscription
 * at or over the threshold (`usage`), until it resets; or usage that could not be read for 15 min
 * (`unknown`), until a read succeeds. Kept in Hive's record of each workspace it held (`paused`).
 */
export interface HivePause {
  /**
   * `trust` (HV7a, decision 1098): Claude Code does not trust `folder`; a writer's start waits.
   * `check` (1365, 1368): the check failed again where nothing changed, or once where no round or
   * merge is left to ask the writer in (1405); `why` its command; this workspace's next check, or
   * landing, waits `until` then.
   */
  reason: 'usage' | 'unknown' | 'trust' | 'check';
  /** The window over the threshold: its length (300: 5 hours, 10,080: a week), a model's scope. */
  minutes?: number;
  scope?: string;
  /** Its use, in percent, when Hive paused. */
  percent?: number;
  /** The threshold it paused at (`hive.usage.pauseAt`). */
  pauseAt: number;
  /** When Hive goes on: the window's reset; absent when not known. */
  until?: string;
  /** Why usage is not known: the read's words; for `check`, the command that failed. */
  why?: string;
  /** The folder Claude Code does not trust (`trust`). */
  folder?: string;
  /** When Hive paused. */
  since: string;
}

/**
 * What a Hive workspace spent (HV5, decision 801), in US dollars at list price by Claude Code's own
 * count: its writer's sessions (absent when no count could be read) and its running reviews.
 */
export interface HiveSpend {
  writer?: number;
  reviews: number;
  /** Running reviews with a cost. */
  reviewed: number;
  total: number;
  /** `hive.budget`, when set. */
  budget?: number;
}

/**
 * `GET /api/hive/pacing` (HV5, decisions 797–801): the threshold (`false`: Hive does not pause by
 * usage), the budget per workspace (null: none), the rounds before Hive stops one (1358), Alpha
 * Ceph's restarts for one kind of stop without a Confirm (1359), whether usage is read
 * (`SYMBIOTE_USAGE=off`: no), and Hive's pause now, if any.
 */
export interface HivePacingSetting {
  pauseAt: number | false;
  budget: number | null;
  rounds: number;
  restarts: number;
  read: boolean;
  pause?: HivePause;
}

/** `GET /api/hive/state` (HV4): what turning Hive mode on or off concerns. */
export interface HiveState {
  on: boolean;
  /** When Hive was turned on, while it is on (V92). */
  since?: string;
  /**
   * The check Hive would run now (V92, decision 872): the default checkout's, as the runner finds
   * it (`merge.checks`, else one guessed from the repository), and where from; absent: none.
   */
  check?: { commands: string[]; source: string };
  /**
   * The folder Claude Code does not trust (HV7a, decision 1098): Hive's writers wait until it does;
   * absent when trusted or not known.
   */
  untrusted?: string;
  /** Open workspaces started in normal mode and not merged: Hive does not turn on (decision 772). */
  normal: { branch: string; title?: string }[];
  /** Hive's workspaces writing, checking, reviewing or landing: what Hive off stops (771). */
  flight: {
    branch: string;
    step: HiveStep;
    title?: string;
    /** Waiting for the person's merge of this request on the forge (HV8): Hive off leaves it open. */
    request?: { forge: 'github' | 'gitlab'; number: number };
  }[];
  /** The issues waiting in the queue (HV13b, decision 1112): Hive off pauses them. */
  waiting?: { number: number; title?: string }[];
  /** The issue the queue is classifying: it finishes and is recorded (1112). */
  classifying?: { number: number; title?: string };
  /**
   * Nucleus's conversation under the other mode's name while it is busy: answering, on a dialog in
   * its terminal, or waiting for the person's Confirm. Hive does not turn on or off meanwhile
   * (decision 1152): the switch ends that conversation and starts the other mode's.
   */
  nucleus?: { name: string; busy: NucleusBusy };
}

/** Why Nucleus's conversation keeps Hive from switching (decision 1152). */
export type NucleusBusy = 'answering' | 'dialog' | 'confirm';

/** Hive's push of a workspace's branch to `origin` (HV4, decision 768). */
export interface HivePush {
  at: string;
  /** The commit pushed. */
  sha: string;
  ok: boolean;
  error?: string;
}

/**
 * A defect Hive's running reviewer reported with a test of its own (HV3, decision 678), and what
 * Symbiote's rerun of that test made of it: proven, or its test passes, or neither (`unproven`).
 */
export interface HiveFinding {
  /** The defect, in the reviewer's words. */
  defect: string;
  /** The failing test's name, as its command's output prints it. */
  test: string;
  /** The command that runs it from the repository's root. */
  command: string;
  /** Its files, repo-relative: kept beside Hive's record for the writer. */
  files: string[];
  /** Kept: its test failed on Symbiote's rerun. */
  kept: boolean;
  /**
   * Symbiote could not run its test, or not to an answer (decision 1357): neither proven nor dropped,
   * so the change is not approved over it. Absent in a record before it, where it was dropped.
   */
  unproven?: true;
  /** Why it is not kept. */
  why?: string;
  /** The rerun's exit code (null: it did not end by itself) and its output's last lines. */
  code?: number | null;
  output?: string;
}

/**
 * A running review Hive ran (HV3, decisions 674–679): `approved` when it reported no defect or each
 * one's test passed, `changes` when a finding was kept or not proven, `failed` when the reviewer gave no
 * answer, `unavailable` when it could not run (Claude Code's sandbox missing, say; why in `error`).
 */
export interface HiveReview {
  round: number;
  /**
   * The run it belongs to (decision 1141): 1, then one more at each restart of the rounds (the
   * person's message, a landing sent back). Absent in a record before it: the detail fills it.
   */
  run?: number;
  /** The commit reviewed. */
  at: string;
  verdict: 'approved' | 'changes' | 'failed' | 'unavailable';
  ms: number;
  /** Its cost by Claude Code's own count, in US dollars at list price. */
  cost?: number;
  /** The reviewer's summary, and what it ran. */
  summary?: string;
  ran?: string;
  /**
   * The small defects it named in what an earlier review went through, a line each: no findings, and
   * not sent to the writer (decision 1393). Absent where it named none.
   */
  minor?: string[];
  error?: string;
  /** The model and level it was asked on. */
  model?: string;
  effort?: string;
  findings: HiveFinding[];
  /** Its log beside Hive's record (decision 695): its id, absent when nothing was written. */
  log?: string;
}

/** One command of a check Hive ran, as it ended (decision 693). */
export interface HiveCheckStep {
  command: string;
  ok: boolean;
  ms: number;
  /** It failed at first, after this long, and ran once more (decision 1360): `ok` and `ms` are that run's. */
  first?: number;
}

/** A check Hive ran on a workspace's branch (decision 654). */
export interface HiveCheck {
  round: number;
  /** The run it belongs to (decision 1141), as a review's. */
  run?: number;
  /**
   * When its round's writer started, as Hive saw it (decision 1143): Hive's message taken, past
   * any pause; the start, or the person's message, in a run's first round. Absent before it.
   */
  wrote?: string;
  /** The commit it ran on. */
  at: string;
  ok: boolean;
  ms: number;
  /** The command that failed. */
  failed?: string;
  /** The last lines of its output. */
  output?: string;
  /**
   * Since decision 693: when it started, the repository's check commands it ran, each one that
   * ran and how it ended, and its log beside Hive's record (decision 695).
   */
  started?: string;
  commands?: string[];
  steps?: HiveCheckStep[];
  log?: string;
}

/**
 * A step of a Hive run's log (decision 695): one of the check's commands; in a running review, the
 * reviewer, a finding's rerun, and in a log before decision 1354 an install command in its copy.
 */
export type HiveLogStep = 'check' | 'install' | 'review' | 'rerun' | 'merge' | 'resolve' | 'land';

/** A line of a Hive run's log, in the merge log's format (V46a). */
export type HiveLogLine = LogLine<HiveLogStep>;

/** `GET /api/workspaces/hive/log`'s lines from a byte offset, and the offset to read on from. */
export type HiveLogRead = LogRead<HiveLogStep>;

/**
 * `GET /api/workspaces/hive/said` (V114, decision 1203): an ended review's log read once, its
 * lines without the commands' output, the newest 400; `cut` when older ones were left out.
 */
export interface HiveSaid {
  lines: HiveLogLine[];
  cut?: true;
}

/**
 * What Hive runs now on a workspace (decisions 693, 697), while Hive is on: the check — its
 * commands, the one running and since when, those ended, and the time of the last passing check
 * of the same commands in the repository, when there is one — or the running review — what it
 * runs now and the reviewer's last tool call, from its log.
 */
export type HiveLive =
  | {
      kind: 'check';
      started: string;
      commands: string[];
      /** The index of the command running, and since when. */
      step: number;
      since: string;
      /** The commands ended, in order. */
      done: { ok: boolean; ms: number }[];
      log?: string;
      /** The last passing check of the same commands: its time and each command's. */
      expected?: { ms: number; steps: number[] };
    }
  | {
      kind: 'review';
      started: string;
      log?: string;
      /** What it runs now, from its log: an install, the reviewer, a rerun; its title, since when. */
      phase?: HiveLogStep;
      title?: string;
      since?: string;
      /** The reviewer's last tool call: "Bash: pnpm vitest run …". */
      doing?: string;
    };

/** A workspace Hive drives, as its card reads it (HV2). */
export interface WorkspaceHive {
  step: HiveStep;
  /** The writer's round, and how many before Hive stops for the person. */
  round: number;
  rounds: number;
  /** Hive's last check. */
  check?: HiveCheck;
  /**
   * Hive's last running review (HV3): its round, commit, verdict, how many findings it kept, how
   * many are not proven, and how many small ones it named (decision 1393; each absent: none).
   */
  review?: Pick<HiveReview, 'round' | 'at' | 'verdict'> & {
    kept: number;
    unproven?: number;
    minor?: number;
  };
  /** Why it stopped for the person, or what it landed without (no check found). */
  note?: string;
  /** Stopped: the kind of stop, and when (decision 1361). */
  stop?: HiveStop;
  stopped?: string;
  /** What it runs now, while Hive is on and checks or reviews (decision 697). */
  live?: HiveLive;
  /** Hive is off: the step waits for it (decision 655). */
  paused?: true;
  /** Hive holds its next start for usage (HV5): from its record's `paused`. */
  pause?: HivePause;
  /**
   * Hive is off, whatever the step (HV3): landing is the person's as for any workspace, from its
   * review, not by Land.
   */
  off?: true;
  /** The landing in flight, or the last one (HV4). */
  landing?: HiveLanding;
  /** The branch's last push to `origin` (HV4). */
  pushed?: HivePush;
  /** Its pull or merge request (HV8). */
  request?: HiveRequest;
}

/**
 * How a run of a workspace's rounds ended (decision 1141): the rounds started again at `at`, by
 * the person's message (after a stop, with its note) or by a landing sent back to the writer.
 */
export interface HiveRunEnd {
  run: number;
  at: string;
  by: 'message' | 'landing';
  /** It had stopped, and why. */
  after?: 'stuck';
  note?: string;
  /** The landing's outcome that sent it back. */
  outcome?: HiveLanding['outcome'];
}

/**
 * `GET /api/workspaces/hive?branch=` (HV3, decision 681): what Hive did with a workspace, for its
 * Review tab: each round's check and running review, and whether Land is asked.
 */
export interface WorkspaceHiveDetail {
  branch: string;
  step: HiveStep;
  round: number;
  rounds: number;
  /** The run Hive is on (decision 1141): absent, 1. */
  run?: number;
  /** Each earlier run's end, oldest first: every check and review says its run. */
  runs?: HiveRunEnd[];
  /** Hive mode, now: Land only while it is on. */
  on: boolean;
  /** The commit checked and reviewed: the one Land approves. */
  checked?: string;
  note?: string;
  /** Stopped: the kind of stop (decision 1361). */
  stop?: HiveStop;
  /** What was open when it stopped, until the writer's next turn ends (decision 1366). */
  open?: HiveOpen;
  checks: HiveCheck[];
  reviews: HiveReview[];
  /** What it runs now, while Hive is on and checks or reviews (decision 697). */
  live?: HiveLive;
  /** Where the kept findings' tests are, beside Hive's record (`r<round>/<path>` below it). */
  tests: string;
  /** Each landing Hive tried, the last in flight while it has no outcome (HV4). */
  landings?: HiveLanding[];
  /** The branch's last push to `origin` (HV4). */
  pushed?: HivePush;
  /** Its pull or merge request (HV8). */
  request?: HiveRequest;
  /** Hive holds its next start for usage (HV5): from its record's `paused`. */
  pause?: HivePause;
  /** What it spent (HV5), and its budget. */
  spend?: HiveSpend;
}
