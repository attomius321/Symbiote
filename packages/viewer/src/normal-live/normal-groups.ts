// Normal mode's Live (V117c, V119): what the canvas draws from the stream's parts — the `workspaces`
// list, the reviews, the merge queue, Nucleus and V117b's `normal` part. Which workspaces are groups
// (decision 1241) and which of them wait for the person, each step's state, what a card says at its
// foot and its last steps, the participants' words with the You disc (1242), the toolbar's line, and
// the wires drawn. Pure.
import type {
  BranchReviewSummary,
  MergeEntry,
  NormalLive,
  NormalShared,
  NormalStation,
  NormalWire,
  PageAgentState,
  WorkspaceSummary,
} from '@symbiote/core';
import { callDone, lastSteps } from '../live/live-last.js';
import { activeMerges, mergeWords, nucleusLine } from '../live/live-shared-words.js';
import type {
  LiveGroupIn,
  LiveGroupWords,
  LiveParticipantWords,
  LiveStationWords,
  LiveStep,
} from '../live/live-spec.js';
import { plural } from '../ui/plural.js';
import { shownCommand } from '../workspaces/activity/classify.js';
import { activityText, checkWords } from '../workspaces/workspace-next.js';

/** What the page reads, at its clock. */
export interface NormalLiveIn {
  workspaces: readonly WorkspaceSummary[];
  reviews: readonly BranchReviewSummary[];
  merges: readonly MergeEntry[];
  /** V117b's part; null before the stream sent it, or with no stream. */
  normal: NormalLive | null;
  nucleus: PageAgentState | null;
  now: number;
  /** The browser's local midnight: today's landings. */
  today: number;
}

/** How long a landed group stays drawn (Hive's 1172, 1181). */
const LANDED_MS = 30_000;

/** A merge still under way: not landed, not failed. */
const ACTIVE = new Set<MergeEntry['state']>([
  'queued',
  'merging',
  'resolving',
  'needs-you',
  'checking',
  'ready',
]);

/** What a group is at: the person's turn, the agent's, the queue's, landed, or nothing. */
export type NormalPhase =
  | 'plan'
  | 'question'
  | 'permission'
  | 'report'
  | 'writing'
  | 'working'
  | 'checking'
  | 'merging'
  | 'approved'
  | 'landed'
  | 'idle';

/** The person's turn: the phases that wait for them. */
const YOURS = new Set<NormalPhase>(['plan', 'question', 'permission', 'report']);

/** The workspace's newest merge in the queue's file, if any. */
const mergeOf = (input: NormalLiveIn, branch: string): MergeEntry | undefined =>
  input.merges.findLast((m) => m.branch === branch);

/** When a landed workspace's group leaves; null when it is not landed in the last 30 s. */
function leavesAt(input: NormalLiveIn, w: WorkspaceSummary): string | null {
  const landed = mergeOf(input, w.branch)?.landed;
  if (!landed) return null;
  const leaves = Date.parse(landed) + LANDED_MS;
  return leaves > input.now ? new Date(leaves).toISOString() : null;
}

/**
 * The workspaces drawn as groups (decision 1241): open, not Hive's, in the order they started; what
 * waits for the person apart (V119): it stands under the spine.
 */
export function normalGroups(input: NormalLiveIn): LiveGroupIn[] {
  return drawnWorkspaces(input).map((w) => {
    const leaves = w.merged || w.finished ? leavesAt(input, w) : null;
    return {
      key: w.branch,
      branch: w.branch,
      ...(leaves ? { landed: true as const, leaves } : {}),
      ...(isYours(input, w) ? { waits: true as const } : {}),
    };
  });
}

/** Open, or landed in the last 30 s; not Hive's. */
const drawnWorkspaces = (input: NormalLiveIn): WorkspaceSummary[] =>
  input.workspaces
    .filter((w) => !w.hive && (!(w.merged || w.finished) || leavesAt(input, w) !== null))
    .sort((a, b) => a.created.localeCompare(b.created) || a.branch.localeCompare(b.branch));

/** The person's turn (decision 1242): its plan, question, request or report, or its merge. */
function isYours(input: NormalLiveIn, w: WorkspaceSummary): boolean {
  const { phase } = phaseOf(input, w);
  const merge = mergeOf(input, w.branch);
  return (
    YOURS.has(phase) ||
    (phase === 'merging' && merge !== undefined && mergeWords(merge, []).yours === true)
  );
}

/**
 * The part's wires the canvas draws: not one whose group is not drawn. A report without commits
 * waits for the person like any other, as the sidebar and the Overview say (V119; decision 1243
 * left it out); one whose change is being checked does not yet (V120).
 */
export function normalWiresDrawn(input: NormalLiveIn): NormalWire[] {
  const drawn = new Map(drawnWorkspaces(input).map((w) => [w.branch, w.agent.state]));
  return (input.normal?.wires ?? []).filter((wire) => {
    const toGroup = isStation(wire.from) || isStation(wire.to);
    const state = drawn.get(wire.group ?? '');
    if (wire.kind === 'report' && state === 'checking') return false;
    return !toGroup || state !== undefined;
  });
}

const STATIONS: readonly string[] = ['plan', 'work', 'review', 'merge'];
const isStation = (end: string): end is NormalStation => STATIONS.includes(end);

/** The relation that has this group wait for the person, if one holds. */
function waitOf(input: NormalLiveIn, branch: string): NormalWire | undefined {
  return normalWiresDrawn(input).find(
    (w) =>
      w.group === branch &&
      w.to === 'you' &&
      (w.kind === 'plan' ||
        w.kind === 'question' ||
        w.kind === 'permission' ||
        w.kind === 'report'),
  );
}

/** Its live turn, from the part, which leaves a quiet one out (decision 1233). */
const turnOf = (input: NormalLiveIn, branch: string) =>
  input.normal?.turns.find((t) => t.branch === branch);

/** What the group is at now, and since when. */
export function phaseOf(
  input: NormalLiveIn,
  w: WorkspaceSummary,
): { phase: NormalPhase; since?: string; wire?: NormalWire } {
  if ((w.merged || w.finished) && leavesAt(input, w)) {
    const landed = mergeOf(input, w.branch)?.landed;
    return { phase: 'landed', ...(landed ? { since: landed } : {}) };
  }
  const merge = mergeOf(input, w.branch);
  if (merge && ACTIVE.has(merge.state)) return { phase: 'merging', since: merge.queued };
  const wait = waitOf(input, w.branch);
  if (wait) return { phase: wait.kind as NormalPhase, since: wait.at, wire: wait };
  const turn = turnOf(input, w.branch);
  // A turn quiet for 20 minutes may be one long call: Claude Code's list, which the sidebar goes
  // by, says that its agent works (V119).
  const working = turn !== undefined || w.agent.state === 'working';
  if (working) {
    const since = turn?.since ?? w.activity?.since;
    // Plan first, its brief's turn: it writes its plan.
    const writing =
      w.planFirst && (turn ? turn.by === 'start' : w.ahead === 0 && !w.activity?.report);
    return { phase: writing ? 'writing' : 'working', ...(since ? { since } : {}) };
  }
  // Without the part (no stream yet): Claude Code's list says what waits.
  if (input.normal === null) {
    if (w.agent.state === 'plan-ready') return { phase: 'plan', ...sinceOf(w) };
    if (w.agent.state === 'needs-you') return { phase: 'question', ...sinceOf(w) };
    if ((w.agent.state === 'ready' || w.agent.state === 'done') && !approved(input, w)) {
      return { phase: 'report', ...sinceOf(w) };
    }
  }
  if (w.agent.state === 'checking') {
    return { phase: 'checking', ...(w.check?.since ? { since: w.check.since } : {}) };
  }
  if (approved(input, w)) return { phase: 'approved' };
  return { phase: 'idle', ...sinceOf(w) };
}

const sinceOf = (w: WorkspaceSummary) => (w.activity?.since ? { since: w.activity.since } : {});

/** Its review's last verdict is an Approve. */
const approved = (input: NormalLiveIn, w: WorkspaceSummary) =>
  input.reviews.find((r) => r.branch === w.branch)?.verdict?.event === 'approve';

/** The state's word for each phase, and its tone. */
const STATUS: Record<NormalPhase, LiveGroupWords['status']> = {
  plan: { word: 'Plan ready', tone: 'you' },
  question: { word: 'Asks a question', tone: 'you' },
  permission: { word: 'Asks permission', tone: 'you' },
  report: { word: 'To review', tone: 'you' },
  writing: { word: 'Working', tone: 'run' },
  working: { word: 'Working', tone: 'run' },
  checking: { word: 'Checking', tone: 'run' },
  merging: { word: 'Merging', tone: 'run' },
  approved: { word: 'Approved', tone: 'ok' },
  landed: { word: 'Merged', tone: 'ok' },
  idle: { word: 'Idle', tone: 'idle' },
};
/** A report without commits, in the sidebar's word: there is nothing to review but its words. */
const ANSWERED: LiveGroupWords['status'] = { word: 'Answered', tone: 'you' };

/** What the agent does now, as the sidebar says it: its running call, or that it thinks. */
function doingWords(w: WorkspaceSummary): string {
  const doing = w.activity?.doing;
  if (!doing || 'thinking' in doing) return 'Thinking';
  const { subject } = doing;
  return activityText({
    ...doing,
    ...(subject ? { subject: shownCommand(subject, w.worktree.path) } : {}),
  });
}

/** What the card says at its foot: what the person is to do, or what goes on. */
function footWords(input: NormalLiveIn, w: WorkspaceSummary, phase: NormalPhase): string {
  switch (phase) {
    case 'plan':
      return 'Read its plan';
    case 'question':
      return 'Answer its question';
    case 'permission':
      return 'Allow what it asks, or not';
    case 'report':
      return w.ahead > 0 ? `Review ${plural(w.ahead, 'commit')}` : 'Read its report';
    case 'writing':
    case 'working':
      return doingWords(w);
    case 'checking':
      return checkWords(w.check).says;
    case 'approved':
      return 'Approved, not merged yet';
    case 'landed':
      return `Merged into ${mergeOf(input, w.branch)?.into ?? w.from ?? 'main'}`;
    default:
      return 'Its turn ended';
  }
}

/**
 * Its last steps (V119), from the records the page has: how it started, what its agent finished this
 * turn, what it said last, what the person did, its merge.
 */
function stepsOf(input: NormalLiveIn, w: WorkspaceSummary, phase: NormalPhase): LiveStep[] {
  const merge = mergeOf(input, w.branch);
  const verdict = input.reviews.find((r) => r.branch === w.branch)?.verdict;
  const report = w.activity?.report;
  const by = w.via === 'nucleus' ? 'Started by Nucleus' : 'Started from your brief';
  const VERDICTS = {
    approve: 'You approved it',
    'request-changes': 'You asked for changes',
    comment: 'You commented on it',
  };
  const asked = waitOf(input, w.branch);
  const commits = plural(w.ahead, 'commit');
  return lastSteps([
    { at: w.created, words: `${by}${w.planFirst ? ', plan first' : ''}` },
    ...(w.activity?.recent ?? []).map((call) => ({
      at: call.at,
      words: callDone(call, w.worktree.path),
    })),
    ...(report
      ? [
          {
            at: report.at,
            words:
              phase === 'plan'
                ? 'Wrote its plan'
                : w.ahead > 0
                  ? `Ended its turn with ${commits}`
                  : 'Wrote its report',
          },
        ]
      : []),
    ...(asked?.kind === 'question' ? [{ at: asked.at, words: 'Asked you a question' }] : []),
    ...(asked?.kind === 'permission' ? [{ at: asked.at, words: 'Asked your permission' }] : []),
    ...(verdict ? [{ at: verdict.at, words: VERDICTS[verdict.event] }] : []),
    ...(merge?.landed ? [{ at: merge.landed, words: `Merged into ${merge.into}` }] : []),
  ]);
}

/** A group's words: its title, its state, its steps, its foot and its last steps. */
export function normalGroupWords(
  input: NormalLiveIn,
  branch: string,
): LiveGroupWords<NormalStation> {
  const w = input.workspaces.find((x) => x.branch === branch);
  if (!w) return { title: branch, status: { word: 'Gone', tone: 'idle' }, stations: {} };
  const { phase, since } = phaseOf(input, w);
  const merge = mergeOf(input, branch);
  const from = since ? { since } : {};
  const order: NormalPhase[] = ['writing', 'plan', 'question', 'permission', 'working', 'idle'];
  /** Past Work: reported, approved, merging, landed. */
  const pastWork = !order.includes(phase);

  const plan: LiveStationWords = !w.planFirst
    ? { state: 'off', fact: 'Not asked for' }
    : phase === 'plan'
      ? { state: 'you', fact: 'Ready', ...from }
      : phase === 'writing'
        ? { state: 'now', fact: 'Writing it', ...from }
        : { state: 'done', fact: 'OK' };
  const work: LiveStationWords =
    phase === 'working'
      ? {
          state: 'now',
          ...(w.activity?.tools ? { fact: plural(w.activity.tools, 'call') } : {}),
          ...from,
        }
      : phase === 'question' || phase === 'permission'
        ? { state: 'you', fact: 'Asks you', ...from }
        : pastWork || (phase === 'idle' && w.ahead > 0)
          ? { state: 'done', ...(w.ahead > 0 ? { fact: plural(w.ahead, 'commit') } : {}) }
          : { state: 'todo' };
  const review: LiveStationWords =
    phase === 'report'
      ? { state: 'you', fact: 'Waits for you', ...from }
      : phase === 'checking'
        ? { state: 'now', fact: 'Checking', ...from }
        : phase === 'approved' || phase === 'merging' || phase === 'landed'
          ? { state: 'done', fact: 'Approved' }
          : { state: 'todo' };
  let merged: LiveStationWords = { state: 'todo' };
  let status = phase === 'report' && w.ahead === 0 ? ANSWERED : STATUS[phase];
  if (phase === 'checking') status = { ...status, word: checkWords(w.check).word };
  let live: LiveGroupWords['live'];
  if (phase === 'merging' && merge) {
    const { fact, foot, since: at, yours } = mergeWords(merge, activeMerges(input.merges));
    merged = { state: yours ? 'you' : 'now', fact, since: at };
    live = { words: foot, tone: yours ? 'you' : 'run', since: at };
    if (yours) status = { word: fact, tone: 'you' };
    else if (merge.state === 'queued') status = { word: 'In the merge queue', tone: 'run' };
  } else {
    const leaves = phase === 'landed' ? leavesAt(input, w) : null;
    if (phase === 'landed') merged = { state: 'done', fact: 'Merged' };
    live = {
      words: footWords(input, w, phase),
      tone: status.tone,
      ...from,
      ...(leaves ? { leaves } : {}),
    };
  }

  const stations = { plan, work, review, merge: merged };
  const acting = (['plan', 'work', 'review', 'merge'] as const).find(
    (s) => stations[s].state === 'now' || stations[s].state === 'you',
  );
  return {
    title: w.title ?? w.branch,
    status,
    stations,
    ...(acting ? { acting } : {}),
    live,
    last: stepsOf(input, w, phase),
    ...(isYours(input, w)
      ? { look: 'you' as const }
      : phase === 'landed'
        ? { look: 'landed' as const }
        : {}),
  };
}

/** Nucleus asks the person to confirm something it would start. */
const confirms = (input: NormalLiveIn) =>
  (input.normal?.wires ?? []).some((w) => w.kind === 'confirm');

/**
 * What waits for the person (decision 1242): each group whose plan, question, request or report
 * waits, each merge that needs them or is ready to land, and Nucleus's Confirm.
 */
export function waitingForYou(input: NormalLiveIn): string[] {
  return [
    ...drawnWorkspaces(input).flatMap((w) => (isYours(input, w) ? [w.branch] : [])),
    ...(confirms(input) ? ['nucleus'] : []),
  ];
}

/** The toolbar's line: who works, and what waits for the person. */
export function normalLine(input: NormalLiveIn): string {
  const working = drawnWorkspaces(input).filter((w) => {
    const { phase } = phaseOf(input, w);
    return phase === 'working' || phase === 'writing';
  }).length;
  const waits = waitingForYou(input).length;
  return [
    working > 0 ? `${plural(working, 'agent')} at work` : 'No agent at work',
    waits > 0
      ? `${plural(waits, 'thing')} ${waits === 1 ? 'waits' : 'wait'} for you`
      : 'nothing waits for you',
  ].join(', ');
}

/** The spine's participants' words (decisions 1220, 1224, 1225, 1242). */
export function normalParticipants(
  input: NormalLiveIn,
): Record<NormalShared, LiveParticipantWords> {
  const waits = waitingForYou(input).length;
  const kept = input.normal?.merges.keptFrom;
  const active = activeMerges(input.merges);
  const today = input.merges.filter(
    (m) => m.state === 'landed' && m.landed && Date.parse(m.landed) >= input.today,
  ).length;
  const into = input.merges.at(-1)?.into ?? 'main';
  const resolving = input.merges.some((m) => m.state === 'resolving');
  const resolved = (input.normal?.wires ?? []).some((w) => w.kind === 'resolved');
  return {
    nucleus: {
      name: 'Nucleus',
      ...(confirms(input) ? { line: 'Asks you to confirm' } : nucleusLine(input.nucleus)),
    },
    you: {
      name: 'You',
      line: waits === 0 ? 'Nothing waits' : `${waits} ${waits === 1 ? 'waits' : 'wait'} for you`,
      ...(waits > 0 ? { lit: true as const } : {}),
    },
    merger: {
      name: 'Merger',
      // In what is its details' and its line's: there is room for a word here.
      line: resolving ? 'Resolving' : resolved ? 'Resolved' : 'Waits',
    },
    // Nothing kept (decision 1225): never "empty", which it may not have been. The details say so.
    'merge-queue': {
      name: 'Merge queue',
      ...(active.length ? { line: `${active.length} merging` } : kept ? { line: 'Empty' } : {}),
    },
    main: { name: into, ...(kept ? { line: `${today} merged today` } : {}) },
  };
}
