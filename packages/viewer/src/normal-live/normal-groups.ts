// Normal mode's Live (V117c): what the canvas draws from the stream's parts — the `workspaces`
// list, the reviews, the merge queue, Nucleus and V117b's `normal` part. Which workspaces are groups
// (decision 1241), each station's state and fact, the group's line saying who acts now, the
// participants' words with the You disc (1242), the head's figures, and the wires drawn, a report
// whose agent is done left out (1243). Pure.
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
import type {
  LiveGroupIn,
  LiveGroupWords,
  LiveParticipantWords,
  LiveStationWords,
} from '../live/live-spec.js';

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
  | 'merging'
  | 'approved'
  | 'landed'
  | 'idle';

/** The person's turn: the phases that wait for them. */
const YOURS = new Set<NormalPhase>(['plan', 'question', 'permission', 'report']);

/** A time of day as the sidenav writes one: 09:37, the browser's own clock. */
export function startedAt(at: string): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const MODEL: Record<string, string> = {
  opus: 'Opus',
  sonnet: 'Sonnet',
  haiku: 'Haiku',
  fable: 'Fable',
};
const EFFORT: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'xHigh',
  max: 'Max',
};

/** Its model and effort as the spike writes them: "Opus · High"; empty when neither is known. */
export function runsOn(workspace: WorkspaceSummary): string {
  const { model, effort } = workspace.agent;
  return [
    model ? (MODEL[model] ?? model) : undefined,
    effort ? (EFFORT[effort] ?? effort) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The workspace's newest merge in the queue's file, if any. */
const mergeOf = (input: NormalLiveIn, branch: string): MergeEntry | undefined =>
  input.merges.findLast((m) => m.branch === branch);

/** The merges under way, in the queue's order: the one merging first. */
const activeMerges = (input: NormalLiveIn): MergeEntry[] =>
  input.merges.filter((m) => ACTIVE.has(m.state));

/** When a landed workspace's group leaves; null when it is not landed in the last 30 s. */
function leavesAt(input: NormalLiveIn, w: WorkspaceSummary): string | null {
  const landed = mergeOf(input, w.branch)?.landed;
  if (!landed) return null;
  const leaves = Date.parse(landed) + LANDED_MS;
  return leaves > input.now ? new Date(leaves).toISOString() : null;
}

/** The workspaces drawn as groups (decision 1241): open, not Hive's, in the order they started. */
export function normalGroups(input: NormalLiveIn): LiveGroupIn[] {
  const out: { group: LiveGroupIn; created: string }[] = [];
  for (const w of input.workspaces) {
    if (w.hive) continue;
    if (w.merged || w.finished) {
      const leaves = leavesAt(input, w);
      if (leaves)
        out.push({
          group: { key: w.branch, branch: w.branch, landed: true, leaves },
          created: w.created,
        });
      continue;
    }
    out.push({ group: { key: w.branch, branch: w.branch }, created: w.created });
  }
  return out
    .sort((a, b) => a.created.localeCompare(b.created) || a.group.key.localeCompare(b.group.key))
    .map((g) => g.group);
}

/**
 * The part's wires the canvas draws: a report whose workspace's agent is `done` is not a wait (the
 * records cannot tell a report to review from done with nothing to review; Claude Code's list can,
 * decision 1243), nor a wire whose group is not drawn.
 */
export function normalWiresDrawn(input: NormalLiveIn): NormalWire[] {
  const drawn = new Set(normalGroups(input).map((g) => g.key));
  const byBranch = new Map(input.workspaces.map((w) => [w.branch, w]));
  return (input.normal?.wires ?? []).filter((wire) => {
    if (wire.kind === 'report' && byBranch.get(wire.group ?? '')?.agent.state === 'done')
      return false;
    const toGroup = isStation(wire.from) || isStation(wire.to);
    return !toGroup || (wire.group !== undefined && drawn.has(wire.group));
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

/** Its live turn, from the part (quiet turns left out, decision 1233). */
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
  const working = turn !== undefined || (input.normal === null && w.agent.state === 'working');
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
    if (w.agent.state === 'ready' && w.ahead > 0 && !approved(input, w)) {
      return { phase: 'report', ...sinceOf(w) };
    }
  }
  if (approved(input, w)) return { phase: 'approved' };
  return { phase: 'idle', ...sinceOf(w) };
}

const sinceOf = (w: WorkspaceSummary) => (w.activity?.since ? { since: w.activity.since } : {});

/** Its review's last verdict is an Approve. */
const approved = (input: NormalLiveIn, w: WorkspaceSummary) =>
  input.reviews.find((r) => r.branch === w.branch)?.verdict?.event === 'approve';

/** A merge's step in a few words, and since when it runs (the check's command once checking). */
function mergeStep(
  input: NormalLiveIn,
  merge: MergeEntry,
): { fact: string; line: string; since: string } {
  const queue = activeMerges(input);
  const place = queue.findIndex((m) => m.id === merge.id);
  switch (merge.state) {
    case 'queued': {
      const first = queue[0];
      return {
        fact: place === 1 ? 'queued 2nd' : place > 1 ? `queued ${place + 1}th` : 'queued',
        line: first && first.id !== merge.id ? `waits for ${first.branch}` : 'next to merge',
        since: merge.queued,
      };
    }
    case 'checking': {
      const done = merge.check?.steps ?? [];
      const commands = merge.check?.commands ?? [];
      const command = commands[done.length] ?? 'the check';
      const started = merge.check?.started ?? merge.updated;
      const since = new Date(
        Date.parse(started) + done.reduce((sum, s) => sum + s.ms, 0),
      ).toISOString();
      return {
        // The step by its name, as the proof says it: `pnpm check` is "check".
        fact: (command.replace(/^(pnpm|npm run|yarn) /, '').split(' ')[0] ?? command) || command,
        line: `${command} · step ${done.length + 1} of ${commands.length || 1}`,
        since,
      };
    }
    case 'resolving':
      return {
        fact: 'resolving',
        line: `the merger's agent resolves ${plural(merge.conflicts?.length ?? 1, 'conflict')}`,
        since: merge.updated,
      };
    case 'needs-you':
      return { fact: 'needs you', line: 'a conflict needs you', since: merge.updated };
    case 'ready':
      return { fact: 'ready to land', line: 'ready: Land it', since: merge.updated };
    default:
      return { fact: 'merging', line: `merging into ${merge.into}`, since: merge.updated };
  }
}

const YOUR_LINE: Record<'plan' | 'question' | 'permission' | 'report', string> = {
  plan: 'read its plan, then OK or say what to change',
  question: 'answer its question',
  permission: 'allow or deny what it asks to run',
  report: 'review its commits',
};

/** The status label's word for each phase, and its tone (the spike's `STATE`). */
const STATUS: Record<NormalPhase, LiveGroupWords['status']> = {
  plan: { word: 'Plan ready', tone: 'you' },
  question: { word: 'Asked a question', tone: 'you' },
  permission: { word: 'Asks for a permission', tone: 'you' },
  report: { word: 'To review', tone: 'you' },
  writing: { word: 'Working', tone: 'run' },
  working: { word: 'Working', tone: 'run' },
  merging: { word: 'Merging', tone: 'run' },
  approved: { word: 'Approved', tone: 'ok' },
  landed: { word: 'Landed', tone: 'ok' },
  idle: { word: 'Idle', tone: 'idle' },
};

/** What the agent does now in a few words: its running call, or "thinking". */
function doingWords(w: WorkspaceSummary): string {
  const doing = w.activity?.doing;
  if (!doing || 'thinking' in doing) return 'thinking';
  return doing.subject ? `${doing.tool} ${doing.subject}` : doing.tool;
}

/** A group's words: its title, status, line under it, stations, and who acts now. */
export function normalGroupWords(
  input: NormalLiveIn,
  branch: string,
): LiveGroupWords<NormalStation> {
  const w = input.workspaces.find((x) => x.branch === branch);
  if (!w) {
    return { title: branch, status: { word: 'Gone', tone: 'idle' }, sub: '', stations: {} };
  }
  const { phase, since } = phaseOf(input, w);
  const merge = mergeOf(input, branch);
  const model = runsOn(w);
  const at = (n: number) => (n <= 0 ? 0 : n);
  const order: NormalPhase[] = ['writing', 'plan', 'question', 'permission', 'working', 'idle'];
  /** Past Work: reported, approved, merging, landed. */
  const pastWork = !order.includes(phase);

  const plan: LiveStationWords = !w.planFirst
    ? { state: 'off', fact: 'none' }
    : phase === 'plan'
      ? { state: 'you', fact: 'ready', ...(since ? { since } : {}) }
      : phase === 'writing'
        ? { state: 'now', fact: 'writing it', ...(since ? { since } : {}) }
        : { state: 'done', fact: 'OK' };
  const commits = plural(at(w.ahead), 'commit');
  const work: LiveStationWords =
    phase === 'working'
      ? {
          state: 'now',
          fact: w.activity?.tools ? plural(w.activity.tools, 'call') : 'at work',
          ...(since ? { since } : {}),
        }
      : phase === 'question' || phase === 'permission'
        ? { state: 'you', fact: 'asks you', ...(since ? { since } : {}) }
        : pastWork || (phase === 'idle' && w.ahead > 0)
          ? { state: 'done', fact: commits }
          : { state: 'todo', fact: model || 'later' };
  const review: LiveStationWords =
    phase === 'report'
      ? { state: 'you', fact: 'yours', ...(since ? { since } : {}) }
      : phase === 'approved' || phase === 'merging' || phase === 'landed'
        ? { state: 'done', fact: 'approved' }
        : { state: 'todo', fact: 'later' };
  let mergeWords: LiveStationWords = { state: 'todo', fact: 'queue' };
  let line: LiveGroupWords['live'];
  let status = STATUS[phase];
  if (phase === 'merging' && merge) {
    const step = mergeStep(input, merge);
    const yours = merge.state === 'needs-you' || merge.state === 'ready';
    mergeWords = { state: yours ? 'you' : 'now', fact: step.fact, since: step.since };
    line = {
      who: yours ? 'You' : 'Merge queue',
      words: step.line,
      tone: yours ? 'you' : 'run',
      since: merge.state === 'checking' ? (merge.check?.started ?? step.since) : step.since,
    };
    if (merge.state === 'queued' && step.fact !== 'queued') {
      status = { word: `Queued ${step.fact.slice('queued '.length)}`, tone: 'run' };
    } else if (yours)
      status = { word: step.fact[0]!.toUpperCase() + step.fact.slice(1), tone: 'you' };
  } else if (phase === 'landed') {
    mergeWords = { state: 'done', fact: 'landed' };
    line = {
      who: 'Landed',
      words: `in ${merge?.into ?? 'main'}`,
      tone: 'ok',
      ...(since ? { since } : {}),
      ...(leavesAt(input, w) ? { leaves: leavesAt(input, w)! } : {}),
    };
  } else if (YOURS.has(phase)) {
    line = {
      who: 'You',
      words: YOUR_LINE[phase as keyof typeof YOUR_LINE],
      tone: 'you',
      ...(since ? { since } : {}),
    };
  } else if (phase === 'writing' || phase === 'working') {
    line = { who: 'Agent', words: doingWords(w), tone: 'run', ...(since ? { since } : {}) };
  } else if (phase === 'approved') {
    line = { who: 'You', words: 'approved; not merged yet', tone: 'ok' };
  } else {
    line = { who: 'Agent', words: 'its turn ended', tone: 'idle', ...(since ? { since } : {}) };
  }

  const stations = { plan, work, review, merge: mergeWords };
  const acting = (['plan', 'work', 'review', 'merge'] as const).find(
    (s) => stations[s].state === 'now' || stations[s].state === 'you',
  );
  const by = w.via === 'nucleus' ? 'Nucleus' : 'you';
  return {
    title: w.title ?? w.branch,
    status,
    sub: [`started ${startedAt(w.created)} by ${by}`, ...(model ? [model] : [])].join(' · '),
    stations,
    ...(acting ? { acting } : {}),
    ...(line ? { live: line } : {}),
    ...(YOURS.has(phase)
      ? { look: 'you' as const }
      : phase === 'landed'
        ? { look: 'landed' as const }
        : {}),
  };
}

/**
 * What waits for the person (decision 1242): each group whose plan, question, permission or
 * report waits, Nucleus's Confirm, and each merge that needs them or is ready to land.
 */
export function waitingForYou(input: NormalLiveIn): string[] {
  const out = new Set<string>();
  for (const g of normalGroups(input)) {
    const w = input.workspaces.find((x) => x.branch === g.key);
    if (!w) continue;
    const { phase } = phaseOf(input, w);
    const merge = mergeOf(input, w.branch);
    if (YOURS.has(phase)) out.add(w.branch);
    else if (phase === 'merging' && (merge?.state === 'needs-you' || merge?.state === 'ready'))
      out.add(w.branch);
  }
  if ((input.normal?.wires ?? []).some((w) => w.kind === 'confirm')) out.add('nucleus');
  return [...out];
}

/** The head's figures: agents at work, what waits for the person, merges under way. */
export function normalFigures(input: NormalLiveIn): {
  working: number;
  yourTurn: number;
  merging: number;
} {
  let working = 0;
  let merging = 0;
  for (const g of normalGroups(input)) {
    const w = input.workspaces.find((x) => x.branch === g.key);
    if (!w) continue;
    const { phase } = phaseOf(input, w);
    if (phase === 'working' || phase === 'writing') working++;
    if (phase === 'merging') merging++;
  }
  return { working, yourTurn: waitingForYou(input).length, merging };
}

/** Nucleus's line: asks to confirm, in a turn, or its conversation's state. */
function nucleusLine(input: NormalLiveIn): { lines: string[]; quiet?: true } {
  if ((input.normal?.wires ?? []).some((w) => w.kind === 'confirm')) {
    return { lines: ['asks you to confirm'] };
  }
  const state = input.nucleus?.conversation?.state;
  switch (state) {
    case undefined:
      return { lines: ['not started'], quiet: true };
    case 'working':
      return { lines: ['in a turn'] };
    case 'needs-you':
      return { lines: ['waits for you'] };
    case 'answered':
      return { lines: ['answered'] };
    case 'ready':
      return { lines: ['ready'] };
    case 'interrupted':
      return { lines: ['interrupted'] };
    default:
      return { lines: [state], quiet: true };
  }
}

/** The spine's participants' words (decisions 1220, 1224, 1225, 1242). */
export function normalParticipants(
  input: NormalLiveIn,
): Record<NormalShared, LiveParticipantWords> {
  const waits = waitingForYou(input).length;
  const kept = input.normal?.merges.keptFrom;
  const active = activeMerges(input);
  const landedToday = input.merges.filter(
    (m) => m.state === 'landed' && m.landed && Date.parse(m.landed) >= input.today,
  ).length;
  const into = input.merges.at(-1)?.into ?? 'main';
  const resolving = input.merges.find((m) => m.state === 'resolving');
  const resolved = (input.normal?.wires ?? []).findLast((w) => w.kind === 'resolved');
  const resolvedMerge = resolved
    ? input.merges.findLast((m) => m.branch === resolved.group)
    : undefined;
  const conflictWords = (m: MergeEntry | undefined) => m?.conflicts?.[0] ?? 'a conflict';
  const nucleus = nucleusLine(input);
  return {
    nucleus: { name: 'Nucleus', ...nucleus },
    you: {
      name: 'You',
      lines: [waits === 0 ? 'nothing waits' : `${waits} ${waits === 1 ? 'waits' : 'wait'} for you`],
    },
    'merge-queue': {
      name: 'Merge queue',
      // Nothing kept (decision 1225): never "empty", which it may not have been.
      lines: [active.length ? `${active.length} merging` : kept ? 'empty' : 'nothing kept'],
    },
    merger: {
      name: "Merger's agent",
      lines: [
        resolving
          ? `resolving ${conflictWords(resolving)}`
          : resolved
            ? `resolved ${conflictWords(resolvedMerge)}`
            : 'waits for a conflict',
      ],
    },
    main: kept
      ? { name: into, lines: [`${landedToday} landed today`], stars: landedToday }
      : { name: into, lines: ['none kept'] },
  };
}
